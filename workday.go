package main

import (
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
		from := time.Date(d.Year(), d.Month(), d.Day(), 9, 0, 0, 0, d.Location())
		to := from.Add(7 * time.Hour)
		blocked := false
		for _, a := range away {
			if !a.start.After(from) && !a.end.Before(to) {
				blocked = true
				break
			}
		}
		if !blocked {
			return date, nil
		}
	}
	return "", errors.New("no workday within search period")
}
func installWorkdays(mux *http.ServeMux, db *sql.DB) {
	mux.HandleFunc("GET /api/workday", func(w http.ResponseWriter, r *http.Request) {
		date := r.URL.Query().Get("date")
		day, err := time.ParseInLocation(time.DateOnly, date, time.Local)
		if err != nil {
			http.Error(w, "invalid date", 400)
			return
		}
		fail := func() { http.Error(w, "workday unavailable", 500) }
		holidays := map[string]bool{}
		var away []absence
		rows, err := db.QueryContext(r.Context(), `SELECT day,'','' FROM holidays UNION ALL SELECT '',start_time,end_time FROM calendar_events JOIN calendar_absences USING(date,id)`)
		if err != nil {
			fail()
			return
		}
		defer rows.Close()
		for rows.Next() {
			var h, a, b string
			if rows.Scan(&h, &a, &b) != nil {
				fail()
				return
			}
			if h != "" {
				holidays[h] = true
				continue
			}
			layout := time.RFC3339
			if len(a) == 10 {
				layout = time.DateOnly
			}
			from, e1 := time.ParseInLocation(layout, a, time.Local)
			to, e2 := time.ParseInLocation(layout, b, time.Local)
			if e1 == nil && e2 == nil {
				away = append(away, absence{from, to})
			}
		}
		if rows.Err() != nil {
			fail()
			return
		}
		target, err := workday(day, 1, holidays, away)
		if err != nil {
			fail()
			return
		}
		if r.URL.Query().Get("exact") == "1" {
			target = date
		}
		chosen, _ := time.ParseInLocation(time.DateOnly, target, time.Local)
		prev, err := workday(chosen.AddDate(0, 0, -1), -1, holidays, away)
		if err != nil {
			fail()
			return
		}
		next, err := workday(chosen.AddDate(0, 0, 1), 1, holidays, away)
		if err != nil {
			fail()
			return
		}
		writeJSON(w, 200, map[string]string{"date": target, "previous": prev, "next": next})
	})
}
