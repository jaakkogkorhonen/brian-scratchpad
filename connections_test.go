package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestLoginRoutes(t *testing.T) {
	dir := t.TempDir()
	helper := func(name, script string) string {
		path := filepath.Join(dir, name)
		if err := os.WriteFile(path, []byte("#!/bin/sh\necho PRIVATE\n"+script), 0700); err != nil {
			t.Fatal(err)
		}
		return path
	}
	mux := http.NewServeMux()
	installConnections(mux, "session", helper("google", `test "$#" = 0`), helper("odoo", `test "$#" = 1 && test "$1" = --login`))
	for _, c := range []struct {
		method, name, token string
		want                int
	}{{"POST", "google", "", 403}, {"GET", "odoo", "session", 405}, {"POST", "other", "session", 404}, {"POST", "google", "session", 200}, {"POST", "odoo", "session", 502}} {
		r := httptest.NewRequest(c.method, "/api/connections/"+c.name, strings.NewReader(`{"action":"commit"}`))
		r.Header.Set("X-Scratchpad", c.token)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != c.want || strings.Contains(w.Body.String(), "PRIVATE") {
			t.Errorf("%s %d", c.name, w.Code)
		}
	}
}

func TestOdooLoginUsesCurrentProfile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "login")
	if err := os.WriteFile(path, []byte(`#!/bin/sh
test "$1" = --login && test "$SCRATCHPAD_LOGIN_IN_TAB" = 1 || exit 1
echo 'https://gateway.test.gcp.gapps.fi/authorize?response_type=code'
echo PRIVATE
`), 0700); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	installConnections(mux, "session", "", path)
	r := httptest.NewRequest("POST", "/api/connections/odoo", nil)
	r.Header.Set("X-Scratchpad", "session")
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	if w.Code != 200 || !strings.Contains(w.Body.String(), "/authorize?response_type=code") || strings.Contains(w.Body.String(), "PRIVATE") {
		t.Fatal("unexpected OAuth response")
	}
}
