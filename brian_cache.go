package main

import (
	"database/sql"
	"encoding/json"
	"sort"
	"strings"
)

func jsonText(b json.RawMessage) string {
	var s string
	if json.Unmarshal(b, &s) == nil {
		return strings.TrimSpace(s)
	}
	return ""
}

func loadBrianRows(db *sql.DB, entity string) ([]map[string]json.RawMessage, error) {
	rows, err := db.Query("SELECT payload FROM brian_rows WHERE entity=? ORDER BY brian_id", entity)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []map[string]json.RawMessage
	for rows.Next() {
		var b string
		if err := rows.Scan(&b); err != nil {
			return nil, err
		}
		var m map[string]json.RawMessage
		if err := json.Unmarshal([]byte(b), &m); err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func brianContext(db *sql.DB, email string) ([]string, error) {
	all, err := brianContexts(db, []string{email})
	return all[strings.ToLower(strings.TrimSpace(email))], err
}

func brianContexts(db *sql.DB, emails []string) (map[string][]string, error) {
	result := map[string][]string{}
	for _, email := range emails {
		email = strings.ToLower(strings.TrimSpace(email))
		if email != "" {
			result[email] = nil
		}
	}
	if len(result) == 0 {
		return result, nil
	}
	people, err := loadBrianRows(db, "person")
	if err != nil {
		return nil, err
	}
	contacts, err := loadBrianRows(db, "contact")
	if err != nil {
		return nil, err
	}
	orgs, err := loadBrianRows(db, "organization")
	if err != nil {
		return nil, err
	}
	projects, err := loadBrianRows(db, "project")
	if err != nil {
		return nil, err
	}
	opps, err := loadBrianRows(db, "opportunity")
	if err != nil {
		return nil, err
	}
	meetings, err := loadBrianRows(db, "sales_meeting")
	if err != nil {
		return nil, err
	}
	byID := func(rows []map[string]json.RawMessage) map[string]map[string]json.RawMessage {
		m := map[string]map[string]json.RawMessage{}
		for _, r := range rows {
			if id := jsonText(r["brian_id"]); id != "" {
				m[id] = r
			}
		}
		return m
	}
	orgByID := byID(orgs)
	peopleByEmail := map[string][]map[string]json.RawMessage{}
	contactsByEmail := map[string][]map[string]json.RawMessage{}
	for _, group := range []struct {
		rows []map[string]json.RawMessage
		dst  map[string][]map[string]json.RawMessage
	}{{people, peopleByEmail}, {contacts, contactsByEmail}} {
		for _, r := range group.rows {
			email := strings.ToLower(strings.TrimSpace(jsonText(r["email"])))
			if _, ok := result[email]; ok {
				if deleted, ok := jsonBool(r["deleted"]); ok && deleted {
					continue
				}
				group.dst[email] = append(group.dst[email], r)
			}
		}
	}
	for email := range result {
		personRows, contactRows := peopleByEmail[email], contactsByEmail[email]
		// An email that names more than one gold entity is not a reliable key.
		if len(personRows)+len(contactRows) != 1 {
			continue
		}
		rows := personRows
		isContact := len(contactRows) == 1
		if isContact {
			rows = contactRows
		}
		personIDs := map[string]bool{}
		for _, p := range personRows {
			personIDs[jsonText(p["brian_id"])] = true
		}
		var out []string
		seen := map[string]bool{}
		add := func(s string) {
			s = strings.TrimSpace(s)
			if s != "" && !seen[s] {
				seen[s] = true
				out = append(out, s)
			}
		}
		for _, r := range rows {
			name := strings.TrimSpace(jsonText(r["name"]))
			if name == "" {
				name = strings.TrimSpace(jsonText(r["first_name"]) + " " + jsonText(r["last_name"]))
			}
			if name == "" {
				name = email
			}
			kind := "Henkilö"
			if isContact {
				kind = "Yhteyshenkilö"
			}
			add(kind + ": " + name)
			orgID := jsonText(r["organization_id"])
			if o := orgByID[orgID]; orgID != "" && o != nil {
				add("Organisaatio: " + jsonText(o["name"]))
			}
		}
		for _, r := range projects {
			owner := jsonText(r["owner_id"])
			orgID := jsonText(r["organization_id"])
			linked := personIDs[owner]
			for _, p := range rows {
				if jsonText(p["organization_id"]) != "" && jsonText(p["organization_id"]) == orgID {
					linked = true
				}
			}
			if linked {
				s := "Projekti: " + jsonText(r["name"])
				if o := orgByID[orgID]; o != nil {
					s += " (" + jsonText(o["name"]) + ")"
				}
				add(s)
			}
		}
		for _, r := range opps {
			seller := jsonText(r["seller_id"])
			orgID := jsonText(r["organization_id"])
			linked := personIDs[seller]
			for _, p := range rows {
				if jsonText(p["organization_id"]) != "" && jsonText(p["organization_id"]) == orgID {
					linked = true
				}
			}
			if linked {
				s := "Myyntimahdollisuus: " + jsonText(r["name"])
				if o := orgByID[orgID]; o != nil {
					s += " (" + jsonText(o["name"]) + ")"
				}
				add(s)
			}
		}
		for _, r := range meetings {
			owner := personIDs[jsonText(r["owner_id"])]
			participants := false
			var vals []json.RawMessage
			_ = json.Unmarshal(r["participant_ids"], &vals)
			for _, v := range vals {
				id := jsonText(v)
				if id == "" {
					var x map[string]json.RawMessage
					_ = json.Unmarshal(v, &x)
					id = jsonText(x["brian_id"])
				}
				if personIDs[id] {
					participants = true
				}
			}
			if owner || participants {
				s := "Tapaaminen"
				if n := jsonText(r["name"]); n != "" {
					s += ": " + n
				}
				if t := jsonText(r["starts_at"]); t != "" {
					s += " (" + t + ")"
				}
				add(s)
			}
		}
		sort.Strings(out)
		result[email] = out
	}
	return result, nil
}

func jsonBool(b json.RawMessage) (bool, bool) {
	var v bool
	err := json.Unmarshal(b, &v)
	return v, err == nil
}
