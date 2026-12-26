package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"io"
	"net/http"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

func installLocalCatalog(mux *http.ServeMux, db *sql.DB, token, helper string) {
	mux.HandleFunc("POST /api/local-catalog", func(w http.ResponseWriter, r *http.Request) {
		if token == "" || r.Header.Get("X-Scratchpad") != token {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 1024)
		dec := json.NewDecoder(r.Body)
		dec.DisallowUnknownFields()
		var input struct{}
		if err := dec.Decode(&input); err != nil {
			http.Error(w, "invalid catalog request", http.StatusBadRequest)
			return
		}
		if err := dec.Decode(new(any)); err != io.EOF {
			http.Error(w, "invalid catalog request", http.StatusBadRequest)
			return
		}
		if helper == "" || !filepath.IsAbs(helper) {
			http.Error(w, "local catalog helper is not configured", http.StatusServiceUnavailable)
			return
		}

		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Minute)
		defer cancel()
		cmd := exec.CommandContext(ctx, helper, "--catalog")
		out, err := cmd.Output()
		if err != nil {
			http.Error(w, "Odoo test catalog could not be read", http.StatusBadGateway)
			return
		}
		var result odooHelperResult
		if json.Unmarshal(out, &result) != nil || result.Environment != "odoo_test" || !validLocalCatalog(result.Projects) {
			http.Error(w, "invalid Odoo test catalog", http.StatusBadGateway)
			return
		}

		tx, err := db.BeginTx(ctx, nil)
		if err != nil {
			http.Error(w, "local catalog refresh failed", http.StatusInternalServerError)
			return
		}
		defer tx.Rollback()
		if err = bindOwner(tx, result.Owner); err != nil {
			http.Error(w, "Odoo-tili ei vastaa työtilaa. Tarkista oma profiili.", 409)
			return
		}
		if _, err = tx.ExecContext(ctx, "DELETE FROM odoo_test_task_snapshot"); err == nil {
			_, err = tx.ExecContext(ctx, "DELETE FROM odoo_test_project_snapshot")
		}
		for _, project := range result.Projects {
			if err != nil {
				break
			}
			_, err = tx.ExecContext(ctx, `INSERT INTO odoo_test_project_snapshot(id,name,customer,updated)
 VALUES(?,?,?,datetime('now'))`, project.ID, strings.TrimSpace(project.Name), strings.TrimSpace(project.Customer.Name))
			for _, task := range project.Tasks {
				if err != nil {
					break
				}
				_, err = tx.ExecContext(ctx, `INSERT INTO odoo_test_task_snapshot(id,project_id,name,updated)
 VALUES(?,?,?,datetime('now'))`, task.ID, project.ID, strings.TrimSpace(task.Name))
			}
		}
		if err == nil {
			_, err = tx.ExecContext(ctx, "DELETE FROM local_match_rows")
		}
		if err != nil || tx.Commit() != nil {
			http.Error(w, "local catalog refresh failed", http.StatusInternalServerError)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"count": len(result.Projects), "owner": result.Owner})
	})
}

func validLocalCatalog(projects []odooProject) bool {
	projectIDs := make(map[int]bool, len(projects))
	taskIDs := map[int]bool{}
	for _, project := range projects {
		if project.ID <= 0 || strings.TrimSpace(project.Name) == "" || projectIDs[project.ID] {
			return false
		}
		projectIDs[project.ID] = true
		for _, task := range project.Tasks {
			if task.ID <= 0 || strings.TrimSpace(task.Name) == "" || taskIDs[task.ID] || task.Closed || task.Project.ID != project.ID {
				return false
			}
			taskIDs[task.ID] = true
		}
	}
	return true
}
