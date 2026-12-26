package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// userProfile describes the isolated on-disk state selected for this process.
// The empty profile name keeps the historical installation paths unchanged.
type userProfile struct {
	Name            string
	Named           bool
	DataDir         string
	GoogleConfigDir string
	StateHome       string
	HomeDir         string
	GiteaConfig     string
}

var profileNameRE = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`)

// applyUserProfile must run before opening a database or starting helpers. For
// named profiles it sets each helper's documented environment path to a
// profile-specific directory, preventing accidental reads from default files.
func applyUserProfile() (userProfile, error) {
	name := os.Getenv("SCRATCHPAD_PROFILE")
	if name == "" {
		return userProfile{Name: "default"}, nil
	}
	if err := validateProfileName(name); err != nil {
		return userProfile{}, fmt.Errorf("invalid SCRATCHPAD_PROFILE name: %w", err)
	}
	name = strings.ToLower(name) // macOS filesystems are commonly case-insensitive.
	base, err := os.UserConfigDir()
	if err != nil {
		return userProfile{}, fmt.Errorf("resolve user config directory: %w", err)
	}
	return applyProfileAt(base, name)
}

func applyProfileAt(base, name string) (userProfile, error) {
	if err := validateProfileName(name); err != nil {
		return userProfile{}, err
	}
	name = strings.ToLower(name)
	base, err := filepath.Abs(base)
	if err != nil {
		return userProfile{}, err
	}
	if err := os.MkdirAll(base, 0700); err != nil {
		return userProfile{}, err
	}
	base, err = filepath.EvalSymlinks(base)
	if err != nil {
		return userProfile{}, fmt.Errorf("resolve profile base: %w", err)
	}
	shared := filepath.Join(base, "brian-scratchpad")
	profiles := filepath.Join(shared, "profiles")
	if err := ensureProfileDir(shared, false); err != nil {
		return userProfile{}, err
	}
	if err := ensureProfileDir(profiles, true); err != nil {
		return userProfile{}, err
	}
	root, err := filepath.Abs(filepath.Join(profiles, name))
	if err != nil {
		return userProfile{}, err
	}
	p := userProfile{
		Name:            name,
		Named:           true,
		DataDir:         filepath.Join(root, "data"),
		GoogleConfigDir: filepath.Join(root, "google"),
		StateHome:       filepath.Join(root, "state"),
		HomeDir:         root,
		GiteaConfig:     filepath.Join(root, "gitea", "config.json"),
	}
	for _, dir := range []string{root, p.DataDir, p.GoogleConfigDir, p.StateHome, filepath.Dir(p.GiteaConfig)} {
		if err := ensureProfileDir(dir, true); err != nil {
			return userProfile{}, err
		}
	}
	for key, value := range map[string]string{
		"SCRATCHPAD_DATA_DIR":      p.DataDir,
		"SCRATCHPAD_GOOGLE_CONFIG": p.GoogleConfigDir,
		"XDG_STATE_HOME":           p.StateHome,
		"SCRATCHPAD_GITEA_CONFIG":  p.GiteaConfig,
	} {
		if err := os.Setenv(key, value); err != nil {
			return userProfile{}, fmt.Errorf("set profile environment: %w", err)
		}
	}
	for _, key := range []string{"BRAIN_BIN", "SCRATCHPAD_DRIVE_REMOTE", "SCRATCHPAD_GITEA_URL", "SCRATCHPAD_GITEA_OWNER"} {
		if err := os.Unsetenv(key); err != nil {
			return userProfile{}, fmt.Errorf("clear inherited profile setting: %w", err)
		}
	}
	if err := os.Setenv("SCRATCHPAD_PROFILE", name); err != nil {
		return userProfile{}, fmt.Errorf("canonicalize SCRATCHPAD_PROFILE: %w", err)
	}
	return p, nil
}

func ensureProfileDir(path string, private bool) error {
	info, err := os.Lstat(path)
	if errors.Is(err, os.ErrNotExist) {
		if err = os.Mkdir(path, 0o700); err == nil {
			info, err = os.Lstat(path)
		}
	}
	if err != nil {
		return fmt.Errorf("create profile directory: %w", err)
	}
	if info.Mode()&os.ModeSymlink != 0 || !info.IsDir() {
		return fmt.Errorf("profile path is not a real directory: %s", path)
	}
	if private {
		if err := os.Chmod(path, 0o700); err != nil {
			return fmt.Errorf("protect profile directory: %w", err)
		}
	}
	return nil
}

func validateProfileName(name string) error {
	if name == "" {
		return nil
	}
	if !profileNameRE.MatchString(name) || name == "." || name == ".." {
		return errors.New("profile name must be 1–64 letters, numbers, dots, underscores, or hyphens and start with a letter or number")
	}
	return nil
}
