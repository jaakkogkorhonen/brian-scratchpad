package main

import (
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

type matchTask struct {
	ID   int    `json:"id"`
	Name string `json:"name"`
}
type matchProject struct {
	ID       int         `json:"id"`
	Name     string      `json:"name"`
	Customer string      `json:"customer"`
	Tasks    []matchTask `json:"tasks"`
}
type matchRow struct {
	Overlap   bool   `json:"overlap"`
	Key       string `json:"key"`
	Index     int    `json:"index"`
	Version   int    `json:"version"`
	Title     string `json:"title"`
	Project   string `json:"project"`
	Task      string `json:"task"`
	ProjectID int    `json:"projectId"`
	TaskID    int    `json:"taskId"`
	Purpose   string `json:"purpose"`
	Billing   string `json:"billing"`
	Minutes   int    `json:"minutes"`
	Reason    string `json:"reason"`
	Series    string `json:"series"`
	Event     string `json:"event"`
	Scope     string `json:"scope"`
}
type matchMonth struct {
	Rows     []matchRow     `json:"rows"`
	Projects []matchProject `json:"projects"`
	Elapsed  float64        `json:"elapsedMs"`
}
type localDecision struct {
	Key       string `json:"key"`
	Index     int    `json:"index"`
	Version   int    `json:"version"`
	ProjectID int    `json:"projectId"`
	TaskID    int    `json:"taskId"`
	Purpose   string `json:"purpose"`
	Billing   string `json:"billing"`
	Scope     string `json:"scope"`
}

const matchSchema = `
CREATE TABLE IF NOT EXISTS odoo_test_project_snapshot(id integer primary key,name text,customer text,updated text);
CREATE TABLE IF NOT EXISTS odoo_test_task_snapshot(id integer primary key,project_id integer,name text,updated text);
CREATE INDEX IF NOT EXISTS local_task_project ON odoo_test_task_snapshot(project_id);
CREATE TABLE IF NOT EXISTS local_calendar_context(event_id text primary key,day text,title text,domains text,sales_track integer);
CREATE TABLE IF NOT EXISTS local_match_rows(key text,idx integer,data text,primary key(key,idx));
CREATE TABLE IF NOT EXISTS local_decisions(scope text,subject text,data text,primary key(scope,subject));
`

var timeFields = regexp.MustCompile(`^Odoo-projekti\s+(.+?)\s+Tehtävä\s+(.+?)\s+Toteutuneet minuutit\s+(.+?)\s*$`)
var slotRE = regexp.MustCompile(`^(\d{2}:\d{2})[–-](\d{2}:\d{2})`)
var eventInstance = regexp.MustCompile(`^(.+)_[0-9]{8}(?:T[0-9]{6}Z)?$`)

func calendarIdentity(link string) (string, string) {
	u, e := url.Parse(link)
	if e != nil {
		return "", ""
	}
	b, e := base64.RawURLEncoding.DecodeString(strings.TrimRight(u.Query().Get("eid"), "="))
	if e != nil {
		return "", ""
	}
	id, owner, _ := strings.Cut(string(b), " ")
	if m := eventInstance.FindStringSubmatch(id); m != nil {
		return id, m[1] + " " + owner
	}
	return id, ""
}
func loadMatchProjects(tx *sql.Tx) ([]matchProject, error) {
	rows, e := tx.Query(`SELECT p.id,p.name,coalesce(p.customer,''),coalesce(t.id,0),coalesce(t.name,'') FROM odoo_test_project_snapshot p LEFT JOIN odoo_test_task_snapshot t ON t.project_id=p.id ORDER BY p.name,p.id,t.name,t.id`)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	out := []matchProject{}
	for rows.Next() {
		var p matchProject
		var t matchTask
		if e := rows.Scan(&p.ID, &p.Name, &p.Customer, &t.ID, &t.Name); e != nil {
			return nil, e
		}
		if len(out) == 0 || out[len(out)-1].ID != p.ID {
			p.Tasks = []matchTask{}
			out = append(out, p)
		}
		if t.ID > 0 {
			last := &out[len(out)-1]
			last.Tasks = append(last.Tasks, t)
		}
	}
	return out, rows.Err()
}
func (r *matchRow) assign(ps []matchProject, pid, tid int) bool {
	if pid == 0 && tid == 0 {
		r.ProjectID = 0
		r.TaskID = 0
		r.Project = ""
		r.Task = ""
		return true
	}
	for _, p := range ps {
		if p.ID != pid {
			continue
		}
		name := ""
		if tid != 0 {
			for _, t := range p.Tasks {
				if t.ID == tid {
					name = t.Name
				}
			}
			if name == "" {
				return false
			}
		}
		r.ProjectID = pid
		r.TaskID = tid
		r.Project = p.Name
		r.Task = name
		return true
	}
	return false
}
func (r *matchRow) subject(scope string) string {
	switch scope {
	case "once":
		if r.Event != "" {
			return r.Event
		}
		return fmt.Sprintf("%s/%d/%s", r.Key, r.Index, r.Title)
	case "series":
		return r.Series
	case "similar":
		return normOdoo(r.Title)
	}
	return ""
}
func (r *matchRow) named(ps []matchProject, project, task string) bool {
	var pid, tid int
	for _, p := range ps {
		if normOdoo(p.Name) == normOdoo(project) {
			if pid != 0 {
				return false
			}
			pid = p.ID
			if task != "" {
				for _, t := range p.Tasks {
					if normOdoo(t.Name) == normOdoo(task) {
						if tid != 0 {
							return false
						}
						tid = t.ID
					}
				}
				if tid == 0 {
					return false
				}
			}
		}
	}
	return pid != 0 && r.assign(ps, pid, tid)
}

var generatedPair = regexp.MustCompile(`\[([0-9]+)\], tehtävä .* \[([0-9]+)\]$`)

func (r *matchRow) propose(tx *sql.Tx, ps []matchProject, projects []odooProject, fields []string, note string) error {
	r.Billing = "unknown"
	r.Scope = "once"
	title := r.Title
	var cal, domains, day string
	var sales int
	err := tx.QueryRow("SELECT title,domains,day,sales_track FROM local_calendar_context WHERE event_id=?", r.Event).Scan(&cal, &domains, &day, &sales)
	if err != nil && err != sql.ErrNoRows {
		return err
	}
	if strings.HasPrefix(strings.ToLower(cal), "go/no go") && strings.Count(domains, ",") >= 2 {
		var n int
		if err := tx.QueryRow("SELECT count(*) FROM local_calendar_context WHERE domains=? AND sales_track=1 AND day>? AND day<=date(?,'+31 days') AND instr(?,strftime('%d',day))>0", domains, day, day, cal).Scan(&n); err != nil {
			return err
		}
		if n == 1 {
			sales = 1
		}
	}
	if sales == 1 {
		title = "pre-sales " + title
	}
	if strings.Contains(strings.ToLower(cal), "presenting to") && strings.Contains(domains, ",") {
		title = "partner presentation " + title
	}
	purpose, project, task, reason := classifyWork(title)
	if sales == 1 {
		reason = "Kalenterissa saman kumppaniryhmän myyntiosuus. Erottele muu työ ja tauot."
	}
	r.Purpose = purpose
	r.Reason = reason
	if strings.Trim(fields[1], "_ ") != "" {
		if !r.named(ps, fields[1], strings.Trim(fields[2], "_ ")) {
			r.Reason = "Luonnoksen kohde puuttuu aktiivisista projekteista tai tehtävistä."
		} else {
			r.Reason = "Luonnoksessa nimetty kohde. " + reason
		}
	} else if strings.Contains(r.Title, " · ") && purpose != "marketing" && purpose != "presales" {
		r.Purpose = "customer"
		r.Reason = "Asiakasviite vaatii yksiselitteisen projektin. " + strings.TrimPrefix(note, evidencePrefix)
		input := r.Title + "\nOdoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____\n" + note
		var line string
		if strings.HasPrefix(note, evidencePrefix) {
			line, _ = matchEvidence(input, projects)
		} else {
			line, _, _ = matchHours(input, projects)
		}
		for _, l := range strings.Split(line, "\n") {
			if !strings.HasPrefix(l, odooSuggestionMark+": projekti ") {
				continue
			}
			m := generatedPair.FindStringSubmatch(l)
			if len(m) == 3 {
				p, _ := strconv.Atoi(m[1])
				t, _ := strconv.Atoi(m[2])
				if r.assign(ps, p, t) {
					r.Reason = "Asiakas ja avoin tehtävä täsmäävät. " + strings.TrimPrefix(note, evidencePrefix)
				}
			}
		}
		if r.ProjectID == 0 && !strings.HasPrefix(note, evidencePrefix) {
			client, _, _ := strings.Cut(r.Title, " · ")
			if p := uniqueProject(client, projects); p != nil {
				r.assign(ps, p.ID, 0)
				r.Reason = "Yksi asiakkaan projekti. Tehtävä tarkistettava tarvittaessa."
			}
		}
	} else if project != "" && !r.named(ps, project, task) {
		r.Reason = "Säännön kohde puuttuu tai on moniselitteinen. " + reason
	}
	for _, scope := range []string{"once", "series", "similar"} {
		sub := r.subject(scope)
		if sub == "" {
			continue
		}
		var raw string
		err := tx.QueryRow("SELECT data FROM local_decisions WHERE scope=? AND subject=?", scope, sub).Scan(&raw)
		if err == sql.ErrNoRows {
			continue
		}
		if err != nil {
			return err
		}
		var d localDecision
		if err := json.Unmarshal([]byte(raw), &d); err != nil {
			return err
		}
		if !r.assign(ps, d.ProjectID, d.TaskID) {
			r.assign(ps, 0, 0)
			r.Reason = "Aiempi kohde ei ole enää käytettävissä."
			break
		}
		r.Scope = scope
		r.Billing = d.Billing
		if d.Purpose != "" {
			r.Purpose = d.Purpose
		}
		r.Reason = "Oma aiempi kohdistuspäätös."
		break
	}
	return nil
}

func matchDrafts(tx *sql.Tx, month string, versions map[string]int, ps []matchProject) ([]matchRow, error) {
	var projects []odooProject
	for _, p := range ps {
		op := odooProject{ID: p.ID, Name: p.Name, Customer: odooRef{Name: p.Customer}}
		for _, t := range p.Tasks {
			op.Tasks = append(op.Tasks, odooTask{ID: t.ID, Name: t.Name, Project: odooRef{ID: p.ID}})
		}
		projects = append(projects, op)
	}
	rows, err := tx.Query("SELECT key,version,json_extract(data,'$.text') FROM drafts WHERE key LIKE ? AND data!='null' ORDER BY key", "hours:"+month+"-%")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []matchRow{}
	days := 0
	for rows.Next() {
		var key, body string
		var version int
		if e := rows.Scan(&key, &version, &body); e != nil {
			return nil, e
		}
		if versions != nil && versions[key] != version {
			return nil, fmt.Errorf("luonnoksen versio muuttui")
		}
		days++
		lines := strings.Split(body, "\n")
		var links []string
		var fields []int
		for i, l := range lines {
			if strings.HasPrefix(l, "https://www.google.com/calendar/event?") {
				links = append(links, l)
			}
			if i > 0 && timeFields.MatchString(l) {
				fields = append(fields, i)
			}
		}
		for j, i := range fields {
			f := timeFields.FindStringSubmatch(lines[i])
			r := matchRow{Key: key, Index: j, Version: version, Title: strings.TrimSpace(lines[i-1])}
			if a := slotRE.FindStringSubmatch(lines[max(i-2, 0)]); i >= 2 && len(a) == 3 {
				for _, other := range fields {
					if other == i || other < 2 {
						continue
					}
					b := slotRE.FindStringSubmatch(lines[other-2])
					if len(b) == 3 && a[1] < b[2] && b[1] < a[2] {
						r.Overlap = true
						break
					}
				}
			}
			if len(links) == len(fields) {
				r.Event, r.Series = calendarIdentity(links[j])
			}
			if n, e := strconv.Atoi(f[3]); e == nil && n > 0 && n <= 1440 {
				r.Minutes = n
			}
			note := ""
			for k := i + 1; k < len(lines) && k <= i+2; k++ {
				if strings.HasPrefix(lines[k], evidencePrefix) {
					note = lines[k]
					break
				}
			}
			if e := r.propose(tx, ps, projects, f, note); e != nil {
				return nil, e
			}
			result = append(result, r)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if versions != nil && len(versions) != days {
		return nil, fmt.Errorf("kuukauden luonnokset muuttuivat")
	}
	return result, nil
}

func localRun(ctx context.Context, db *sql.DB, month string, versions map[string]int, d *localDecision, read bool) (matchMonth, error) {
	start := time.Now()
	result := matchMonth{Rows: []matchRow{}}
	tx, e := db.BeginTx(ctx, nil)
	if e != nil {
		return result, e
	}
	defer tx.Rollback()
	result.Projects, e = loadMatchProjects(tx)
	if e != nil {
		return result, e
	}
	if read {
		rows, e := tx.Query(`SELECT m.data FROM local_match_rows m JOIN drafts d ON d.key=m.key AND d.version=json_extract(m.data,'$.version') WHERE m.key LIKE ? ORDER BY m.key,m.idx`, "hours:"+month+"-%")
		if e != nil {
			return result, e
		}
		defer rows.Close()
		for rows.Next() {
			var raw string
			var row matchRow
			if e = rows.Scan(&raw); e != nil {
				return result, e
			}
			if e = json.Unmarshal([]byte(raw), &row); e != nil {
				return result, e
			}
			result.Rows = append(result.Rows, row)
		}
		return result, rows.Err()
	}
	if len(result.Projects) == 0 {
		return result, fmt.Errorf("päivitä projektit ja tehtävät ensin")
	}
	if d != nil {
		var raw string
		var r matchRow
		e = tx.QueryRow(`SELECT m.data FROM local_match_rows m JOIN drafts d ON m.key=d.key WHERE m.key=? AND m.idx=? AND d.version=?`, d.Key, d.Index, d.Version).Scan(&raw)
		if e != nil || json.Unmarshal([]byte(raw), &r) != nil || r.Version != d.Version {
			return result, fmt.Errorf("täsmäytä muuttunut luonnos uudelleen")
		}
		subject := r.subject(d.Scope)
		if subject == "" || !r.assign(result.Projects, d.ProjectID, d.TaskID) {
			return result, fmt.Errorf("tarkista kohde ja soveltamisala")
		}
		switch d.Billing {
		case "unknown", "nonbillable", "billable":
		default:
			return result, fmt.Errorf("tarkista laskutettavuus")
		}
		switch d.Purpose {
		case "internal", "learning", "presales", "managed", "marketing", "unknown", "customer":
		default:
			return result, fmt.Errorf("tarkista työn tarkoitus")
		}
		b, _ := json.Marshal(d)
		if _, e = tx.Exec("INSERT OR REPLACE INTO local_decisions VALUES(?,?,?)", d.Scope, subject, string(b)); e != nil {
			return result, e
		}
		// A new broader decision also applies to the selected occurrence.
		if d.Scope == "similar" && r.Series != "" {
			if _, e = tx.Exec("DELETE FROM local_decisions WHERE scope='series' AND subject=?", r.Series); e != nil {
				return result, e
			}
		}
		if d.Scope != "once" {
			if _, e = tx.Exec("DELETE FROM local_decisions WHERE scope='once' AND subject=?", r.subject("once")); e != nil {
				return result, e
			}
		}
	}
	result.Rows, e = matchDrafts(tx, month, versions, result.Projects)
	if e != nil {
		return result, e
	}
	if _, e = tx.Exec("DELETE FROM local_match_rows WHERE key LIKE ?", "hours:"+month+"-%"); e != nil {
		return result, e
	}
	for _, r := range result.Rows {
		b, _ := json.Marshal(r)
		if _, e = tx.Exec("INSERT INTO local_match_rows(key,idx,data) VALUES(?,?,?)", r.Key, r.Index, string(b)); e != nil {
			return result, e
		}
	}
	e = tx.Commit()
	result.Elapsed = float64(time.Since(start).Microseconds()) / 1000
	return result, e
}

func installLocalMatch(mux *http.ServeMux, db *sql.DB, token string) {
	if _, err := db.Exec(matchSchema); err != nil {
		panic(err)
	}
	handler := func(w http.ResponseWriter, r *http.Request) {
		if token == "" || r.Header.Get("X-Scratchpad") != token {
			http.Error(w, "unauthorized", 401)
			return
		}
		var q odooMatchRequest
		var d *localDecision
		read := r.Method == "GET"
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20))
		dec.DisallowUnknownFields()
		if read {
			q.Month = r.URL.Query().Get("month")
		} else if r.URL.Path == "/api/local-decision" {
			d = &localDecision{}
			if dec.Decode(d) != nil || !strings.HasPrefix(d.Key, "hours:") || len(d.Key) != 16 {
				http.Error(w, "invalid decision", 400)
				return
			}
			q.Month = d.Key[6:13]
		} else if dec.Decode(&q) != nil || len(q.Versions) == 0 {
			http.Error(w, "invalid month", 400)
			return
		}
		if !validOdooMonth(q.Month) {
			http.Error(w, "invalid month", 400)
			return
		}
		result, e := localRun(r.Context(), db, q.Month, q.Versions, d, read)
		if e != nil {
			writeJSON(w, 409, map[string]string{"error": e.Error()})
			return
		}
		writeJSON(w, 200, result)
	}
	mux.HandleFunc("GET /api/local-match", handler)
	mux.HandleFunc("POST /api/local-match", handler)
	mux.HandleFunc("POST /api/local-decision", handler)
}
