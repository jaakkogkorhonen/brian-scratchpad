package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"path/filepath"
	"testing"
)

func TestHolidayCacheRollbackAndReopen(t *testing.T) {
	ctx := context.Background()
	path := filepath.Join(t.TempDir(), "private", "scratchpad.db")
	db, err := openDB(path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = ensureCalendarSchema(db); err != nil {
		t.Fatal(err)
	}
	snapshot := GoogleHolidayResult{Days: []string{"2027-01-06", "2027-03-26"}, CalendarID: defaultHolidayCalendar, From: "2026-01-01", To: "2029-01-01", VerifiedAt: "2026-12-26T09:00:00Z"}
	if err = replaceHolidays(ctx, db, snapshot); err != nil {
		t.Fatal(err)
	}
	bad := snapshot
	bad.Days = []string{"2027-01-01", "2027-01-01"}
	if replaceHolidays(ctx, db, bad) == nil {
		t.Fatal("duplicate holiday accepted")
	}
	if err = db.Close(); err != nil {
		t.Fatal(err)
	}
	db, err = openDB(path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	got, err := holidayState(ctx, db, "2027-03-01")
	if err != nil || got == nil || len(got.Days) != 2 || got.Days[0] != "2027-01-06" || got.VerifiedAt != snapshot.VerifiedAt {
		t.Fatalf("after rollback and reopen: %+v %v", got, err)
	}
	snapshot.Days = []string{"2027-01-06"}
	if err = replaceHolidays(ctx, db, snapshot); err != nil {
		t.Fatal(err)
	}
	days, err := loadHolidays(ctx, db)
	if err != nil || days["2027-03-26"] || !days["2027-01-06"] {
		t.Fatalf("obsolete day retained: %v %v", days, err)
	}
}

func TestPrimaryRefreshIndependentOfHolidayFailure(t *testing.T) {
	s, h := calendarTestServer(t)
	orig, hol := calendarFetchGoogle, calendarFetchHolidays
	t.Cleanup(func() { calendarFetchGoogle, calendarFetchHolidays = orig, hol })
	calendarFetchGoogle = func(context.Context, string) ([]GoogleEvent, error) { return nil, nil }
	calls := 0
	calendarFetchHolidays = func(context.Context, string) (GoogleHolidayResult, error) {
		calls++
		if calls > 1 {
			return GoogleHolidayResult{}, errors.New("unavailable")
		}
		return GoogleHolidayResult{Days: []string{"2027-01-06"}, CalendarID: defaultHolidayCalendar, From: "2026-01-01", To: "2029-01-01", VerifiedAt: "2026-12-26T09:00:00Z"}, nil
	}
	for i, path := range []string{"refresh?date=2027-01-06", "refresh?date=2027-01-07&followUp=1", "refresh?date=2027-01-07"} {
		w := calendarRequest(h, http.MethodPost, "/api/calendar/"+path, s.token)
		var data calendarResponse
		if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &data) != nil || data.Holidays == nil || len(data.Holidays.Days) != 1 || data.VerifiedAt == "" || (data.HolidayWarning != "") != (i == 2) {
			t.Fatalf("refresh %d: %s", i, w.Body)
		}
	}
	if calls != 2 {
		t.Fatal(calls)
	}
}
