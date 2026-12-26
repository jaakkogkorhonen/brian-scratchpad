package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

var calendarFetchGoogle = fetchGoogle

type calendarTopic struct {
	Kind string `json:"kind"`
	Body string `json:"body"`
	Due  string `json:"due"`
}
type calendarPerson struct {
	Context []string        `json:"context,omitempty"`
	Email   string          `json:"email"`
	Name    string          `json:"name"`
	Topics  []calendarTopic `json:"topics"`
}
type calendarEvent struct {
	ID        string           `json:"id"`
	Title     string           `json:"title"`
	Start     string           `json:"start"`
	End       string           `json:"end"`
	AllDay    bool             `json:"allDay"`
	Attendees []calendarPerson `json:"attendees"`
}
type calendarResponse struct {
	Holidays       *holidayView    `json:"holidays,omitempty"`
	HolidayWarning string          `json:"holidayWarning,omitempty"`
	Live           bool            `json:"live"`
	Date           string          `json:"date"`
	VerifiedAt     string          `json:"verifiedAt"`
	Events         []calendarEvent `json:"events"`
	Error          string          `json:"error,omitempty"`
}

func installCalendar(mux *http.ServeMux, db *sql.DB, token string) {
	if err := ensureCalendarSchema(db); err != nil {
		panic(err)
	}
	mux.HandleFunc("/api/calendar", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			w.Header().Set("Allow", http.MethodGet)
			calendarWriteError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		date := r.URL.Query().Get("date")
		if !validLocalDate(date) {
			calendarWriteError(w, http.StatusBadRequest, "invalid date")
			return
		}
		result, err := calendarState(r.Context(), db, date)
		if err != nil {
			calendarWriteError(w, http.StatusInternalServerError, "calendar cache unavailable")
			return
		}
		writeJSON(w, http.StatusOK, result)
	})
	mux.HandleFunc("POST /api/calendar/refresh", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Scratchpad") != token {
			calendarWriteError(w, http.StatusUnauthorized, "unauthorized")
			return
		}
		date := r.URL.Query().Get("date")
		if !validLocalDate(date) {
			calendarWriteError(w, http.StatusBadRequest, "invalid date")
			return
		}
		fetched, err := calendarFetchGoogle(r.Context(), date)
		if err != nil {
			status := http.StatusBadGateway
			if errors.Is(err, ErrCalendarDenied) {
				status = http.StatusForbidden
				if purgeErr := purgeCalendarDate(r.Context(), db, date); purgeErr != nil {
					calendarWriteError(w, http.StatusInternalServerError, "calendar cache unavailable")
					return
				}
			}
			result, cacheErr := calendarState(r.Context(), db, date)
			if cacheErr != nil {
				calendarWriteError(w, http.StatusInternalServerError, "calendar cache unavailable")
				return
			}
			result.Error = err.Error()
			writeJSON(w, status, result)
			return
		}
		verifiedAt := time.Now().UTC().Format(time.RFC3339Nano)
		if err := replaceCalendarAt(r.Context(), db, date, fetched, verifiedAt); err != nil {
			calendarWriteError(w, http.StatusInternalServerError, "calendar cache unavailable")
			return
		}
		var holidayErr error
		if r.URL.Query().Get("followUp") != "1" {
			var holidays GoogleHolidayResult
			holidays, holidayErr = calendarFetchHolidays(r.Context(), date)
			if holidayErr == nil {
				holidayErr = replaceHolidays(r.Context(), db, holidays)
			}
		}
		result, err := calendarState(r.Context(), db, date)
		if err != nil {
			calendarWriteError(w, http.StatusInternalServerError, "calendar cache unavailable")
			return
		}
		if holidayErr != nil {
			result.HolidayWarning = "Pyhäpäivien päivitys ei onnistunut. Aiemmat tiedot säilyvät."
		}
		writeJSON(w, http.StatusOK, result)
	})
}

func replaceCalendar(db *sql.DB, date string, events []GoogleEvent) error {
	return replaceCalendarAt(context.Background(), db, date, events, time.Now().UTC().Format(time.RFC3339Nano))
}

