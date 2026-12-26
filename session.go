package main

import (
	"crypto/subtle"
	"fmt"
	"net/http"
	"strings"
	"sync"
)

// The bootstrap code is shown only in the local launcher, never in the URL or
// the application state. All endpoints, even reads, require the browser session.
type browserSession struct {
	mu                 sync.Mutex
	code, secret, name string
}

func newBrowserSession() (*browserSession, error) {
	code, err := newToken()
	if err != nil {
		return nil, err
	}
	secret, err := newToken()
	if err != nil {
		return nil, err
	}
	return &browserSession{code: code[:16], secret: secret, name: "scratchpad-" + code[16:32]}, nil
}
func (s *browserSession) unlock(input string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.code == "" || subtle.ConstantTimeCompare([]byte(s.code), []byte(strings.TrimSpace(input))) != 1 {
		return false
	}
	s.code = ""
	return true
}
func (s *browserSession) protect(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "same-origin")
		if r.Method == "GET" && r.URL.Path == "/unlock.css" {
			next.ServeHTTP(w, r)
			return
		}
		if c, err := r.Cookie(s.name); err == nil && subtle.ConstantTimeCompare([]byte(c.Value), []byte(s.secret)) == 1 {
			next.ServeHTTP(w, r)
			return
		}
		if r.Method == "POST" && r.URL.Path == "/unlock" && r.Header.Get("Origin") == "http://"+r.Host {
			r.Body = http.MaxBytesReader(w, r.Body, 1024)
			if r.ParseForm() == nil && s.unlock(r.PostForm.Get("code")) {
				http.SetCookie(w, &http.Cookie{Name: s.name, Value: s.secret, HttpOnly: true, Path: "/", SameSite: http.SameSiteStrictMode})
				http.Redirect(w, r, "/", http.StatusSeeOther)
				return
			}
		}
		if r.URL.Path != "/" && r.URL.Path != "/unlock" {
			http.Error(w, "Avaa työtila käynnistimen kertakoodilla.", http.StatusUnauthorized)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		msg := ""
		if r.Method == "POST" {
			msg = "Koodi ei kelpaa tai se on jo käytetty."
		}
		fmt.Fprintf(w, `<!doctype html><html lang="fi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Avaa Scratchpad</title><link rel="stylesheet" href="/unlock.css"><main><small>OMA TYÖTILA</small><h1>Avaa Scratchpad</h1><p>Kirjoita käynnistimen näyttämä kertakoodi. Jos avasit työtilan jo toisessa selaimessa, saat uuden koodin käynnistämällä palvelun uudelleen.</p><form method="post" action="/unlock"><label>Kertakoodi <input name="code" type="password" autocomplete="one-time-code" autofocus required maxlength="16"></label> <button>Avaa työtila</button></form><p role="status">%s</p></main></html>`, msg)
	})
}
