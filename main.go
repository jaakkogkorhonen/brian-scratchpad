package main

import (
	"context"
	"crypto/rand"
	"database/sql"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

//go:embed web/*
var webFiles embed.FS

type Item struct {
	Answer   string   `json:"answer,omitempty"`
	Depends  []string `json:"depends,omitempty"`
	Asked    string   `json:"asked,omitempty"`
	Answered string   `json:"answered,omitempty"`
	ID       string   `json:"id"`
	Title    string   `json:"title"`
	Body     string   `json:"body"`
	Next     string   `json:"next"`
	DoneWhen string   `json:"doneWhen"`
	Source   string   `json:"source"`
	Kind     string   `json:"kind"`
	Shared   string   `json:"shared"`
	Target   string   `json:"target"`
	Previous string   `json:"previous"`
	Status   string   `json:"status"`
	Updated  string   `json:"updated"`
	Version  int      `json:"version"`
	Due      string   `json:"due"`
}

type Server struct {
	db       *sql.DB
	token    string
	addrHost string
}

func main() {
	profile, err := applyUserProfile()
	if err != nil {
		log.Fatal(err)
	}
	if len(os.Args) == 2 && os.Args[1] == "import-holidays" {
		if err := importHolidays(); err != nil {
			log.Fatal(err)
		}
		return
	}
	if len(os.Args) == 3 && os.Args[1] == "import-calendar" {
		if err := importCalendar(os.Args[2]); err != nil {
			log.Fatal(err)
		}
		return
	}
	addr := envOr("SCRATCHPAD_ADDR", "127.0.0.1:18765")
	if err := validateListenAddress(addr); err != nil {
		log.Fatal(err)
	}
	dataDir, err := dataDirectory()
	if err != nil {
		log.Fatal(err)
	}
	if len(os.Args) > 1 {
		if len(os.Args) != 3 {
			log.Fatal("scratchpad backup FILE | restore FILE")
		}
		switch os.Args[1] {
		case "backup":
			err = BackupDatabase(context.Background(), filepath.Join(dataDir, "scratchpad.db"), os.Args[2])
		case "restore":
			err = RestoreDatabase(context.Background(), os.Args[2], dataDir)
		default:
			log.Fatal("scratchpad backup FILE | restore FILE")
		}
		if err != nil {
			log.Fatal(err)
		}
		fmt.Printf("Scratchpad · %s · %s OK\n", profile.Name, os.Args[1])
		return
	}
	db, err := openDB(filepath.Join(dataDir, "scratchpad.db"))
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	token, err := newToken()
	if err != nil {
		log.Fatal(err)
	}
	srv := &Server{db: db, token: token, addrHost: addr}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/state", srv.getState)
	mux.HandleFunc("POST /api/save", srv.saveItem)
	mux.HandleFunc("POST /api/brian/cache", srv.cacheGold)
	odooHelper := os.Getenv("SCRATCHPAD_ODOO_TEST_HELPER")
	// Legacy day text is a read-only source after migration.
	if err := installSettings(mux, db, token); err != nil {
		log.Fatal(err)
	}
	if err := installDrive(mux, db, token); err != nil {
		log.Fatal(err)
	}
	installLocalMatch(mux, db, token)
	base, err := os.UserConfigDir()
	if err != nil {
		log.Fatal(err)
	}
	installRecovery(mux, token, dataDir, base)
	installConnections(mux, token, os.Getenv("SCRATCHPAD_CALENDAR_CONNECT_HELPER"), odooHelper)
	installLocalCatalog(mux, db, token, odooHelper)
	installHourCommit(mux, db, token, os.Getenv("SCRATCHPAD_ODOO_COMMIT_HELPER"))
	installBrain(mux, db, token)
	installDaily(mux, db, token)
	installDrafts(mux, db, token)
	installCalendar(mux, db, token)
	installWorkspaceCalendar(mux, db, token)
	if err := installWorkspace(mux, db, token); err != nil {
		log.Fatal(err)
	}
	if err := migrateHours(db); err != nil {
		log.Fatal(err)
	}
	installWorkdays(mux, db)
	static, err := fs.Sub(webFiles, "web")
	if err != nil {
		log.Fatal(err)
	}
	mux.Handle("/", http.FileServer(http.FS(static)))
	listener, err := net.Listen("tcp", addr)
	if err != nil {
		log.Fatal(err)
	}
	session, err := newBrowserSession()
	if err != nil {
		log.Fatal(err)
	}
	handler := srv.guard(session.protect(mux))
	if root := os.Getenv("SCRATCHPAD_CHROMEOS_DIR"); root != "" {
		if err = installChromeOSBridge(db, mux); err != nil {
			log.Fatal(err)
		}
		handler, err = srv.chromeOSHandler(root, session, mux)
		if err != nil {
			log.Fatal(err)
		}
	}
	fmt.Printf("Scratchpad · %s · http://%s/\nKertakoodi: %s\n", profile.Name, addr, session.code)
	log.Fatal(http.Serve(listener, handler))
}

func (s *Server) guard(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'")
		if strings.HasPrefix(r.URL.Path, "/api/") {
			w.Header().Set("Cache-Control", "no-store")
		}
		if !s.allowedHost(r.Host) {
			http.Error(w, "invalid host", http.StatusForbidden)
			return
		}
		if origin := r.Header.Get("Origin"); origin != "" && !s.allowedOrigin(origin, r.Host) {
			http.Error(w, "invalid origin", http.StatusForbidden)
			return
		}
		if token := r.Header.Get("X-Scratchpad"); token != "" && token != s.token {
			http.Error(w, "Istunto on vaihtunut. Avaa työtila uudelleen.", http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) allowedHost(host string) bool {
	host = strings.ToLower(host)
	_, port, err := net.SplitHostPort(host)
	if err != nil {
		return false
	}
	name := strings.Trim(strings.ToLower(strings.Split(host, ":")[0]), "[]")
	_, configuredPort, configErr := net.SplitHostPort(s.addrHost)
	if configErr != nil {
		return false
	}
	return (name == "127.0.0.1" || name == "localhost" || name == "[::1]") && port == configuredPort
}

func (s *Server) allowedOrigin(origin, host string) bool {
	u, err := url.Parse(origin)
	return err == nil && u.Scheme == "http" && u.User == nil && u.Path == "" && u.RawQuery == "" && u.Fragment == "" && strings.EqualFold(u.Host, host)
}

func (s *Server) getState(w http.ResponseWriter, r *http.Request) {
	rows, err := s.db.QueryContext(r.Context(), `SELECT id,title,body,next,done_when,source,kind,shared,target,previous,status,updated,version,due,coalesce(a.answer,''),coalesce(a.asked,''),coalesce(a.answered,''),(SELECT json_group_array(work) FROM wait_links WHERE question=items.id) FROM items LEFT JOIN wait_answers a ON a.question=items.id ORDER BY updated DESC,id`)
	if err != nil {
		http.Error(w, "database error", http.StatusInternalServerError)
		return
	}
	defer rows.Close()
	items := make([]Item, 0)
	for rows.Next() {
		var i Item
		var links string
		if err := rows.Scan(&i.ID, &i.Title, &i.Body, &i.Next, &i.DoneWhen, &i.Source, &i.Kind, &i.Shared, &i.Target, &i.Previous, &i.Status, &i.Updated, &i.Version, &i.Due, &i.Answer, &i.Asked, &i.Answered, &links); err != nil || json.Unmarshal([]byte(links), &i.Depends) != nil {
			http.Error(w, "database error", http.StatusInternalServerError)
			return
		}
		items = append(items, i)
	}
	if err := rows.Err(); err != nil {
		http.Error(w, "database error", http.StatusInternalServerError)
		return
	}
	tasks := json.RawMessage("[]")
	var snapshot string
	if err := s.db.QueryRowContext(r.Context(), "SELECT tasks FROM task_snapshot WHERE id=1").Scan(&snapshot); err == nil {
		tasks = json.RawMessage(snapshot)
	} else if err != sql.ErrNoRows {
		http.Error(w, "database error", 500)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"brainTasks": tasks, "items": items, "token": s.token})
}

func (s *Server) saveItem(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("X-Scratchpad") != s.token {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	var item Item
	if err := dec.Decode(&item); err != nil {
		http.Error(w, "invalid item", http.StatusBadRequest)
		return
	}
	if err := dec.Decode(new(any)); !errors.Is(err, io.EOF) {
		http.Error(w, "invalid item", http.StatusBadRequest)
		return
	}
	if item.ID == "" {
		item.ID = mustID()
	}
	if item.Kind == "" {
		item.Kind = "task"
	}
	if item.Status == "" {
		item.Status = "open"
	}
	item.Updated = time.Now().UTC().Format(time.RFC3339Nano)
	var current int
	err := s.db.QueryRowContext(r.Context(), "SELECT version FROM items WHERE id=?", item.ID).Scan(&current)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		http.Error(w, "database error", http.StatusInternalServerError)
		return
	}
	if errors.Is(err, sql.ErrNoRows) {
		if item.Version != 0 {
			writeJSON(w, http.StatusConflict, map[string]string{"error": "version conflict"})
			return
		}
		item.Version = 1
	} else {
		if item.Version != current {
			writeJSON(w, http.StatusConflict, map[string]string{"error": "version conflict"})
			return
		}
		item.Version = current + 1
	}
	if item.Kind == "waiting" {
		if item.Source != "catchup" || strings.TrimSpace(item.Target) == "" || strings.TrimSpace(item.Body) == "" || (item.Status != "done" && item.Status != "open") || (item.Status == "done") != (strings.TrimSpace(item.Answer) != "") {
			http.Error(w, "invalid question", 400)
			return
		}
		item.Asked = item.Updated
		item.Answered = ""
		var oldAnswer, oldTime string
		err = s.db.QueryRow("SELECT asked,answer,answered FROM wait_answers WHERE question=?", item.ID).Scan(&item.Asked, &oldAnswer, &oldTime)
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			http.Error(w, "database error", 500)
			return
		}
		if item.Status == "done" {
			item.Answered = item.Updated
			if oldAnswer == item.Answer {
				item.Answered = oldTime
			}
		}
	} else {
		item.Depends = nil
		item.Answer = ""
		item.Asked = ""
		item.Answered = ""
	}
	payload, err := json.Marshal(item)
	if err != nil {
		http.Error(w, "invalid item", http.StatusBadRequest)
		return
	}
	tx, err := s.db.BeginTx(r.Context(), nil)
	if err != nil {
		http.Error(w, "database error", http.StatusInternalServerError)
		return
	}
	defer tx.Rollback()
	result, err := tx.ExecContext(r.Context(), `INSERT INTO items(id,title,body,next,done_when,source,kind,shared,target,previous,status,updated,version,due) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,next=excluded.next,done_when=excluded.done_when,source=excluded.source,kind=excluded.kind,shared=excluded.shared,target=excluded.target,previous=excluded.previous,status=excluded.status,updated=excluded.updated,version=excluded.version,due=excluded.due
WHERE items.version=excluded.version-1`, item.ID, item.Title, item.Body, item.Next, item.DoneWhen, item.Source, item.Kind, item.Shared, item.Target, item.Previous, item.Status, item.Updated, item.Version, item.Due)
	if err == nil {
		var affected int64
		affected, err = result.RowsAffected()
		if err == nil && affected == 0 {
			writeJSON(w, http.StatusConflict, map[string]string{"error": "version conflict"})
			return
		}
	}
	if err == nil {
		_, err = tx.Exec("DELETE FROM wait_links WHERE question=?", item.ID)
	}
	if err == nil && item.Kind == "waiting" {
		_, err = tx.Exec("INSERT OR REPLACE INTO wait_answers VALUES(?,?,?,?)", item.ID, item.Answer, item.Asked, item.Answered)
		for _, work := range item.Depends {
			if err != nil {
				break
			}
			query := "SELECT count(*) FROM items WHERE id=? AND kind IN ('task','mine')"
			key := work
			if strings.HasPrefix(work, "workspace:") {
				query = "SELECT count(*) FROM workspace_records WHERE id=? AND kind IN ('task','promise')"
				key = strings.TrimPrefix(work, "workspace:")
			}
			var n int
			if tx.QueryRow(query, key).Scan(&n) != nil || n != 1 {
				http.Error(w, "invalid dependency", 400)
				return
			}
			_, err = tx.Exec("INSERT INTO wait_links VALUES(?,?)", item.ID, work)
		}
	} else if err == nil {
		_, err = tx.Exec("DELETE FROM wait_answers WHERE question=?", item.ID)
	}
	if err == nil {
		_, err = tx.ExecContext(r.Context(), "INSERT INTO item_history(id,version,saved_at,payload) VALUES(?,?,?,?)", item.ID, item.Version, item.Updated, string(payload))
	}
	if err != nil {
		http.Error(w, "database error", http.StatusInternalServerError)
		return
	}
	if err = tx.Commit(); err != nil {
		http.Error(w, "database error", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, item)
}

func openDB(path string) (*sql.DB, error) {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	info, err := os.Stat(dir)
	if err != nil {
		return nil, err
	}
	if info.Mode().Perm()&0077 != 0 {
		return nil, fmt.Errorf("data directory %q must be private (mode 0700)", dir)
	}
	db, err := sql.Open("sqlite", "file:"+filepath.ToSlash(path)+"?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)&_pragma=synchronous(FULL)&_pragma=fullfsync(ON)&_pragma=foreign_keys(ON)")
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if err := db.Ping(); err != nil {
		db.Close()
		return nil, err
	}
	if _, err := db.Exec(`CREATE TABLE IF NOT EXISTS drafts(key TEXT PRIMARY KEY,version INTEGER NOT NULL,data TEXT NOT NULL CHECK(json_valid(data)));
CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,title TEXT NOT NULL,body TEXT NOT NULL,next TEXT NOT NULL,done_when TEXT NOT NULL,source TEXT NOT NULL,kind TEXT NOT NULL,shared TEXT NOT NULL,target TEXT NOT NULL,previous TEXT NOT NULL,status TEXT NOT NULL,updated TEXT NOT NULL,version INTEGER NOT NULL,due TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS wait_answers(question TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,answer TEXT NOT NULL,asked TEXT NOT NULL,answered TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS wait_links(question TEXT REFERENCES items(id) ON DELETE CASCADE,work TEXT NOT NULL,PRIMARY KEY(question,work));
CREATE TABLE IF NOT EXISTS item_history(id TEXT NOT NULL,version INTEGER NOT NULL,saved_at TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(id,version));
CREATE INDEX IF NOT EXISTS idx_items_updated ON items(updated DESC);`); err != nil {
		db.Close()
		return nil, err
	}
	if err := os.Chmod(path, 0600); err != nil {
		db.Close()
		return nil, err
	}
	if err := initBrianCache(db); err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}

func dataDirectory() (string, error) {
	if p := os.Getenv("SCRATCHPAD_DATA_DIR"); p != "" {
		return filepath.Abs(p)
	}
	base, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(base, "brian-scratchpad"), nil
}

func validateListenAddress(addr string) error {
	host, port, err := net.SplitHostPort(addr)
	if err != nil || net.ParseIP(host) == nil || !net.ParseIP(host).Equal(net.ParseIP("127.0.0.1")) || port == "" {
		return fmt.Errorf("scratchpad must bind to 127.0.0.1 with a port")
	}
	return nil
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
func newToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}
func mustID() string {
	t, err := newToken()
	if err != nil {
		panic(err)
	}
	return t[:24]
}
func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
