package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestBrowserSessionIsolation(t *testing.T) {
	a, _ := newBrowserSession()
	b, _ := newBrowserSession()
	code := a.code
	request := func(s *browserSession, method, path, origin string, c *http.Cookie) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, "http://127.0.0.1:18786"+path, strings.NewReader("code="+code))
		r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		r.Header.Set("Origin", origin)
		if c != nil {
			r.AddCookie(c)
		}
		w := httptest.NewRecorder()
		s.protect(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(204) })).ServeHTTP(w, r)
		return w
	}
	origin := "http://127.0.0.1:18786"
	if request(a, "GET", "/api/state", "", nil).Code != 401 || request(a, "POST", "/unlock", "http://localhost:9999", nil).Code == 303 {
		t.Fatal("unbound access")
	}
	w := request(a, "POST", "/unlock", origin, nil)
	if w.Code != 303 || len(w.Result().Cookies()) != 1 {
		t.Fatal("unlock")
	}
	c := w.Result().Cookies()[0]
	if !c.HttpOnly || c.SameSite != http.SameSiteStrictMode || request(a, "POST", "/unlock", origin, nil).Code == 303 {
		t.Fatal("cookie or reuse")
	}
	if request(a, "GET", "/api/state", "", c).Code != 204 || request(b, "GET", "/api/state", "", c).Code != 401 {
		t.Fatal("cross-profile access")
	}
}
