package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type WorkspaceRef struct {
	System string `json:"system"`
	Kind   string `json:"kind"`
	ID     string `json:"id"`
}

type WorkspaceRecord struct {
	Status        string         `json:"status,omitempty"`
	Due           string         `json:"due,omitempty"`
	Question      string         `json:"question,omitempty"`
	ID            string         `json:"id"`
	Version       int            `json:"version"`
	Kind          string         `json:"kind"`
	Title         string         `json:"title"`
	Body          string         `json:"body"`
	Next          string         `json:"next"`
	DoneWhen      string         `json:"doneWhen"`
	Date          string         `json:"date"`
	Customer      string         `json:"customer"`
	Person        string         `json:"person"`
	Contact       string         `json:"contact"`
	Project       string         `json:"project"`
	Task          string         `json:"task"`
	Minutes       int            `json:"minutes"`
	Match         string         `json:"match"`
	Reason        string         `json:"reason"`
	Target        string         `json:"target"`
	SourceID      string         `json:"sourceId"`
	SourceTitle   string         `json:"sourceTitle"`
	SourceVersion int            `json:"sourceVersion"`
	SourceURL     string         `json:"sourceUrl"`
	Updated       string         `json:"updated"`
	Refs          []WorkspaceRef `json:"refs"`
}

var workspaceKinds = map[string]bool{"note": true, "meeting": true, "task": true, "promise": true, "topic": true, "correction": true, "hubspot": true, "document": true, "gitea": true, "hours": true, "change": true}
var workspaceMatches = map[string]bool{"confirmed": true, "suggested": true, "options": true, "missing": true, "conflict": true}

func installWorkspace(mux *http.ServeMux, db *sql.DB, token string) error {
	_, err := db.Exec(`CREATE TABLE IF NOT EXISTS workspace_records (
 id TEXT PRIMARY KEY, version INTEGER NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
 next TEXT NOT NULL, done_when TEXT NOT NULL, date TEXT NOT NULL, customer TEXT NOT NULL, person TEXT NOT NULL,
 contact TEXT NOT NULL, project TEXT NOT NULL, task TEXT NOT NULL, minutes INTEGER NOT NULL, match TEXT NOT NULL,
 reason TEXT NOT NULL, target TEXT NOT NULL, source_id TEXT NOT NULL, source_title TEXT NOT NULL,
 source_version INTEGER NOT NULL, source_url TEXT NOT NULL, updated TEXT NOT NULL, refs TEXT NOT NULL CHECK(json_valid(refs)));
 CREATE TABLE IF NOT EXISTS workspace_progress(record_id TEXT PRIMARY KEY REFERENCES workspace_records(id) ON DELETE CASCADE,status TEXT NOT NULL CHECK(status IN ('open','done')),due TEXT NOT NULL,question TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS workspace_source_id_idx ON workspace_records(source_id) WHERE source_id<>'';
 CREATE INDEX IF NOT EXISTS workspace_updated_idx ON workspace_records(updated DESC,id);
 CREATE TABLE IF NOT EXISTS workspace_history(id TEXT NOT NULL,version INTEGER NOT NULL,saved_at TEXT NOT NULL,payload TEXT NOT NULL CHECK(json_valid(payload)),PRIMARY KEY(id,version));
 CREATE TABLE IF NOT EXISTS workspace_entities(kind TEXT NOT NULL, name TEXT NOT NULL, normalized TEXT NOT NULL, PRIMARY KEY(kind,normalized));
 CREATE TABLE IF NOT EXISTS workspace_links(record_id TEXT NOT NULL, field TEXT NOT NULL, entity_kind TEXT NOT NULL, entity_name TEXT NOT NULL, PRIMARY KEY(record_id,field), FOREIGN KEY(record_id) REFERENCES workspace_records(id) ON DELETE CASCADE);
 CREATE INDEX IF NOT EXISTS workspace_links_entity_idx ON workspace_links(entity_kind,entity_name);`)
	if err != nil {
		return err
	}
	mux.HandleFunc("GET /api/workspace", func(w http.ResponseWriter, r *http.Request) { workspaceGet(w, r, db, token) })
	mux.HandleFunc("POST /api/workspace", func(w http.ResponseWriter, r *http.Request) { workspacePost(w, r, db, token) })
	return nil
}

