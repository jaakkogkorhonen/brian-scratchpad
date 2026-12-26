package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestApplyUserProfileDefaultPreservesLegacyEnvironment(t *testing.T) {
	t.Setenv("SCRATCHPAD_PROFILE", "")
	t.Setenv("SCRATCHPAD_DATA_DIR", "/legacy/data")
	t.Setenv("SCRATCHPAD_GOOGLE_CONFIG", "/legacy/google")
	t.Setenv("XDG_STATE_HOME", "/legacy/state")
	t.Setenv("SCRATCHPAD_GITEA_CONFIG", "/legacy/gitea.json")

	p, err := applyUserProfile()
	if err != nil {
		t.Fatal(err)
	}
	if p.Named || p.Name != "default" || p.DataDir != "" {
		t.Fatalf("default profile = %#v", p)
	}
	for key, want := range map[string]string{
		"SCRATCHPAD_DATA_DIR": "/legacy/data", "SCRATCHPAD_GOOGLE_CONFIG": "/legacy/google",
		"XDG_STATE_HOME": "/legacy/state", "SCRATCHPAD_GITEA_CONFIG": "/legacy/gitea.json",
	} {
		if got := os.Getenv(key); got != want {
			t.Errorf("%s = %q, want %q", key, got, want)
		}
	}
}

func TestApplyUserProfileUsesDedicatedPaths(t *testing.T) {
	base := t.TempDir()
	base, err := filepath.EvalSymlinks(base)
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("SCRATCHPAD_PROFILE", "alice-2")
	t.Setenv("BRAIN_BIN", "/other/profile/helper")
	for _, key := range []string{"SCRATCHPAD_DATA_DIR", "SCRATCHPAD_GOOGLE_CONFIG", "XDG_STATE_HOME", "SCRATCHPAD_GITEA_CONFIG"} {
		t.Setenv(key, "/legacy/should-not-be-used")
	}

	t.Setenv("SCRATCHPAD_DRIVE_REMOTE", "https://shared.example/other/repo.git")
	t.Setenv("SCRATCHPAD_GITEA_URL", "https://shared.example")
	t.Setenv("SCRATCHPAD_GITEA_OWNER", "shared")
	p, err := applyProfileAt(base, "Alice-2")
	if err != nil {
		t.Fatal(err)
	}
	wantRoot := filepath.Join(base, "brian-scratchpad", "profiles", "alice-2")
	if !p.Named || p.Name != "alice-2" || p.DataDir != filepath.Join(wantRoot, "data") ||
		p.GoogleConfigDir != filepath.Join(wantRoot, "google") || p.StateHome != filepath.Join(wantRoot, "state") ||
		p.GiteaConfig != filepath.Join(wantRoot, "gitea", "config.json") {
		t.Fatalf("profile paths = %#v", p)
	}
	for key, want := range map[string]string{
		"SCRATCHPAD_DATA_DIR": p.DataDir, "SCRATCHPAD_GOOGLE_CONFIG": p.GoogleConfigDir,
		"XDG_STATE_HOME": p.StateHome, "SCRATCHPAD_GITEA_CONFIG": p.GiteaConfig,
	} {
		if got := os.Getenv(key); got != want {
			t.Errorf("%s = %q, want %q", key, got, want)
		}
	}
	if os.Getenv("SCRATCHPAD_PROFILE") != "alice-2" {
		t.Fatalf("profile name was not canonicalized: %q", os.Getenv("SCRATCHPAD_PROFILE"))
	}
	for _, key := range []string{"BRAIN_BIN", "SCRATCHPAD_DRIVE_REMOTE", "SCRATCHPAD_GITEA_URL", "SCRATCHPAD_GITEA_OWNER"} {
		if got := os.Getenv(key); got != "" {
			t.Errorf("inherited %s was not cleared: %q", key, got)
		}
	}
	for _, dir := range []string{p.DataDir, p.GoogleConfigDir, p.StateHome, filepath.Dir(p.GiteaConfig)} {
		info, err := os.Stat(dir)
		if err != nil {
			t.Fatal(err)
		}
		if got := info.Mode().Perm(); got != 0o700 {
			t.Errorf("%s mode = %04o, want 0700", dir, got)
		}
	}
}

func TestApplyUserProfileRejectsSymlinkedProfileDirectory(t *testing.T) {
	base := t.TempDir()
	shared := filepath.Join(base, "brian-scratchpad")
	if err := os.Mkdir(shared, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(filepath.Join(shared, "profiles"), 0o700); err != nil {
		t.Fatal(err)
	}
	outside := t.TempDir()
	if err := os.Symlink(outside, filepath.Join(shared, "profiles", "alice")); err != nil {
		t.Fatal(err)
	}
	if _, err := applyProfileAt(base, "alice"); err == nil {
		t.Fatal("symlinked profile directory was accepted")
	}
}

func TestApplyUserProfileRejectsUnsafeNames(t *testing.T) {
	for _, name := range []string{"../outside", "a/b", " space", ".", "..", "a\\b", "x\n"} {
		t.Run(name, func(t *testing.T) {
			t.Setenv("SCRATCHPAD_PROFILE", name)
			if _, err := applyUserProfile(); err == nil {
				t.Fatalf("applyUserProfile(%q) succeeded", name)
			}
		})
	}
}
