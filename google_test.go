package main

import (
	"encoding/json"
	"testing"
)

func TestEventFilters(t *testing.T) {
	var raw rawEvent
	if err := json.Unmarshal([]byte(`{"id":"test","start":{"date":"2026-12-25"},"end":{"date":"2026-12-26"},"attendees":[{"self":true,"email":"me@example.org"},{"email":"room@example.org","resource":true},{"email":"no@example.org","responseStatus":"declined"},{"email":"YES@example.org"},{"email":"yes@example.org"}]}`), &raw); err != nil {
		t.Fatal(err)
	}
	e, ok := raw.event()
	if !ok || !e.AllDay || len(e.Attendees) != 1 || e.Attendees[0].Email != "yes@example.org" {
		t.Fatal("attendee filter or date failed")
	}
	raw.Attendees[0].ResponseStatus = "declined"
	if _, ok = raw.event(); ok {
		t.Fatal("declined event")
	}
	raw.Attendees = nil
	raw.Status = "cancelled"
	if _, ok = raw.event(); ok {
		t.Fatal("cancelled event")
	}
}
