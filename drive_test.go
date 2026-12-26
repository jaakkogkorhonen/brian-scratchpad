package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"testing"
)

func TestDriveLocalFlow(t *testing.T) {
	db, e := sql.Open("sqlite", filepath.Join(t.TempDir(), "index.db"))
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	if e = installDrive(http.NewServeMux(), db, "session"); e != nil {
		t.Fatal(e)
	}
	f := driveFile{ID: "test", Name: "Muistio", Mime: "application/vnd.google-apps.document", Version: "1"}
	calls, saves := 0, 0
	owner := "one"
	store := driveStore{db: db}
	store.google = func(ctx context.Context, in map[string]string) (driveReply, error) {
		calls++
		r := driveReply{Account: owner, Cursor: "next", File: f}
		switch in["action"] {
		case "list", "changes":
			r.Files, _ = json.Marshal([]driveFile{f})
		case "fetch", "publish":
			r.Text = "Paikallinen hakusana"
			if in["action"] == "publish" {
				r.Text = in["text"]
				r.File.Version = "3"
			}
			r.Files, _ = json.Marshal(map[string][]byte{"document.md": []byte(r.Text)})
		default:
			t.Fatal("unexpected action")
		}
		return r, nil
	}
	store.save = func(ctx context.Context, id string, assets map[string][]byte) (string, error) {
		saves++
		if len(assets["metadata.json"]) == 0 {
			t.Fatal("missing metadata")
		}
		return string(rune('a' + saves)), nil
	}
	ctx := context.Background()
	run := func(action string, rev int, text string) any {
		t.Helper()
		val, err := store.run(ctx, driveAction{Action: action, ID: "test", Text: text, Revision: rev, Q: text})
		if err != nil {
			t.Fatal(action, err)
		}
		return val
	}
	run("refresh", 0, "")
	if saves != 0 {
		t.Fatal("indexing transferred files")
	}
	run("fetch", 0, "")
	run("draft", 1, "Keskeneräinen muutos")
	for _, q := range []string{"muist", "hakusana", "keskener"} {
		if len(run("list", 0, q).(map[string]any)["files"].([]driveFile)) != 1 {
			t.Fatal("search", q)
		}
	}
	if calls != 2 || saves != 1 {
		t.Fatal("unexpected network activity")
	}
	if _, e = store.run(ctx, driveAction{Action: "draft", ID: "test", Revision: 1}); !errors.Is(e, driveConflict) {
		t.Fatal("stale draft")
	}
	f.Version = "2"
	run("refresh", 0, "")
	x := run("fetch", 0, "").(driveDoc)
	if x.Base != "1" || *x.Draft != "Keskeneräinen muutos" || x.File.Saved != "2" {
		t.Fatal("draft lost")
	}
	if _, e = store.run(ctx, driveAction{Action: "publish", ID: "test", Revision: x.Revision, Text: *x.Draft}); !errors.Is(e, driveConflict) {
		t.Fatal("stale publication")
	}
	run("rebase", 3, "Sovitettu")
	run("save", 4, "Sovitettu")
	x = run("publish", 5, "Sovitettu").(driveDoc)
	if x.Draft != nil || x.File.Saved != "3" || x.Versions[0].Kind != "published" {
		t.Fatal("bad receipt")
	}
	owner = "two"
	if _, e = store.run(ctx, driveAction{Action: "refresh"}); !errors.Is(e, driveConflict) {
		t.Fatal("account crossed")
	}
	store.save = func(context.Context, string, map[string][]byte) (string, error) { return "", errors.New("offline") }
	owner = "one"
	if _, e = store.run(ctx, driveAction{Action: "fetch", ID: "test"}); !errors.Is(e, driveGitErr) {
		t.Fatal(e)
	}
	if x = run("open", 0, "").(driveDoc); x.File.Saved != "3" {
		t.Fatal("failed archive marked saved")
	}
}

func TestDrivePrivateRepositoryGuide(t *testing.T) {
	if os.Getenv("SCRATCHPAD_TEST_PRIVATE_GUIDE") != "yes" {
		t.Skip("explicit private Gitea test only")
	}
	guide, e := os.ReadFile("docs/polut/oma-drive.md")
	if e != nil {
		t.Fatal(e)
	}
	ctx := context.Background()
	sha, e := saveDriveVersion(ctx, "scratchpad", map[string][]byte{"README.md": guide})
	if e != nil {
		t.Fatal(e)
	}
	data, e := readDriveVersion(ctx, "scratchpad", sha, "README.md")
	if e != nil || string(data) != string(guide) {
		t.Fatal("guide readback", e)
	}
	t.Log("verified", sha)
}

func TestDriveReconcileAfterLostReceipt(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	if err = installDrive(http.NewServeMux(), db, "session"); err != nil {
		t.Fatal(err)
	}
	_, err = db.Exec(`INSERT INTO drive_state VALUES(1,'owner','c','now');
 INSERT INTO drive_files(id,meta,saved,body,draft,base,revision) VALUES('doc','{"id":"doc","name":"Doc","version":"7","mimeType":"application/vnd.google-apps.document"}','7','old','new','7',4);
 INSERT INTO drive_publications VALUES('doc','7',4,'now',NULL)`)
	if err != nil {
		t.Fatal(err)
	}
	store := driveStore{db: db}
	store.google = func(ctx context.Context, in map[string]string) (driveReply, error) {
		if in["action"] != "fetch" {
			t.Fatal("retried a write")
		}
		return driveReply{File: driveFile{ID: "doc", Version: "9"}, Text: "new\n", Account: "owner", Files: json.RawMessage(`{"document.txt":"bmV3Cg=="}`)}, nil
	}
	store.save = func(context.Context, string, map[string][]byte) (string, error) { return "commit", nil }
	value, err := store.run(context.Background(), driveAction{Action: "fetch", ID: "doc"})
	if err != nil {
		t.Fatal(err)
	}
	doc := value.(driveDoc)
	if doc.Draft != nil || doc.Versions[0].Kind != "published" || doc.File.Saved != "9" {
		t.Fatal("publication not recovered")
	}
	var v string
	if err = db.QueryRow("SELECT verified FROM drive_publications").Scan(&v); err != nil || v != "9" {
		t.Fatal(err, v)
	}
}
