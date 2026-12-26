package main

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func TestOdooMatchEndpointPersistsOnlyVersionMatchedDrafts(t *testing.T) {
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec("CREATE TABLE drafts(key TEXT PRIMARY KEY,version INTEGER NOT NULL,data TEXT NOT NULL)"); err != nil {
		t.Fatal(err)
	}
	key := "hours:2027-01-08"
	initial := `{"title":"day title","text":"Asiakas X · Katselmointi\nOdoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____"}`
	if _, err := db.Exec("INSERT INTO drafts VALUES(?,?,?)", key, 3, initial); err != nil {
		t.Fatal(err)
	}
	helper := filepath.Join(t.TempDir(), "odoo-helper")
	content := "#!/bin/sh\nprintf '%s' '{\"environment\":\"odoo_test\",\"owner\":{\"userId\":1,\"employeeId\":2,\"companyId\":3},\"projects\":[{\"id\":8,\"name\":\"PX\",\"customer\":{\"id\":3,\"name\":\"Asiakas X\"},\"tasks\":[{\"id\":9,\"name\":\"Katselmointi\",\"project\":{\"id\":8,\"name\":\"PX\"},\"closed\":false}]}]}'"
	if err := os.WriteFile(helper, []byte(content), 0700); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	installOdooMatch(mux, db, "secret", helper)
	req := httptest.NewRequest(http.MethodPost, "/api/odoo/match", strings.NewReader(`{"month":"2027-01","versions":{"hours:2027-01-08":3}}`))
	req.Header.Set("X-Scratchpad", "secret")
	res := httptest.NewRecorder()
	mux.ServeHTTP(res, req)
	if res.Code != http.StatusOK {
		t.Fatalf("status %d: %s", res.Code, res.Body.String())
	}
	var got struct {
		Matched int              `json:"matched"`
		Rows    []odooMatchedRow `json:"rows"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Matched != 1 || len(got.Rows) != 1 || got.Rows[0].Version != 4 {
		t.Fatalf("unexpected result: %#v", got)
	}
	var data map[string]any
	if err := json.Unmarshal(got.Rows[0].Data, &data); err != nil {
		t.Fatal(err)
	}
	if data["title"] != "day title" || !strings.Contains(data["text"].(string), "tehtävä Katselmointi [9]") {
		t.Fatalf("draft not preserved/matched: %#v", data)
	}
	var dbVersion int
	if err := db.QueryRow("SELECT version FROM drafts WHERE key=?", key).Scan(&dbVersion); err != nil || dbVersion != 4 {
		t.Fatalf("version=%d err=%v", dbVersion, err)
	}
	// The online result seeds the local catalog. Explicit offline reuse matches
	// from SQLite and persists the new version without calling the helper.
	offline := httptest.NewRequest(http.MethodPost, "/api/odoo/match", strings.NewReader(`{"month":"2027-01","offline":true,"versions":{"hours:2027-01-08":4}}`))
	offline.Header.Set("X-Scratchpad", "secret")
	offlineResponse := httptest.NewRecorder()
	mux.ServeHTTP(offlineResponse, offline)
	if offlineResponse.Code != http.StatusOK {
		t.Fatalf("offline status %d: %s", offlineResponse.Code, offlineResponse.Body.String())
	}
	var offlineResult struct {
		Offline bool             `json:"offline"`
		Rows    []odooMatchedRow `json:"rows"`
	}
	if err := json.Unmarshal(offlineResponse.Body.Bytes(), &offlineResult); err != nil {
		t.Fatal(err)
	}
	if !offlineResult.Offline || len(offlineResult.Rows) != 1 || offlineResult.Rows[0].Version != 4 {
		t.Fatalf("unexpected offline result: %#v", offlineResult)
	}
	var savedData string
	if err := db.QueryRow("SELECT data FROM drafts WHERE key=?", key).Scan(&savedData); err != nil || savedData != string(got.Rows[0].Data) {
		t.Fatalf("offline matching overwrote the draft: err=%v data=%s", err, savedData)
	}
	var resultVersion, resultMatched int
	if err := db.QueryRow("SELECT draft_version,matched FROM odoo_match_results WHERE month=? AND draft_key=?", "2027-01", key).Scan(&resultVersion, &resultMatched); err != nil || resultVersion != 4 || resultMatched != 1 {
		t.Fatalf("result was not persisted with source version: version=%d matched=%d err=%v", resultVersion, resultMatched, err)
	}

	// A new client that was not part of the cached query coverage cannot be
	// inferred from this catalog while offline.
	if _, err := db.Exec("UPDATE drafts SET data=? WHERE key=?", `{"text":"Asiakas Y · Katselmointi\nOdoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____"}`, key); err != nil {
		t.Fatal(err)
	}
	coverage := httptest.NewRequest(http.MethodPost, "/api/odoo/match", strings.NewReader(`{"month":"2027-01","offline":true,"versions":{"hours:2027-01-08":4}}`))
	coverage.Header.Set("X-Scratchpad", "secret")
	coverageResponse := httptest.NewRecorder()
	mux.ServeHTTP(coverageResponse, coverage)
	if coverageResponse.Code != http.StatusServiceUnavailable {
		t.Fatalf("coverage status %d: %s", coverageResponse.Code, coverageResponse.Body.String())
	}

	// A stale browser request is rejected before the helper is invoked.
	installOdooMatch(http.NewServeMux(), db, "secret", filepath.Join(t.TempDir(), "missing-helper"))
	stale := httptest.NewRequest(http.MethodPost, "/api/odoo/match", strings.NewReader(`{"month":"2027-01","versions":{"hours:2027-01-08":3}}`))
	stale.Header.Set("X-Scratchpad", "secret")
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, stale)
	if w.Code != http.StatusConflict {
		t.Fatalf("stale status %d", w.Code)
	}
}

func TestOdooQueriesUsesOnlyExplicitClientRows(t *testing.T) {
	text := "LUONNOS · päivämäärä\nViite · https://example.org\n13:00–14:00 · 60 min varaus\nAsiakas X · Teknisen ratkaisun katselmointi\nOdoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____\nTiimi · Sisäinen suunnittelu\nPelkkä työkuvaus ilman asiakasta\nAsiakas X · Toinen tehtävä"
	got := odooQueries(text)
	want := []string{"Asiakas X"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("queries = %#v, want %#v", got, want)
	}
}

func TestMatchHoursExactProjectAndUniqueOpenTask(t *testing.T) {
	projects := []odooProject{{ID: 8, Name: "Projektin nimi", Customer: odooRef{ID: 3, Name: "Asiakas X"}, Tasks: []odooTask{{ID: 9, Name: "Teknisen ratkaisun katselmointi", Project: odooRef{ID: 8}}}}}
	input := "13:00–14:00 · 60 min varaus\nAsiakas X · Teknisen ratkaisun katselmointi\nOdoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____"
	got, n, u := matchHours(input, projects)
	if n != 1 || u != 0 {
		t.Fatalf("counts = %d,%d", n, u)
	}
	if !strings.Contains(got, "alustava odoo_test: projekti Projektin nimi [8], tehtävä Teknisen ratkaisun katselmointi [9]") {
		t.Fatalf("missing suggestion: %q", got)
	}
	if !strings.Contains(got, "Toteutuneet minuutit ____") {
		t.Fatal("user minutes field was changed")
	}
	again, n, u := matchHours(got, projects)
	if again != got || n != 1 || u != 0 {
		t.Fatalf("not idempotent: counts=%d,%d\n%s", n, u, again)
	}
}

func TestMatchHoursNeverGuessesAcrossProjectsOrClosedTasks(t *testing.T) {
	projects := []odooProject{
		{ID: 1, Name: "Yksi", Customer: odooRef{Name: "Asiakas X"}, Tasks: []odooTask{{ID: 11, Name: "Sama tehtävä", Project: odooRef{ID: 2}}}},
		{ID: 2, Name: "Kaksi", Customer: odooRef{Name: "Asiakas Y"}, Tasks: []odooTask{{ID: 12, Name: "Suljettu tehtävä", Project: odooRef{ID: 2}, Closed: true}}},
	}
	input := "Asiakas X · Sama tehtävä\nOdoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____\nAsiakas Y · Suljettu tehtävä\nOdoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____"
	got, n, u := matchHours(input, projects)
	if n != 0 || u != 2 {
		t.Fatalf("counts = %d,%d", n, u)
	}
	if strings.Contains(got, "tehtävä [11]") || strings.Contains(got, "tehtävä [12]") {
		t.Fatalf("bad task suggestion: %q", got)
	}
	if strings.Count(got, "tehtävää ei täsmäytetty") != 2 {
		t.Fatalf("expected project-only suggestions: %q", got)
	}
}

func TestMatchHoursLeavesFieldsAloneWithoutUniqueProject(t *testing.T) {
	projects := []odooProject{{ID: 1, Customer: odooRef{Name: "Asiakas X"}}, {ID: 2, Customer: odooRef{Name: "Asiakas X"}}}
	input := "Asiakas X · Työ\nOdoo-projekti oma   Tehtävä oma   Toteutuneet minuutit 35"
	got, n, u := matchHours(input, projects)
	if n != 0 || u != 1 || got != input {
		t.Fatalf("got %q (%d,%d)", got, n, u)
	}
}
