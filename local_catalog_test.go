package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestLocalCatalogRefreshIsAtomicAndTestOnly(t *testing.T) {
	db, err := openDB(filepath.Join(t.TempDir(), "db", "scratchpad.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec(matchSchema); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO odoo_test_project_snapshot VALUES(90,'Old project','',datetime('now'))`); err != nil {
		t.Fatal(err)
	}

	helper := filepath.Join(t.TempDir(), "catalog-helper")
	good := `{"environment":"odoo_test","owner":{"userId":1,"employeeId":2,"companyId":3},"projects":[{"id":11,"name":"Internal work","customer":{"id":2,"name":"Example"},"tasks":[{"id":21,"name":"Open task","project":{"id":11,"name":"Internal work"},"closed":false}]}]}`
	writeCatalogHelper(t, helper, good)
	mux := http.NewServeMux()
	installLocalCatalog(mux, db, "catalog-token", helper)
	post := func(token, body string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodPost, "/api/local-catalog", bytes.NewBufferString(body))
		if token != "" {
			r.Header.Set("X-Scratchpad", token)
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		return w
	}
	if got := post("", "{}"); got.Code != http.StatusUnauthorized {
		t.Fatalf("unauthorized status %d", got.Code)
	}
	if got := post("catalog-token", `{"extra":true}`); got.Code != http.StatusBadRequest {
		t.Fatalf("invalid body status %d", got.Code)
	}
	got := post("catalog-token", `{}`)
	if got.Code != http.StatusOK {
		t.Fatalf("refresh status %d: %s", got.Code, got.Body)
	}
	var response map[string]any
	if err := json.Unmarshal(got.Body.Bytes(), &response); err != nil || response["count"] != float64(1) {
		t.Fatalf("refresh response %s err=%v", got.Body, err)
	}
	writeCatalogHelper(t, helper, strings.Replace(good, `"employeeId":2`, `"employeeId":4`, 1))
	if post("catalog-token", "{}").Code != 409 || currentOwner(db).EmployeeID != 2 {
		t.Fatal("owner changed")
	}
	var projects, tasks int
	if err := db.QueryRow("SELECT count(*) FROM odoo_test_project_snapshot").Scan(&projects); err != nil {
		t.Fatal(err)
	}
	if err := db.QueryRow("SELECT count(*) FROM odoo_test_task_snapshot").Scan(&tasks); err != nil {
		t.Fatal(err)
	}
	if projects != 1 || tasks != 1 {
		t.Fatalf("snapshot counts projects=%d tasks=%d", projects, tasks)
	}

	// An invalid source environment must fail before deleting the valid snapshot.
	writeCatalogHelper(t, helper, `{"environment":"production","projects":[]}`)
	if got := post("catalog-token", `{}`); got.Code != http.StatusBadGateway {
		t.Fatalf("wrong environment status %d", got.Code)
	}
	if err := db.QueryRow("SELECT count(*) FROM odoo_test_project_snapshot").Scan(&projects); err != nil || projects != 1 {
		t.Fatalf("invalid refresh changed snapshot: projects=%d err=%v", projects, err)
	}
}

func writeCatalogHelper(t *testing.T, path, payload string) {
	t.Helper()
	script := "#!/bin/sh\n[ \"$1\" = --catalog ] || exit 2\nprintf '%s\\n' '" + payload + "'\n"
	if err := os.WriteFile(path, []byte(script), 0700); err != nil {
		t.Fatal(err)
	}
}
