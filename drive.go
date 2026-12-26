package main

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"
)

const driveSchema = `
CREATE TABLE IF NOT EXISTS drive_state(singleton INTEGER PRIMARY KEY CHECK(singleton=1),account TEXT NOT NULL,cursor TEXT NOT NULL,updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS drive_files(id TEXT PRIMARY KEY,meta TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,saved TEXT NOT NULL DEFAULT '',body TEXT NOT NULL DEFAULT '',draft TEXT,base TEXT NOT NULL DEFAULT '',revision INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS drive_doc_revisions(id TEXT NOT NULL,version TEXT NOT NULL,revision TEXT NOT NULL,PRIMARY KEY(id,version));
CREATE TABLE IF NOT EXISTS drive_publications(id TEXT NOT NULL,base TEXT NOT NULL,revision INTEGER NOT NULL,started TEXT NOT NULL,verified TEXT,PRIMARY KEY(id,base,revision));
CREATE TABLE IF NOT EXISTS drive_versions(id TEXT NOT NULL REFERENCES drive_files(id),sha TEXT NOT NULL,version TEXT NOT NULL,created TEXT NOT NULL,kind TEXT NOT NULL,names TEXT NOT NULL,PRIMARY KEY(id,sha,kind,version));
CREATE VIRTUAL TABLE IF NOT EXISTS drive_search USING fts5(id UNINDEXED,name,body,draft,tokenize='unicode61 remove_diacritics 2');
CREATE TRIGGER IF NOT EXISTS drive_search_add AFTER INSERT ON drive_files BEGIN
 INSERT INTO drive_search(rowid,id,name,body,draft) VALUES(new.rowid,new.id,json_extract(new.meta,'$.name'),new.body,new.draft);END;
CREATE TRIGGER IF NOT EXISTS drive_search_update AFTER UPDATE OF meta,body,draft ON drive_files WHEN old.meta<>new.meta OR old.body<>new.body OR old.draft IS NOT new.draft BEGIN
 DELETE FROM drive_search WHERE rowid=old.rowid;
 INSERT INTO drive_search(rowid,id,name,body,draft) VALUES(new.rowid,new.id,json_extract(new.meta,'$.name'),new.body,new.draft);END;`

type driveFile struct {
	ID       string   `json:"id"`
	Name     string   `json:"name"`
	Mime     string   `json:"mimeType"`
	Version  string   `json:"version"`
	Modified string   `json:"modifiedTime"`
	Parents  []string `json:"parents"`
	URL      string   `json:"webViewLink"`
	Saved    string   `json:"savedVersion,omitempty"`
	Dirty    bool     `json:"dirty,omitempty"`
}
type driveAction struct {
	Action   string `json:"action"`
	ID       string `json:"id,omitempty"`
	Q        string `json:"q,omitempty"`
	Text     string `json:"text"`
	Revision int    `json:"revision"`
	SHA      string `json:"sha,omitempty"`
	Name     string `json:"name,omitempty"`
}
type driveVersion struct {
	SHA     string   `json:"sha"`
	Version string   `json:"version"`
	Created string   `json:"created"`
	Kind    string   `json:"kind"`
	Names   []string `json:"names"`
}
type driveReceipt struct {
	Version  string `json:"version"`
	Base     string `json:"base"`
	Revision int    `json:"revision"`
}
type driveDoc struct {
	Receipt  *driveReceipt  `json:"receipt,omitempty"`
	File     driveFile      `json:"file"`
	Text     string         `json:"text"`
	Draft    *string        `json:"draft"`
	Base     string         `json:"baseVersion"`
	Revision int            `json:"revision"`
	Versions []driveVersion `json:"versions"`
}
type driveReply struct {
	Account     string
	Cursor      string
	File        driveFile
	Files       json.RawMessage
	Incremental bool
	Removed     []string
	Text        string
}
type driveStore struct {
	db     *sql.DB
	google func(context.Context, map[string]string) (driveReply, error)
	save   func(context.Context, string, map[string][]byte) (string, error)
	read   func(context.Context, string, string, string) ([]byte, error)
	mu     sync.Mutex
}

