package main

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"
	"unicode"
)

type odooRef struct {
	ID   int
	Name string
}
type odooProject struct {
	ID       int
	Name     string
	Customer odooRef
	Tasks    []odooTask
}
type odooTask struct {
	ID      int
	Name    string
	Project odooRef
	Closed  bool
}

const odooSuggestionMark = "alustava odoo_test"

type odooMatchRequest struct {
	Month    string         `json:"month"`
	Versions map[string]int `json:"versions"`
}
type odooHelperResult struct {
	Environment string        `json:"environment"`
	Projects    []odooProject `json:"projects"`
}
type odooMatchedRow struct {
	Key     string          `json:"key"`
	Version int             `json:"version"`
	Data    json.RawMessage `json:"data"`
}

func installOdooMatch(mux *http.ServeMux, db *sql.DB, token, helper string) {
	mux.HandleFunc("POST /api/odoo/match", func(w http.ResponseWriter, r *http.Request) {
		if token == "" || r.Header.Get("X-Scratchpad") != token {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
		dec := json.NewDecoder(r.Body)
		dec.DisallowUnknownFields()
		var req odooMatchRequest
		if err := dec.Decode(&req); err != nil || !validOdooMonth(req.Month) || len(req.Versions) == 0 || len(req.Versions) > 31 {
			http.Error(w, "invalid match request", http.StatusBadRequest)
			return
		}
		if err := dec.Decode(new(any)); err != io.EOF {
			http.Error(w, "invalid match request", http.StatusBadRequest)
			return
		}
		keys := make([]string, 0, len(req.Versions))
		for key, version := range req.Versions {
			if !strings.HasPrefix(key, "hours:"+req.Month+"-") || len(key) != len("hours:2000-01-01") || version < 1 {
				http.Error(w, "invalid match request", http.StatusBadRequest)
				return
			}
			keys = append(keys, key)
		}
		// Snapshot the month drafts and reject stale versions before making any Odoo call.
		rows := make([]odooMatchedRow, 0, len(keys))
		var queries []string
		for _, key := range keys {
			var version int
			var raw string
			err := db.QueryRowContext(r.Context(), "SELECT version,data FROM drafts WHERE key=?", key).Scan(&version, &raw)
			if err == sql.ErrNoRows || (err == nil && version != req.Versions[key]) {
				writeJSON(w, http.StatusConflict, map[string]string{"error": "draft version conflict"})
				return
			}
			if err != nil {
				http.Error(w, "draft read failed", http.StatusInternalServerError)
				return
			}
			var data map[string]json.RawMessage
			if json.Unmarshal([]byte(raw), &data) != nil {
				http.Error(w, "draft read failed", http.StatusInternalServerError)
				return
			}
			var text string
			if json.Unmarshal(data["text"], &text) != nil {
				http.Error(w, "draft read failed", http.StatusInternalServerError)
				return
			}
			queries = append(queries, odooQueries(text)...)
			rows = append(rows, odooMatchedRow{Key: key, Version: version, Data: json.RawMessage(raw)})
		}
		seenQueries := map[string]bool{}
		uniqueQueries := make([]string, 0, len(queries))
		for _, query := range queries {
			k := normOdoo(query)
			if !seenQueries[k] {
				seenQueries[k] = true
				uniqueQueries = append(uniqueQueries, query)
			}
		}
		queries = uniqueQueries
		if len(queries) > 20 {
			http.Error(w, "too many distinct Odoo searches", http.StatusBadRequest)
			return
		}
		if len(queries) == 0 {
			writeJSON(w, http.StatusOK, map[string]any{"environment": "odoo_test", "matched": 0, "unresolved": 0, "rows": rows})
			return
		}
		if helper == "" || !filepath.IsAbs(helper) {
			writeJSON(w, 503, map[string]string{"error": "Odoo-yhteyttä ei ole määritetty. Tarkista SCRATCHPAD_ODOO_TEST_HELPER."})
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Minute)
		defer cancel()
		input, _ := json.Marshal(map[string]any{"queries": queries})
		cmd := exec.CommandContext(ctx, helper)
		cmd.Stdin = bytes.NewReader(input)
		out, err := cmd.Output()
		if err != nil {
			msg := "Odoon testitietoja ei saatu. Tarkista Gateway-yhteys ja kirjautuminen. Luonnokset säilyivät."
			if e, ok := err.(*exec.ExitError); ok && bytes.Contains(e.Stderr, []byte("HTTP 403")) {
				msg = "Odoo Gateway esti pääsyn (403). Tarkista toimistoverkko tai VPN ja käyttöoikeus. Luonnokset säilyivät."
			}
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": msg})
			return
		}
		var result odooHelperResult
		if json.Unmarshal(out, &result) != nil || result.Environment != "odoo_test" {
			http.Error(w, "invalid Odoo read response", http.StatusBadGateway)
			return
		}
		matched, unresolved := 0, 0
		for i := range rows {
			var data map[string]json.RawMessage
			if json.Unmarshal(rows[i].Data, &data) != nil {
				http.Error(w, "draft read failed", 500)
				return
			}
			var text string
			if json.Unmarshal(data["text"], &text) != nil {
				http.Error(w, "draft read failed", 500)
				return
			}
			updatedText, funcMatched, funcUnresolved := matchHours(text, result.Projects)
			matched += funcMatched
			unresolved += funcUnresolved
			data["text"], _ = json.Marshal(updatedText)
			rows[i].Data, _ = json.Marshal(data)
		}
		tx, err := db.BeginTx(r.Context(), nil)
		if err != nil {
			http.Error(w, "draft update failed", 500)
			return
		}
		defer tx.Rollback()
		for i := range rows {
			res, err := tx.ExecContext(r.Context(), "UPDATE drafts SET data=?,version=version+1 WHERE key=? AND version=?", string(rows[i].Data), rows[i].Key, rows[i].Version)
			if err != nil {
				http.Error(w, "draft update failed", 500)
				return
			}
			n, err := res.RowsAffected()
			if err != nil || n != 1 {
				writeJSON(w, http.StatusConflict, map[string]string{"error": "draft version conflict"})
				return
			}
			rows[i].Version++
		}
		if err := tx.Commit(); err != nil {
			http.Error(w, "draft update failed", 500)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"environment": result.Environment, "matched": matched, "unresolved": unresolved, "rows": rows})
	})
}

