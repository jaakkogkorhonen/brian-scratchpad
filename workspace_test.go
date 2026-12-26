package main

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	_ "modernc.org/sqlite"
)

func TestWorkspaceCreateUpdateConflictAndHistory(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	mux := http.NewServeMux()
	if err = installWorkspace(mux, db, "secret"); err != nil {
		t.Fatal(err)
	}
	post := func(body string, token string) (int, WorkspaceRecord) {
		r := httptest.NewRequest("POST", "/api/workspace", strings.NewReader(body))
		r.Header.Set("X-Scratchpad", token)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		var x WorkspaceRecord
		_ = json.Unmarshal(w.Body.Bytes(), &x)
		return w.Code, x
	}
	status, x := post(`{"kind":"meeting","title":"Review","body":"notes","customer":"Acme","person":"Ada Lovelace","contact":"ada@example.test","sourceId":"calendar:event-1","sourceTitle":"Calendar event","sourceVersion":3,"refs":[{"system":"calendar","kind":"event","id":"event-1"}]}`, "secret")
	if status != 200 || x.Version != 1 || x.ID == "" {
		t.Fatalf("create: status=%d record=%+v", status, x)
	}
	if code, _ := post(`{"kind":"task"}`, "wrong"); code != 401 {
		t.Fatalf("unauthorized status=%d", code)
	}
	if code, _ := post(`{"id":"`+x.ID+`","version":1,"kind":"task","title":"Follow up","sourceId":"calendar:event-1","sourceTitle":"Calendar event","sourceVersion":3,"customer":"Acme","person":"Ada Lovelace","contact":"ada@example.test"}`, "secret"); code != 200 {
		t.Fatalf("update status=%d", code)
	}
	if code, _ := post(`{"id":"`+x.ID+`","version":1,"kind":"task","title":"Stale","sourceId":"calendar:event-1","sourceTitle":"Calendar event","sourceVersion":3}`, "secret"); code != 409 {
		t.Fatalf("stale status=%d", code)
	}
	if code, _ := post(`{"id":"`+x.ID+`","version":2,"kind":"task","title":"Changed","sourceId":"calendar:event-1","sourceTitle":"Changed title","sourceVersion":3}`, "secret"); code != 409 {
		t.Fatalf("immutable source status=%d", code)
	}
	for _, invalid := range []string{`{"kind":"note","title":"bad","date":"2027-02-30"}`, `{"kind":"note","title":"bad","sourceUrl":"javascript:alert(1)"}`, `{"kind":"hours","title":"bad","minutes":1441}`} {
		if code, _ := post(invalid, "secret"); code != 400 {
			t.Fatalf("invalid record accepted %d", code)
		}
	}
	var history, people, contacts int
	if err = db.QueryRow("SELECT count(*) FROM workspace_history WHERE id=?", x.ID).Scan(&history); err != nil {
		t.Fatal(err)
	}
	if err = db.QueryRow("SELECT count(*) FROM workspace_entities WHERE kind='person'").Scan(&people); err != nil {
		t.Fatal(err)
	}
	if err = db.QueryRow("SELECT count(*) FROM workspace_entities WHERE kind='contact'").Scan(&contacts); err != nil {
		t.Fatal(err)
	}
	if history != 2 || people != 1 || contacts != 1 {
		t.Fatalf("history/person/contact=%d/%d/%d", history, people, contacts)
	}
	if code, _ := post(`{"kind":"promise","title":"Second pivot","sourceId":"calendar:event-1","sourceTitle":"Calendar event","sourceVersion":3}`, "secret"); code != 200 {
		t.Fatalf("second pivot status=%d", code)
	}
	w := httptest.NewRecorder()
	get := httptest.NewRequest("GET", "/api/workspace", nil)
	get.Header.Set("X-Scratchpad", "secret")
	mux.ServeHTTP(w, get)
	var records []WorkspaceRecord
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &records) != nil || len(records) != 2 || records[0].Version != 1 || len(records[0].Refs) != 0 {
		t.Fatalf("list: code=%d body=%s records=%+v", w.Code, w.Body.String(), records)
	}
}

func TestWorkspaceProgressLifecycle(t *testing.T) {
	s, _ := testServer(t)
	mux := http.NewServeMux()
	if err := installWorkspace(mux, s.db, s.token); err != nil {
		t.Fatal(err)
	}
	x := WorkspaceRecord{Kind: "promise", Title: "Vertailu", Due: "2026-12-26", Question: "Milloin?"}
	for _, status := range []string{"open", "done", "open"} {
		x.Status = status
		b, _ := json.Marshal(x)
		r := httptest.NewRequest("POST", "/api/workspace", strings.NewReader(string(b)))
		r.Header.Set("X-Scratchpad", s.token)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != 200 {
			t.Fatal(w.Body.String())
		}
		r = httptest.NewRequest("GET", "/api/workspace", nil)
		r.Header.Set("X-Scratchpad", s.token)
		w = httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		var rows []WorkspaceRecord
		if json.Unmarshal(w.Body.Bytes(), &rows) != nil || len(rows) != 1 || rows[0].Status != status || rows[0].Version != x.Version+1 || rows[0].Due != x.Due || rows[0].Question != x.Question {
			t.Fatal(w.Body.String())
		}
		x = rows[0]
	}
}