func workspaceGet(w http.ResponseWriter, r *http.Request, db *sql.DB, token string) {
	if token == "" || r.Header.Get("X-Scratchpad") != token {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	rows, err := db.QueryContext(r.Context(), `SELECT id,version,kind,title,body,next,done_when,date,customer,person,contact,project,task,minutes,match,reason,target,source_id,source_title,source_version,source_url,updated,refs,coalesce(p.status,'open'),coalesce(p.due,''),coalesce(p.question,'') FROM workspace_records LEFT JOIN workspace_progress p ON p.record_id=workspace_records.id ORDER BY updated DESC,id`)
	if err != nil {
		http.Error(w, "database error", 500)
		return
	}
	defer rows.Close()
	out := make([]WorkspaceRecord, 0)
	for rows.Next() {
		var x WorkspaceRecord
		var refs string
		if err = rows.Scan(&x.ID, &x.Version, &x.Kind, &x.Title, &x.Body, &x.Next, &x.DoneWhen, &x.Date, &x.Customer, &x.Person, &x.Contact, &x.Project, &x.Task, &x.Minutes, &x.Match, &x.Reason, &x.Target, &x.SourceID, &x.SourceTitle, &x.SourceVersion, &x.SourceURL, &x.Updated, &refs, &x.Status, &x.Due, &x.Question); err != nil {
			http.Error(w, "database error", 500)
			return
		}
		if err = json.Unmarshal([]byte(refs), &x.Refs); err != nil {
			http.Error(w, "database error", 500)
			return
		}
		if x.Refs == nil {
			x.Refs = []WorkspaceRef{}
		}
		out = append(out, x)
	}
	if err = rows.Err(); err != nil {
		http.Error(w, "database error", 500)
		return
	}
	writeJSON(w, 200, out)
}

func workspacePost(w http.ResponseWriter, r *http.Request, db *sql.DB, token string) {
	if token == "" || r.Header.Get("X-Scratchpad") != token {
		http.Error(w, "unauthorized", 401)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	defer r.Body.Close()
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	var x WorkspaceRecord
	if err := dec.Decode(&x); err != nil {
		http.Error(w, "invalid record", 400)
		return
	}
	if err := dec.Decode(new(any)); err != io.EOF {
		http.Error(w, "invalid record", 400)
		return
	}
	if x.Kind != "task" && x.Kind != "promise" && x.Kind != "topic" {
		x.Status, x.Due, x.Question = "open", "", ""
	}
	if x.Status == "" {
		x.Status = "open"
	}
	if x.Status != "open" && x.Status != "done" || x.Due != "" && !validLocalDate(x.Due) {
		http.Error(w, "invalid progress", 400)
		return
	}
	if !workspaceKinds[x.Kind] || strings.TrimSpace(x.Title) == "" || x.Minutes < 0 || x.Minutes > 1440 || x.SourceVersion < 0 || (x.Match != "" && !workspaceMatches[x.Match]) {
		http.Error(w, "invalid record", 400)
		return
	}
	if x.Date != "" {
		if _, err := time.Parse("2006-01-02", x.Date); err != nil {
			http.Error(w, "invalid record", 400)
			return
		}
	}
	if x.SourceURL != "" {
		u, err := url.Parse(x.SourceURL)
		if err != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") {
			http.Error(w, "invalid record", 400)
			return
		}
	}
	if x.Refs == nil {
		x.Refs = []WorkspaceRef{}
	}
	for _, ref := range x.Refs {
		if strings.TrimSpace(ref.System) == "" || strings.TrimSpace(ref.Kind) == "" || strings.TrimSpace(ref.ID) == "" {
			http.Error(w, "invalid reference", 400)
			return
		}
	}
	ctx := r.Context()
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		http.Error(w, "database error", 500)
		return
	}
	defer tx.Rollback()
	creating := x.ID == ""
	oldSource, oldSourceTitle := "", ""
	oldSourceVersion := 0
	var oldURL string
	if creating {
		if x.Version != 0 {
			http.Error(w, "version conflict", 409)
			return
		}
		x.ID = mustID()
		x.Version = 1
	} else {
		var v int
		var oldKind string
		err = tx.QueryRowContext(ctx, "SELECT kind,version,source_id,source_title,source_version,source_url FROM workspace_records WHERE id=?", x.ID).Scan(&oldKind, &v, &oldSource, &oldSourceTitle, &oldSourceVersion, &oldURL)
		if errors.Is(err, sql.ErrNoRows) || err == nil && v != x.Version {
			http.Error(w, "version conflict", 409)
			return
		}
		if err != nil {
			http.Error(w, "database error", 500)
			return
		}
		if oldKind == "hours" && x.Kind != "hours" {
			http.Error(w, "hour type is immutable", 409)
			return
		}
		if x.SourceID != oldSource || x.SourceTitle != oldSourceTitle || x.SourceVersion != oldSourceVersion || (oldSource != "" && x.SourceURL != oldURL) {
			http.Error(w, "source metadata is immutable", 409)
			return
		}
		x.Version++
	}
	x.Updated = time.Now().UTC().Format(time.RFC3339Nano)
	if err = writeWorkspace(tx, x, creating); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			http.Error(w, "version conflict", 409)
		} else {
			http.Error(w, "database error", 500)
		}
		return
	}
	if err = tx.Commit(); err != nil {
		http.Error(w, "database error", 500)
		return
	}
	writeJSON(w, 200, x)
}

