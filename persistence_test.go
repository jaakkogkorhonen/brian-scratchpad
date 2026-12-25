package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
)

func TestSQLiteReopenPreservesItemsAndRejectsAlteredVersion(t *testing.T) {
	path := filepath.Join(t.TempDir(), "private", "scratchpad.db")
	db, err := openDB(path)
	if err != nil {
		t.Fatal(err)
	}
	s := &Server{db: db, token: "persistence-token", addrHost: "127.0.0.1:8765"}
	items := []Item{
		{Title: "Yksityinen tehtävä", Body: "Selvitä ääkköset ja työvaihe.", Next: "Jatka huomenna", Kind: "task", Shared: "private", Status: "open", Due: "2026-12-26"},
		{Title: "Jaettu tehtävä", Body: "Sovittu tiimin kanssa.", Kind: "task", Shared: "shared", Status: "done", Due: "2026-12-25"},
		{Title: "Päivän yhteenveto", Body: "Aamulla suunnittelu, illalla päätös.", Kind: "day", Shared: "private", Status: "done", Due: "2026-12-25"},
	}
	for n := range items {
		body, err := json.Marshal(items[n])
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(http.MethodPost, "http://127.0.0.1:8765/api/save", bytes.NewReader(body))
		req.Host = "127.0.0.1:8765"
		req.Header.Set("X-Scratchpad", s.token)
		response := httptest.NewRecorder()
		s.saveItem(response, req)
		if response.Code != http.StatusOK {
			t.Fatalf("save item %d: status %d, body %s", n, response.Code, response.Body)
		}
		if err := json.Unmarshal(response.Body.Bytes(), &items[n]); err != nil {
			t.Fatal(err)
		}
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}

	db, err = openDB(path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	s.db = db
	stateResponse := httptest.NewRecorder()
	stateRequest := httptest.NewRequest(http.MethodGet, "http://127.0.0.1:8765/api/state", nil)
	stateRequest.Host = "127.0.0.1:8765"
	s.getState(stateResponse, stateRequest)
	if stateResponse.Code != http.StatusOK {
		t.Fatalf("read state after reopen: status %d, body %s", stateResponse.Code, stateResponse.Body)
	}
	var state struct {
		Items []Item `json:"items"`
	}
	if err := json.Unmarshal(stateResponse.Body.Bytes(), &state); err != nil {
		t.Fatal(err)
	}
	if len(state.Items) != len(items) {
		t.Fatalf("reopened %d items, want %d", len(state.Items), len(items))
	}
	byID := make(map[string]Item, len(state.Items))
	for _, item := range state.Items {
		byID[item.ID] = item
	}
	for _, want := range items {
		got, ok := byID[want.ID]
		if !ok {
			t.Fatalf("missing item %q after reopen", want.Title)
		}
		if got.Title != want.Title || got.Body != want.Body || got.Kind != want.Kind || got.Shared != want.Shared || got.Status != want.Status || got.Due != want.Due || got.Version != want.Version {
			t.Errorf("reopened item differs: got %#v, want %#v", got, want)
		}
	}

	altered := items[0]
	altered.Version = 99
	body, err := json.Marshal(altered)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPost, "http://127.0.0.1:8765/api/save", bytes.NewReader(body))
	req.Host = "127.0.0.1:8765"
	req.Header.Set("X-Scratchpad", s.token)
	response := httptest.NewRecorder()
	s.saveItem(response, req)
	if response.Code != http.StatusConflict {
		t.Fatalf("altered version got status %d, want %d", response.Code, http.StatusConflict)
	}
}
