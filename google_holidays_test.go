package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"reflect"
	"strings"
	"testing"
)

func TestFetchGoogleHolidaysPaginatesAndFilters(t *testing.T) {
	t.Setenv("SCRATCHPAD_HOLIDAY_CALENDAR", "")
	pageCalls := 0
	oldAPI, oldClient := googleCalendarAPI, googleHolidayHTTPClient
	googleCalendarAPI = "https://unit.test/calendar/v3"
	googleHolidayHTTPClient = &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		pageCalls++
		if r.Header.Get("Authorization") != "Bearer test-token" {
			t.Errorf("missing auth header")
		}
		if got := r.URL.Query().Get("timeMin"); got != "2026-01-01T00:00:00Z" {
			t.Errorf("timeMin = %q", got)
		}
		if got := r.URL.Query().Get("timeMax"); got != "2029-01-01T00:00:00Z" {
			t.Errorf("timeMax = %q", got)
		}
		if got, _ := url.PathUnescape(r.URL.Path[len("/calendar/v3/calendars/"):strings.Index(r.URL.Path, "/events")]); got != defaultHolidayCalendar {
			t.Errorf("calendar ID = %q", got)
		}
		var payload any
		if pageCalls == 1 {
			payload = map[string]any{"items": []any{
				map[string]any{"description": " Public holiday ", "start": map[string]any{"date": "2027-01-01"}, "end": map[string]any{"date": "2027-01-02"}},
				map[string]any{"description": "Observance", "start": map[string]any{"date": "2027-01-03"}, "end": map[string]any{"date": "2027-01-04"}},
				map[string]any{"description": "Public holiday", "start": map[string]any{"dateTime": "2027-01-04T09:00:00Z"}, "end": map[string]any{"dateTime": "2027-01-04T10:00:00Z"}},
			}, "nextPageToken": "next"}
		} else {
			if r.URL.Query().Get("pageToken") != "next" {
				t.Errorf("second page missing token")
			}
			payload = map[string]any{"items": []any{
				map[string]any{"description": "Public holiday", "start": map[string]any{"date": "2027-04-02"}, "end": map[string]any{"date": "2027-04-05"}},
				map[string]any{"description": "Public holiday", "status": "cancelled", "start": map[string]any{"date": "2027-05-01"}, "end": map[string]any{"date": "2027-05-02"}},
			}}
		}
		body, _ := json.Marshal(payload)
		return &http.Response{StatusCode: http.StatusOK, Header: make(http.Header), Body: io.NopCloser(strings.NewReader(string(body))), Request: r}, nil
	})}
	t.Cleanup(func() { googleCalendarAPI, googleHolidayHTTPClient = oldAPI, oldClient })
	got, err := fetchGoogleHolidays(googleTestTokenContext(), "2027-06-01")
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"2027-01-01", "2027-04-02", "2027-04-03", "2027-04-04"}
	if !reflect.DeepEqual(got.Days, want) {
		t.Fatalf("days = %#v, want %#v", got.Days, want)
	}
	if got.From != "2026-01-01" || got.To != "2029-01-01" || got.CalendarID != defaultHolidayCalendar || got.VerifiedAt == "" {
		t.Fatalf("bad result metadata: %#v", got)
	}
	if pageCalls != 2 {
		t.Fatalf("page calls = %d", pageCalls)
	}
}

func TestFetchGoogleHolidaysCustomCalendarAndFailSafe(t *testing.T) {
	t.Setenv("SCRATCHPAD_HOLIDAY_CALENDAR", "custom@example.test")
	oldAPI, oldClient := googleCalendarAPI, googleHolidayHTTPClient
	googleCalendarAPI = "https://unit.test/calendar/v3"
	googleHolidayHTTPClient = &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		if r.URL.Path != "/calendar/v3/calendars/custom@example.test/events" {
			t.Errorf("unexpected path %q", r.URL.Path)
		}
		return &http.Response{StatusCode: http.StatusOK, Header: make(http.Header), Body: io.NopCloser(strings.NewReader(`{"items":[]}`)), Request: r}, nil
	})}
	t.Cleanup(func() { googleCalendarAPI, googleHolidayHTTPClient = oldAPI, oldClient })
	if _, err := fetchGoogleHolidays(googleTestTokenContext(), "2028-01-02"); err == nil {
		t.Fatal("expected empty holiday calendar to fail")
	}
	if _, err := fetchGoogleHolidays(googleTestTokenContext(), "2027-02-30"); err == nil {
		t.Fatal("expected invalid date to fail")
	}
}

func googleTestTokenContext() context.Context {
	return context.WithValue(context.Background(), googleAccessKey{}, "test-token")
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
