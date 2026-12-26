package main

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"regexp"
)

type draft struct {
	Key     string          `json:"key"`
	Version int             `json:"version"`
	Data    json.RawMessage `json:"data"`
}

var draftKey = regexp.MustCompile(`^(workspace|meeting|correction|catchup|editor|morning|day-end|hours|filters)(:[^[:cntrl:]]{1,256})?$`)

func installDrafts(mux *http.ServeMux, db *sql.DB, token string) {
	mux.HandleFunc("/api/drafts", func(w http.ResponseWriter, r *http.Request) {
		if token == "" || r.Header.Get("X-Scratchpad") != token {
			http.Error(w, "unauthorized", 403)
			return
		}
		switch r.Method {
		case "GET":
			rows, err := db.QueryContext(r.Context(), "SELECT key,version,data FROM drafts ORDER BY key")
			if err != nil {
				http.Error(w, "read failed", 500)
				return
			}
			defer rows.Close()
			list := []draft{}
			for rows.Next() {
				var d draft
				var raw string
				if err := rows.Scan(&d.Key, &d.Version, &raw); err != nil {
					http.Error(w, "read failed", 500)
					return
				}
				d.Data = json.RawMessage(raw)
				list = append(list, d)
			}
			if rows.Err() != nil {
				http.Error(w, "read failed", 500)
				return
			}
			writeJSON(w, 200, list)
		case "POST":
			var d draft
			dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20))
			if dec.Decode(&d) != nil || !draftKey.MatchString(d.Key) || d.Version < 0 || len(d.Data) == 0 || (d.Data[0] != '{' && string(d.Data) != "null") {
				http.Error(w, "invalid draft", 400)
				return
			}
			// Keep the version even after clearing to reject stale tabs.
			res, err := db.ExecContext(r.Context(), `INSERT INTO drafts(key,version,data)
 SELECT ?,?,? WHERE ?=0 OR EXISTS(SELECT 1 FROM drafts WHERE key=? AND version=?)
 ON CONFLICT(key) DO UPDATE SET data=excluded.data,version=excluded.version WHERE drafts.version=excluded.version-1`, d.Key, d.Version+1, string(d.Data), d.Version, d.Key, d.Version)
			if err != nil {
				http.Error(w, "save failed", 500)
				return
			}
			if n, err := res.RowsAffected(); err != nil || n != 1 {
				http.Error(w, "conflict", 409)
				return
			}
			writeJSON(w, 200, map[string]int{"version": d.Version + 1})
		default:
			http.Error(w, "method", 405)
		}
	})
}
