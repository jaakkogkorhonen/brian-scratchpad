package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestSettingsPersistPerProfile(t *testing.T) {
	dir := t.TempDir()
	if err := os.Chmod(dir, 0700); err != nil {
		t.Fatal(err)
	}
	db, err := openDB(dir + "/settings.db")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	routes := http.NewServeMux()
	installSettings(routes, db, "session")
	request := func(method, profile, body string) *httptest.ResponseRecorder {
		t.Setenv("SCRATCHPAD_PROFILE", profile)
		r := httptest.NewRequest(method, "/api/settings", strings.NewReader(body))
		r.Header.Set("X-Scratchpad", "session")
		w := httptest.NewRecorder()
		routes.ServeHTTP(w, r)
		return w
	}
	if w := request("PUT", "alpha", `{"giteaRepo":"https://gitea.example/team/scratchpad-drive.git"}`); w.Code != 200 {
		t.Fatalf("save: %d %s", w.Code, w.Body.String())
	}
	if w := request("GET", "beta", ""); w.Code != 200 || strings.Contains(w.Body.String(), "scratchpad-drive.git") {
		t.Fatalf("profile isolation: %d %s", w.Code, w.Body.String())
	}
	if w := request("GET", "alpha", ""); w.Code != 200 || !strings.Contains(w.Body.String(), "scratchpad-drive.git") {
		t.Fatalf("read: %d %s", w.Code, w.Body.String())
	}
	if w := request("PUT", "alpha", `{"giteaRepo":"https://user:secret@gitea.example/team/private.git"}`); w.Code != 400 || strings.Contains(w.Body.String(), "secret") {
		t.Fatalf("credential URL accepted or leaked: %d %s", w.Code, w.Body.String())
	}
}

func TestSettingsRequiresSession(t *testing.T) {
	dir := t.TempDir()
	if err := os.Chmod(dir, 0700); err != nil {
		t.Fatal(err)
	}
	db, err := openDB(dir + "/settings.db")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	routes := http.NewServeMux()
	installSettings(routes, db, "session")
	r := httptest.NewRequest("GET", "/api/settings", nil)
	w := httptest.NewRecorder()
	routes.ServeHTTP(w, r)
	if w.Code != 403 {
		t.Fatalf("unauthenticated settings read: %d", w.Code)
	}
}

func TestSettingsRemoteRequiresHTTPS(t *testing.T) {
	for _, value := range []string{"http://gitea.example/team/repo.git", "https://user@gitea.example/team/repo.git", "https://gitea.example/team/repo.git?token=x", "file:///tmp/repo"} {
		if _, err := normalizeSettingsRemote(value); err == nil {
			t.Errorf("accepted %q", value)
		}
	}
	if got, err := normalizeSettingsRemote(" https://gitea.example/team/scratchpad-drive "); err != nil || got != "https://gitea.example/team/scratchpad-drive.git" {
		t.Fatalf("normalization: %q, %v", got, err)
	}
	if got, err := normalizeSettingsRemote("http://localhost:3000/team/scratchpad-drive.git"); err != nil || got != "http://localhost:3000/team/scratchpad-drive.git" {
		t.Fatalf("local Gitea normalization: %q, %v", got, err)
	}
}

func TestSettingsDefaultProfileName(t *testing.T) {
	old, ok := os.LookupEnv("SCRATCHPAD_PROFILE")
	t.Cleanup(func() {
		if ok {
			_ = os.Setenv("SCRATCHPAD_PROFILE", old)
		} else {
			_ = os.Unsetenv("SCRATCHPAD_PROFILE")
		}
	})
	_ = os.Unsetenv("SCRATCHPAD_PROFILE")
	if settingsProfile() != "default" {
		t.Fatal("unset profile should use default")
	}
}

func TestDisabledRepoDoesNotFallBack(t *testing.T) {
	t.Setenv("SCRATCHPAD_PROFILE", "")
	t.Setenv("SCRATCHPAD_DRIVE_REMOTE", "https://gitea.example/legacy/scratchpad-drive.git")
	s, _ := testServer(t)
	if err := installSettings(http.NewServeMux(), s.db, "session"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.db.Exec("INSERT INTO user_settings VALUES('default','')"); err != nil {
		t.Fatal(err)
	}
	if _, err := driveRemoteForDB(s.db); err == nil {
		t.Fatal("disabled remote selected")
	}
}
