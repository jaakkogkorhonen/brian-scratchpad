package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func hourCommitFixture(t *testing.T, helperBody string) (*sql.DB, *http.ServeMux, string) {
	t.Helper()
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "hours.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	mux := http.NewServeMux()
	if err := installWorkspace(mux, db, "secret"); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec("CREATE TABLE drafts(key TEXT PRIMARY KEY,version INTEGER,data TEXT)"); err != nil {
		t.Fatal(err)
	}
	if err := migrateHours(db); err != nil {
		t.Fatal(err)
	}
	helper := filepath.Join(t.TempDir(), "helper")
	if err := os.WriteFile(helper, []byte("#!/bin/sh\n"+helperBody), 0700); err != nil {
		t.Fatal(err)
	}
	tx, err := db.Begin()
	if err != nil || bindOwner(tx, odooOwner{UserID: 1, EmployeeID: 2, CompanyID: 3}) != nil || tx.Commit() != nil {
		t.Fatal("bind owner")
	}
	installHourCommit(mux, db, "secret", helper)
	refs := `[{"system":"odoo_test","kind":"project","id":"31"},{"system":"odoo_test","kind":"task","id":"42"}]`
	_, err = db.Exec(`INSERT INTO workspace_records(id,version,kind,title,body,next,done_when,date,customer,person,contact,project,task,minutes,match,reason,target,source_id,source_title,source_version,source_url,updated,refs) VALUES(?,1,'hours','Review','Review release','', '', '2027-01-08','','','','Project','Task',45,'confirmed','','','','',0,'','now',?)`, "hour-1", refs)
	if err != nil {
		t.Fatal(err)
	}
	return db, mux, helper
}

func postHourCommit(t *testing.T, mux *http.ServeMux, id string, version int, action string) *httptest.ResponseRecorder {
	t.Helper()
	body, _ := json.Marshal(hourCommitRequest{ID: id, Version: version, Action: action})
	r := httptest.NewRequest(http.MethodPost, "/api/hour-commit", strings.NewReader(string(body)))
	r.Header.Set("X-Scratchpad", "secret")
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	return w
}

func TestHourCommitPreviewCommitVerifyAndDuplicateGuard(t *testing.T) {
	_, mux, _ := hourCommitFixture(t, `IFS= read -r input
case "$input" in
  *'"action":"preview"'*) printf '%s' '{"status":"ready","message":"Valmis: Asiakas, projekti ja tehtävä täsmäävät","odooId":0}' ;;
  *'"action":"commit"'*) printf '%s' '{"status":"pending","message":"Kirjaus lähetettiin; varmista tulos","odooId":0}' ;;
  *'"action":"verify"'*) printf '%s' '{"status":"confirmed","message":"Kirjaus vahvistettu","odooId":765}' ;;
esac
`)
	preview := postHourCommit(t, mux, "hour-1", 1, "preview")
	if preview.Code != 200 || !strings.Contains(preview.Body.String(), `"status":"ready"`) {
		t.Fatalf("preview: %d %s", preview.Code, preview.Body.String())
	}
	commit := postHourCommit(t, mux, "hour-1", 1, "commit")
	if commit.Code != 200 || !strings.Contains(commit.Body.String(), `"status":"pending"`) {
		t.Fatalf("commit: %d %s", commit.Code, commit.Body.String())
	}
	repeat := postHourCommit(t, mux, "hour-1", 1, "commit")
	if repeat.Code != http.StatusConflict {
		t.Fatalf("repeat commit status %d: %s", repeat.Code, repeat.Body.String())
	}
	verify := postHourCommit(t, mux, "hour-1", 1, "verify")
	if verify.Code != 200 || !strings.Contains(verify.Body.String(), `"status":"confirmed"`) || !strings.Contains(verify.Body.String(), `"odooId":765`) {
		t.Fatalf("verify: %d %s", verify.Code, verify.Body.String())
	}
	got := httptest.NewRecorder()
	r := httptest.NewRequest(http.MethodGet, "/api/hour-commit", nil)
	r.Header.Set("X-Scratchpad", "secret")
	mux.ServeHTTP(got, r)
	if got.Code != 200 || !strings.Contains(got.Body.String(), `"odooId":765`) {
		t.Fatalf("receipts: %d %s", got.Code, got.Body.String())
	}
}

