package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"time"
)

type dailyState struct {
	Date    string         `json:"date"`
	Version int            `json:"version"`
	Data    map[string]any `json:"data"`
}

func installDaily(mux *http.ServeMux, db *sql.DB, token string) {
	if _, err := db.Exec(`CREATE TABLE IF NOT EXISTS daily_state(date TEXT PRIMARY KEY,version INTEGER NOT NULL,data TEXT NOT NULL)`); err != nil {
		panic(err)
	}
	mux.HandleFunc("GET /api/observations", func(w http.ResponseWriter, r *http.Request) {
		before := r.URL.Query().Get("before")
		if !validLocalDate(before) {
			dailyError(w, 400, "invalid date")
			return
		}
		rows, err := db.QueryContext(r.Context(), `SELECT json_extract(data,'$.evening.observations') FROM daily_state
 WHERE date < ? AND date <= ? AND json_type(data,'$.evening.observations')='object' ORDER BY date`, before, time.Now().Format("2006-01-02"))
		if err != nil {
			dailyError(w, 500, "database error")
			return
		}
		defer rows.Close()
		history := []json.RawMessage{}
		for rows.Next() {
			var raw string
			if rows.Scan(&raw) != nil {
				dailyError(w, 500, "database error")
				return
			}
			history = append(history, json.RawMessage(raw))
		}
		if rows.Err() != nil {
			dailyError(w, 500, "database error")
			return
		}
		writeJSON(w, 200, history)
	})
	mux.HandleFunc("/api/daily", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		switch r.Method {
		case http.MethodGet:
			date := r.URL.Query().Get("date")
			if !validLocalDate(date) {
				dailyError(w, http.StatusBadRequest, "invalid date")
				return
			}
			var state dailyState
			state.Date = date
			state.Data = map[string]any{}
			var raw string
			err := db.QueryRowContext(r.Context(), "SELECT version,data FROM daily_state WHERE date=?", date).Scan(&state.Version, &raw)
			if err != nil && !errors.Is(err, sql.ErrNoRows) {
				dailyError(w, http.StatusInternalServerError, "database error")
				return
			}
			if err == nil {
				if json.Unmarshal([]byte(raw), &state.Data) != nil || state.Data == nil {
					dailyError(w, http.StatusInternalServerError, "invalid stored data")
					return
				}
			}
			writeJSON(w, http.StatusOK, state)
		case http.MethodPost:
			if r.Header.Get("X-Scratchpad") != token {
				dailyError(w, http.StatusUnauthorized, "unauthorized")
				return
			}
			r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
			dec := json.NewDecoder(r.Body)
			dec.DisallowUnknownFields()
			var input dailyState
			if dec.Decode(&input) != nil || dec.Decode(new(any)) != io.EOF || !validLocalDate(input.Date) || input.Version < 0 || input.Data == nil {
				dailyError(w, http.StatusBadRequest, "invalid daily state")
				return
			}
			data, err := json.Marshal(input.Data)
			if err != nil {
				dailyError(w, http.StatusBadRequest, "invalid daily state")
				return
			}
			next := input.Version + 1
			result, err := db.ExecContext(r.Context(), `INSERT INTO daily_state(date,version,data)
SELECT ?,?,? WHERE ?=0 OR EXISTS(SELECT 1 FROM daily_state WHERE date=? AND version=?)
ON CONFLICT(date) DO UPDATE SET version=excluded.version,data=excluded.data
WHERE daily_state.version=excluded.version-1`, input.Date, next, string(data), input.Version, input.Date, input.Version)
			if err != nil {
				dailyError(w, http.StatusInternalServerError, "database error")
				return
			}
			affected, err := result.RowsAffected()
			if err != nil {
				dailyError(w, http.StatusInternalServerError, "database error")
				return
			}
			if affected == 0 {
				var currentVersion int
				var currentData string
				state := dailyState{Date: input.Date, Data: map[string]any{}}
				if err := db.QueryRowContext(r.Context(), "SELECT version,data FROM daily_state WHERE date=?", input.Date).Scan(&currentVersion, &currentData); err == nil {
					state.Version = currentVersion
					_ = json.Unmarshal([]byte(currentData), &state.Data)
				}
				writeJSON(w, http.StatusConflict, state)
				return
			}
			writeJSON(w, http.StatusOK, dailyState{Date: input.Date, Version: next, Data: input.Data})
		default:
			w.Header().Set("Allow", "GET, POST")
			dailyError(w, http.StatusMethodNotAllowed, "method not allowed")
		}
	})
}

func validLocalDate(date string) bool {
	parsed, err := time.Parse("2006-01-02", date)
	return err == nil && parsed.Format("2006-01-02") == date
}

func dailyError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}