func insertMigratedHour(tx *sql.Tx, x WorkspaceRecord) error { return writeWorkspace(tx, x, true) }

// Use the same version guard, history and entity links on every write path.
func writeWorkspace(tx *sql.Tx, x WorkspaceRecord, creating bool) error {
	var err error
	if x.Refs == nil {
		x.Refs = []WorkspaceRef{}
	}
	refs, _ := json.Marshal(x.Refs)
	payload, _ := json.Marshal(x)
	vals := []any{x.ID, x.Version, x.Kind, x.Title, x.Body, x.Next, x.DoneWhen, x.Date, x.Customer, x.Person, x.Contact, x.Project, x.Task, x.Minutes, x.Match, x.Reason, x.Target, x.SourceID, x.SourceTitle, x.SourceVersion, x.SourceURL, x.Updated, string(refs)}
	if creating {
		_, err = tx.Exec(`INSERT INTO workspace_records(id,version,kind,title,body,next,done_when,date,customer,person,contact,project,task,minutes,match,reason,target,source_id,source_title,source_version,source_url,updated,refs) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, vals...)
	} else {
		var result sql.Result
		result, err = tx.Exec(`UPDATE workspace_records SET version=?,kind=?,title=?,body=?,next=?,done_when=?,date=?,customer=?,person=?,contact=?,project=?,task=?,minutes=?,match=?,reason=?,target=?,source_id=?,source_title=?,source_version=?,source_url=?,updated=?,refs=? WHERE id=? AND version=?`, append(vals[1:], x.ID, x.Version-1)...)
		if err == nil {
			var n int64
			n, err = result.RowsAffected()
			if err == nil && n != 1 {
				return sql.ErrNoRows
			}
		}
	}
	if err != nil {
		return err
	}
	if x.Kind == "task" || x.Kind == "promise" || x.Kind == "topic" {
		if x.Status == "" {
			x.Status = "open"
		}
		if _, err = tx.Exec("INSERT OR REPLACE INTO workspace_progress VALUES(?,?,?,?)", x.ID, x.Status, x.Due, x.Question); err != nil {
			return err
		}
	} else if !creating {
		if _, err = tx.Exec("DELETE FROM workspace_progress WHERE record_id=?", x.ID); err != nil {
			return err
		}
	}
	if _, err = tx.Exec("INSERT INTO workspace_history(id,version,saved_at,payload) VALUES(?,?,?,?)", x.ID, x.Version, x.Updated, string(payload)); err != nil {
		return err
	}
	for _, pair := range []struct{ field, kind, name string }{{"customer", "customer", x.Customer}, {"person", "person", x.Person}, {"contact", "contact", x.Contact}, {"project", "project", x.Project}, {"task", "task", x.Task}} {
		if _, err = tx.Exec("DELETE FROM workspace_links WHERE record_id=? AND field=?", x.ID, pair.field); err != nil {
			return err
		}
		if pair.name != "" {
			norm := strings.ToLower(strings.TrimSpace(pair.name))
			if _, err = tx.Exec("INSERT INTO workspace_entities(kind,name,normalized) VALUES(?,?,?) ON CONFLICT(kind,normalized) DO UPDATE SET name=excluded.name", pair.kind, pair.name, norm); err != nil {
				return err
			}
			if _, err = tx.Exec("INSERT INTO workspace_links(record_id,field,entity_kind,entity_name) VALUES(?,?,?,?)", x.ID, pair.field, pair.kind, pair.name); err != nil {
				return err
			}
		}
	}

	return nil
}
