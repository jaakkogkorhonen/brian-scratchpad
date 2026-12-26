package main

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"
	"unicode"
)

type odooRef struct {
	ID   int
	Name string
}
type odooProject struct {
	ID       int
	Name     string
	Customer odooRef
	Tasks    []odooTask
}
type odooTask struct {
	ID      int
	Name    string
	Project odooRef
	Closed  bool
}

const odooSuggestionMark = "alustava odoo_test"

type odooMatchRequest struct {
	Month    string         `json:"month"`
	Versions map[string]int `json:"versions"`
	Offline  bool           `json:"offline,omitempty"`
}
type odooHelperResult struct {
	Owner       odooOwner     `json:"owner"`
	Environment string        `json:"environment"`
	Projects    []odooProject `json:"projects"`
}
type odooMatchedRow struct {
	Key      string          `json:"key"`
	Version  int             `json:"version"`
	Data     json.RawMessage `json:"data"`
	Original string          `json:"-"`
}

func installOdooMatch(mux *http.ServeMux, db *sql.DB, token, helper string) {
	mux.HandleFunc("POST /api/odoo/match", func(w http.ResponseWriter, r *http.Request) {
		if token == "" || r.Header.Get("X-Scratchpad") != token {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
		dec := json.NewDecoder(r.Body)
		dec.DisallowUnknownFields()
		var req odooMatchRequest
		if err := dec.Decode(&req); err != nil || !validOdooMonth(req.Month) || len(req.Versions) == 0 || len(req.Versions) > 31 {
			http.Error(w, "invalid match request", http.StatusBadRequest)
			return
		}
		if err := dec.Decode(new(any)); err != io.EOF {
			http.Error(w, "invalid match request", http.StatusBadRequest)
			return
		}
		keys := make([]string, 0, len(req.Versions))
		for key, version := range req.Versions {
			if !strings.HasPrefix(key, "hours:"+req.Month+"-") || len(key) != len("hours:2000-01-01") || version < 1 {
				http.Error(w, "invalid match request", http.StatusBadRequest)
				return
			}
			keys = append(keys, key)
		}
		// Snapshot the month drafts and reject stale versions before making any Odoo call.
		rows := make([]odooMatchedRow, 0, len(keys))
		var queries []string
		for _, key := range keys {
			var version int
			var raw string
			err := db.QueryRowContext(r.Context(), "SELECT version,data FROM drafts WHERE key=?", key).Scan(&version, &raw)
			if err == sql.ErrNoRows || (err == nil && version != req.Versions[key]) {
				writeJSON(w, http.StatusConflict, map[string]string{"error": "draft version conflict"})
				return
			}
			if err != nil {
				http.Error(w, "draft read failed", http.StatusInternalServerError)
				return
			}
			var data map[string]json.RawMessage
			if json.Unmarshal([]byte(raw), &data) != nil {
				http.Error(w, "draft read failed", http.StatusInternalServerError)
				return
			}
			var text string
			if json.Unmarshal(data["text"], &text) != nil {
				http.Error(w, "draft read failed", http.StatusInternalServerError)
				return
			}
			queries = append(queries, odooQueries(text)...)
			queries = append(queries, priorQueries(text)...)
			rows = append(rows, odooMatchedRow{Key: key, Version: version, Data: json.RawMessage(raw), Original: raw})
		}
		seenQueries := map[string]bool{}
		uniqueQueries := make([]string, 0, len(queries))
		for _, query := range queries {
			k := normOdoo(query)
			if !seenQueries[k] {
				seenQueries[k] = true
				uniqueQueries = append(uniqueQueries, query)
			}
		}
		queries = uniqueQueries
		if len(queries) > 20 {
			http.Error(w, "too many distinct Odoo searches", http.StatusBadRequest)
			return
		}
		if len(queries) == 0 {
			writeJSON(w, http.StatusOK, map[string]any{"environment": "odoo_test", "matched": 0, "unresolved": 0, "rows": rows})
			return
		}
		var result odooHelperResult
		if req.Offline {
			if err := ensureOdooMatchTables(r.Context(), db); err != nil {
				http.Error(w, "Odoo cache read failed", http.StatusInternalServerError)
				return
			}
			var raw string
			var coveredRaw string
			if err := db.QueryRowContext(r.Context(), "SELECT payload,queries FROM odoo_catalog_cache WHERE month=?", req.Month).Scan(&raw, &coveredRaw); err != nil {
				writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "Odoo-välimuistia ei ole vielä saatavilla."})
				return
			}
			var covered []string
			if json.Unmarshal([]byte(coveredRaw), &covered) != nil || !coversOdooQueries(covered, queries) {
				writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "Odoo-välimuisti ei sisällä kaikkia tämän pyynnön asiakkaita. Päivitä yhteydessä."})
				return
			}
			if json.Unmarshal([]byte(raw), &result) != nil || result.Environment != "odoo_test" {
				http.Error(w, "invalid cached Odoo catalog", http.StatusInternalServerError)
				return
			}
		} else {
			if helper == "" || !filepath.IsAbs(helper) {
				writeJSON(w, 503, map[string]string{"error": "Odoo-yhteyttä ei ole määritetty. Tarkista SCRATCHPAD_ODOO_TEST_HELPER."})
				return
			}
			ctx, cancel := context.WithTimeout(r.Context(), 2*time.Minute)
			defer cancel()
			input, _ := json.Marshal(map[string]any{"queries": queries})
			cmd := exec.CommandContext(ctx, helper)
			cmd.Stdin = bytes.NewReader(input)
			out, err := cmd.Output()
			if err != nil {
				msg := "Odoon testitietoja ei saatu. Tarkista Gateway-yhteys ja kirjautuminen. Luonnokset säilyivät."
				if e, ok := err.(*exec.ExitError); ok && bytes.Contains(e.Stderr, []byte("HTTP 403")) {
					msg = "Odoo Gateway esti pääsyn (403). Tarkista toimistoverkko tai VPN ja käyttöoikeus. Luonnokset säilyivät."
				}
				writeJSON(w, http.StatusBadGateway, map[string]string{"error": msg})
				return
			}
			if json.Unmarshal(out, &result) != nil || result.Environment != "odoo_test" {
				http.Error(w, "invalid Odoo read response", http.StatusBadGateway)
				return
			}
			if err := persistOdooCatalog(r.Context(), db, req.Month, queries, result); err != nil {
				http.Error(w, "Odoo cache write failed", http.StatusInternalServerError)
				return
			}
		}
		projects, err := localProjects(r.Context(), db, req.Month)
		if err != nil {
			http.Error(w, "Odoo catalog read failed", http.StatusInternalServerError)
			return
		}
		matched, unresolved := 0, 0
		rowCounts := make([][2]int, len(rows))
		for i := range rows {
			var data map[string]json.RawMessage
			if json.Unmarshal(rows[i].Data, &data) != nil {
				http.Error(w, "draft read failed", 500)
				return
			}
			var text string
			if json.Unmarshal(data["text"], &text) != nil {
				http.Error(w, "draft read failed", 500)
				return
			}
			updatedText, funcMatched, funcUnresolved := matchHours(text, projects)
			updatedText, extra := matchEvidence(updatedText, projects)
			funcMatched += extra
			funcUnresolved -= extra
			matched += funcMatched
			unresolved += funcUnresolved
			rowCounts[i] = [2]int{funcMatched, funcUnresolved}
			if updatedText != text {
				data["text"], _ = json.Marshal(updatedText)
				rows[i].Data, _ = json.Marshal(data)
			}
		}
		tx, err := db.BeginTx(r.Context(), nil)
		if err != nil {
			http.Error(w, "draft update failed", 500)
			return
		}
		defer tx.Rollback()
		for i := range rows {
			if string(rows[i].Data) != rows[i].Original {
				res, err := tx.ExecContext(r.Context(), "UPDATE drafts SET data=?,version=version+1 WHERE key=? AND version=?", string(rows[i].Data), rows[i].Key, rows[i].Version)
				if err != nil {
					http.Error(w, "draft update failed", 500)
					return
				}
				n, err := res.RowsAffected()
				if err != nil || n != 1 {
					writeJSON(w, http.StatusConflict, map[string]string{"error": "draft version conflict"})
					return
				}
				rows[i].Version++
			} else {
				var current int
				if err := tx.QueryRowContext(r.Context(), "SELECT version FROM drafts WHERE key=?", rows[i].Key).Scan(&current); err != nil || current != rows[i].Version {
					writeJSON(w, http.StatusConflict, map[string]string{"error": "draft version conflict"})
					return
				}
			}
			if _, err := tx.ExecContext(r.Context(), `INSERT INTO odoo_match_results(month,draft_key,draft_version,data,matched,unresolved,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(month,draft_key) DO UPDATE SET draft_version=excluded.draft_version,data=excluded.data,matched=excluded.matched,unresolved=excluded.unresolved,updated_at=excluded.updated_at`, req.Month, rows[i].Key, rows[i].Version, string(rows[i].Data), rowCounts[i][0], rowCounts[i][1], time.Now().UTC().Format(time.RFC3339Nano)); err != nil {
				http.Error(w, "Odoo match result write failed", 500)
				return
			}
		}
		if err := tx.Commit(); err != nil {
			http.Error(w, "draft update failed", 500)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"environment": result.Environment, "offline": req.Offline, "matched": matched, "unresolved": unresolved, "rows": rows})
	})
}

