package main

import (
	"database/sql"
	_ "modernc.org/sqlite"
	"testing"
)

func TestBrianContextsFollowsExplicitRelations(t *testing.T) {
	db, err := sql.Open("sqlite", "file:brian-cache-test?mode=memory&cache=shared")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	_, err = db.Exec(`CREATE TABLE brian_rows(entity TEXT NOT NULL,brian_id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(entity,brian_id));
 INSERT INTO brian_rows VALUES
 ('person','p1','{"brian_id":"p1","email":"ada@example.com","first_name":"Ada","last_name":"Lovelace","deleted":false}'),
 ('organization','o1','{"brian_id":"o1","name":"Analytical Engines","deleted":false}'),
 ('contact','c1','{"brian_id":"c1","email":"other@example.com","first_name":"Charles","last_name":"Babbage","organization_id":"o1","deleted":false}'),
 ('project','pr1','{"brian_id":"pr1","name":"Engine work","owner_id":"p1","organization_id":"o1","deleted":false}'),
 ('sales_meeting','m1','{"brian_id":"m1","name":"Review","owner_id":"p1","starts_at":"2026-01-02T10:00:00Z","participant_ids":[],"deleted":false}')`)
	if err != nil {
		t.Fatal(err)
	}
	got, err := brianContext(db, "ada@example.com")
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 3 {
		t.Fatalf("expected person, project and meeting, got %#v", got)
	}
	many, err := brianContexts(db, []string{"ada@example.com", "unmatched@example.com"})
	if err != nil {
		t.Fatal(err)
	}
	if len(many["ada@example.com"]) != 3 || len(many["unmatched@example.com"]) != 0 {
		t.Fatalf("unexpected contexts %#v", many)
	}
}

func TestBrianContextsRejectsDuplicateEmailAndKeepsEntityIDsSeparate(t *testing.T) {
	db, err := sql.Open("sqlite", "file:brian-cache-ambiguity-test?mode=memory&cache=shared")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	_, err = db.Exec(`CREATE TABLE brian_rows(entity TEXT NOT NULL,brian_id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(entity,brian_id));
 INSERT INTO brian_rows VALUES
 ('person','person1','{"brian_id":"person1","email":"dup@example.com","first_name":"One","deleted":false}'),
 ('person','person2','{"brian_id":"person2","email":"dup@example.com","first_name":"Two","deleted":false}'),
 ('contact','c1','{"brian_id":"c1","email":"contact@example.com","first_name":"Contact","deleted":false}'),
 ('project','pr1','{"brian_id":"pr1","name":"Must not link","owner_id":"c1","deleted":false}'),
 ('opportunity','op1','{"brian_id":"op1","name":"Must not link","seller_id":"c1","deleted":false}'),
 ('sales_meeting','m1','{"brian_id":"m1","name":"Attended","participant_ids":["c1"],"deleted":false}')`)
	if err != nil {
		t.Fatal(err)
	}
	contexts, err := brianContexts(db, []string{"dup@example.com", "contact@example.com"})
	if err != nil {
		t.Fatal(err)
	}
	if len(contexts["dup@example.com"]) != 0 {
		t.Fatalf("ambiguous email produced context: %#v", contexts["dup@example.com"])
	}
	got := contexts["contact@example.com"]
	if len(got) != 1 {
		t.Fatalf("contact must not match person participant IDs: %#v", got)
	}
	for _, s := range got {
		if s == "Projekti: Must not link" || s == "Myyntimahdollisuus: Must not link" {
			t.Fatalf("contact ID matched person owner/seller ID: %#v", got)
		}
	}
}
