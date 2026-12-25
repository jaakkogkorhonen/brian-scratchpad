package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestGoldCache(t *testing.T) {
	s, _ := calendarTestServer(t)
	post := func(raw string, code int) {
		r := httptest.NewRequest(http.MethodPost, "/api/brian/cache", strings.NewReader(raw))
		r.Header.Set("X-Scratchpad", s.token)
		w := httptest.NewRecorder()
		s.cacheGold(w, r)
		if w.Code != code {
			t.Fatalf("status %d: %s", w.Code, w.Body.String())
		}
	}
	for entity := range goldFields {
		rows, err := s.db.Query("SELECT * FROM gold_" + entity + " LIMIT 0")
		if err != nil {
			t.Fatal(err)
		}
		rows.Close()
	}
	post(`{"entity_type":"person","entity_id":"a","fields":{"email":"A@example.com","first_name":"Ada"},"relationships":[]}`, 200)
	post(`{"person":[{"email":" a@example.com ","last_name":"Test"}],"project":[{"brian_id":"b","name":"Build","owner_id":"a","number":" 42 "}]}`, 200)
	post(`{"project":[{"number":"42","name":"Release"}]}`, 200)
	post(`{"project":[{"number":"42","name":"Rollback"},{"name":"Guess"}]}`, 400)
	const day = "2026-12-25"
	if err := replaceCalendar(s.db, day, []GoogleEvent{{ID: "event", Attendees: []GooglePerson{{Email: "A@example.com"}}}}); err != nil {
		t.Fatal(err)
	}
	data, err := calendarState(context.Background(), s.db, day)
	if err != nil {
		t.Fatal(err)
	}
	got := strings.Join(data.Events[0].Attendees[0].Context, " ")
	if !strings.Contains(got, "Ada Test") || !strings.Contains(got, "Release") {
		t.Fatal(got)
	}
	post(`{"person":[{"brian_id":"a","deleted":true}]}`, 200)
	post(`{"person":[{"email":"a@example.com","first_name":"Removed"}]}`, 400)
	post(`{"organization":[{"brian_id":"o","business_id":"FI 123-456","domain":"www.example.org"}]}`, 200)
	post(`{"organization":[{"business_id":"SE123456","domain":"example.org"}]}`, 400)
	post(`{"organization":[{"domain":"EXAMPLE.ORG","name":"Example"}]}`, 200)
	post(`{"organization":[{"brian_id":"p","domain":"example.org"}]}`, 200)
	post(`{"organization":[{"domain":"example.org","name":"Ambiguous"}]}`, 400)
}