func ensureOdooMatchTables(ctx context.Context, db *sql.DB) error {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS odoo_catalog_cache (month TEXT PRIMARY KEY, payload TEXT NOT NULL, queries TEXT NOT NULL, updated_at TEXT NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS odoo_match_results (month TEXT NOT NULL, draft_key TEXT NOT NULL, draft_version INTEGER NOT NULL, data TEXT NOT NULL, matched INTEGER NOT NULL, unresolved INTEGER NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(month,draft_key))`,
	}
	for _, statement := range statements {
		if _, err := db.ExecContext(ctx, statement); err != nil {
			return err
		}
	}
	return nil
}

func persistOdooCatalog(ctx context.Context, db *sql.DB, month string, queries []string, result odooHelperResult) error {
	if err := ensureOdooMatchTables(ctx, db); err != nil {
		return err
	}
	raw, err := json.Marshal(result)
	if err != nil {
		return err
	}
	covered, err := json.Marshal(queries)
	if err != nil {
		return err
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err = bindOwner(tx, result.Owner); err != nil {
		return err
	}
	_, err = tx.ExecContext(ctx, `INSERT INTO odoo_catalog_cache(month,payload,queries,updated_at) VALUES(?,?,?,?) ON CONFLICT(month) DO UPDATE SET payload=excluded.payload,queries=excluded.queries,updated_at=excluded.updated_at`, month, string(raw), string(covered), time.Now().UTC().Format(time.RFC3339Nano))
	if err != nil {
		return err
	}
	return tx.Commit()
}

func coversOdooQueries(covered, requested []string) bool {
	set := make(map[string]bool, len(covered))
	for _, q := range covered {
		set[normOdoo(q)] = true
	}
	for _, q := range requested {
		if !set[normOdoo(q)] {
			return false
		}
	}
	return true
}

func validOdooMonth(month string) bool {
	if len(month) != 7 {
		return false
	}
	t, err := time.Parse("2006-01", month)
	return err == nil && t.Format("2006-01") == month
}

var odooFieldRE = regexp.MustCompile(`(?i)^\s*Odoo-projekti\s+.*?\s+Tehtävä\s+.*?\s+Toteutuneet minuutit\s+.*$`)
var odooTimeRE = regexp.MustCompile(`^\s*\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}\b`)

// odooQueries returns one distinct search phrase per explicitly named client.
// A bare work description has no client context and is deliberately omitted.
func odooQueries(text string) []string {
	seen := map[string]bool{}
	var out []string
	lines := strings.Split(text, "\n")
	for i, raw := range lines {
		if i+1 >= len(lines) || !odooFieldRE.MatchString(lines[i+1]) {
			continue
		}
		line := strings.TrimSpace(raw)
		if line == "" || strings.Contains(line, odooSuggestionMark) || odooTimeRE.MatchString(line) || odooFieldRE.MatchString(line) {
			continue
		}
		client, task, ok := strings.Cut(line, " · ")
		client, task = strings.TrimSpace(client), strings.TrimSpace(task)
		if !ok || client == "" || task == "" || genericOdooClient(client) {
			continue
		}
		key := normOdoo(client)
		if key == "" || seen[key] {
			continue
		}
		seen[key] = true
		out = append(out, client)
	}
	return out
}

func genericOdooClient(s string) bool {
	switch normOdoo(s) {
	case "tiimi", "team", "sisainen", "internal", "yleinen", "yleistyo", "oma tyo", "henkilokohtainen":
		return true
	}
	return false
}

// matchHours adds adjacent machine suggestions. Existing user-entered values
// and minutes are never changed. Suggestions are replaceable and idempotent.
func matchHours(text string, projects []odooProject) (updated string, matched int, unresolved int) {
	lines := strings.Split(text, "\n")
	out := make([]string, 0, len(lines)+len(lines)/3)
	for i := 0; i < len(lines); {
		// Drop prior generated suggestion rows; they are recomputed from source rows.
		if i > 0 && odooFieldRE.MatchString(lines[i-1]) && strings.HasPrefix(lines[i], odooSuggestionMark+": projekti ") {
			i++
			continue
		}
		if i+1 >= len(lines) || !odooFieldRE.MatchString(lines[i+1]) {
			out = append(out, lines[i])
			i++
			continue
		}
		row, fields := lines[i], lines[i+1]
		hasEvidence := (i+2 < len(lines) && generatedOdooEvidence(lines[i+2])) || (i+3 < len(lines) && generatedOdooEvidence(lines[i+3]))
		if hasEvidence {
			out = append(out, row, fields)
			unresolved++
			i += 2
			continue
		}
		if strings.Contains(strings.ToLower(row), "kohdistusehdotus (alustava odoo_test)") {
			out = append(out, row, fields)
			unresolved++
			i += 2
			continue
		}
		client, taskText, explicit := strings.Cut(strings.TrimSpace(row), " · ")
		client, taskText = strings.TrimSpace(client), strings.TrimSpace(taskText)
		if !explicit || client == "" || taskText == "" || genericOdooClient(client) {
			unresolved++
			out = append(out, row, fields)
			i += 2
			continue
		}
		proj := uniqueProject(client, projects)
		if proj == nil {
			out = append(out, row, fields)
			unresolved++
			i += 2
			continue
		}
		task := uniqueTask(taskText, *proj)
		if task != nil {
			line := fmt.Sprintf("%s: projekti %s [%d], tehtävä %s [%d]", odooSuggestionMark, proj.Name, proj.ID, task.Name, task.ID)
			out = append(out, row, fields, line)
			matched++
		} else {
			line := fmt.Sprintf("%s: projekti %s [%d]; tehtävää ei täsmäytetty", odooSuggestionMark, proj.Name, proj.ID)
			out = append(out, row, fields, line)
			unresolved++
		}
		i += 2
	}
	return strings.Join(out, "\n"), matched, unresolved
}

func generatedOdooEvidence(line string) bool {
	line = strings.ToLower(strings.TrimSpace(line))
	return strings.HasPrefix(line, "kohdistusehdotus (alustava odoo_test)")
}

func uniqueProject(client string, projects []odooProject) *odooProject {
	q := normOdoo(client)
	var found *odooProject
	for i := range projects {
		p := &projects[i]
		if normOdoo(p.Customer.Name) != q {
			continue
		}
		if found != nil {
			return nil
		}
		found = p
	}
	return found
}

func uniqueTask(description string, p odooProject) *odooTask {
	q := normOdoo(description)
	if q == "" {
		return nil
	}
	var found *odooTask
	for i := range p.Tasks {
		t := &p.Tasks[i]
		if t.Closed || (t.Project.ID != 0 && t.Project.ID != p.ID) {
			continue
		}
		name := normOdoo(t.Name)
		if name == "" || (name != q && !strings.Contains(" "+q+" ", " "+name+" ")) {
			continue
		}
		if found != nil {
			return nil
		}
		found = t
	}
	return found
}

func normOdoo(s string) string {
	var b strings.Builder
	space := true
	for _, r := range strings.ToLower(strings.TrimSpace(s)) {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
			space = false
		} else if !space {
			b.WriteByte(' ')
			space = true
		}
	}
	return strings.TrimSpace(b.String())
}
