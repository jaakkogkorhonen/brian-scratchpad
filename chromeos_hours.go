package main

import (
	"database/sql"
	"encoding/json"
	"net/http"
)

// installChromeOSHours exposes source draft rows and the latest local Odoo
// snapshots to the same-origin ChromeOS bridge. It is read-only by design.
func installChromeOSHours(mux *http.ServeMux, db *sql.DB) {
	mux.HandleFunc("GET /api/chromeos/hours", func(w http.ResponseWriter, r *http.Request) {
		month := r.URL.Query().Get("month")
		if !validOdooMonth(month) {
			http.Error(w, "invalid month", http.StatusBadRequest)
			return
		}
		rows, err := db.QueryContext(r.Context(), "SELECT key,version,data FROM drafts WHERE key LIKE ? ORDER BY key", "hours:"+month+"-%")
		if err != nil {
			http.Error(w, "draft read failed", http.StatusInternalServerError)
			return
		}
		result := struct {
			Owner    odooOwner        `json:"owner"`
			Rows     []map[string]any `json:"rows"`
			Projects []map[string]any `json:"projects"`
			Calendar []map[string]any `json:"calendar"`
		}{Rows: []map[string]any{}, Projects: []map[string]any{}, Calendar: []map[string]any{}}
		for rows.Next() {
			var key, raw string
			var version int
			if err := rows.Scan(&key, &version, &raw); err != nil {
				rows.Close()
				http.Error(w, "draft read failed", http.StatusInternalServerError)
				return
			}
			if !json.Valid([]byte(raw)) {
				rows.Close()
				http.Error(w, "draft read failed", http.StatusInternalServerError)
				return
			}
			result.Rows = append(result.Rows, map[string]any{"key": key, "version": version, "data": json.RawMessage(raw)})
		}
		if err := rows.Err(); err != nil {
			rows.Close()
			http.Error(w, "draft read failed", http.StatusInternalServerError)
			return
		}
		rows.Close()
		tx, err := db.BeginTx(r.Context(), &sql.TxOptions{ReadOnly: true})
		if err != nil {
			http.Error(w, "catalog read failed", http.StatusInternalServerError)
			return
		}
		projects, err := loadMatchProjects(tx)
		_ = tx.Rollback()
		if err != nil {
			http.Error(w, "catalog read failed", http.StatusInternalServerError)
			return
		}
		for _, p := range projects {
			tasks := make([]map[string]any, 0, len(p.Tasks))
			for _, t := range p.Tasks {
				tasks = append(tasks, map[string]any{"id": t.ID, "name": t.Name})
			}
			result.Projects = append(result.Projects, map[string]any{"id": p.ID, "name": p.Name, "customer": p.Customer, "tasks": tasks})
		}
		calRows, err := db.QueryContext(r.Context(), "SELECT event_id,day,title,domains,sales_track FROM local_calendar_context WHERE day>=date(?||'-01','-31 days') AND day<date(?||'-01','+2 months') ORDER BY day,event_id", month, month)
		if err != nil {
			http.Error(w, "calendar context read failed", http.StatusInternalServerError)
			return
		}
		for calRows.Next() {
			var id, day, title, domains string
			var sales int
			if err := calRows.Scan(&id, &day, &title, &domains, &sales); err != nil {
				calRows.Close()
				http.Error(w, "calendar context read failed", http.StatusInternalServerError)
				return
			}
			result.Calendar = append(result.Calendar, map[string]any{"id": id, "day": day, "title": title, "domains": domains, "salesTrack": sales == 1})
		}
		if err := calRows.Err(); err != nil {
			calRows.Close()
			http.Error(w, "calendar context read failed", http.StatusInternalServerError)
			return
		}
		calRows.Close()
		result.Owner = currentOwner(db)
		writeJSON(w, http.StatusOK, result)
	})
}
