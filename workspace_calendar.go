package main

import (
	"database/sql"
	"encoding/json"
	"net/http"
)

// Only expose the local calendar snapshot. Never start a Google request here.
func installWorkspaceCalendar(mux *http.ServeMux, db *sql.DB, token string) {
	mux.HandleFunc("GET /api/workspace/calendar", func(w http.ResponseWriter, r *http.Request) {
		if token == "" || r.Header.Get("X-Scratchpad") != token {
			http.Error(w, "unauthorized", 403)
			return
		}
		rows, err := db.QueryContext(r.Context(), `SELECT e.date,e.id,e.title,e.start_time,e.end_time,e.all_day,e.attendees,d.verified_at
 FROM calendar_events e JOIN calendar_days d ON d.date=e.date ORDER BY e.date DESC,e.start_time,e.id`)
		if err != nil {
			http.Error(w, "calendar unavailable", 500)
			return
		}
		defer rows.Close()
		type snapshot struct {
			calendarEvent
			Date       string `json:"date"`
			VerifiedAt string `json:"verifiedAt"`
		}
		out := []snapshot{}
		for rows.Next() {
			var e snapshot
			var people string
			if rows.Scan(&e.Date, &e.ID, &e.Title, &e.Start, &e.End, &e.AllDay, &people, &e.VerifiedAt) != nil || json.Unmarshal([]byte(people), &e.Attendees) != nil {
				http.Error(w, "invalid calendar row", 500)
				return
			}
			out = append(out, e)
		}
		if rows.Err() != nil {
			http.Error(w, "calendar read failed", 500)
			return
		}
		writeJSON(w, 200, out)
	})
}
