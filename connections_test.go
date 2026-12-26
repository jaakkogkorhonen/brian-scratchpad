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

func TestLocalConnectionsIsolated(t *testing.T) {
	root := t.TempDir()
	t.Setenv("SCRATCHPAD_GOOGLE_CONFIG", root)
	t.Setenv("XDG_STATE_HOME", t.TempDir())
	mux := http.NewServeMux()
	installConnections(mux, "session", "/bin/sh", "/bin/sh")
	request := func(method, path, key string, code int) string {
		r := httptest.NewRequest(method, "/api/connections"+path, nil)
		r.Header.Set("X-Scratchpad", key)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != code || strings.Contains(w.Body.String(), "PRIVATE") {
			t.Fatal(w.Code)
		}
		return w.Body.String()
	}
	request("GET", "", "", 403)
	if strings.Contains(request("GET", "", "session", 200), `"saved":true`) {
		t.Fatal("not clean")
	}
	for _, file := range []string{"calendar-user.json", "drive-user.json", "calendar-client.json"} {
		if err := os.WriteFile(filepath.Join(root, file), []byte("PRIVATE"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	request("POST", "/google/disconnect", "", 403)
	request("POST", "/other/disconnect", "session", 404)
	if strings.Count(request("GET", "", "session", 200), `"saved":true`) != 2 {
		t.Fatal("expected two grants")
	}
	request("POST", "/google/disconnect", "session", 200)
	if _, err := os.Stat(filepath.Join(root, "calendar-user.json")); !os.IsNotExist(err) {
		t.Fatal("still linked")
	}
	for _, file := range []string{"drive-user.json", "calendar-client.json"} {
		if _, err := os.Stat(filepath.Join(root, file)); err != nil {
			t.Fatal(err)
		}
	}
}

func TestOdooCallbackUnavailable(t *testing.T) {
	path := filepath.Join(t.TempDir(), "login")
	if err := os.WriteFile(path, []byte("#!/bin/sh\necho callback-unavailable\nexit 1\n"), 0700); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	installConnections(mux, "session", "", path)
	request := httptest.NewRequest("POST", "/api/connections/odoo", nil)
	request.Header.Set("X-Scratchpad", "session")
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, request)
	if w.Code != 502 || !strings.Contains(w.Body.String(), "kirjautumisporttia") {
		t.Fatal(w.Body)
	}
}
