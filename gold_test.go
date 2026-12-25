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

func TestMeetingBothRolesUpgrade(t *testing.T) {
	s, _ := calendarTestServer(t)
	db := s.db
	const date = "2027-01-07"
	if err := replaceCalendar(db, date, []GoogleEvent{{ID: "event", Attendees: []GooglePerson{{Email: "A@example.com"}}}}); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`DROP VIEW gold_sales_meeting; CREATE VIEW gold_sales_meeting AS SELECT brian_id FROM brian_rows;
 DROP VIEW calendar_brian_matches; CREATE VIEW calendar_brian_matches AS SELECT 1 AS obsolete`); err != nil {
		t.Fatal(err)
	}
	if err := initBrianCache(db); err != nil {
		t.Fatal(err)
	}
	if err := ensureCalendarSchema(db); err != nil {
		t.Fatal(err)
	}
	if err := cacheBrian(db, []byte(`{"person":[{"brian_id":"same","email":"a@example.com","first_name":"Ada"}],"contact":[{"brian_id":"same","email":"A@example.com","first_name":"Alex"}],"sales_meeting":[{"brian_id":"m","name":"Review","participant_ids":["same"],"contact_ids":["same"]}]}`)); err != nil {
		t.Fatal(err)
	}
	var count int
	if err := db.QueryRow("SELECT count(DISTINCT entity) FROM calendar_brian_matches WHERE event_id='event'").Scan(&count); err != nil || count != 2 {
		t.Fatalf("roles %d: %v", count, err)
	}
	var contacts string
	if err := db.QueryRow("SELECT contact_ids FROM gold_sales_meeting WHERE brian_id='m'").Scan(&contacts); err != nil || contacts != `["same"]` {
		t.Fatalf("contacts %s: %v", contacts, err)
	}
	data, err := calendarState(context.Background(), db, date)
	if err != nil {
		t.Fatal(err)
	}
	got := strings.Join(data.Events[0].Attendees[0].Context, "\n")
	for _, label := range []string{"Henkilö: Ada", "Yhteyshenkilö: Alex", "Henkilöön ja yhteyshenkilöön liitetty tapaaminen: Review"} {
		if !strings.Contains(got, label) {
			t.Errorf("missing %s in %s", label, got)
		}
	}
}
