package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http/httptest"
	"testing"
)

func TestWaitingAnswerAndCalendar(t *testing.T) {
	s, h := testServer(t)
	if err := ensureCalendarSchema(s.db); err != nil {
		t.Fatal(err)
	}
	const day = "2026-12-26"
	if err := replaceCalendar(s.db, day, []GoogleEvent{{ID: "one", Title: "Review", Start: day + "T09:00:00Z", End: day + "T10:00:00Z", Attendees: []GooglePerson{{Email: "A@example.com"}, {Email: "aa@example.com"}}}}); err != nil {
		t.Fatal(err)
	}
	save := func(i Item, code int) Item {
		t.Helper()
		b, _ := json.Marshal(i)
		req := httptest.NewRequest("POST", "http://127.0.0.1:8765/api/save", bytes.NewReader(b))
		req.Header.Set("X-Scratchpad", s.token)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != code {
			t.Fatalf("%d: %s", w.Code, w.Body.String())
		}
		var result Item
		if code == 200 {
			if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
				t.Fatal(err)
			}
		}
		return result
	}
	a := save(Item{Kind: "task", Title: "A"}, 200)
	b := save(Item{Kind: "mine", Title: "B"}, 200)
	q := Item{Kind: "waiting", Source: "catchup", Body: "Milloin?", Title: "A", Target: "a@example.com", Depends: []string{"missing"}}
	save(q, 400)
	q.Depends = []string{a.ID, b.ID}
	q = save(q, 200)
	check := func(count int) {
		t.Helper()
		dayState, err := calendarState(context.Background(), s.db, day)
		if err != nil {
			t.Fatal(err)
		}
		people := dayState.Events[0].Attendees
		if len(people[0].Topics) != count || len(people[1].Topics) != 0 {
			t.Fatal(people)
		}
	}
	check(1)
	q.Status = "done"
	save(q, 400)
	q.Answer = "Huomenna"
	done := save(q, 200)
	save(q, 409)
	check(0)
	if done.Asked == "" || done.Asked != q.Asked || done.Answered == "" {
		t.Fatal(done)
	}
	w := calendarRequest(h, "GET", "/api/state", s.token)
	var state struct{ Items []Item }
	if json.Unmarshal(w.Body.Bytes(), &state) != nil || len(state.Items) != 3 {
		t.Fatal(w.Body.String())
	}
	for _, i := range state.Items {
		if i.ID == q.ID {
			if i.Answer != q.Answer || len(i.Depends) != 2 {
				t.Fatal(i)
			}
		} else if i.Status != "open" {
			t.Fatal(i)
		}
	}
}
