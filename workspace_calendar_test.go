package main

import (
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
)

func TestWorkspaceCalendarUsesOnlyLocalSnapshot(t *testing.T) {
	db, err := openDB(filepath.Join(t.TempDir(), "private", "local.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	mux := http.NewServeMux()
	installCalendar(mux, db, "token")
	installWorkspaceCalendar(mux, db, "token")
	_, err = db.Exec(`INSERT INTO calendar_days VALUES ('2027-02-02','2027-01-30T12:05:00Z');
 INSERT INTO calendar_events VALUES ('2027-02-02','event','Kokous','2027-02-02','2027-02-03','',1,'[]');`)
	if err != nil {
		t.Fatal(err)
	}
	for _, token := range []string{"", "token"} {
		req := httptest.NewRequest("GET", "/api/workspace/calendar", nil)
		req.Header.Set("X-Scratchpad", token)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, req)
		if token == "" {
			if w.Code != 403 {
				t.Fatal(w.Code)
			}
			continue
		}
		if w.Code != 200 || !strings.Contains(w.Body.String(), "Kokous") || !strings.Contains(w.Body.String(), "2027-01-30") {
			t.Fatal(w.Code, w.Body.String())
		}
	}
}
