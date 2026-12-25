package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"fmt"
	"github.com/google/uuid"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

// The v1 envelope and reply checks are adapted from employee-scratchpad-brain's Go client.
type brainRecord struct {
	Task    string `json:"task_id"`
	Event   string `json:"event_id"`
	Summary string `json:"summary"`
	Next    string `json:"next_action"`
}
type brainReply struct {
	SchemaVersion string `json:"schema_version"`
	RequestID     string `json:"request_id"`
	Operation     string `json:"operation"`
	Status        string `json:"status"`
	LocalState    string `json:"local_state"`
	RemoteState   string `json:"remote_state"`
	Receipt       string `json:"receipt"`
	Version       string `json:"version"`
	Data          struct {
		Records  []brainRecord
		Task     struct{ Context, Action, Acceptance string }
		Verified string `json:"last_verified_at"`
		Pending  int
	}
}
type brainMap map[string]any

func brainCall(ctx context.Context, bin, task, op string, args brainMap, offline bool) (brainReply, int) {
	var reply brainReply
	id := uuid.NewString()
	args["request_id"] = id
	args["schema_version"] = "1.0"
	args["operation"] = op
	args["workspace_id"] = "work"
	args["task_id"] = task
	raw, _ := json.Marshal(args)
	flags := []string{"adapter"}
	if offline {
		flags = append(flags, "--offline")
	}
	cmd := exec.CommandContext(ctx, bin, flags...)
	cmd.Stdin = bytes.NewReader(raw)
	out, err := cmd.Output()
	code := 0
	if err != nil {
		ex, ok := err.(*exec.ExitError)
		if !ok {
			return reply, 5
		}
		code = ex.ExitCode()
	}
	if json.Unmarshal(out, &reply) != nil || reply.SchemaVersion != "1.0" || reply.RequestID != id || reply.Operation != op || reply.Status == "" || reply.LocalState == "" || reply.RemoteState == "" {
		return brainReply{}, 5
	}
	return reply, code
}