func validOdooMonth(month string) bool {
	if len(month) != 7 {
		return false
	}
	t, err := time.Parse("2006-01", month)
	return err == nil && t.Format("2006-01") == month
}

var odooFieldRE = regexp.MustCompile(`(?i)^\s*Odoo-projekti\s+.*?\s+Tehtävä\s+.*?\s+Toteutuneet minuutit\s+.*$`)
var odooTimeRE = regexp.MustCompile(`^\s*\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}\b`)

// odooQueries returns one distinct search phrase per explicitly named client.
// A bare work description has no client context and is deliberately omitted.
func odooQueries(text string) []string {
	seen := map[string]bool{}
	var out []string
	lines := strings.Split(text, "\n")
	for i, raw := range lines {
		if i+1 >= len(lines) || !odooFieldRE.MatchString(lines[i+1]) {
			continue
		}
		line := strings.TrimSpace(raw)
		if line == "" || strings.Contains(line, odooSuggestionMark) || odooTimeRE.MatchString(line) || odooFieldRE.MatchString(line) {
			continue
		}
		client, task, ok := strings.Cut(line, " · ")
		client, task = strings.TrimSpace(client), strings.TrimSpace(task)
		if !ok || client == "" || task == "" || genericOdooClient(client) {
			continue
		}
		key := normOdoo(client)
		if key == "" || seen[key] {
			continue
		}
		seen[key] = true
		out = append(out, client)
	}
	return out
}

func genericOdooClient(s string) bool {
	switch normOdoo(s) {
	case "tiimi", "team", "sisainen", "internal", "yleinen", "yleistyo", "oma tyo", "henkilokohtainen":
		return true
	}
	return false
}

// matchHours adds adjacent machine suggestions. Existing user-entered values
// and minutes are never changed. Suggestions are replaceable and idempotent.
func matchHours(text string, projects []odooProject) (updated string, matched int, unresolved int) {
	lines := strings.Split(text, "\n")
	out := make([]string, 0, len(lines)+len(lines)/3)
	for i := 0; i < len(lines); {
		// Drop prior generated suggestion rows; they are recomputed from source rows.
		if i > 0 && odooFieldRE.MatchString(lines[i-1]) && strings.HasPrefix(lines[i], odooSuggestionMark+": projekti ") {
			i++
			continue
		}
		if i+1 >= len(lines) || !odooFieldRE.MatchString(lines[i+1]) {
			out = append(out, lines[i])
			i++
			continue
		}
		row, fields := lines[i], lines[i+1]
		client, taskText, explicit := strings.Cut(strings.TrimSpace(row), " · ")
		client, taskText = strings.TrimSpace(client), strings.TrimSpace(taskText)
		if !explicit || client == "" || taskText == "" || genericOdooClient(client) {
			unresolved++
			out = append(out, row, fields)
			i += 2
			continue
		}
		proj := uniqueProject(client, projects)
		if proj == nil {
			out = append(out, row, fields)
			unresolved++
			i += 2
			continue
		}
		task := uniqueTask(taskText, *proj)
		if task != nil {
			line := fmt.Sprintf("%s: projekti %s [%d], tehtävä %s [%d]", odooSuggestionMark, proj.Name, proj.ID, task.Name, task.ID)
			out = append(out, row, fields, line)
			matched++
		} else {
			line := fmt.Sprintf("%s: projekti %s [%d]; tehtävää ei täsmäytetty", odooSuggestionMark, proj.Name, proj.ID)
			out = append(out, row, fields, line)
			unresolved++
		}
		i += 2
	}
	return strings.Join(out, "\n"), matched, unresolved
}

func uniqueProject(client string, projects []odooProject) *odooProject {
	q := normOdoo(client)
	var found *odooProject
	for i := range projects {
		p := &projects[i]
		if normOdoo(p.Customer.Name) != q {
			continue
		}
		if found != nil {
			return nil
		}
		found = p
	}
	return found
}

func uniqueTask(description string, p odooProject) *odooTask {
	q := normOdoo(description)
	if q == "" {
		return nil
	}
	var found *odooTask
	for i := range p.Tasks {
		t := &p.Tasks[i]
		if t.Closed || (t.Project.ID != 0 && t.Project.ID != p.ID) {
			continue
		}
		name := normOdoo(t.Name)
		if name == "" || (name != q && !strings.Contains(" "+q+" ", " "+name+" ")) {
			continue
		}
		if found != nil {
			return nil
		}
		found = t
	}
	return found
}

func normOdoo(s string) string {
	var b strings.Builder
	space := true
	for _, r := range strings.ToLower(strings.TrimSpace(s)) {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
			space = false
		} else if !space {
			b.WriteByte(' ')
			space = true
		}
	}
	return strings.TrimSpace(b.String())
}