func replaceCalendarAt(ctx context.Context, db *sql.DB, date string, events []GoogleEvent, verifiedAt string) error {
	if !validLocalDate(date) {
		return fmt.Errorf("invalid date %q", date)
	}
	if err := ensureCalendarSchema(db); err != nil {
		return err
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, "DELETE FROM calendar_events WHERE date=?", date); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, "DELETE FROM local_calendar_context WHERE day=?", date); err != nil {
		return err
	}
	for _, event := range events {
		domains := map[string]bool{}
		for _, a := range event.Attendees {
			if _, domain, ok := strings.Cut(strings.ToLower(a.Email), "@"); ok && !strings.HasSuffix(domain, "calendar.google.com") {
				domains[domain] = true
			}
		}
		var names []string
		for d := range domains {
			names = append(names, d)
		}
		sort.Strings(names)
		if _, err := tx.ExecContext(ctx, "INSERT OR REPLACE INTO local_calendar_context VALUES(?,?,?,?,?)", event.ID, date, event.Title, strings.Join(names, ","), event.SalesTrack); err != nil {
			return err
		}

		if event.ID == "" {
			return fmt.Errorf("calendar event has empty id")
		}
		attendees, err := json.Marshal(event.Attendees)
		if err != nil {
			return err
		}
		allDay := 0
		if event.AllDay {
			allDay = 1
		}
		if _, err := tx.ExecContext(ctx, `INSERT INTO calendar_events(date,id,title,start_time,end_time,organizer,all_day,attendees)
VALUES(?,?,?,?,?,?,?,?)`, date, event.ID, event.Title, event.Start, event.End, event.Organizer, allDay, string(attendees)); err != nil {
			return err
		}
		if event.EventType == "outOfOffice" {
			if _, err := tx.ExecContext(ctx, "INSERT INTO calendar_absences(date,id) VALUES(?,?)", date, event.ID); err != nil {
				return err
			}
		}
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO calendar_days(date,verified_at) VALUES(?,?)
ON CONFLICT(date) DO UPDATE SET verified_at=excluded.verified_at`, date, verifiedAt); err != nil {
		return err
	}
	return tx.Commit()
}

func ensureCalendarSchema(db *sql.DB) error {
	_, err := db.Exec(`CREATE TABLE IF NOT EXISTS calendar_days(date TEXT PRIMARY KEY,verified_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS local_calendar_context(event_id text primary key,day text,title text,domains text,sales_track integer);
CREATE TABLE IF NOT EXISTS calendar_events(date TEXT NOT NULL,id TEXT NOT NULL,title TEXT NOT NULL,start_time TEXT NOT NULL,end_time TEXT NOT NULL,organizer TEXT NOT NULL,all_day INTEGER NOT NULL,attendees TEXT NOT NULL,PRIMARY KEY(date,id));
CREATE TABLE IF NOT EXISTS holidays(day TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS holiday_sources(start_day TEXT PRIMARY KEY,end_day TEXT NOT NULL,calendar_id TEXT NOT NULL,verified_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS calendar_absences(date TEXT NOT NULL,id TEXT NOT NULL,PRIMARY KEY(date,id),FOREIGN KEY(date,id) REFERENCES calendar_events(date,id) ON DELETE CASCADE);
CREATE VIEW IF NOT EXISTS calendar_attendees AS
 SELECT e.date,e.id AS event_id,lower(trim(json_extract(a.value,'$.email'))) AS email,
 json_extract(a.value,'$.name') AS display_name
 FROM calendar_events e,json_each(e.attendees) a WHERE trim(json_extract(a.value,'$.email'))<>'';
CREATE VIEW IF NOT EXISTS calendar_brian_matches AS
 SELECT a.date,a.event_id,a.email,k.entity,min(k.brian_id) AS brian_id
 FROM calendar_attendees a JOIN brian_keys k ON k.field='email' AND k.value=a.email
 WHERE k.entity IN ('person','contact') GROUP BY a.date,a.event_id,a.email,k.entity
 HAVING count(DISTINCT k.brian_id)=1;
CREATE INDEX IF NOT EXISTS idx_person_email ON items(lower(trim(target))) WHERE status='open' AND kind IN ('topic','mine','theirs','waiting');
CREATE INDEX IF NOT EXISTS idx_calendar_events_date_start ON calendar_events(date,start_time);`)
	return err
}

func calendarState(ctx context.Context, db *sql.DB, date string) (calendarResponse, error) {
	if err := ensureCalendarSchema(db); err != nil {
		return calendarResponse{}, err
	}
	result := calendarResponse{Live: filepath.IsAbs(os.Getenv("SCRATCHPAD_CALENDAR_TOKEN_HELPER")), Date: date, Events: []calendarEvent{}}
	var err error
	result.Holidays, err = holidayState(ctx, db, date)
	if err != nil {
		return calendarResponse{}, err
	}
	err = db.QueryRowContext(ctx, "SELECT verified_at FROM calendar_days WHERE date=?", date).Scan(&result.VerifiedAt)
	if err != nil && err != sql.ErrNoRows {
		return calendarResponse{}, err
	}
	rows, err := db.QueryContext(ctx, `SELECT id,title,start_time,end_time,all_day,attendees
FROM calendar_events WHERE date=? ORDER BY start_time,id`, date)
	if err != nil {
		return calendarResponse{}, err
	}
	for rows.Next() {
		var event calendarEvent
		var allDay int
		var attendeesJSON string
		if err := rows.Scan(&event.ID, &event.Title, &event.Start, &event.End, &allDay, &attendeesJSON); err != nil {
			rows.Close()
			return calendarResponse{}, err
		}
		event.AllDay = allDay != 0
		var attendees []GooglePerson
		if err := json.Unmarshal([]byte(attendeesJSON), &attendees); err != nil {
			rows.Close()
			return calendarResponse{}, err
		}
		event.Attendees = make([]calendarPerson, 0, len(attendees))
		for _, attendee := range attendees {
			event.Attendees = append(event.Attendees, calendarPerson{Email: attendee.Email, Name: attendee.Name, Topics: []calendarTopic{}})
		}
		result.Events = append(result.Events, event)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return calendarResponse{}, err
	}
	if err := rows.Close(); err != nil {
		return calendarResponse{}, err
	}
	var emails []string
	for _, event := range result.Events {
		for _, p := range event.Attendees {
			emails = append(emails, normalizeCalendarEmail(p.Email))
		}
	}
	contexts, err := brianContexts(db, emails)
	if err != nil {
		return calendarResponse{}, err
	}
	for eventIndex := range result.Events {
		for personIndex := range result.Events[eventIndex].Attendees {
			person := &result.Events[eventIndex].Attendees[personIndex]
			email := normalizeCalendarEmail(person.Email)
			if email == "" {
				continue
			}
			person.Context = contexts[email]
			topics, err := db.QueryContext(ctx, `SELECT kind,body,due FROM items
WHERE status='open' AND kind IN ('topic','mine','theirs','waiting') AND lower(trim(target))=?
ORDER BY updated,id`, email)
			if err != nil {
				return calendarResponse{}, err
			}
			for topics.Next() {
				var topic calendarTopic
				if err := topics.Scan(&topic.Kind, &topic.Body, &topic.Due); err != nil {
					topics.Close()
					return calendarResponse{}, err
				}
				person.Topics = append(person.Topics, topic)
			}
			if err := topics.Err(); err != nil {
				topics.Close()
				return calendarResponse{}, err
			}
			if err := topics.Close(); err != nil {
				return calendarResponse{}, err
			}
		}
	}
	return result, nil
}

func purgeCalendarDate(ctx context.Context, db *sql.DB, date string) error {
	if err := ensureCalendarSchema(db); err != nil {
		return err
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, "DELETE FROM calendar_events WHERE date=?", date); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, "DELETE FROM local_calendar_context WHERE day=?", date); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, "DELETE FROM calendar_days WHERE date=?", date); err != nil {
		return err
	}
	return tx.Commit()
}

func normalizeCalendarEmail(email string) string { return strings.ToLower(strings.TrimSpace(email)) }

func calendarWriteError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}
