package main

import (
	"bufio"
	"context"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

// Only the launcher selects executables. No command, credential or path crosses the UI.
func installConnections(mux *http.ServeMux, token, google, odoo string) {
	busy := make(chan struct{}, 1)
	installConnectionState(mux, token, google, odoo, busy)
	mux.HandleFunc("POST /api/connections/{provider}", func(w http.ResponseWriter, r *http.Request) {
		if token == "" || r.Header.Get("X-Scratchpad") != token {
			http.Error(w, "unauthorized", 403)
			return
		}
		var helper string
		var args []string
		var failure string
		prefix := "https://gateway.test.gcp.gapps.fi/authorize?"
		loginError := "Tarkista yhteys Odoo-testiyhdyskäytävään ja yritä uudelleen."
		switch r.PathValue("provider") {
		case "drive":
			helper = os.Getenv("SCRATCHPAD_DRIVE_HELPER")
			args = []string{"--login"}
			prefix = "https://accounts.google.com/o/oauth2/"
			failure = "Drive-kirjautuminen ei käynnistynyt. Tarkista Google-asiakastiedosto ja Python-ympäristö."
			loginError = failure
		case "google":
			helper = google
			failure = "Google-yhteys ei onnistunut. Tarkista kalenterin asiakastiedosto ja lukuvaltuutus."
		case "odoo":
			helper = odoo
			args = []string{"--login"}
			failure = "Odoo-kirjautuminen ei onnistunut. Tarkista testiyhdyskäytävän yhteys ja yritä uudelleen."
		default:
			http.NotFound(w, r)
			return
		}
		if !filepath.IsAbs(helper) {
			writeJSON(w, 503, map[string]string{"message": "Käynnistä Scratchpad yhteyksien käynnistimellä."})
			return
		}
		release := true
		select {
		case busy <- struct{}{}:
			defer func() {
				if release {
					<-busy
				}
			}()
		default:
			writeJSON(w, 409, map[string]string{"message": "Kirjautuminen on jo käynnissä."})
			return
		}
		if len(args) > 0 {
			ctx, cancel := context.WithTimeout(context.Background(), 4*time.Minute)
			cmd := exec.CommandContext(ctx, helper, args...)
			cmd.Env = append(os.Environ(), "SCRATCHPAD_LOGIN_IN_TAB=1")
			pipe, err := cmd.StdoutPipe()
			if err != nil || cmd.Start() != nil {
				cancel()
				writeJSON(w, 502, map[string]string{"message": failure})
				return
			}
			link, err := bufio.NewReader(pipe).ReadString('\n')
			if r.PathValue("provider") == "odoo" && strings.TrimSpace(link) == "callback-unavailable" {
				loginError = "Odoon kirjautumisporttia ei saatu avattua. Sulje porttia käyttävä sovellus kirjautumisen ajaksi ja valitse Kirjaudu Odoohon uudelleen. Oletusportti on 18766."
			}
			if err != nil || !strings.HasPrefix(link, prefix) {
				cancel()
				cmd.Wait()
				writeJSON(w, 502, map[string]string{"message": loginError})
				return
			}
			release = false
			go func() { defer cancel(); defer func() { <-busy }(); cmd.Wait() }()
			writeJSON(w, 200, map[string]string{"authorize": strings.TrimSpace(link)})
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 21*time.Minute)
		defer cancel()
		if err := exec.CommandContext(ctx, helper, args...).Run(); err != nil {
			writeJSON(w, 502, map[string]string{"message": failure})
			return
		}
		writeJSON(w, 200, map[string]bool{"authorized": true})
	})
}
