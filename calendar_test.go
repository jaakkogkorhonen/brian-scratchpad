package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
)

func calendarTestServer(t *testing.T) (*Server, http.Handler) {
	t.Helper()
	db, err := openDB(filepath.Join(t.TempDir(), "private", "scratchpad.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	s := &Server{db: db, token: "calendar-token", addrHost: "127.0.0.1:8765"}
	mux := http.NewServeMux()
	installCalendar(mux, db, s.token)
	return s, s.guard(mux)
}

func calendarRequest(h http.Handler, method, path, token string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, "http://127.0.0.1:8765"+path, nil)
	r.Host = "127.0.0.1:8765"
	if token != "" {
		r.Header.Set("X-Scratchpad", token)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func TestCalendarCacheAndExactOpenTopicMatch(t *testing.T) {
	s, h := calendarTestServer(t)
	const date = "2026-12-25"
	if err := replaceCalendar(s.db, date, []GoogleEvent{{ID: "evt-1", Title: "Planning", Start: "2026-12-25T09:00:00Z", End: "2026-12-25T10:00:00Z", Organizer: "organizer@example.com", Attendees: []GooglePerson{{Email: "  ALICE@example.com ", Name: "Alice"}, {Email: "alicex@example.com", Name: "Not Alice"}}}}); err != nil {
		t.Fatal(err)
	}
	for _, item := range []Item{
		{ID: "a", Title: "Avoin aihe", Kind: "topic", Status: "open", Target: "alice@example.com", Body: "Puheeksi", Due: "2026-12-26", Updated: "1"},
		{ID: "b", Title: "Oma lupaus", Kind: "mine", Status: "open", Target: " ALICE@EXAMPLE.COM ", Body: "Lähetä yhteenveto", Due: "2026-12-26", Updated: "2"},
		{ID: "c", Title: "Valmis", Kind: "theirs", Status: "done", Target: "alice@example.com", Body: "Ei mukaan", Updated: "3"},
		{ID: "d", Title: "Saman alun alias", Kind: "topic", Status: "open", Target: "alicex@example.com", Body: "Vain tarkka osoite", Updated: "4"},
		{ID: "e", Title: "Muu tehtävä", Kind: "task", Status: "open", Target: "alice@example.com", Body: "Ei aihetyyppi", Updated: "5"},
	} {
		if _, err := s.db.Exec(`INSERT INTO items(id,title,body,next,done_when,source,kind,shared,target,previous,status,updated,version,due) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, item.ID, item.Title, item.Body, item.Next, item.DoneWhen, item.Source, item.Kind, item.Shared, item.Target, item.Previous, item.Status, item.Updated, 1, item.Due); err != nil {
			t.Fatal(err)
		}
	}
	w := calendarRequest(h, http.MethodGet, "/api/calendar?date="+date, "")
	if w.Code != http.StatusOK {
		t.Fatalf("GET status %d: %s", w.Code, w.Body)
	}
	var response calendarResponse
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if len(response.Events) != 1 || len(response.Events[0].Attendees) != 2 {
		t.Fatalf("unexpected events: %#v", response)
	}
	alice := response.Events[0].Attendees[0]
	if len(alice.Topics) != 2 || alice.Topics[0].Kind != "topic" || alice.Topics[1].Kind != "mine" {
		t.Fatalf("wrong exact-email topics: %#v", alice.Topics)
	}
	if len(response.Events[0].Attendees[1].Topics) != 1 || response.Events[0].Attendees[1].Topics[0].Body != "Vain tarkka osoite" {
		t.Fatalf("wrong second attendee topics: %#v", response.Events[0].Attendees[1].Topics)
	}
}

func TestCalendarRefreshSuccessStaleErrorAndDeniedPurge(t *testing.T) {
	s, h := calendarTestServer(t)
	const date = "2026-12-25"
	previousHolidays := calendarFetchHolidays
	t.Cleanup(func() { calendarFetchHolidays = previousHolidays })
	calendarFetchHolidays = func(context.Context, string) (GoogleHolidayResult, error) {
		return GoogleHolidayResult{}, errors.New("holiday calendar unavailable")
	}
	original := calendarFetchGoogle
	t.Cleanup(func() { calendarFetchGoogle = original })
	calendarFetchGoogle = func(_ context.Context, got string) ([]GoogleEvent, error) {
		if got != date {
			t.Fatalf("fetch date %q", got)
		}
		return []GoogleEvent{{ID: "new", Title: "Updated", Start: date, End: date, AllDay: true}}, nil
	}
	if got := calendarRequest(h, http.MethodPost, "/api/calendar/refresh?date="+date, "bad"); got.Code != http.StatusUnauthorized {
		t.Fatalf("missing token status %d", got.Code)
	}
	w := calendarRequest(h, http.MethodPost, "/api/calendar/refresh?date="+date, s.token)
	if w.Code != http.StatusOK {
		t.Fatalf("refresh status %d: %s", w.Code, w.Body)
	}
	var response calendarResponse
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if response.VerifiedAt == "" || len(response.Events) != 1 || response.Events[0].ID != "new" || !response.Events[0].AllDay {
		t.Fatalf("bad refreshed state: %#v", response)
	}

	calendarFetchGoogle = func(context.Context, string) ([]GoogleEvent, error) {
		return nil, errors.New("temporary calendar failure")
	}
	w = calendarRequest(h, http.MethodPost, "/api/calendar/refresh?date="+date, s.token)
	if w.Code != http.StatusBadGateway {
		t.Fatalf("stale failure status %d", w.Code)
	}
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if response.Error == "" || len(response.Events) != 1 || response.Events[0].ID != "new" {
		t.Fatalf("stale cache hidden on error: %#v", response)
	}

	calendarFetchGoogle = func(context.Context, string) ([]GoogleEvent, error) { return nil, ErrCalendarDenied }
	w = calendarRequest(h, http.MethodPost, "/api/calendar/refresh?date="+date, s.token)
	if w.Code != http.StatusForbidden {
		t.Fatalf("denied refresh status %d", w.Code)
	}
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if response.Error == "" || response.VerifiedAt != "" || len(response.Events) != 0 {
		t.Fatalf("denied cache not purged: %#v", response)
	}
}
