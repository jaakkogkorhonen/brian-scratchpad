package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"os"
	"strings"
)

var buildVersion = "dev"

type settingsValue struct {
	Version   string `json:"version,omitempty"`
	Profile   string `json:"profile"`
	GiteaRepo string `json:"giteaRepo"`
}

func settingsProfile() string {
	name := strings.TrimSpace(os.Getenv("SCRATCHPAD_PROFILE"))
	if name == "" {
		return "default"
	}
	return name
}

func installSettings(mux *http.ServeMux, db *sql.DB, token string) error {
	if _, err := db.Exec(`CREATE TABLE IF NOT EXISTS user_settings(profile TEXT PRIMARY KEY, gitea_repo TEXT NOT NULL DEFAULT '')`); err != nil {
		return err
	}
	mux.HandleFunc("GET /api/settings", func(w http.ResponseWriter, r *http.Request) {
		if !authorizedSettings(w, r, token) {
			return
		}
		writeSettings(w, db)
	})
	mux.HandleFunc("PUT /api/settings", func(w http.ResponseWriter, r *http.Request) {
		if !authorizedSettings(w, r, token) {
			return
		}
		defer r.Body.Close()
		var value settingsValue
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
		dec.DisallowUnknownFields()
		if dec.Decode(&value) != nil {
			http.Error(w, "invalid request", http.StatusBadRequest)
			return
		}
		remote, err := normalizeSettingsRemote(value.GiteaRepo)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"message": err.Error()})
			return
		}
		_, err = db.Exec(`INSERT INTO user_settings(profile,gitea_repo) VALUES(?,?) ON CONFLICT(profile) DO UPDATE SET gitea_repo=excluded.gitea_repo`, settingsProfile(), remote)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"message": "Asetusten tallennus epäonnistui."})
			return
		}
		writeSettings(w, db)
	})
	return nil
}

func authorizedSettings(w http.ResponseWriter, r *http.Request, token string) bool {
	if token == "" || r.Header.Get("X-Scratchpad") != token {
		http.Error(w, "unauthorized", http.StatusForbidden)
		return false
	}
	return true
}

func writeSettings(w http.ResponseWriter, db *sql.DB) {
	value := settingsValue{Profile: settingsProfile(), Version: buildVersion}
	err := db.QueryRow(`SELECT gitea_repo FROM user_settings WHERE profile=?`, value.Profile).Scan(&value.GiteaRepo)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"message": "Asetuksia ei saatu luettua."})
		return
	}
	writeJSON(w, http.StatusOK, value)
}

func normalizeSettingsRemote(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "", nil
	}
	u, err := url.Parse(raw)
	localHTTP := err == nil && u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1" || u.Hostname() == "::1")
	if err != nil || (u.Scheme != "https" && !localHTTP) || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return "", errors.New("Anna yksityisen Gitea-repositorion HTTPS-osoite ilman tunnuksia. Paikallinen Gitea voi käyttää HTTP:tä.")
	}
	parts := strings.Split(strings.Trim(u.Path, "/"), "/")
	if len(parts) != 2 || !driveComponent.MatchString(parts[0]) || strings.TrimSuffix(parts[1], ".git") != "scratchpad-drive" {
		return "", errors.New("Anna Scratchpadin yksityisen repositorion osoite muodossa https://gitea.example/omistaja/scratchpad-drive.git.")
	}
	u.Path = "/" + parts[0] + "/" + strings.TrimSuffix(parts[1], ".git") + ".git"
	return strings.TrimSuffix(u.String(), "/"), nil
}

func storedDriveRemote(db *sql.DB) (string, error) {
	var raw string
	err := db.QueryRow(`SELECT gitea_repo FROM user_settings WHERE profile=?`, settingsProfile()).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return "", sql.ErrNoRows
	}
	if err != nil {
		return "", err
	}
	return normalizeSettingsRemote(raw)
}

func driveRemoteForDB(db *sql.DB) (string, error) {
	remote, err := storedDriveRemote(db)
	if err == nil {
		if remote == "" {
			return "", errors.New("Gitea-yhteys on poistettu käytöstä.")
		}
		return remote, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return "", err
	}
	if strings.TrimSpace(os.Getenv("SCRATCHPAD_PROFILE")) != "" {
		return "", errors.New("Yhdistä tämän profiilin yksityinen Gitea-repositorio Yhteydet-asetuksissa.")
	}
	return driveRemote()
}