var driveID = regexp.MustCompile("^[A-Za-z0-9_-]{1,256}$")
var driveUnknown = errors.New("Julkaisua ei voitu varmentaa. Valitse Hae tiedosto Giteaan. Tarkistus ei kirjoita Googleen uudelleen.")
var driveArchiveMissing = errors.New("Julkaisu varmistettiin Google Docsista, mutta Gitea-tallennus epäonnistui. Hae julkaistu tiedosto uudelleen Giteaan.")
var driveConflict = errors.New("Lähde tai luonnos on muuttunut. Hae tiedosto Giteaan ja vertaa versioita ennen uutta julkaisua.")
var driveAccessErr = errors.New("Drive-haku ei onnistunut. Tarkista Yhteydet-näkymän Drive-valtuutus ja pääsy tiedostoon.")
var driveGitErr = errors.New("Yksityisen Gitean tiedostoversiota ei voitu varmistaa. Tarkista Gitea-yhteys ja käyttöoikeudet.")

func driveNow() string { return time.Now().UTC().Format(time.RFC3339Nano) }

func driveGoogle(ctx context.Context, in map[string]string) (driveReply, error) {
	var out driveReply
	path := os.Getenv("SCRATCHPAD_DRIVE_HELPER")
	if !filepath.IsAbs(path) {
		return out, driveAccessErr
	}
	if access := googleAccess(ctx); access != "" {
		in["browser_access"] = access
	}
	b, _ := json.Marshal(in)
	cmd := exec.CommandContext(ctx, path)
	cmd.Stdin = bytes.NewReader(b)
	buf, err := cmd.Output()
	var exit *exec.ExitError
	if errors.As(err, &exit) && exit.ExitCode() == 3 {
		return out, driveConflict
	}
	if err != nil || json.Unmarshal(buf, &out) != nil || out.Account == "" {
		return out, driveAccessErr
	}
	return out, nil
}
func installDrive(mux *http.ServeMux, db *sql.DB, token string) error {
	if _, err := db.Exec(driveSchema); err != nil {
		return err
	}
	d := &driveStore{db: db, google: driveGoogle, save: func(ctx context.Context, id string, files map[string][]byte) (string, error) {
		remote, err := driveRemoteForDB(db)
		if err != nil {
			return "", err
		}
		return saveDriveVersionRemote(ctx, remote, id, files)
	}, read: func(ctx context.Context, id, sha, name string) ([]byte, error) {
		remote, err := driveRemoteForDB(db)
		if err != nil {
			return nil, err
		}
		return readDriveVersionRemote(ctx, remote, id, sha, name)
	}}
	mux.HandleFunc("POST /api/drive", func(w http.ResponseWriter, r *http.Request) {
		if token == "" || r.Header.Get("X-Scratchpad") != token {
			http.Error(w, "unauthorized", 403)
			return
		}
		var a driveAction
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<20))
		dec.DisallowUnknownFields()
		if dec.Decode(&a) != nil || dec.Decode(new(any)) != io.EOF {
			http.Error(w, "invalid request", 400)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 5*time.Minute)
		defer cancel()
		val, err := d.run(ctx, a)
		if err != nil {
			msg, status := "Tiedoston käsittely epäonnistui.", 500
			switch err {
			case driveConflict:
				msg, status = err.Error(), 409
			case driveAccessErr, driveGitErr, driveUnknown, driveArchiveMissing:
				msg, status = err.Error(), 502
			case sql.ErrNoRows:
				msg, status = "Tiedostoa ei löydy omasta Drivesta.", 404
			}
			writeJSON(w, status, map[string]string{"message": msg})
			return
		}
		writeJSON(w, 200, val)
	})
	return nil
}

