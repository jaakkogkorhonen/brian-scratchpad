package main

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

var calendarFetchHolidays = fetchGoogleHolidays

type holidayView struct {
	Days       []string `json:"days"`
	VerifiedAt string   `json:"verifiedAt"`
}

// Only replace a complete, verified interval. Keep the previous snapshot on failure.
func replaceHolidays(ctx context.Context, db *sql.DB, result GoogleHolidayResult) error {
	if _, err := time.Parse(time.RFC3339Nano, result.VerifiedAt); err != nil || len(result.Days) == 0 || result.CalendarID == "" || !validLocalDate(result.From) || !validLocalDate(result.To) || result.From >= result.To {
		return errors.New("invalid holiday snapshot")
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(ctx, "DELETE FROM holidays WHERE day>=? AND day<?", result.From, result.To); err != nil {
		return err
	}
	for _, day := range result.Days {
		if !validLocalDate(day) || day < result.From || day >= result.To {
			return errors.New("holiday outside snapshot")
		}
		if _, err = tx.ExecContext(ctx, "INSERT INTO holidays(day) VALUES(?)", day); err != nil {
			return err
		}
	}
	if _, err = tx.ExecContext(ctx, "DELETE FROM holiday_sources WHERE start_day<? AND end_day>?", result.To, result.From); err != nil {
		return err
	}
	// Keep source metadata for each calendar year when subsequent refreshes overlap.
	for start := result.From; start < result.To; {
		d, _ := time.Parse(time.DateOnly, start)
		end := d.AddDate(1, 0, 0).Format(time.DateOnly)
		if end > result.To {
			end = result.To
		}
		if _, err = tx.ExecContext(ctx, "INSERT INTO holiday_sources(start_day,end_day,calendar_id,verified_at) VALUES(?,?,?,?)", start, end, result.CalendarID, result.VerifiedAt); err != nil {
			return err
		}
		start = end
	}
	return tx.Commit()
}

func holidayState(ctx context.Context, db *sql.DB, date string) (*holidayView, error) {
	view := holidayView{Days: []string{}}
	err := db.QueryRowContext(ctx, "SELECT verified_at FROM holiday_sources WHERE start_day<=? AND end_day>?", date, date).Scan(&view.VerifiedAt)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	rows, err := db.QueryContext(ctx, "SELECT day FROM holidays WHERE day BETWEEN ? AND ? ORDER BY day", date[:4]+"-01-01", date[:4]+"-12-31")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var day string
		if err := rows.Scan(&day); err != nil {
			return nil, err
		}
		view.Days = append(view.Days, day)
	}
	return &view, rows.Err()
}
