package main

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"testing"

	_ "modernc.org/sqlite"
)

func TestMigrateHoursImportsAndIsIdempotent(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	if _, err = db.Exec(`CREATE TABLE drafts(key TEXT PRIMARY KEY,version INTEGER NOT NULL,data TEXT NOT NULL);
		CREATE TABLE local_match_rows(key TEXT,idx INTEGER,data TEXT,PRIMARY KEY(key,idx));
		CREATE TABLE odoo_test_project_snapshot(id INTEGER PRIMARY KEY,name TEXT,customer TEXT,updated TEXT);
		CREATE TABLE odoo_test_task_snapshot(id INTEGER PRIMARY KEY,project_id INTEGER,name TEXT,updated TEXT);
		INSERT INTO odoo_test_project_snapshot VALUES(11,'Northwind','Northwind Oy','now');`); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	if err = installWorkspace(mux, db, "token"); err != nil {
		t.Fatal(err)
	}
	key := "hours:2027-01-08"
	text := "09:00–09:30\nNorthwind Oy · Review\nOdoo-projekti ____   Tehtävä ____   Toteutuneet minuutit 30\n" + evidencePrefix + "Checked source https://example.test/a\n\n10:00-10:45\nOther · Planning\nOdoo-projekti ____   Tehtävä ____   Toteutuneet minuutit 45"
	draftData := `{"title":"January hours","text":` + mustJSON(text) + `}`
	if _, err = db.Exec("INSERT INTO drafts VALUES(?,3,?)", key, draftData); err != nil {
		t.Fatal(err)
	}
	mr, _ := json.Marshal(matchRow{Key: key, Index: 0, Version: 3, ProjectID: 11, Project: "Northwind"})
	if _, err = db.Exec("INSERT INTO local_match_rows VALUES(?,?,?)", key, 0, string(mr)); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec("CREATE TRIGGER stop_import BEFORE INSERT ON workspace_records WHEN NEW.minutes=45 BEGIN SELECT RAISE(ABORT,'stop'); END"); err != nil {
		t.Fatal(err)
	}
	if err = migrateHours(db); err == nil {
		t.Fatal("expected second row to fail")
	}
	var remaining int
	if err = db.QueryRow("SELECT count(*) FROM workspace_records").Scan(&remaining); err != nil || remaining != 0 {
		t.Fatalf("partial migration %d %v", remaining, err)
	}
	if _, err = db.Exec("DROP TRIGGER stop_import"); err != nil {
		t.Fatal(err)
	}
	if err = migrateHours(db); err != nil {
		t.Fatal(err)
	}
	if err = migrateHours(db); err != nil {
		t.Fatal(err)
	}
	var count int
	if err = db.QueryRow("SELECT count(*) FROM workspace_records WHERE kind='hours'").Scan(&count); err != nil || count != 2 {
		t.Fatalf("records=%d err=%v", count, err)
	}
	var draftCopy string
	if err = db.QueryRow("SELECT data FROM drafts WHERE key=?", key).Scan(&draftCopy); err != nil || draftCopy != draftData {
		t.Fatalf("draft changed: %q err=%v", draftCopy, err)
	}
	var id, src, title, customer, project, date, body, reason, sourceURL, refs string
	var minutes, version, sourceVersion int
	if err = db.QueryRow(`SELECT id,version,title,customer,project,date,body,reason,source_id,source_version,source_url,minutes,refs FROM workspace_records WHERE source_id=?`, key+":0").Scan(&id, &version, &title, &customer, &project, &date, &body, &reason, &src, &sourceVersion, &sourceURL, &minutes, &refs); err != nil {
		t.Fatal(err)
	}
	if id == "" || version != 1 || title != "Northwind Oy · Review" || customer != "Northwind Oy" || project != "Northwind" || date != "2027-01-08" || body != "" || minutes != 30 || src != key+":0" || sourceVersion != 3 || sourceURL != "" || reason != "Checked source" {
		t.Fatalf("unexpected migrated record: %+v", []any{id, version, title, customer, project, date, body, reason, src, sourceVersion, sourceURL, minutes, refs})
	}
	var gotRefs []WorkspaceRef
	if err = json.Unmarshal([]byte(refs), &gotRefs); err != nil || len(gotRefs) != 1 || gotRefs[0] != (WorkspaceRef{System: "odoo_test", Kind: "project", ID: "11"}) {
		t.Fatalf("refs=%+v err=%v", gotRefs, err)
	}
	var sources, history int
	if err = db.QueryRow("SELECT count(*) FROM hour_sources").Scan(&sources); err != nil || sources != 2 {
		t.Fatalf("sources=%d err=%v", sources, err)
	}
	if err = db.QueryRow("SELECT count(*) FROM workspace_history").Scan(&history); err != nil || history != 2 {
		t.Fatalf("history=%d err=%v", history, err)
	}
}

func mustJSON(v any) string { b, _ := json.Marshal(v); return string(b) }