func (d *driveStore) list(q string) (any, error) {
	args := []any{}
	query := "SELECT meta,saved,draft IS NOT NULL FROM drive_files WHERE active=1 OR draft IS NOT NULL"
	if words := strings.Fields(q); len(words) > 0 {
		for i, s := range words {
			words[i] = `"` + strings.ReplaceAll(s, `"`, `""`) + `"*`
		}
		query = "SELECT meta,saved,draft IS NOT NULL FROM drive_files WHERE (active=1 OR draft IS NOT NULL) AND rowid IN (SELECT rowid FROM drive_search WHERE drive_search MATCH ?)"
		args = append(args, strings.Join(words, " AND "))
	}
	rows, err := d.db.Query(query+" ORDER BY json_extract(meta,'$.modifiedTime') DESC,id", args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	files := []driveFile{}
	for rows.Next() {
		var f driveFile
		var raw string
		if err = rows.Scan(&raw, &f.Saved, &f.Dirty); err != nil {
			return nil, err
		}
		if err = json.Unmarshal([]byte(raw), &f); err != nil {
			return nil, err
		}
		files = append(files, f)
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	var updated string
	if err = d.db.QueryRow("SELECT updated FROM drive_state").Scan(&updated); err != nil && err != sql.ErrNoRows {
		return nil, err
	}
	return map[string]any{"files": files, "updated": updated}, nil
}

func (d *driveStore) open(id string) (driveDoc, error) {
	x := driveDoc{Versions: []driveVersion{}}
	var raw string
	err := d.db.QueryRow("SELECT meta,saved,body,draft,base,revision FROM drive_files WHERE id=? AND (active=1 OR draft IS NOT NULL)", id).Scan(&raw, &x.File.Saved, &x.Text, &x.Draft, &x.Base, &x.Revision)
	if err != nil {
		return x, err
	}
	if err = json.Unmarshal([]byte(raw), &x.File); err != nil {
		return x, err
	}
	x.File.Dirty = x.Draft != nil
	var receipt driveReceipt
	if err = d.db.QueryRow("SELECT verified,base,revision FROM drive_publications WHERE id=? AND verified IS NOT NULL AND verified<>'' ORDER BY rowid DESC LIMIT 1", id).Scan(&receipt.Version, &receipt.Base, &receipt.Revision); err == nil {
		x.Receipt = &receipt
	} else if err != sql.ErrNoRows {
		return x, err
	}
	rows, err := d.db.Query("SELECT sha,version,created,kind,names FROM drive_versions WHERE id=? ORDER BY rowid DESC", id)
	if err != nil {
		return x, err
	}
	defer rows.Close()
	for rows.Next() {
		var v driveVersion
		if err = rows.Scan(&v.SHA, &v.Version, &v.Created, &v.Kind, &raw); err != nil {
			return x, err
		}
		if err = json.Unmarshal([]byte(raw), &v.Names); err != nil {
			return x, err
		}
		x.Versions = append(x.Versions, v)
	}
	return x, rows.Err()
}

func (d *driveStore) refresh(ctx context.Context, account, cursor string) error {
	in := map[string]string{"action": "list"}
	if cursor != "" {
		in = map[string]string{"action": "changes", "cursor": cursor, "account": account}
	}
	reply, err := d.google(ctx, in)
	if err != nil {
		return err
	}
	if reply.Account == "" || account != "" && reply.Account != account || reply.Cursor == "" || reply.Incremental && cursor == "" {
		return driveConflict
	}
	var files []driveFile
	if json.Unmarshal(reply.Files, &files) != nil || files == nil {
		return driveAccessErr
	}
	tx, err := d.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if !reply.Incremental {
		if _, err = tx.Exec("UPDATE drive_files SET active=0"); err != nil {
			return err
		}
	}
	for _, id := range reply.Removed {
		if _, err = tx.Exec("UPDATE drive_files SET active=0 WHERE id=?", id); err != nil {
			return err
		}
	}
	for _, f := range files {
		if !driveID.MatchString(f.ID) || f.Name == "" {
			return driveAccessErr
		}
		raw, _ := json.Marshal(f)
		if _, err = tx.Exec("INSERT INTO drive_files(id,meta) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET meta=excluded.meta,active=1", f.ID, string(raw)); err != nil {
			return err
		}
	}
	if _, err = tx.Exec("INSERT OR REPLACE INTO drive_state VALUES(1,?,?,?)", reply.Account, reply.Cursor, driveNow()); err != nil {
		return err
	}
	return tx.Commit()
}

func (d *driveStore) run(ctx context.Context, a driveAction) (any, error) {
	if a.Action == "list" {
		return d.list(a.Q)
	}
	if !driveID.MatchString(a.ID) && a.Action != "refresh" {
		return nil, sql.ErrNoRows
	}
	if a.Action == "open" {
		return d.open(a.ID)
	}
	if a.Action == "read" {
		var exists int
		if e := d.db.QueryRow("SELECT 1 FROM drive_versions v,json_each(v.names) n WHERE v.id=? AND v.sha=? AND n.value=?", a.ID, a.SHA, a.Name).Scan(&exists); e != nil {
			return nil, e
		}
		data, e := d.read(ctx, a.ID, a.SHA, a.Name)
		if e != nil {
			return nil, driveGitErr
		}
		return map[string][]byte{"data": data}, nil
	}
	if a.Action == "draft" || a.Action == "rebase" {
		res, err := d.db.Exec(`UPDATE drive_files SET draft=?,base=CASE WHEN draft IS NULL OR ? THEN saved ELSE base END, revision=revision+1 WHERE id=? AND revision=? AND saved<>'' AND (NOT ? OR saved=json_extract(meta,'$.version'))`, a.Text, a.Action == "rebase", a.ID, a.Revision, a.Action == "rebase")
		if err != nil {
			return nil, err
		}
		if n, _ := res.RowsAffected(); n != 1 {
			return nil, driveConflict
		}
		return d.open(a.ID)
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	var account, cursor string
	err := d.db.QueryRow("SELECT account,cursor FROM drive_state").Scan(&account, &cursor)
	if err != nil && err != sql.ErrNoRows {
		return nil, err
	}
	if a.Action == "refresh" {
		if err = d.refresh(ctx, account, cursor); err != nil {
			return nil, err
		}
		return d.list(a.Q)
	}
	x, err := d.open(a.ID)
	if err != nil {
		return nil, err
	}
	if a.Action != "fetch" && x.Revision != a.Revision {
		return nil, driveConflict
	}
	f := x.File
	f.Saved = ""
	f.Dirty = false
	kind := "source"
	assets := map[string][]byte{}
	text := x.Text
	switch a.Action {
	case "save":
		if x.File.Saved == "" {
			return nil, driveConflict
		}
		kind = "draft"
		f.Version = x.File.Saved
		if x.Draft != nil {
			f.Version = x.Base
		}
		assets["draft.md"] = []byte(a.Text)
	case "fetch", "publish":
		request := map[string]string{"action": a.Action, "id": a.ID, "account": account}
		if a.Action == "publish" {
			if a.Text == x.Text || f.Mime != "application/vnd.google-apps.document" || x.Draft == nil || a.Text != *x.Draft || x.Base != f.Version || x.Base != x.File.Saved {
				return nil, driveConflict
			}
			kind = "published"
			if _, err = d.db.Exec("INSERT INTO drive_publications VALUES(?,?,?,?,NULL)", a.ID, x.Base, x.Revision, driveNow()); err != nil {
				return nil, driveUnknown
			}
			request["text"] = a.Text
			request["version"] = x.Base
			var revision string
			if err = d.db.QueryRow("SELECT revision FROM drive_doc_revisions WHERE id=? AND version=?", a.ID, x.Base).Scan(&revision); err == nil {
				request["docsRevision"] = revision
			} else if err != sql.ErrNoRows {
				return nil, err
			}
		}
		reply, e := d.google(ctx, request)
		if e == driveConflict {
			return nil, e
		}
		matches := func() bool {
			return e == nil && x.Draft != nil && reply.Account == account && reply.File.ID == a.ID &&
				reply.File.Version != "" && reply.File.Version != x.Base &&
				(reply.Text == *x.Draft || !strings.HasSuffix(*x.Draft, "\n") && reply.Text == *x.Draft+"\n")
		}
		if kind == "published" {
			// Drive metadata can lag a successful Docs write. Never replay a batchUpdate.
			for _, wait := range []time.Duration{time.Second, 2 * time.Second} {
				if matches() {
					break
				}
				select {
				case <-ctx.Done():
					return nil, driveUnknown
				case <-time.After(wait):
				}
				reply, e = d.google(ctx, map[string]string{"action": "fetch", "id": a.ID, "account": account})
			}
			if !matches() {
				return nil, driveUnknown
			}
		} else if matches() {
			var pending bool
			if err = d.db.QueryRow("SELECT EXISTS(SELECT 1 FROM drive_publications WHERE id=? AND base=? AND revision=?)", a.ID, x.Base, x.Revision).Scan(&pending); err != nil {
				return nil, err
			}
			if pending {
				kind = "published"
			}
		}
		if kind == "published" {
			if _, err = d.db.Exec("UPDATE drive_publications SET verified=? WHERE id=? AND base=? AND revision=?", reply.File.Version, a.ID, x.Base, x.Revision); err != nil {
				return nil, driveUnknown
			}
		}
		if e != nil {
			return nil, e
		}
		if reply.Account != account || reply.File.ID != a.ID || reply.File.Version == "" {
			return nil, driveConflict
		}
		if json.Unmarshal(reply.Files, &assets) != nil || len(assets) == 0 {
			return nil, driveAccessErr
		}
		text, f = reply.Text, reply.File
	default:
		return nil, sql.ErrNoRows
	}
	meta, _ := json.Marshal(f)
	assets["metadata.json"] = meta
	names := make([]string, 0, len(assets))
	for name := range assets {
		names = append(names, name)
	}
	sort.Strings(names)
	b, _ := json.Marshal(names)
	sha, err := d.save(ctx, a.ID, assets)
	if err != nil && kind == "published" {
		return nil, driveArchiveMissing
	}
	if err != nil {
		return nil, driveGitErr
	}
	tx, err := d.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	if doc, ok := assets["document.json"]; ok {
		var header struct {
			Revision string `json:"revisionId"`
		}
		if json.Unmarshal(doc, &header) == nil && header.Revision != "" {
			if _, err = tx.Exec("INSERT OR REPLACE INTO drive_doc_revisions VALUES(?,?,?)", a.ID, f.Version, header.Revision); err != nil {
				return nil, err
			}
		}
	}
	if _, err = tx.Exec("INSERT OR IGNORE INTO drive_versions VALUES(?,?,?,?,?,?)", a.ID, sha, f.Version, driveNow(), kind, string(b)); err != nil {
		return nil, err
	}
	var res sql.Result
	if kind == "draft" {
		res, err = tx.Exec("UPDATE drive_files SET draft=?,base=?,revision=revision+1 WHERE id=? AND revision=?", a.Text, f.Version, a.ID, x.Revision)
	} else {
		res, err = tx.Exec(`UPDATE drive_files SET meta=?,body=?,saved=?,draft=CASE WHEN ? THEN NULL ELSE draft END,base=CASE WHEN ? THEN '' ELSE base END,revision=revision+1 WHERE id=? AND revision=?`, string(meta), text, f.Version, kind == "published", kind == "published", a.ID, x.Revision)
	}
	if err != nil {
		return nil, err
	}
	if err = tx.Commit(); err != nil {
		return nil, err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return nil, driveConflict
	}
	return d.open(a.ID)
}
