package main

import (
	"context"
	"database/sql"
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

// Join only tasks that are open and belong to this exact project in the
// locally cached test catalog. Retain projects with no eligible tasks.
func localProjects(ctx context.Context, db *sql.DB, month string) ([]odooProject, error) {
	rows, err := db.QueryContext(ctx, `
 SELECT p.value->>'ID', p.value->>'Name',json_extract(p.value,'$.Customer.ID'),json_extract(p.value,'$.Customer.Name'),
        t.value->>'ID',t.value->>'Name'
 FROM odoo_catalog_cache c JOIN json_each(c.payload,'$.projects') p
 LEFT JOIN json_each(p.value,'$.Tasks') t
 ON json_extract(t.value,'$.Closed')=0 AND json_extract(t.value,'$.Project.ID')=json_extract(p.value,'$.ID')
 AND json_extract(t.value,'$.ID')>0
 WHERE c.month=? AND json_extract(c.payload,'$.environment')='odoo_test'
 AND json_extract(p.value,'$.ID')>0 ORDER BY p.key,t.key`, month)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []odooProject
	for rows.Next() {
		var p odooProject
		var tid sql.NullInt64
		var name sql.NullString
		if err := rows.Scan(&p.ID, &p.Name, &p.Customer.ID, &p.Customer.Name, &tid, &name); err != nil {
			return nil, err
		}
		if len(out) == 0 || out[len(out)-1].ID != p.ID {
			out = append(out, p)
		}
		if tid.Valid && name.Valid {
			dst := &out[len(out)-1]
			dst.Tasks = append(dst.Tasks, odooTask{ID: int(tid.Int64), Name: name.String, Project: odooRef{ID: p.ID, Name: p.Name}})
		}
	}
	return out, rows.Err()
}

const evidencePrefix = "Kohdistusehdotus (alustava odoo_test) · "

var orderNumber = regexp.MustCompile(`\bS[0-9]{4,10}\b`)
var directLink = regexp.MustCompile(`→ (S[0-9]{4,10}) \(projekti ([0-9]+)\), [^()\n]+\(([0-9]+)\)\.`)
var emptyHours = regexp.MustCompile(`^Odoo-projekti\s+_+\s+Tehtävä\s+_+\s+Toteutuneet minuutit\s+_+\s*$`)

// Never send prose or URLs to Odoo. Only include explicit order references.
func priorQueries(text string) []string {
	var queries []string
	for _, line := range strings.Split(text, "\n") {
		if strings.HasPrefix(line, evidencePrefix) {
			queries = append(queries, orderNumber.FindAllString(strings.Split(line, "http")[0], -1)...)
		}
	}
	return queries
}

// An existing explicit mapping can disambiguate two projects with the same
// customer. A conditional reference or a list of alternatives is not a mapping.
func matchEvidence(text string, projects []odooProject) (string, int) {
	lines := strings.Split(text, "\n")
	var out []string
	matched := 0
	for i, line := range lines {
		if i >= 2 && strings.HasPrefix(line, evidencePrefix) && emptyHours.MatchString(lines[i-1]) {
			note := strings.Split(strings.TrimPrefix(line, evidencePrefix), "http")[0]
			m := directLink.FindAllStringSubmatch(note, -1)
			if len(m) == 1 && strings.Count(note, "→") == 1 && !strings.ContainsAny(note, "?") && !conditionalEvidence(note) {
				order := m[0][1]
				pid, _ := strconv.Atoi(m[0][2])
				tid, _ := strconv.Atoi(m[0][3])
				client, work, ok := strings.Cut(lines[i-2], " · ")
				for _, p := range projects {
					customer := strings.TrimSuffix(normOdoo(p.Customer.Name), " oy")
					if !ok || p.ID != pid || customer == "" || !strings.Contains(" "+normOdoo(p.Name)+" ", " "+normOdoo(order)+" ") || !strings.HasPrefix(normOdoo(note), customer+" ") {
						continue
					}
					if !sameClient(client, customer) || !sharedWork(work, strings.Split(note, "→")[0]) {
						continue
					}
					for _, t := range p.Tasks {
						if !t.Closed && t.Project.ID == pid && t.ID == tid {
							out = append(out, fmt.Sprintf("%s: projekti %s [%d], tehtävä %s [%d]", odooSuggestionMark, p.Name, p.ID, t.Name, t.ID))
							matched++
							break
						}
					}
					break
				}
			}
		}
		out = append(out, line)
	}
	return strings.Join(out, "\n"), matched
}

func conditionalEvidence(note string) bool {
	s := " " + normOdoo(note) + " "
	for _, v := range []string{" jos ", " jätä auki ", " vaihtoehto ", " tai ", " ei laskutusehdotusta ", " mikäli ", " ehdollinen "} {
		if strings.Contains(s, v) {
			return true
		}
	}
	return false
}
func sameClient(client, customer string) bool {
	c := strings.TrimSuffix(normOdoo(client), " oy")
	if c == customer {
		return true
	}
	// A short label is corroborated by the full customer in the saved note,
	// the specific order and both foreign keys.
	if len(c) < 3 || len(c) > 6 {
		return false
	}
	for _, r := range customer {
		if len(c) > 0 && string(r) == c[:1] {
			c = c[1:]
		}
	}
	return c == ""
}
func sharedWork(description, context string) bool {
	for _, w := range strings.Fields(normOdoo(description)) {
		if len(w) >= 6 && strings.Contains(" "+normOdoo(context)+" ", " "+w+" ") {
			return true
		}
	}
	return false
}