func TestHourCommitRejectsStaleVersionBeforeHelper(t *testing.T) {
	_, mux, _ := hourCommitFixture(t, `exit 99`)
	w := postHourCommit(t, mux, "hour-1", 2, "preview")
	if w.Code != http.StatusConflict {
		t.Fatalf("stale status %d: %s", w.Code, w.Body.String())
	}
}

func TestNoCommitWithoutPreviewAndNoTaskRequired(t *testing.T) {
	db, mux, _ := hourCommitFixture(t, `printf '%s' '{"status":"ready","message":"Tarkistettu"}'`)
	if _, err := db.Exec(`UPDATE workspace_records SET refs='[{"system":"odoo_test","kind":"project","id":"31"}]'`); err != nil {
		t.Fatal(err)
	}
	if got := postHourCommit(t, mux, "hour-1", 1, "commit"); got.Code != 409 {
		t.Fatal(got.Body.String())
	}
	if got := postHourCommit(t, mux, "hour-1", 1, "preview"); !strings.Contains(got.Body.String(), `"ready"`) {
		t.Fatal(got.Body.String())
	}
}

func TestPendingOriginalVersionSurvivesEdit(t *testing.T) {
	db, mux, _ := hourCommitFixture(t, `input=$(cat)
case "$input" in
 *'"action":"preview"'*) echo '{"status":"ready","message":"Projekti"}';;
 *'"action":"commit"'*) exit 1;;
 *'"action":"verify"'*'"minutes":45'*) echo '{"status":"confirmed","odooId":91,"message":"Tarkistettu"}';;
esac`)
	postHourCommit(t, mux, "hour-1", 1, "preview")
	if got := postHourCommit(t, mux, "hour-1", 1, "commit"); !strings.Contains(got.Body.String(), `"pending"`) {
		t.Fatal(got.Body.String())
	}
	if _, err := db.Exec("UPDATE workspace_records SET version=2,minutes=60"); err != nil {
		t.Fatal(err)
	}
	if got := postHourCommit(t, mux, "hour-1", 2, "preview"); got.Code != 409 {
		t.Fatal(got.Body.String())
	}
	if got := postHourCommit(t, mux, "hour-1", 1, "verify"); !strings.Contains(got.Body.String(), `"odooId":91`) {
		t.Fatal(got.Body.String())
	}
	if got := postHourCommit(t, mux, "hour-1", 2, "commit"); got.Code != 409 {
		t.Fatal(got.Body.String())
	}
}

func TestSplitHoursCountOnlyChildren(t *testing.T) {
	db, mux, _ := hourCommitFixture(t, "exit 1")
	if _, err := db.Exec(matchSchema); err != nil {
		t.Fatal(err)
	}
	for id, minutes := range map[string]int{"part1": 15, "part2": 30} {
		if _, err := db.Exec(`INSERT INTO workspace_records(id,version,kind,title,body,next,done_when,date,customer,person,contact,project,task,minutes,match,reason,target,source_id,source_title,source_version,source_url,updated,refs) SELECT ?,1,kind,title,body,next,done_when,date,customer,person,contact,project,task,?,match,reason,target,id,title,version,source_url,updated,refs FROM workspace_records WHERE id='hour-1'`, id, minutes); err != nil {
			t.Fatal(err)
		}
	}
	m, err := localRun(context.Background(), db, "2027-01", nil, nil, true)
	if err != nil {
		t.Fatal(err)
	}
	total, n := 0, 0
	for _, r := range m.Rows {
		if !r.Excluded {
			total += r.Minutes
			n++
		}
	}
	if total != 45 || n != 2 || len(m.Rows) != 3 {
		t.Fatalf("count %d minutes %d", n, total)
	}
	if w := postHourCommit(t, mux, "hour-1", 1, "preview"); w.Code != 409 {
		t.Fatalf("preview %d", w.Code)
	}
}
