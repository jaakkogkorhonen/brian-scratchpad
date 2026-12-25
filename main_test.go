package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
)

func testServer(t *testing.T) (*Server, http.Handler) {
	t.Helper()
	db, err := openDB(filepath.Join(t.TempDir(), "private", "scratchpad.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	s := &Server{db: db, token: "test-token", addrHost: "127.0.0.1:8765"}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/state", s.getState)
	mux.HandleFunc("POST /api/save", s.saveItem)
	return s, s.guard(mux)
}

func TestStateSaveConflictAndHistory(t *testing.T) {
	s, h := testServer(t)
	get := httptest.NewRequest("GET", "http://127.0.0.1:8765/api/state", nil)
	get.Host = "127.0.0.1:8765"
	w := httptest.NewRecorder()
	h.ServeHTTP(w, get)
	if w.Code != http.StatusOK {
		t.Fatalf("GET state: %d %s", w.Code, w.Body)
	}
	var state struct {
		Items []Item `json:"items"`
		Token string `json:"token"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &state); err != nil {
		t.Fatal(err)
	}
	if state.Items == nil || state.Token != s.token {
		t.Fatalf("unexpected state: %#v", state)
	}

	post := func(item Item, token string) *httptest.ResponseRecorder {
		b, _ := json.Marshal(item)
		req := httptest.NewRequest("POST", "http://127.0.0.1:8765/api/save", bytes.NewReader(b))
		req.Host = "127.0.0.1:8765"
		if token != "" {
			req.Header.Set("X-Scratchpad", token)
		}
		res := httptest.NewRecorder()
		h.ServeHTTP(res, req)
		return res
	}
	if got := post(Item{Title: "Task"}, ""); got.Code != http.StatusUnauthorized {
		t.Fatalf("missing token: %d", got.Code)
	}
	res := post(Item{Title: "Task", Kind: "task", Status: "open"}, s.token)
	if res.Code != http.StatusOK {
		t.Fatalf("save: %d %s", res.Code, res.Body)
	}
	var saved Item
	if err := json.Unmarshal(res.Body.Bytes(), &saved); err != nil {
		t.Fatal(err)
	}
	if saved.ID == "" || saved.Version != 1 || saved.Updated == "" {
		t.Fatalf("server fields missing: %#v", saved)
	}
	if got := post(saved, s.token); got.Code != http.StatusOK {
		t.Fatalf("update: %d %s", got.Code, got.Body)
	}
	if got := post(saved, s.token); got.Code != http.StatusConflict {
		t.Fatalf("stale update: %d", got.Code)
	}
	var n int
	if err := s.db.QueryRow("SELECT count(*) FROM item_history").Scan(&n); err != nil {
		t.Fatal(err)
	}
	if n != 2 {
		t.Fatalf("history rows=%d, want 2", n)
	}
}

func TestGuardRejectsForeignHostAndOrigin(t *testing.T) {
	_, h := testServer(t)
	for _, tc := range []struct{ host, origin string }{{"evil.example:8765", ""}, {"127.0.0.1:8765", "http://evil.example:8765"}} {
		r := httptest.NewRequest("GET", "http://127.0.0.1:8765/api/state", nil)
		r.Host = tc.host
		if tc.origin != "" {
			r.Header.Set("Origin", tc.origin)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != http.StatusForbidden {
			t.Errorf("host=%q origin=%q got %d", tc.host, tc.origin, w.Code)
		}
	}
}
