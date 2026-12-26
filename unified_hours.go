package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"time"
)

// A source is retained for navigation and history, but once split it is not
// a second unit of work. Older derivatives referenced the old day line.
const splitExists = `EXISTS(SELECT 1 FROM workspace_records child
 WHERE child.kind='hours' AND child.id<>w.id AND
 (child.source_id=w.id OR (w.source_id LIKE 'hours:%' AND child.source_id=w.source_id
 AND w.id IN (SELECT record_id FROM hour_sources))))`

type timeSource struct {
	x             WorkspaceRecord
	idx           int
	note, slot    string
	split, locked bool
}

func loadHours(tx *sql.Tx, month string) ([]timeSource, error) {
	rows, err := tx.Query(`SELECT w.id,w.version,w.kind,w.title,w.body,w.next,w.done_when,w.date,w.customer,w.person,w.contact,w.project,w.task,w.minutes,w.match,w.reason,w.target,w.source_id,w.source_title,w.source_version,w.source_url,w.updated,w.refs,
 coalesce(s.idx,-1),coalesce(s.note,''),coalesce(s.slot,''),`+splitExists+`,
 EXISTS(SELECT 1 FROM hour_commit_receipts h WHERE h.id=w.id AND h.status IN ('confirmed','pending'))
 FROM workspace_records w LEFT JOIN hour_sources s ON s.record_id=w.id
 WHERE w.kind='hours' AND w.date LIKE ? ORDER BY w.date,s.idx IS NULL,s.idx,w.id`, month+"-%")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var sources []timeSource
	for rows.Next() {
		var h timeSource
		x := &h.x
		var refs string
		if err = rows.Scan(&x.ID, &x.Version, &x.Kind, &x.Title, &x.Body, &x.Next, &x.DoneWhen, &x.Date, &x.Customer, &x.Person, &x.Contact, &x.Project, &x.Task, &x.Minutes, &x.Match, &x.Reason, &x.Target, &x.SourceID, &x.SourceTitle, &x.SourceVersion, &x.SourceURL, &x.Updated, &refs, &h.idx, &h.note, &h.slot, &h.split, &h.locked); err != nil {
			return nil, err
		}
		if err = json.Unmarshal([]byte(refs), &x.Refs); err != nil {
			return nil, err
		}
		sources = append(sources, h)
	}
	return sources, rows.Err()
}

func refIDs(x WorkspaceRecord) (int, int) {
	var p, t int
	for _, ref := range x.Refs {
		if ref.System != "odoo_test" {
			continue
		}
		n, _ := strconv.Atoi(ref.ID)
		switch ref.Kind {
		case "project":
			p = n
		case "task":
			t = n
		}
	}
	return p, t
}

func saveAllocation(tx *sql.Tx, x WorkspaceRecord, r *matchRow, explicit bool) error {
	p, t := refIDs(x)
	if p == r.ProjectID && t == r.TaskID && x.Project == r.Project && x.Task == r.Task && (!explicit || x.Match == "confirmed" || p == 0 && x.Match == "missing") {
		return nil
	}
	if !explicit && (r.ProjectID == 0 || p != 0 || t != 0 || x.Match == "confirmed") {
		return nil
	}
	refs := []WorkspaceRef{}
	for _, ref := range x.Refs {
		if ref.System != "odoo_test" || ref.Kind != "project" && ref.Kind != "task" {
			refs = append(refs, ref)
		}
	}
	if r.ProjectID > 0 {
		refs = append(refs, WorkspaceRef{"odoo_test", "project", strconv.Itoa(r.ProjectID)})
	}
	if r.TaskID > 0 {
		refs = append(refs, WorkspaceRef{"odoo_test", "task", strconv.Itoa(r.TaskID)})
	}
	x.Project, x.Task, x.Refs = r.Project, r.Task, refs
	x.Match = "suggested"
	if explicit {
		x.Match = "confirmed"
	}
	if r.ProjectID == 0 {
		x.Match = "missing"
	}
	x.Version++
	x.Updated = time.Now().UTC().Format(time.RFC3339Nano)
	if err := writeWorkspace(tx, x, false); err != nil {
		return err
	}
	r.Version = x.Version
	return nil
}

func unifiedHours(tx *sql.Tx, month string, versions map[string]int, ps []matchProject, save bool, d *localDecision) ([]matchRow, error) {
	sources, err := loadHours(tx, month)
	if err != nil {
		return nil, err
	}
	projects := make([]odooProject, 0, len(ps))
	for _, p := range ps {
		op := odooProject{ID: p.ID, Name: p.Name, Customer: odooRef{Name: p.Customer}}
		for _, t := range p.Tasks {
			op.Tasks = append(op.Tasks, odooTask{ID: t.ID, Name: t.Name, Project: odooRef{ID: p.ID}})
		}
		projects = append(projects, op)
	}
	result := make([]matchRow, 0, len(sources))
	next := map[string]int{}
	for _, h := range sources {
		x := h.x
		if len(versions) > 0 && versions[x.ID] != x.Version {
			return nil, fmt.Errorf("tuntirivi on muuttunut")
		}
		key := "hours:" + x.Date
		idx := h.idx
		if idx < next[key] {
			idx = next[key]
		}
		next[key] = idx + 1
		r := matchRow{Key: key, Index: idx, RecordID: x.ID, Version: x.Version, Title: x.Title, Minutes: x.Minutes, Excluded: h.split}
		r.Event, r.Series = calendarIdentity(x.SourceURL)
		if a := slotRE.FindStringSubmatch(h.slot); len(a) == 3 {
			for _, other := range sources {
				if other.x.ID == x.ID || other.x.Date != x.Date {
					continue
				}
				if b := slotRE.FindStringSubmatch(other.slot); len(b) == 3 && a[1] < b[2] && b[1] < a[2] {
					r.Overlap = true
					break
				}
			}
		}
		original := r.Title
		if x.Customer != "" && !strings.Contains(r.Title, " · ") {
			r.Title = x.Customer + " · " + r.Title
		}
		fields := []string{"", x.Project, x.Task}
		if err := r.propose(tx, ps, projects, fields, h.note); err != nil {
			return nil, err
		}
		r.Title = original
		p, t := refIDs(x)
		explicit := r.Decided
		if h.locked || h.split {
			r.Project, r.Task, r.ProjectID, r.TaskID = x.Project, x.Task, p, t
			if h.split {
				r.Reason = "Aika on jaettu jatkoluonnoksiin."
			} else {
				r.Reason = "Odoo-kirjauksen kohde säilytetään."
			}
			if d != nil && d.RecordID == x.ID && (p != d.ProjectID || t != d.TaskID) {
				return nil, fmt.Errorf("lähteen tai lähetetyn rivin kohdetta ei voi vaihtaa")
			}
		} else if !explicit && (p != 0 || t != 0) {
			if !r.assign(ps, p, t) {
				r.assign(ps, 0, 0)
				r.Reason = "Tallennettu kohde ei ole käytettävissä. Päivitä luettelo tai tarkista kohde."
			} else if x.Customer != "" && h.idx >= 0 && strings.Contains(x.Title, " · ") && r.Purpose == "unknown" {
				r.Purpose = "customer"
			}
		}
		if save && !h.locked && !h.split {
			if err := saveAllocation(tx, x, &r, explicit); err != nil {
				return nil, err
			}
		}
		result = append(result, r)
	}
	if len(versions) > 0 && len(versions) != len(sources) {
		return nil, fmt.Errorf("kuukauden tuntirivit muuttuivat")
	}
	return result, nil
}
