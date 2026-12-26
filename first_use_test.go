package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
)

// Exercise the local endpoints across a real database close and reopen.
// No remote handlers, credentials or seed data are installed.
func TestFirstUseOfflineRestart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "empty", "scratchpad.db")
	var note Item
	for pass := 0; pass < 2; pass++ {
		db, err := openDB(path)
		if err != nil {
			t.Fatal(err)
		}
		s := Server{db: db, token: "local"}
		mux := http.NewServeMux()
		mux.HandleFunc("/api/save", s.saveItem)
		mux.HandleFunc("/api/state", s.getState)
		installDrafts(mux, db, s.token)
		if err := installWorkspace(mux, db, s.token); err != nil {
			t.Fatal(err)
		}
		if err := migrateHours(db); err != nil {
			t.Fatal(err)
		}
		call := func(route string, in, out any) {
			t.Helper()
			method := "GET"
			var body bytes.Buffer
			if in != nil {
				method = "POST"
				if err := json.NewEncoder(&body).Encode(in); err != nil {
					t.Fatal(err)
				}
			}
			r := httptest.NewRequest(method, "/api/"+route, &body)
			r.Header.Set("X-Scratchpad", s.token)
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, r)
			if w.Code != 200 {
				t.Fatalf("%s: %d %s", route, w.Code, w.Body.String())
			}
			if out != nil {
				if err := json.Unmarshal(w.Body.Bytes(), out); err != nil {
					t.Fatal(err)
				}
			}
		}
		var state struct{ Items []Item }
		var records []WorkspaceRecord
		var drafts []draft
		call("state", nil, &state)
		call("workspace", nil, &records)
		call("drafts", nil, &drafts)
		if pass == 0 {
			if len(state.Items)+len(records)+len(drafts) != 0 {
				t.Fatal("prepopulated workspace")
			}
			call("save", Item{Kind: "note", Status: "open", Title: "Julkaisukoe", Body: "Paluuluku onnistui."}, &note)
			for _, kind := range []string{"task", "hours"} {
				call("workspace", WorkspaceRecord{Kind: kind, Title: note.Title, Body: note.Body, SourceID: "item:" + note.ID, SourceVersion: note.Version, SourceTitle: note.Title}, nil)
			}
			call("drafts", draft{Key: "editor:scratchpad", Data: json.RawMessage(`{"title":"Kesken"}`)}, nil)
		} else {
			if len(state.Items) != 1 || state.Items[0].ID != note.ID || len(records) != 2 || records[0].Kind == records[1].Kind || len(drafts) != 1 || string(drafts[0].Data) != `{"title":"Kesken"}` {
				t.Fatal("incomplete recovery")
			}
			for _, r := range records {
				if r.SourceID != "item:"+note.ID || r.SourceVersion != note.Version || r.Body != note.Body {
					t.Fatal("lost note reference")
				}
			}
		}
		if err := db.Close(); err != nil {
			t.Fatal(err)
		}
	}
}
