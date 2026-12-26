package main

import (
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"path/filepath"
	"testing"
)

func TestLocalMatchingAndBillingAreIndependent(t *testing.T) {
	db, e := sql.Open("sqlite", filepath.Join(t.TempDir(), "local.db"))
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	if _, e = db.Exec(matchSchema + `
 create table drafts(key text primary key,version integer,data text);
 insert into odoo_test_project_snapshot values(13,'Delivery Internal Work (5720)',null,'now'),(14,'Example','Company','now');
 insert into odoo_test_task_snapshot values(101,14,'Support','now');`); e != nil {
		t.Fatal(e)
	}
	ctx := context.Background()
	vv := map[string]int{}
	for _, day := range []string{"01", "02"} {
		key := "hours:2027-01-" + day
		vv[key] = 1
		eid := base64.RawURLEncoding.EncodeToString([]byte("event_202701" + day + "T100000Z account"))
		b, _ := json.Marshal(map[string]string{"text": "Tiimin päivittäinen suunnittelu\nOdoo-projekti ____   Tehtävä ____   Toteutuneet minuutit 30\n\nCompany · Support\nOdoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____\n\nhttps://www.google.com/calendar/event?eid=" + eid + "\nhttps://www.google.com/calendar/event?eid=YWJj"})
		if _, e := db.Exec("insert into drafts values(?,1,?)", key, string(b)); e != nil {
			t.Fatal(e)
		}
	}
	mux := http.NewServeMux()
	if err := installWorkspace(mux, db, "token"); err != nil {
		t.Fatal(err)
	}
	installHourCommit(mux, db, "token", "")
	if err := migrateHours(db); err != nil {
		t.Fatal(err)
	}
	vv = map[string]int{}
	run := func(d *localDecision) []matchRow {
		m, e := localRun(ctx, db, "2027-01", vv, d, false)
		if e != nil {
			t.Fatal(e)
		}
		return m.Rows
	}
	rows := run(nil)
	if len(rows) != 4 || rows[0].ProjectID != 13 || rows[0].TaskID != 0 || rows[0].Billing != "unknown" || rows[0].Minutes != 30 || rows[1].TaskID != 101 || rows[1].Minutes != 0 {
		t.Fatal(rows)
	}
	d := &localDecision{RecordID: rows[0].RecordID, Key: rows[0].Key, Version: rows[0].Version, Scope: "series", Purpose: "internal", Billing: "billable", ProjectID: 13}
	rows = run(d)
	if rows[2].Billing != "billable" || rows[2].Purpose != "internal" || rows[1].Billing != "unknown" {
		t.Fatal(rows)
	}
	d.Version = rows[0].Version
	d.Scope = "once"
	d.Billing = "nonbillable"
	rows = run(d)
	if rows[0].Billing != "nonbillable" || rows[2].Billing != "billable" {
		t.Fatal(rows)
	}
	d.TaskID = 101
	if _, e := localRun(ctx, db, "2027-01", vv, d, false); e == nil {
		t.Fatal("cross-project task")
	}
	if _, e := db.Exec("delete from odoo_test_project_snapshot where id=13"); e != nil {
		t.Fatal(e)
	}
	if rows = run(nil); rows[0].ProjectID != 0 || rows[0].Billing != "unknown" {
		t.Fatal(rows)
	}
	vv[rows[0].RecordID] = rows[0].Version + 1
	if _, e := localRun(ctx, db, "2027-01", vv, nil, false); e == nil {
		t.Fatal("stale draft accepted")
	}
}
