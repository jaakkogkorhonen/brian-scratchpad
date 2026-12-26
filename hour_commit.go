package main

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"io"
	"net/http"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

type hourReceipt struct {
	ID      string `json:"id"`
	Version int    `json:"version"`
	Status  string `json:"status"`
	Message string `json:"message"`
	OdooID  int    `json:"odooId"`
}
type hourCommitRequest struct {
	ID      string `json:"id"`
	Version int    `json:"version"`
	Action  string `json:"action"`
}
type hourHelperInput struct {
	Owner       odooOwner `json:"owner"`
	Action      string    `json:"action"`
	ID          string    `json:"id"`
	Version     int       `json:"version"`
	Date        string    `json:"date"`
	Minutes     int       `json:"minutes"`
	Description string    `json:"description"`
	ProjectID   int       `json:"projectId"`
	TaskID      int       `json:"taskId"`
	OdooID      int       `json:"odooId"`
	Preview     string    `json:"preview"`
}

func installHourCommit(mux *http.ServeMux, db *sql.DB, token, helper string) {
	_, err := db.Exec(`CREATE TABLE IF NOT EXISTS hour_commit_receipts(id TEXT NOT NULL,version INTEGER NOT NULL,status TEXT NOT NULL,message TEXT NOT NULL,odoo_id INTEGER NOT NULL DEFAULT 0,payload TEXT NOT NULL DEFAULT '{}',updated TEXT NOT NULL,PRIMARY KEY(id,version))`)
	if err != nil {
		panic(err)
	}
	mux.HandleFunc("GET /api/hour-commit", func(w http.ResponseWriter, r *http.Request) {
		if token == "" || r.Header.Get("X-Scratchpad") != token {
			http.Error(w, "unauthorized", 401)
			return
		}
		rows, err := db.QueryContext(r.Context(), "SELECT id,version,status,message,odoo_id FROM hour_commit_receipts ORDER BY updated DESC,id")
		if err != nil {
			http.Error(w, "database error", 500)
			return
		}
		defer rows.Close()
		out := make([]hourReceipt, 0)
		for rows.Next() {
			var x hourReceipt
			if rows.Scan(&x.ID, &x.Version, &x.Status, &x.Message, &x.OdooID) != nil {
				http.Error(w, "database error", 500)
				return
			}
			out = append(out, x)
		}
		if rows.Err() != nil {
			http.Error(w, "database error", 500)
			return
		}
		writeJSON(w, 200, out)
	})
	mux.HandleFunc("GET /api/odoo/day", func(w http.ResponseWriter, r *http.Request) {
		if token == "" || r.Header.Get("X-Scratchpad") != token {
			http.Error(w, "unauthorized", 401)
			return
		}
		day := r.URL.Query().Get("date")
		if _, err := time.Parse("2006-01-02", day); err != nil {
			http.Error(w, "invalid date", 400)
			return
		}
		if !filepath.IsAbs(helper) {
			http.Error(w, "unavailable", 503)
			return
		}
		owner := currentOwner(db)
		if !owner.same(owner) {
			http.Error(w, "Päivitä Odoo-luettelo ensin.", 409)
			return
		}
		data, err := runHourHelper(r.Context(), helper, hourHelperInput{Owner: owner, Action: "day", Date: day})
		if err != nil || data.Status != "day" {
			http.Error(w, "unavailable", 502)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeJSON(w, 200, data)
	})
	var busy sync.Mutex
	mux.HandleFunc("POST /api/hour-commit", func(w http.ResponseWriter, r *http.Request) {
		if token == "" || r.Header.Get("X-Scratchpad") != token {
			http.Error(w, "unauthorized", 401)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
		defer r.Body.Close()
		dec := json.NewDecoder(r.Body)
		dec.DisallowUnknownFields()
		var q hourCommitRequest
		if dec.Decode(&q) != nil || dec.Decode(new(any)) != io.EOF || strings.TrimSpace(q.ID) == "" || q.Version < 1 || (q.Action != "preview" && q.Action != "commit" && q.Action != "verify") {
			http.Error(w, "invalid request", 400)
			return
		}
		// Serialize the short state transitions and never hold a DB transaction over MCP.
		if !busy.TryLock() {
			http.Error(w, "busy", 409)
			return
		}
		defer busy.Unlock()
		conflict := func() {
			writeJSON(w, 409, map[string]string{"error": "Kirjauksen tila tai versio muuttui. Päivitä näkymä."})
		}
		failure := func() { http.Error(w, "database error", 500) }
		var prior hourReceipt
		var payload string
		err := db.QueryRow("SELECT id,version,status,message,odoo_id,payload FROM hour_commit_receipts WHERE id=? ORDER BY version DESC LIMIT 1", q.ID).Scan(&prior.ID, &prior.Version, &prior.Status, &prior.Message, &prior.OdooID, &payload)
		if err != nil && err != sql.ErrNoRows {
			failure()
			return
		}
		var in hourHelperInput
		if q.Action == "verify" {
			if prior.Status != "pending" || prior.Version != q.Version {
				conflict()
				return
			}
			if json.Unmarshal([]byte(payload), &in) != nil {
				failure()
				return
			}
			in.Action = "verify"
			in.OdooID = prior.OdooID
		} else {
			if prior.Status == "pending" || prior.Status == "confirmed" {
				conflict()
				return
			}
			var refs string
			var kind string
			in = hourHelperInput{ID: q.ID, Version: q.Version, Action: q.Action}
			err = db.QueryRow("SELECT kind,body,date,minutes,refs FROM workspace_records w WHERE id=? AND version=? AND NOT "+splitExists, q.ID, q.Version).Scan(&kind, &in.Description, &in.Date, &in.Minutes, &refs)
			if err == sql.ErrNoRows {
				conflict()
				return
			}
			var links []WorkspaceRef
			if err != nil || json.Unmarshal([]byte(refs), &links) != nil {
				failure()
				return
			}
			valid := kind == "hours" && in.Date != "" && in.Minutes > 0 && strings.TrimSpace(in.Description) != ""
			for _, ref := range links {
				if ref.System != "odoo_test" {
					continue
				}
				var dst *int
				switch ref.Kind {
				case "project":
					dst = &in.ProjectID
				case "task":
					dst = &in.TaskID
				default:
					continue
				}
				n, e := strconv.Atoi(ref.ID)
				if e != nil || n < 1 || *dst != 0 {
					valid = false
				}
				*dst = n
			}
			if !valid || in.ProjectID == 0 {
				writeJSON(w, 200, hourReceipt{q.ID, q.Version, "blocked", "Tarkista päivä, toteutuneet minuutit, työkuvaus ja Odoon tunnisteet.", 0})
				return
			}
		}
		if helper == "" || !filepath.IsAbs(helper) {
			writeJSON(w, 503, hourReceipt{q.ID, q.Version, "blocked", "Odoon testiyhteyttä ei ole määritetty.", 0})
			return
		}
		owner := currentOwner(db)
		if !owner.same(owner) || (q.Action == "verify" && !owner.same(in.Owner)) {
			http.Error(w, "Tarkista alkuperäinen tili ja päivitä Odoo-luettelo.", 409)
			return
		}
		in.Owner = owner
		if q.Action == "commit" {
			if prior.Status != "ready" || prior.Version != q.Version {
				conflict()
				return
			}
			in.Preview = prior.Message
			b, _ := json.Marshal(in)
			res, e := db.Exec(`UPDATE hour_commit_receipts SET status='pending',message='Tarkista kirjaus Odoosta.',payload=?,updated=? WHERE id=? AND version=? AND status='ready' AND EXISTS(SELECT 1 FROM workspace_records w WHERE id=? AND version=? AND NOT `+splitExists+`)`, string(b), time.Now().UTC().Format(time.RFC3339Nano), q.ID, q.Version, q.ID, q.Version)
			if e != nil {
				failure()
				return
			}
			if n, _ := res.RowsAffected(); n != 1 {
				conflict()
				return
			}
		}
		result, e := runHourHelper(r.Context(), helper, in)
		if q.Action == "preview" {
			if e != nil || (result.Status != "ready" && result.Status != "blocked") || result.Message == "" {
				result = hourHelperOutput{"blocked", "Esikatselu epäonnistui. Tarkista Odoo-yhteys.", 0}
			}
			_, err = db.Exec(`INSERT INTO hour_commit_receipts(id,version,status,message,updated) VALUES(?,?,?,?,?) ON CONFLICT(id,version) DO UPDATE SET status=excluded.status,message=excluded.message,updated=excluded.updated WHERE status IN ('ready','blocked')`, q.ID, q.Version, result.Status, result.Message, time.Now().UTC().Format(time.RFC3339Nano))
		} else {
			if e != nil || !(result.Status == "confirmed" && result.OdooID > 0 || result.Status == "pending" || result.Status == "blocked" && q.Action == "commit") {
				result = hourHelperOutput{"pending", "Kuittaus puuttuu. Tarkista kirjaus Odoosta.", prior.OdooID}
			}
			_, err = db.Exec("UPDATE hour_commit_receipts SET status=?,message=?,odoo_id=?,updated=? WHERE id=? AND version=? AND status='pending'", result.Status, result.Message, result.OdooID, time.Now().UTC().Format(time.RFC3339Nano), q.ID, q.Version)
		}
		if err != nil {
			failure()
			return
		}
		writeJSON(w, 200, hourReceipt{q.ID, q.Version, result.Status, result.Message, result.OdooID})

	})
}

type hourHelperOutput struct {
	Status  string `json:"status"`
	Message string `json:"message"`
	OdooID  int    `json:"odooId"`
}

func runHourHelper(parent context.Context, path string, input hourHelperInput) (hourHelperOutput, error) {
	ctx, cancel := context.WithTimeout(parent, 2*time.Minute)
	defer cancel()
	b, _ := json.Marshal(input)
	cmd := exec.CommandContext(ctx, path)
	cmd.Stdin = bytes.NewReader(b)
	out, err := cmd.Output()
	if err != nil {
		return hourHelperOutput{}, err
	}
	var result hourHelperOutput
	if json.Unmarshal(out, &result) != nil {
		return hourHelperOutput{}, io.ErrUnexpectedEOF
	}
	return result, nil
}
