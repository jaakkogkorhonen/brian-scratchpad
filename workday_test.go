package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"
)

func TestPlanningDates(t *testing.T) {
	zone, err := time.LoadLocation("Europe/Helsinki")
	if err != nil {
		t.Fatal(err)
	}
	at := func(d string) time.Time {
		v, err := time.ParseInLocation("2006-01-02 15:04", d, zone)
		if err != nil {
			t.Fatal(err)
		}
		return v
	}
	days := map[string]bool{"2027-01-06": true}
	away := []absence{{at("2026-12-21 05:30"), at("2027-01-06 06:15")}, {at("2027-01-08 10:00"), at("2027-01-08 11:00")}}
	for _, tc := range []struct {
		day, want string
		step      int
	}{
		{"2026-12-25", "2027-01-07", 1}, {"2027-01-09", "2027-01-11", 1}, {"2027-01-10", "2027-01-11", 1}, {"2027-01-08", "2027-01-08", 1}, {"2027-01-06", "2026-12-18", -1}, {"2027-03-28", "2027-03-29", 1},
	} {
		got, err := workday(at(tc.day+" 00:00"), tc.step, days, away)
		if err != nil || got != tc.want {
			t.Errorf("%s: %s %v", tc.day, got, err)
		}
	}
}

func TestLiveWorkdaySkipsHolidaysThenJumpsLongAbsence(t *testing.T) {
	path := filepath.Join(t.TempDir(), "private", "calendar.db")
	db, err := openDB(path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := ensureCalendarSchema(db); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec("INSERT INTO holidays(day) VALUES(?)", "2026-12-25"); err != nil {
		t.Fatal(err)
	}
	oldFetch := calendarFetchGoogle
	t.Cleanup(func() { calendarFetchGoogle = oldFetch })
	var fetched []string
	calendarFetchGoogle = func(_ context.Context, date string) ([]GoogleEvent, error) {
		fetched = append(fetched, date)
		if date == "2026-12-28" {
			return []GoogleEvent{{ID: "long-ooo", EventType: "outOfOffice", Start: "2026-12-28", End: "2027-02-01", AllDay: true}}, nil
		}
		return []GoogleEvent{}, nil
	}
	t.Setenv("SCRATCHPAD_CALENDAR_TOKEN_HELPER", "/trusted/calendar-token")
	mux := http.NewServeMux()
	installWorkdays(mux, db)
	r := httptest.NewRequest(http.MethodGet, "/api/workday?date=2026-12-25", nil)
	r.Host = "127.0.0.1:8765"
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("status %d: %s", w.Code, w.Body)
	}
	var result map[string]string
	if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if result["date"] != "2027-02-01" {
		t.Fatalf("selected %q, want first day after long absence", result["date"])
	}
	if len(fetched) != 2 || fetched[0] != "2026-12-28" || fetched[1] != "2027-02-01" {
		t.Fatalf("unexpected fetches: %#v", fetched)
	}
	if result["verified"] != "yes" {
		t.Fatalf("successful fresh fetch not marked verified: %#v", result)
	}
}

func TestLiveWorkdayWarnsWhenFreshCalendarFetchFails(t *testing.T) {
	db, err := openDB(filepath.Join(t.TempDir(), "private", "calendar.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	oldFetch := calendarFetchGoogle
	t.Cleanup(func() { calendarFetchGoogle = oldFetch })
	calendarFetchGoogle = func(context.Context, string) ([]GoogleEvent, error) { return nil, errors.New("offline") }
	t.Setenv("SCRATCHPAD_CALENDAR_TOKEN_HELPER", "/trusted/calendar-token")
	mux := http.NewServeMux()
	installWorkdays(mux, db)
	r := httptest.NewRequest(http.MethodGet, "/api/workday?date=2027-01-04", nil)
	r.Host = "127.0.0.1:8765"
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("status %d: %s", w.Code, w.Body)
	}
	var result map[string]string
	if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if result["date"] != "2027-01-04" || result["warning"] == "" || result["verified"] != "" {
		t.Fatalf("error was hidden: %#v", result)
	}
}

func TestExactWorkdayDoesNotFetchCalendar(t *testing.T) {
	db, err := openDB(filepath.Join(t.TempDir(), "private", "calendar.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	oldFetch := calendarFetchGoogle
	t.Cleanup(func() { calendarFetchGoogle = oldFetch })
	calls := 0
	calendarFetchGoogle = func(context.Context, string) ([]GoogleEvent, error) { calls++; return nil, nil }
	t.Setenv("SCRATCHPAD_CALENDAR_TOKEN_HELPER", "/trusted/calendar-token")
	mux := http.NewServeMux()
	installWorkdays(mux, db)
	r := httptest.NewRequest(http.MethodGet, "/api/workday?date=2027-01-04&exact=1", nil)
	r.Host = "127.0.0.1:8765"
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	if w.Code != http.StatusOK || calls != 0 {
		t.Fatalf("status=%d fetches=%d", w.Code, calls)
	}
}

func TestExclusiveAllDayEndAndLocalCoverage(t *testing.T) {
	loc := time.FixedZone("local", 7200)
	day := time.Date(2027, 1, 7, 0, 0, 0, 0, loc)
	for _, end := range []time.Time{day.AddDate(0, 0, 1), day.Add(16 * time.Hour)} {
		away := []absence{{day, end}}
		got, err := workday(day, 1, nil, away)
		if err != nil || got != "2027-01-08" {
			t.Fatalf("expected Friday after absence, got %s (%v)", got, err)
		}
		blocked, jump := absenceBlocks(day, away)
		if !blocked || !jump.Equal(day.AddDate(0, 0, 1)) {
			t.Fatal("cache and live jump differ")
		}
	}
}
