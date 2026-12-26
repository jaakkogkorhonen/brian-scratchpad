package main

import (
	"context"
	"database/sql"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

// Export through a private, temporary file. The SQLite backup API captures
// committed WAL pages even with the workspace open.
func installRecovery(mux *http.ServeMux, token, dir, base string) {
	mux.HandleFunc("POST /api/recovery/export", func(w http.ResponseWriter, r *http.Request) {
		if !authorizedSettings(w, r, token) {
			return
		}
		tmp, err := os.MkdirTemp(dir, ".export-")
		if err != nil {
			dailyError(w, 507, "Varmistukselle ei saatu tilaa.")
			return
		}
		defer os.RemoveAll(tmp)
		path := filepath.Join(tmp, "scratchpad.db")
		if BackupDatabase(r.Context(), filepath.Join(dir, "scratchpad.db"), path) != nil {
			dailyError(w, 500, "Varmistus epäonnistui. Tarkista levytila ja yritä uudelleen.")
			return
		}
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Disposition", "attachment; filename=scratchpad.db")
		http.ServeFile(w, r, path)
	})
	mux.HandleFunc("POST /api/recovery/restore", func(w http.ResponseWriter, r *http.Request) {
		if !authorizedSettings(w, r, token) {
			return
		}
		name := strings.ToLower(r.URL.Query().Get("profile"))
		if name == "" || name == "default" || validateProfileName(name) != nil {
			dailyError(w, 400, "Anna uusi työtilan nimi. Käytä kirjaimia a–z ja numeroita.")
			return
		}
		err := restoreNewProfile(r.Context(), base, name, r.Body)
		if errors.Is(err, os.ErrExist) {
			dailyError(w, 409, "Työtila on jo olemassa. Valitse uusi nimi.")
			return
		}
		if err != nil {
			dailyError(w, 400, "Palautus epäonnistui. Tarkista Mac-varmistus ja vapaa levytila.")
			return
		}
		writeJSON(w, 200, map[string]string{"profile": name})
	})
}

func restoreNewProfile(ctx context.Context, base, name string, src io.Reader) error {
	shared := filepath.Join(base, "brian-scratchpad")
	profiles := filepath.Join(shared, "profiles")
	if err := ensureProfileDir(shared, false); err != nil {
		return err
	}
	if err := ensureProfileDir(profiles, true); err != nil {
		return err
	}
	root := filepath.Join(profiles, name)
	if _, err := os.Lstat(root); err == nil {
		return os.ErrExist
	} else if !os.IsNotExist(err) {
		return err
	}
	tmp, err := os.MkdirTemp(profiles, ".restore-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(tmp)
	input := filepath.Join(tmp, "input.db")
	f, err := os.OpenFile(input, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	_, err = io.Copy(f, src)
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	data := filepath.Join(tmp, "data")
	if err = RestoreDatabase(ctx, input, data); err != nil {
		return err
	}
	// Only the destination copy changes. A single-profile backup carries
	// its Gitea address under the original profile name.
	path := filepath.Join(data, "scratchpad.db")
	db, err := sql.Open("sqlite", sqliteURI(path, "mode=rw"))
	if err != nil {
		return err
	}
	err = rebindSettings(ctx, db, name)
	closeErr = db.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	if err = verifyDatabase(ctx, path); err != nil {
		return err
	}
	if err = os.Mkdir(root, 0700); err != nil {
		return err
	}
	if err = os.Rename(data, filepath.Join(root, "data")); err != nil {
		_ = os.Remove(root)
		return err
	}
	return nil
}

func rebindSettings(ctx context.Context, db *sql.DB, name string) error {
	var n int
	if err := db.QueryRowContext(ctx, "SELECT count(*) FROM sqlite_schema WHERE type='table' AND name='user_settings'").Scan(&n); err != nil || n == 0 {
		return err
	}
	if err := db.QueryRowContext(ctx, "SELECT count(*) FROM user_settings").Scan(&n); err != nil {
		return err
	}
	if n > 1 {
		return errors.New("ambiguous profile")
	}
	_, err := db.ExecContext(ctx, "UPDATE user_settings SET profile=?", name)
	return err
}
