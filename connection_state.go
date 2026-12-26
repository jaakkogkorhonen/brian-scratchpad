package main

import (
	"net/http"
	"os"
	"path/filepath"
)

func installConnectionState(mux *http.ServeMux, token, google, odoo string, busy chan struct{}) {
	home, err := os.UserHomeDir()
	if err != nil || !filepath.IsAbs(home) {
		return
	}
	root := os.Getenv("SCRATCHPAD_GOOGLE_CONFIG")
	if root == "" {
		root = filepath.Join(home, ".config", "brian-scratchpad", "google")
	}
	state := os.Getenv("XDG_STATE_HOME")
	if state == "" {
		state = filepath.Join(home, ".local", "state")
	}
	if !filepath.IsAbs(root) || !filepath.IsAbs(state) {
		return
	}
	files := map[string]string{
		"google": filepath.Join(root, "calendar-user.json"),
		"drive":  filepath.Join(root, "drive-user.json"),
		"odoo":   filepath.Join(state, "brian-scratchpad", "odoo-scratchpad-oauth.json"),
	}
	helpers := map[string]string{"google": google, "drive": os.Getenv("SCRATCHPAD_DRIVE_HELPER"), "odoo": odoo}
	present := func(path string) bool {
		info, e := os.Lstat(path)
		return e == nil && info.Mode().IsRegular() && info.Size() > 0
	}
	allowed := func(r *http.Request) bool { return token != "" && r.Header.Get("X-Scratchpad") == token }
	mux.HandleFunc("GET /api/connections", func(w http.ResponseWriter, r *http.Request) {
		if !allowed(r) {
			http.Error(w, "unauthorized", 403)
			return
		}
		result := map[string]map[string]bool{}
		for name, path := range files {
			helper := helpers[name]
			info, e := os.Stat(helper)
			result[name] = map[string]bool{"saved": present(path), "available": filepath.IsAbs(helper) && e == nil && info.Mode().IsRegular() && info.Mode().Perm()&0111 != 0,
				"configured": name == "odoo" || present(filepath.Join(root, "calendar-client.json")) || present(files["google"])}
		}
		w.Header().Set("Cache-Control", "no-store")
		writeJSON(w, 200, result)
	})
	mux.HandleFunc("POST /api/connections/{provider}/disconnect", func(w http.ResponseWriter, r *http.Request) {
		if !allowed(r) {
			http.Error(w, "unauthorized", 403)
			return
		}
		path, ok := files[r.PathValue("provider")]
		if !ok {
			http.NotFound(w, r)
			return
		}
		select {
		case busy <- struct{}{}:
			defer func() { <-busy }()
		default:
			writeJSON(w, 409, map[string]string{"message": "Kirjautuminen on kesken. Yritä sen jälkeen uudelleen."})
			return
		}
		info, e := os.Lstat(path)
		if e == nil && info.Mode().IsRegular() {
			e = os.Remove(path)
		} else if e == nil {
			e = os.ErrInvalid
		}
		if e != nil && !os.IsNotExist(e) {
			writeJSON(w, 500, map[string]string{"message": "Paikallista valtuutusta ei voitu poistaa."})
			return
		}
		writeJSON(w, 200, map[string]bool{"removed": true})
	})
}
