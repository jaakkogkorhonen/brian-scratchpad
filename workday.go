package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"time"
)

func importHolidays() error {
	var days []string
	if json.NewDecoder(os.Stdin).Decode(&days) != nil || len(days) == 0 {
		return errors.New("expected holiday dates")
	}
	dir, err := dataDirectory()
	if err != nil {
		return err
	}
	db, err := openDB(filepath.Join(dir, "scratchpad.db"))
	if err != nil {
		return err
	}
	defer db.Close()
	if err = ensureCalendarSchema(db); err != nil {
		return err
	}
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, day := range days {
		if !validLocalDate(day) {
			return errors.New("invalid holiday")
		}
		if _, err = tx.Exec("INSERT OR IGNORE INTO holidays(day) VALUES(?)", day); err != nil {
			return err
		}
	}
	return tx.Commit()
}

type absence struct{ start, end time.Time }

func workday(start time.Time, step int, holidays map[string]bool, away []absence) (string, error) {
	for i := 0; i < 730; i++ {
		d := start.AddDate(0, 0, i*step)
		date := d.Format(time.DateOnly)
		if d.Weekday() == time.Saturday || d.Weekday() == time.Sunday || holidays[date] {
			continue
		}
		blocked, _ := absenceBlocks(d, away)
		if !blocked {
			return date, nil
		}
	}
	return "", errors.New("no workday within search period")
}
func installWorkdays(mux *http.ServeMux, db *sql.DB) {
	mux.HandleFunc("GET /api/workday", func(w http.ResponseWriter, r *http.Request) {
		date := r.URL.Query().Get("date")
		if !validLocalDate(date) {
			http.Error(w, "invalid date", 400)
			return
		}
		day, err := time.ParseInLocation(time.DateOnly, date, time.Local)
		if err != nil {
			http.Error(w, "invalid date", 400)
			return
		}
		if err := ensureCalendarSchema(db); err != nil {
			http.Error(w, "workday unavailable", 500)
			return
		}
		hol, err := loadHolidays(r.Context(), db)
		if err != nil {
			http.Error(w, "workday unavailable", 500)
			return
		}
		exact := r.URL.Query().Get("exact") == "1"
		target := date
		if !exact {
			away, loadErr := loadAbsences(r.Context(), db)
			if loadErr != nil {
				http.Error(w, "workday unavailable", 500)
				return
			}
			target, err = workday(day, 1, hol, away)
			if err != nil {
				http.Error(w, "workday unavailable", 500)
				return
			}
		}
		away, err := loadAbsences(r.Context(), db)
		if err != nil {
			http.Error(w, "workday unavailable", 500)
			return
		}
		chosen, _ := time.ParseInLocation(time.DateOnly, target, time.Local)
		prev, err := workday(chosen.AddDate(0, 0, -1), -1, hol, away)
		if err != nil {
			http.Error(w, "workday unavailable", 500)
			return
		}
		next, err := workday(chosen.AddDate(0, 0, 1), 1, hol, away)
		if err != nil {
			http.Error(w, "workday unavailable", 500)
			return
		}
		response := map[string]string{"date": target, "previous": prev, "next": next}
		writeJSON(w, 200, response)
	})
}

func loadHolidays(ctx context.Context, db *sql.DB) (map[string]bool, error) {
	hol := map[string]bool{}
	rows, err := db.QueryContext(ctx, "SELECT day FROM holidays")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var day string
		if err := rows.Scan(&day); err != nil {
			return nil, err
		}
		hol[day] = true
	}
	return hol, rows.Err()
}

func loadAbsences(ctx context.Context, db *sql.DB) ([]absence, error) {
	rows, err := db.QueryContext(ctx, `SELECT e.start_time,e.end_time FROM calendar_events e
JOIN calendar_absences a USING(date,id)`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	away := []absence{}
	for rows.Next() {
		var a, b string
		if err := rows.Scan(&a, &b); err != nil {
			return nil, err
		}
		from, e1 := parseCalendarTime(a)
		to, e2 := parseCalendarTime(b)
		if e1 == nil && e2 == nil {
			away = append(away, absence{from, to})
		}
	}
	return away, rows.Err()
}

func parseCalendarTime(value string) (time.Time, error) {
	if len(value) == 10 {
		return time.ParseInLocation(time.DateOnly, value, time.Local)
	}
	return time.Parse(time.RFC3339, value)
}

func absenceBlocks(day time.Time, away []absence) (bool, time.Time) {
	from := time.Date(day.Year(), day.Month(), day.Day(), 9, 0, 0, 0, day.Location())
	to := time.Date(day.Year(), day.Month(), day.Day(), 16, 0, 0, 0, day.Location())
	jump := time.Time{}
	for _, a := range away {
		if a.start.After(from) || a.end.Before(to) {
			continue
		}
		end := a.end.In(day.Location())
		candidate := time.Date(end.Year(), end.Month(), end.Day(), 0, 0, 0, 0, day.Location())
		if end.Hour() >= 16 {
			candidate = candidate.AddDate(0, 0, 1)
		}
		if candidate.After(jump) {
			jump = candidate
		}
	}
	return !jump.IsZero(), jump
}
