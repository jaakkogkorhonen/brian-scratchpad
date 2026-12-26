package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestChromeOSSourceBoundary(t *testing.T) {
	root := t.TempDir()
	if err := os.Mkdir(filepath.Join(root, "vendor"), 0700); err != nil {
		t.Fatal(err)
	}
	for _, file := range []string{"index.html", "sw.js", "connections.js", "vendor/sqlite3.wasm"} {
		if err := os.WriteFile(filepath.Join(root, file), []byte("shell"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	db, err := openDB(filepath.Join(t.TempDir(), "private", "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	mux := http.NewServeMux()
	if err = installChromeOSBridge(db, mux); err != nil {
		t.Fatal(err)
	}
	installConnections(mux, "test", "", "")
	session, err := newBrowserSession()
	if err != nil {
		t.Fatal(err)
	}
	const host = "127.0.0.1:18842"
	h, err := (&Server{db: db, token: "test", addrHost: host}).chromeOSHandler(root, session, mux)
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		path  string
		auth  bool
		token string
		want  int
	}{
		{"/api/connections/odoo", false, "test", 401},
		{"/api/connections/odoo", true, "", 403},
		{"/api/connections/odoo", true, "test", 503},
		{"/api/connections/google", true, "test", 404},
		{"/api/hour-commit", true, "test", 404},
		{"/api/recovery/export", true, "test", 404},
	} {
		req := httptest.NewRequest("POST", "http://"+host+tc.path, nil)
		if tc.auth {
			req.AddCookie(&http.Cookie{Name: session.name, Value: session.secret})
		}
		req.Header.Set("X-Scratchpad", tc.token)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != tc.want {
			t.Errorf("%s got %d want %d", tc.path, w.Code, tc.want)
		}
	}
	for _, c := range []struct {
		path   string
		auth   bool
		status int
	}{
		{"/index.html", false, 200}, {"/api/chromeos/session", false, 401}, {"/api/chromeos/session", true, 200}, {"/api/hour-commit", true, 404},
	} {
		req := httptest.NewRequest("GET", "http://"+host+c.path, nil)
		if c.auth {
			req.AddCookie(&http.Cookie{Name: session.name, Value: session.secret})
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != c.status {
			t.Errorf("%s auth=%v got %d", c.path, c.auth, w.Code)
		}
	}
}
