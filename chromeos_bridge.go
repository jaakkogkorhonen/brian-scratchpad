package main

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// The bridge is a single-user connector. The PWA shell is public, never the API.
// An authenticated user can only request a source operation, not general access
// to the Mac application's workspace or its timesheet commit endpoint.
func (s *Server) chromeOSHandler(root string, session *browserSession, sources *http.ServeMux) (http.Handler, error) {
	if !filepath.IsAbs(root) {
		return nil, fmt.Errorf("ChromeOS assets require an absolute path")
	}
	for _, name := range []string{"index.html", "sw.js", "connections.js", "sqlite3.wasm"} {
		if name == "sqlite3.wasm" {
			name = "vendor/sqlite3.wasm"
		}
		if info, err := os.Stat(filepath.Join(root, name)); err != nil || !info.Mode().IsRegular() {
			return nil, fmt.Errorf("missing ChromeOS asset %s", name)
		}
	}
	var identity string
	if err := s.db.QueryRow("SELECT identity FROM chromeos_identity WHERE singleton=1").Scan(&identity); err != nil {
		return nil, err
	}
	webGoogle := os.Getenv("SCRATCHPAD_GOOGLE_WEB_CLIENT_ID")
	scoped := http.NewServeMux()
	scoped.HandleFunc("GET /api/chromeos/nonworking", s.chromeOSDays)
	scoped.HandleFunc("POST /api/chromeos/logout", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Scratchpad") != s.token {
			http.Error(w, "unauthorized", 401)
			return
		}
		http.SetCookie(w, &http.Cookie{Name: session.name, Path: "/", HttpOnly: true, SameSite: http.SameSiteStrictMode, MaxAge: -1})
		w.WriteHeader(204)
	})
	if webGoogle != "" {
		scoped.Handle("POST /api/chromeos/google", s.browserGoogle(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(204) })))
	}
	scoped.HandleFunc("GET /api/chromeos/session", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, map[string]string{"identity": identity, "token": s.token, "webGoogle": webGoogle})
	})
	for _, route := range []string{"POST /api/connections/odoo", "GET /api/chromeos/hours", "GET /api/calendar", "POST /api/calendar/refresh", "POST /api/drive", "POST /api/local-catalog"} {
		var handler http.Handler = sources
		if webGoogle != "" && (strings.Contains(route, "calendar") || strings.Contains(route, "drive")) {
			handler = s.browserGoogle(handler)
		}
		scoped.Handle(route, handler)
	}
	secured := session.protect(scoped)
	assets := http.FileServer(http.Dir(root))
	return s.guard(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") {
			w.Header().Set("Cache-Control", "no-store")
		}
		if r.URL.Path == "/unlock" || strings.HasPrefix(r.URL.Path, "/api/") {
			secured.ServeHTTP(w, r)
			return
		}
		if r.Method != "GET" && r.Method != "HEAD" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'self'; object-src 'none'")
		w.Header().Set("Cache-Control", "no-cache")
		// Avoid net/http's index.html redirect. A cached redirect cannot be
		// replayed for a navigation whose redirect mode is manual.
		if r.URL.Path == "/index.html" {
			r = r.Clone(r.Context())
			r.URL.Path = "/"
		}
		assets.ServeHTTP(w, r)
	})), nil
}

func installChromeOSBridge(db *sql.DB, mux *http.ServeMux) error {
	// Random persistent binding, unrelated to a person's name or credentials.
	id, err := newToken()
	if err != nil {
		return err
	}
	if _, err = db.Exec("CREATE TABLE IF NOT EXISTS chromeos_identity(singleton INTEGER PRIMARY KEY CHECK(singleton=1),identity TEXT NOT NULL,google TEXT NOT NULL DEFAULT '')"); err != nil {
		return err
	}
	if _, err = db.Exec("INSERT OR IGNORE INTO chromeos_identity(singleton,identity) VALUES(1,?)", id); err != nil {
		return err
	}
	installChromeOSHours(mux, db)
	return nil
}

type googleAccessKey struct{}

func googleAccess(ctx context.Context) string {
	v, _ := ctx.Value(googleAccessKey{}).(string)
	return v
}

// Validate the Drive permission ID with Google before any account-scoped
// operation. A browser grant never replaces a different profile's identity.
func (s *Server) browserGoogle(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/drive" {
			raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 8<<20))
			var action driveAction
			if err != nil || json.Unmarshal(raw, &action) != nil {
				http.Error(w, "invalid action", 400)
				return
			}
			r.Body = io.NopCloser(bytes.NewReader(raw))
			switch action.Action {
			case "list", "open", "read", "draft", "save", "rebase":
				next.ServeHTTP(w, r)
				return
			}
		}
		token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || token == "" || r.Header.Get("X-Scratchpad") != s.token {
			http.Error(w, "Google sign-in required", 401)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()
		req, _ := http.NewRequestWithContext(ctx, "GET", "https://www.googleapis.com/drive/v3/about?fields=user(permissionId)", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		client := http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
		res, err := client.Do(req)
		if err != nil {
			http.Error(w, "Google unavailable", 502)
			return
		}
		defer res.Body.Close()
		var about struct{ User struct{ PermissionID string } }
		if res.StatusCode != 200 || json.NewDecoder(io.LimitReader(res.Body, 16384)).Decode(&about) != nil || about.User.PermissionID == "" {
			http.Error(w, "Google account unavailable", 401)
			return
		}
		account := about.User.PermissionID
		result, err := s.db.ExecContext(ctx, `UPDATE chromeos_identity SET google=? WHERE singleton=1 AND (google='' OR google=?) AND NOT EXISTS(SELECT 1 FROM drive_state WHERE account<>?)`, account, account, account)
		if err != nil {
			http.Error(w, "account unavailable", 500)
			return
		}
		if n, err := result.RowsAffected(); err != nil || n != 1 {
			http.Error(w, "wrong account", 403)
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), googleAccessKey{}, token)))
	})
}

// Export only dates, without the event names or attendees of other days.
func (s *Server) chromeOSDays(w http.ResponseWriter, r *http.Request) {
	holidays, err := loadHolidays(r.Context(), s.db)
	if err != nil {
		http.Error(w, "calendar unavailable", 500)
		return
	}
	absences, err := loadAbsences(r.Context(), s.db)
	if err != nil {
		http.Error(w, "calendar unavailable", 500)
		return
	}
	days := map[string]bool{}
	for day := range holidays {
		days[day] = true
	}
	for _, a := range absences {
		start := a.start.In(time.Local)
		day := time.Date(start.Year(), start.Month(), start.Day(), 0, 0, 0, 0, time.Local)
		for n := 0; n < 730 && day.Before(a.end); n++ {
			if blocked, _ := absenceBlocks(day, []absence{a}); blocked {
				days[day.Format(time.DateOnly)] = true
			}
			day = day.AddDate(0, 0, 1)
		}
	}
	writeJSON(w, 200, days)
}
