package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var migrationDraftKey = regexp.MustCompile(`^hours:(\d{4}-\d{2}-\d{2})$`)

// migrateHours imports the legacy hour drafts into the canonical workspace.
// hour_sources is the stable join back to the exact draft row and line.
func migrateHours(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.Exec(`CREATE TABLE IF NOT EXISTS hour_sources (
		record_id TEXT PRIMARY KEY, draft_key TEXT NOT NULL, idx INTEGER NOT NULL,
		raw_fields TEXT NOT NULL, note TEXT NOT NULL, slot TEXT NOT NULL,
		UNIQUE(draft_key,idx), FOREIGN KEY(record_id) REFERENCES workspace_records(id) ON DELETE CASCADE
	)`); err != nil {
		return err
	}
	rows, err := tx.Query(`SELECT key,version,data FROM drafts WHERE key LIKE 'hours:%' AND data!='null' ORDER BY key`)
	if err != nil {
		return err
	}
	type draftRow struct {
		key     string
		version int
		raw     string
	}
	var drafts []draftRow
	for rows.Next() {
		var d draftRow
		if err = rows.Scan(&d.key, &d.version, &d.raw); err != nil {
			rows.Close()
			return err
		}
		drafts = append(drafts, d)
	}
	if err = rows.Err(); err != nil {
		rows.Close()
		return err
	}
	if err = rows.Close(); err != nil {
		return err
	}
	for _, d := range drafts {
		m := migrationDraftKey.FindStringSubmatch(d.key)
		if m == nil || d.version < 1 {
			continue
		}
		if _, err = time.Parse("2006-01-02", m[1]); err != nil {
			continue
		}
		var data struct {
			Text  string `json:"text"`
			Title string `json:"title"`
		}
		if json.Unmarshal([]byte(d.raw), &data) != nil || data.Text == "" {
			continue
		}
		lines := strings.Split(strings.ReplaceAll(data.Text, "\r\n", "\n"), "\n")
		var indices, links []int
		for i, line := range lines {
			if i > 0 && timeFields.MatchString(line) {
				indices = append(indices, i)
			}
			if strings.HasPrefix(line, "https://www.google.com/calendar/event?") {
				links = append(links, i)
			}
		}
		for idx, i := range indices {
			var exists int
			if err = tx.QueryRow("SELECT count(*) FROM hour_sources WHERE draft_key=? AND idx=?", d.key, idx).Scan(&exists); err != nil {
				return err
			}
			if exists != 0 {
				continue
			}
			f := timeFields.FindStringSubmatch(lines[i])
			label := strings.TrimSpace(lines[i-1])
			parts := strings.SplitN(label, " · ", 2)
			customer := ""
			if len(parts) == 2 {
				customer = strings.TrimSpace(parts[0])
			}
			if label == "" {
				label = strings.TrimSpace(data.Title)
			}
			if label == "" {
				label = "Tuntiluonnos"
			}
			project, task := legacyValue(f[1]), legacyValue(f[2])
			minuteText := legacyValue(f[3])
			minutes, _ := strconv.Atoi(minuteText)
			if minutes < 0 || minutes > 1440 {
				minutes = 0
			}
			slot := ""
			if i >= 2 {
				if sm := slotRE.FindStringSubmatch(lines[i-2]); len(sm) == 3 {
					slot = sm[0]
				}
			}
			end := i + 1
			for end < len(lines) && strings.TrimSpace(lines[end]) != "" {
				if slotRE.MatchString(lines[end]) || timeFields.MatchString(lines[end]) || strings.HasPrefix(lines[end], "https://www.google.com/calendar/event?") {
					break
				}
				end++
			}
			tail := append([]string(nil), lines[i+1:end]...)
			var noteParts []string
			for _, line := range tail {
				line = strings.TrimSpace(line)
				if line == "" {
					continue
				}
				line = strings.TrimPrefix(line, evidencePrefix)
				line = strings.TrimSpace(regexp.MustCompile(`https?://\S+`).ReplaceAllString(line, ""))
				if line != "" {
					noteParts = append(noteParts, line)
				}
			}
			note := strings.TrimSpace(strings.Join(noteParts, "\n"))
			originalNote := strings.TrimSpace(strings.Join(tail, "\n"))
			var refs []WorkspaceRef
			var match string
			var mr matchRow
			var rawMatch string
			err = tx.QueryRow(`SELECT m.data FROM local_match_rows m JOIN drafts d ON d.key=m.key
				WHERE m.key=? AND m.idx=? AND d.version=? AND json_extract(m.data,'$.version')=d.version`, d.key, idx, d.version).Scan(&rawMatch)
			if err == nil && json.Unmarshal([]byte(rawMatch), &mr) == nil && mr.Key == d.key && mr.Index == idx && mr.Version == d.version {
				if mr.ProjectID > 0 {
					var pn string
					if tx.QueryRow("SELECT name FROM odoo_test_project_snapshot WHERE id=?", mr.ProjectID).Scan(&pn) == nil && pn != "" {
						project = pn
						refs = append(refs, WorkspaceRef{System: "odoo_test", Kind: "project", ID: strconv.Itoa(mr.ProjectID)})
						match = "suggested"
						if mr.TaskID > 0 {
							var tn string
							if tx.QueryRow("SELECT name FROM odoo_test_task_snapshot WHERE id=? AND project_id=?", mr.TaskID, mr.ProjectID).Scan(&tn) == nil && tn != "" {
								task = tn
								refs = append(refs, WorkspaceRef{System: "odoo_test", Kind: "task", ID: strconv.Itoa(mr.TaskID)})
							}
						}
					}
				}
			} else if err != sql.ErrNoRows && err != nil {
				return err
			}
			sourceURL := ""
			if len(links) == len(indices) {
				sourceURL = lines[links[idx]]
				if u, e := url.Parse(sourceURL); e != nil || u.Host == "" || u.Scheme != "https" {
					sourceURL = ""
				}
			}
			body := ""
			id, e := newToken()
			if e != nil {
				return e
			}
			x := WorkspaceRecord{ID: id, Version: 1, Kind: "hours", Title: label, Body: body, Date: m[1], Customer: customer, Project: project, Task: task,
				Minutes: minutes, Match: match, Reason: note, Target: "Odoo", SourceID: fmt.Sprintf("%s:%d", d.key, idx), SourceTitle: data.Title,
				SourceVersion: d.version, SourceURL: sourceURL, Updated: time.Now().UTC().Format(time.RFC3339Nano), Refs: refs}
			if x.Refs == nil {
				x.Refs = []WorkspaceRef{}
			}
			if err = insertMigratedHour(tx, x); err != nil {
				return err
			}
			rawFields, _ := json.Marshal([]string{lines[i-1], lines[i]})
			if _, err = tx.Exec(`INSERT INTO hour_sources(record_id,draft_key,idx,raw_fields,note,slot) VALUES(?,?,?,?,?,?)`, x.ID, d.key, idx, string(rawFields), originalNote, slot); err != nil {
				return err
			}
		}
	}
	return tx.Commit()
}

func legacyValue(s string) string {
	s = strings.TrimSpace(s)
	if regexp.MustCompile(`^_+$`).MatchString(s) {
		return ""
	}
	return s
}
