package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
)

func dailyTestHandler(t *testing.T) (*Server, http.Handler) {
	t.Helper()
	db, err := openDB(filepath.Join(t.TempDir(), "private", "scratchpad.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	s := &Server{db: db, token: "daily-token", addrHost: "127.0.0.1:8765"}
	mux := http.NewServeMux()
	installDaily(mux, db, s.token)
	return s, s.guard(mux)
}

func dailyRequest(h http.Handler, method, path, token string, body any) *httptest.ResponseRecorder {
	var b bytes.Buffer
	if body != nil {
		_ = json.NewEncoder(&b).Encode(body)
	}
	r := httptest.NewRequest(method, "http://127.0.0.1:8765"+path, &b)
	r.Host = "127.0.0.1:8765"
	if token != "" {
		r.Header.Set("X-Scratchpad", token)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func TestDailySQLiteOptimisticSave(t *testing.T) {
	s, h := dailyTestHandler(t)
	const date = "2026-12-25"
	got := dailyRequest(h, http.MethodGet, "/api/daily?date="+date, "", nil)
	if got.Code != http.StatusOK {
		t.Fatalf("initial GET status %d: %s", got.Code, got.Body)
	}
	var state dailyState
	if err := json.Unmarshal(got.Body.Bytes(), &state); err != nil {
		t.Fatal(err)
	}
	if state.Date != date || state.Version != 0 || len(state.Data) != 0 {
		t.Fatalf("unexpected empty state: %#v", state)
	}

	input := dailyState{Date: date, Version: 0, Data: map[string]any{"summary": "Ääni, työ ja päivän päätös", "private": "oma muistiinpano", "shared": "Tiimille sovittu"}}
	got = dailyRequest(h, http.MethodPost, "/api/daily", "wrong-token", input)
	if got.Code != http.StatusUnauthorized {
		t.Fatalf("missing token status %d", got.Code)
	}
	got = dailyRequest(h, http.MethodPost, "/api/daily", s.token, input)
	if got.Code != http.StatusOK {
		t.Fatalf("save status %d: %s", got.Code, got.Body)
	}
	if err := json.Unmarshal(got.Body.Bytes(), &state); err != nil {
		t.Fatal(err)
	}
	if state.Version != 1 || state.Date != date || state.Data["summary"] != input.Data["summary"] {
		t.Fatalf("unexpected saved state: %#v", state)
	}

	stale := dailyRequest(h, http.MethodPost, "/api/daily", s.token, input)
	if stale.Code != http.StatusConflict {
		t.Fatalf("stale save status %d: %s", stale.Code, stale.Body)
	}
	if err := json.Unmarshal(stale.Body.Bytes(), &state); err != nil {
		t.Fatal(err)
	}
	if state.Version != 1 || state.Data["shared"] != "Tiimille sovittu" {
		t.Fatalf("conflict did not return saved object: %#v", state)
	}

	updated := dailyState{Date: date, Version: 1, Data: map[string]any{"summary": "Päivitetty päivä", "private": "oma", "shared": "jaettu"}}
	got = dailyRequest(h, http.MethodPost, "/api/daily", s.token, updated)
	if got.Code != http.StatusOK {
		t.Fatalf("update status %d: %s", got.Code, got.Body)
	}
	if err := json.Unmarshal(got.Body.Bytes(), &state); err != nil {
		t.Fatal(err)
	}
	if state.Version != 2 || state.Data["summary"] != "Päivitetty päivä" {
		t.Fatalf("bad incremented state: %#v", state)
	}
	got = dailyRequest(h, http.MethodGet, "/api/daily?date=2026-12-25", "", nil)
	if got.Code != http.StatusOK {
		t.Fatalf("readback status %d", got.Code)
	}
	if err := json.Unmarshal(got.Body.Bytes(), &state); err != nil {
		t.Fatal(err)
	}
	if state.Version != 2 || state.Data["private"] != "oma" {
		t.Fatalf("bad readback: %#v", state)
	}
	if err := s.db.QueryRow("SELECT count(*) FROM daily_state").Scan(new(int)); err != nil {
		t.Fatal(err)
	}
}

func TestDailyRejectsInvalidDateAndPayload(t *testing.T) {
	_, h := dailyTestHandler(t)
	if got := dailyRequest(h, http.MethodGet, "/api/daily?date=2026-02-30", "", nil); got.Code != http.StatusBadRequest {
		t.Errorf("invalid date status %d", got.Code)
	}
	got := dailyRequest(h, http.MethodPost, "/api/daily", "daily-token", map[string]any{"date": "2026-12-25", "version": 0, "data": []string{"not an object"}})
	if got.Code != http.StatusBadRequest {
		t.Errorf("non-object data status %d", got.Code)
	}
}

func TestObservationHistory(t *testing.T) {
	s, h := dailyTestHandler(t)
	for i, n := range []int{20, 35} {
		state := dailyState{Date: "2020-01-02", Version: i, Data: map[string]any{"evening": map[string]any{"observations": map[string]any{"work": map[string]int{"actual": n}}, "private": "secret"}}}
		if got := dailyRequest(h, "POST", "/api/daily", s.token, state); got.Code != 200 {
			t.Fatal(got.Body)
		}
	}
	for day, want := range map[string]string{"2020-01-02": "[]", "2020-01-03": `[{"work":{"actual":35}}]`} {
		got := dailyRequest(h, "GET", "/api/observations?before="+day, "", nil)
		if got.Code != 200 || string(bytes.TrimSpace(got.Body.Bytes())) != want {
			t.Fatal(got.Body)
		}
	}
}
