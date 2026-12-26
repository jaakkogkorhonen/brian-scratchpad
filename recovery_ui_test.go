package main

import (
	"bytes"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestBrowserRecovery(t *testing.T) {
	base := t.TempDir()
	dir := filepath.Join(base, "from")
	db, err := openDB(filepath.Join(dir, "scratchpad.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	mux := http.NewServeMux()
	installDrafts(mux, db, "test")
	if err := installSettings(mux, db, "test"); err != nil {
		t.Fatal(err)
	}
	installRecovery(mux, "test", dir, base)
	if _, err = db.Exec(`INSERT INTO drafts VALUES('meeting',1,'{"text":"saved"}'); INSERT INTO user_settings VALUES('old','https://example.org/me/repo')`); err != nil {
		t.Fatal(err)
	}
	post := func(path, key string, data []byte, want int) []byte {
		t.Helper()
		r := httptest.NewRequest("POST", "/api/recovery/"+path, bytes.NewReader(data))
		r.Header.Set("X-Scratchpad", key)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %d", path, w.Code)
		}
		return w.Body.Bytes()
	}
	post("export", "", nil, 403)
	blob := post("export", "test", nil, 200)
	dest := "restore?profile=second"
	post(dest, "", blob, 403)
	post("restore?profile=../work", "test", blob, 400)
	post(dest, "test", blob[:100], 400)
	post(dest, "test", blob, 200)
	post(dest, "test", blob, 409)
	destDB, err := openDB(filepath.Join(base, "brian-scratchpad", "profiles", "second", "data", "scratchpad.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer destDB.Close()
	var content, profile string
	if err = destDB.QueryRow("SELECT data,profile FROM drafts CROSS JOIN user_settings").Scan(&content, &profile); err != nil || !strings.Contains(content, "saved") || profile != "second" {
		t.Fatal(err, content, profile)
	}
	if err = db.QueryRow("SELECT profile FROM user_settings").Scan(&profile); err != nil || profile != "old" {
		t.Fatal("original changed")
	}
	if files, _ := filepath.Glob(filepath.Join(dir, ".export-*")); len(files) != 0 {
		t.Fatal("temporary files")
	}
	if _, err = os.Stat(filepath.Join(base, "brian-scratchpad", "profiles", "second", "google")); !os.IsNotExist(err) {
		t.Fatal("unexpected credentials")
	}
}

func TestFullDatabasePreservesDraft(t *testing.T) {
	db, err := openDB(filepath.Join(t.TempDir(), "private", "scratchpad.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	mux := http.NewServeMux()
	installDrafts(mux, db, "test")
	if _, err = db.Exec(`INSERT INTO drafts VALUES('meeting',1,'{"text":"saved"}')`); err != nil {
		t.Fatal(err)
	}
	var pageCount, limit int
	if err = db.QueryRow("PRAGMA page_count").Scan(&pageCount); err != nil {
		t.Fatal(err)
	}
	if err = db.QueryRow("PRAGMA max_page_count=" + fmt.Sprint(pageCount)).Scan(&limit); err != nil || limit != pageCount {
		t.Fatal(err)
	}
	r := httptest.NewRequest("POST", "/api/drafts", strings.NewReader(`{"key":"meeting","version":1,"data":{"text":"`+strings.Repeat("x", 500000)+`"}}`))
	r.Header.Set("X-Scratchpad", "test")
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	if w.Code != 500 {
		t.Fatal(w.Code)
	}
	var saved string
	if err = db.QueryRow("SELECT data FROM drafts WHERE version=1").Scan(&saved); err != nil || !strings.Contains(saved, "saved") {
		t.Fatal("lost confirmed data", err)
	}
}
