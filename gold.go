package main

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"slices"
	"strings"
	"unicode"
)

func initBrianCache(db *sql.DB) error {
	_, err := db.Exec(`CREATE TABLE IF NOT EXISTS brian_rows(
 entity TEXT NOT NULL,brian_id TEXT NOT NULL,payload TEXT NOT NULL CHECK(json_valid(payload)),
 cached_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(entity,brian_id));
 CREATE TABLE IF NOT EXISTS brian_keys(entity TEXT NOT NULL,brian_id TEXT NOT NULL,field TEXT NOT NULL,value TEXT NOT NULL,
 PRIMARY KEY(entity,field,value,brian_id),FOREIGN KEY(entity,brian_id) REFERENCES brian_rows(entity,brian_id) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS task_snapshot(id INTEGER PRIMARY KEY CHECK(id=1), tasks TEXT NOT NULL);`)
	if err != nil {
		return err
	}
	// Upgrade existing installs once. Only derived views change, never cached rows.
	var old int
	if err := db.QueryRow("SELECT count(*) FROM sqlite_master WHERE type='view' AND name='gold_sales_meeting' AND instr(sql,'contact_ids')=0").Scan(&old); err != nil {
		return err
	}
	if old > 0 {
		tx, err := db.Begin()
		if err != nil {
			return err
		}
		defer tx.Rollback()
		if _, err = tx.Exec("DROP VIEW IF EXISTS calendar_brian_matches; DROP VIEW gold_sales_meeting"); err != nil {
			return err
		}
		if err = initGoldViews(tx); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	return initGoldViews(db)
}

type goldRow map[string]json.RawMessage

var matchFields = map[string][]string{"person": {"email"}, "contact": {"email"}, "project": {"number"}, "invoice": {"number"}, "organization": {"business_id", "domain"}}

func goldString(v json.RawMessage) string {
	var s string
	if json.Unmarshal(v, &s) != nil {
		return ""
	}
	return strings.TrimSpace(s)
}
func goldKey(field string, value json.RawMessage) string {
	s := goldString(value)
	switch field {
	case "domain":
		return strings.TrimPrefix(strings.ToLower(s), "www.")
	case "email":
		return strings.ToLower(s)
	case "business_id":
		// Keep the jurisdiction to prevent collisions between countries.
		return strings.Map(func(r rune) rune {
			if unicode.IsLetter(r) || unicode.IsDigit(r) {
				return unicode.ToUpper(r)
			}
			return -1
		}, s)
	}
	return s
}

// Partial observations without an id may update only a unique existing Gold row.
func resolveGold(tx *sql.Tx, entity string, row goldRow) (string, error) {
	for _, field := range matchFields[entity] {
		key := goldKey(field, row[field])
		if key == "" {
			continue
		}
		var id string
		var n int
		err := tx.QueryRow("SELECT count(*),coalesce(min(brian_id),'') FROM brian_keys WHERE entity=? AND field=? AND value=?", entity, field, key).Scan(&n, &id)
		if err != nil {
			return "", err
		}
		if n == 1 {
			return id, nil
		}
		if n > 1 || field == "business_id" {
			break
		}
	}
	return "", errors.New("no unique Brian match")
}

func cacheBrian(db *sql.DB, raw []byte) error {
	var envelope map[string]json.RawMessage
	if err := json.Unmarshal(raw, &envelope); err != nil {
		return err
	}
	var batch map[string][]goldRow
	if entity := goldString(envelope["entity_type"]); entity != "" {
		if fields, ok := envelope["fields"]; ok {
			var row goldRow
			if json.Unmarshal(fields, &row) != nil || row == nil || goldString(envelope["entity_id"]) == "" {
				return errors.New("invalid entity")
			}
			if existing := goldString(row["brian_id"]); existing != "" && existing != goldString(envelope["entity_id"]) {
				return errors.New("conflicting ids")
			}
			row["brian_id"] = envelope["entity_id"]
			batch = map[string][]goldRow{entity: {row}}
		} else {
			var rows []goldRow
			if err := json.Unmarshal(envelope["rows"], &rows); err != nil {
				return err
			}
			batch = map[string][]goldRow{entity: rows}
		}
	} else if err := json.Unmarshal(raw, &batch); err != nil {
		return err
	}
	if len(batch) == 0 {
		return errors.New("empty batch")
	}
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for entity, rows := range batch {
		fields, ok := goldFields[entity]
		if !ok || rows == nil {
			return errors.New("invalid entity")
		}
		for _, row := range rows {
			if row == nil {
				return errors.New("invalid row")
			}
			for field := range row {
				if !slices.Contains(fields, field) {
					return errors.New("unknown Gold field")
				}
			}
			id := goldString(row["brian_id"])
			if id == "" {
				if _, present := row["brian_id"]; present {
					return errors.New("empty id")
				}
				id, err = resolveGold(tx, entity, row)
				if err != nil {
					return err
				}
			}
			var deleted bool
			if v, ok := row["deleted"]; ok && json.Unmarshal(v, &deleted) != nil {
				return errors.New("invalid deleted flag")
			}
			if deleted {
				if _, err = tx.Exec("DELETE FROM brian_rows WHERE entity=? AND brian_id=?", entity, id); err != nil {
					return err
				}
				continue
			}
			var previous []byte
			err = tx.QueryRow("SELECT payload FROM brian_rows WHERE entity=? AND brian_id=?", entity, id).Scan(&previous)
			if err == nil {
				var old goldRow
				if err = json.Unmarshal(previous, &old); err != nil {
					return err
				}
				for k, v := range row {
					old[k] = v
				}
				row = old
			} else if err != sql.ErrNoRows {
				return err
			}
			row["brian_id"], _ = json.Marshal(id)
			payload, err := json.Marshal(row)
			if err != nil {
				return err
			}
			if _, err = tx.Exec(`INSERT INTO brian_rows(entity,brian_id,payload) VALUES(?,?,?) ON CONFLICT(entity,brian_id) DO UPDATE SET payload=excluded.payload,cached_at=CURRENT_TIMESTAMP`, entity, id, string(payload)); err != nil {
				return err
			}
			if _, err = tx.Exec("DELETE FROM brian_keys WHERE entity=? AND brian_id=?", entity, id); err != nil {
				return err
			}
			for _, field := range matchFields[entity] {
				if key := goldKey(field, row[field]); key != "" {
					if _, err = tx.Exec("INSERT INTO brian_keys VALUES(?,?,?,?)", entity, id, field, key); err != nil {
						return err
					}
				}
			}
		}
	}
	return tx.Commit()
}

func (s *Server) cacheGold(w http.ResponseWriter, r *http.Request) {
	if s.token == "" || r.Header.Get("X-Scratchpad") != s.token {
		http.Error(w, "unauthorized", 403)
		return
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 8<<20))
	if err != nil || len(bytes.TrimSpace(raw)) == 0 || cacheBrian(s.db, raw) != nil {
		writeJSON(w, 400, map[string]string{"error": "Tarkista Brianin tietotyyppi, kentät ja yksilöivät tunnisteet. Mitään ei tallennettu."})
		return
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}