func installBrain(mux *http.ServeMux, db *sql.DB, token string) {
	bin := os.Getenv("BRAIN_BIN")
	if !filepath.IsAbs(bin) {
		bin = ""
	}
	if _, err := db.Exec("CREATE TABLE IF NOT EXISTS brain_links (ref TEXT PRIMARY KEY, task TEXT NOT NULL, base TEXT NOT NULL); CREATE TABLE IF NOT EXISTS brain_receipts(event TEXT PRIMARY KEY, receipt TEXT NOT NULL)"); err != nil {
		panic(err)
	}
	mux.HandleFunc("/api/brain", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.Method != "GET" {
			w.WriteHeader(405)
			return
		}
		tasks := []brainMap{}
		if bin != "" {
			ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
			defer cancel()
			var data struct{ Records []brainRecord }
			out, err := exec.CommandContext(ctx, bin, "start", "--offline").Output()
			if err != nil || json.Unmarshal(out, &data) != nil {
				w.WriteHeader(503)
				json.NewEncoder(w).Encode(brainMap{"message": "Gitean paikallista kopiota ei voitu lukea."})
				return
			}
			seen := map[string]bool{}
			for _, v := range data.Records {
				if v.Task == "" || seen[v.Task] {
					continue
				}
				seen[v.Task] = true
				title := v.Next
				if title == "" {
					title = v.Summary
				}
				if title == "" {
					title = "Tallennettu työ"
				}
				tasks = append(tasks, brainMap{"id": v.Task, "title": title, "ref": fmt.Sprintf("brain:%x", sha256.Sum256([]byte(v.Task+"_"+v.Event)))})
			}
		}
		if bin != "" {
			raw, err := json.Marshal(tasks)
			if err == nil {
				_, err = db.ExecContext(r.Context(), "INSERT OR REPLACE INTO task_snapshot VALUES(1,?)", string(raw))
			}
			if err != nil {
				http.Error(w, "task cache unavailable", 500)
				return
			}
		}
		json.NewEncoder(w).Encode(brainMap{"enabled": bin != "", "tasks": tasks})
	})
	mux.HandleFunc("/api/brain/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		send := func(code int, msg string) { w.WriteHeader(code); json.NewEncoder(w).Encode(brainMap{"message": msg}) }
		if bin == "" || r.Method != "POST" || token == "" || r.Header.Get("X-Scratchpad") != token {
			send(403, "Gitea-yhteys ei ole käytössä.")
			return
		}
		var input struct {
			Task string
			Item struct{ Source, Body, Next, Kind string }
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&input) != nil {
			send(400, "Tarkista kirjaus.")
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
		defer cancel()
		switch r.URL.Path {
		case "/api/brain/resume":
			if input.Task == "" {
				send(400, "Valitse tehtävä.")
				return
			}
			reply, code := brainCall(ctx, bin, input.Task, "resume", brainMap{}, true)
			if code != 0 || reply.Version == "" {
				send(403, "Paikallinen kopio ei ole käytettävissä.")
				return
			}
			for _, record := range reply.Data.Records {
				if record.Task != input.Task || record.Event != reply.Version {
					continue
				}
				card := reply.Data.Task
				title := card.Context
				if title == "" {
					title = record.Next
				}
				if title == "" {
					title = record.Summary
				}
				ref := fmt.Sprintf("brain:%x", sha256.Sum256([]byte(input.Task+"_"+reply.Version)))
				if _, err := db.ExecContext(ctx, "INSERT OR IGNORE INTO brain_links VALUES(?,?,?)", ref, input.Task, reply.Version); err != nil {
					send(500, "Lähdeviitteen tallennus epäonnistui.")
					return
				}
				json.NewEncoder(w).Encode(brainMap{"item": brainMap{"title": title, "kind": "task", "body": record.Summary, "next": record.Next, "doneWhen": card.Acceptance, "source": ref, "status": "open", "version": 0}, "verified": reply.Data.Verified, "pending": reply.Data.Pending, "action": card.Action})
				return
			}
			send(404, "Tehtävällä ei ole paikallista kirjausta.")
		case "/api/brain/checkpoint":
			i := input.Item
			var task, base string
			if i.Kind != "task" || strings.TrimSpace(i.Body) == "" || strings.TrimSpace(i.Next) == "" || db.QueryRowContext(ctx, "SELECT task,base FROM brain_links WHERE ref=?", i.Source).Scan(&task, &base) != nil {
				send(400, "Avaa Gitean tehtävä ja anna havainto sekä jatkotoimi.")
				return
			}
			payload := brainMap{"summary": i.Body, "next_action": i.Next}
			raw, _ := json.Marshal([]any{task, base, payload})
			event := fmt.Sprintf("sp%x", sha256.Sum256(raw))
			reply, code := brainCall(ctx, bin, task, "checkpoint", brainMap{"expected_version": base, "event_id": event, "session_id": "scratchpad", "payload": payload}, false)
			if code == 0 && reply.RemoteState == "verified" && reply.Receipt != "" {
				if _, err := db.ExecContext(ctx, "INSERT OR REPLACE INTO brain_receipts VALUES(?,?)", event, reply.Receipt); err != nil {
					send(500, "Gitea vahvisti tallennuksen, mutta kuitti jäi tallentamatta.")
					return
				}
				send(200, "Gitea vahvisti tallennuksen. Avaa uusin kopio ennen seuraavaa muutosta.")
				return
			}
			if code == 4 {
				send(409, "Versio muuttui. Avaa uusin kopio ja vertaa muutoksia.")
				return
			}
			if code == 3 {
				send(403, "Tarkista Gitean käyttöoikeus.")
				return
			}
			if reply.RemoteState == "queued" {
				send(202, "Kirjaus odottaa Gitean vahvistusta. Yritä uudelleen samoilla tiedoilla.")
				return
			}
			send(502, "Giteaan tallennusta ei vahvistettu.")
		default:
			send(404, "Tuntematon toiminto.")
		}
	})
}
