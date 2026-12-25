package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestDraftCrashRecovery(t *testing.T) {
	if file := os.Getenv("SCRATCHPAD_TEST_CRASH_DB"); file != "" {
		db, err := openDB(file)
		if err != nil {
			t.Fatal(err)
		}
		mux := http.NewServeMux()
		installDrafts(mux, db, "test")
		post := func(code int) {
			r := httptest.NewRequest("POST", "/api/drafts", strings.NewReader(`{"key":"meeting","version":0,"data":{"text":"saved"}}`))
			r.Header.Set("X-Scratchpad", "test")
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, r)
			if w.Code != code {
				t.Fatal(w.Code)
			}
		}
		post(200)
		post(409)
		tx, err := db.Begin()
		if err != nil {
			t.Fatal(err)
		}
		if _, err = tx.Exec("UPDATE drafts SET data='null'"); err != nil {
			t.Fatal(err)
		}
		os.Exit(73)
	}
	file := filepath.Join(t.TempDir(), "private", "scratchpad.db")
	cmd := exec.Command(os.Args[0], "-test.run=^TestDraftCrashRecovery$")
	cmd.Env = append(os.Environ(), "SCRATCHPAD_TEST_CRASH_DB="+file)
	if out, err := cmd.CombinedOutput(); err == nil || cmd.ProcessState.ExitCode() != 73 {
		t.Fatalf("%v %s", err, out)
	}
	db, err := openDB(file)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	for q, want := range map[string]string{"PRAGMA quick_check": "ok", "PRAGMA journal_mode": "wal", "PRAGMA synchronous": "2", "PRAGMA fullfsync": "1", "SELECT json_extract(data,'$.text') FROM drafts WHERE key='meeting'": "saved"} {
		var got string
		if err := db.QueryRow(q).Scan(&got); err != nil || got != want {
			t.Fatalf("%s: %s %v", q, got, err)
		}
	}
}
