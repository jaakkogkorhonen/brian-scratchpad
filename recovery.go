package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"

	sqlite "modernc.org/sqlite"
)

// BackupDatabase creates a consistent SQLite Backup API snapshot at destination.
// Committed changes in the WAL are included while the application is open.
// destination must not already exist; its parent must be private (0700).
func BackupDatabase(ctx context.Context, source, destination string) (err error) {
	source, err = filepath.Abs(source)
	if err != nil {
		return err
	}
	destination, err = filepath.Abs(destination)
	if err != nil {
		return err
	}
	if source == destination {
		return errors.New("backup destination must differ from source")
	}
	if err := requirePrivateFile(source); err != nil {
		return fmt.Errorf("source database: %w", err)
	}
	if err := requirePrivateDir(filepath.Dir(destination)); err != nil {
		return err
	}
	if _, err := os.Lstat(destination); err == nil {
		return fmt.Errorf("backup destination already exists: %s", destination)
	} else if !errors.Is(err, os.ErrNotExist) {
		return err
	}

	src, err := sql.Open("sqlite", sqliteURI(source, "mode=rw"))
	if err != nil {
		return err
	}
	defer src.Close()
	src.SetMaxOpenConns(1)
	if err = src.PingContext(ctx); err != nil {
		return err
	}
	f, err := os.OpenFile(destination, os.O_CREATE|os.O_EXCL|os.O_RDWR, 0600)
	if err != nil {
		return err
	}
	if err = f.Close(); err != nil {
		_ = os.Remove(destination)
		return err
	}
	completed := false
	defer func() {
		if !completed {
			_ = os.Remove(destination)
		}
	}()
	conn, err := src.Conn(ctx)
	if err != nil {
		return err
	}
	defer conn.Close()
	err = conn.Raw(func(raw any) error {
		b, ok := raw.(interface {
			NewBackup(string) (*sqlite.Backup, error)
		})
		if !ok {
			return errors.New("SQLite driver does not support online backup")
		}
		backup, e := b.NewBackup(sqliteURI(destination, "mode=rw"))
		if e != nil {
			return e
		}
		for {
			done, stepErr := backup.Step(-1)
			if stepErr != nil {
				_ = backup.Finish()
				return stepErr
			}
			if done {
				continue
			}
			break
		}
		return backup.Finish()
	})
	if err != nil {
		return err
	}
	if err = os.Chmod(destination, 0600); err != nil {
		return err
	}
	if err = verifyDatabase(ctx, destination); err != nil {
		return fmt.Errorf("verify backup: %w", err)
	}
	completed = true
	return nil
}

// RestoreDatabase restores a verified backup as scratchpad.db into an empty
// data directory. It refuses to overwrite any existing directory contents.
func RestoreDatabase(ctx context.Context, backupPath, dataDir string) error {
	backupPath, err := filepath.Abs(backupPath)
	if err != nil {
		return err
	}
	dataDir, err = filepath.Abs(dataDir)
	if err != nil {
		return err
	}
	if err := verifyDatabase(ctx, backupPath); err != nil {
		return fmt.Errorf("backup is not valid: %w", err)
	}
	if err := os.Mkdir(dataDir, 0700); err != nil {
		if !errors.Is(err, os.ErrExist) {
			return err
		}
		entries, readErr := os.ReadDir(dataDir)
		if readErr != nil {
			return readErr
		}
		if len(entries) != 0 {
			return fmt.Errorf("restore data directory is not empty: %s", dataDir)
		}
	}
	if err := requirePrivateDir(dataDir); err != nil {
		return err
	}
	dstPath := filepath.Join(dataDir, "scratchpad.db")
	// Reserve the target without following or replacing an existing path.
	f, err := os.OpenFile(dstPath, os.O_CREATE|os.O_EXCL|os.O_RDWR, 0600)
	if err != nil {
		return fmt.Errorf("create restore target: %w", err)
	}
	if err = f.Close(); err != nil {
		_ = os.Remove(dstPath)
		return err
	}
	ok := false
	defer func() {
		if !ok {
			_ = os.Remove(dstPath)
		}
	}()
	dst, err := sql.Open("sqlite", sqliteURI(dstPath, "mode=rw"))
	if err != nil {
		return err
	}
	dst.SetMaxOpenConns(1)
	if err = dst.PingContext(ctx); err != nil {
		dst.Close()
		return err
	}
	conn, err := dst.Conn(ctx)
	if err != nil {
		dst.Close()
		return err
	}
	err = conn.Raw(func(raw any) error {
		r, yes := raw.(interface {
			NewRestore(string) (*sqlite.Backup, error)
		})
		if !yes {
			return errors.New("SQLite driver does not support restore")
		}
		b, e := r.NewRestore(sqliteURI(backupPath, "mode=ro"))
		if e != nil {
			return e
		}
		for {
			done, stepErr := b.Step(-1)
			if stepErr != nil {
				_ = b.Finish()
				return stepErr
			}
			if done {
				continue
			}
			break
		}
		return b.Finish()
	})
	closeErr := conn.Close()
	dbCloseErr := dst.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	if dbCloseErr != nil {
		return dbCloseErr
	}
	if err = os.Chmod(dstPath, 0600); err != nil {
		return err
	}
	if err = verifyDatabase(ctx, dstPath); err != nil {
		return fmt.Errorf("verify restored database: %w", err)
	}
	ok = true
	return nil
}

func verifyDatabase(ctx context.Context, path string) error {
	if err := requirePrivateFile(path); err != nil {
		return err
	}
	db, err := sql.Open("sqlite", sqliteURI(path, "mode=ro"))
	if err != nil {
		return err
	}
	defer db.Close()
	var tables int
	if err := db.QueryRowContext(ctx, `SELECT count(*) FROM sqlite_schema WHERE type='table' AND name IN ('items','item_history','drafts')`).Scan(&tables); err != nil {
		return err
	}
	if tables != 3 {
		return errors.New("not a Scratchpad backup")
	}
	for _, query := range []string{
		"SELECT id,version,title,body FROM items LIMIT 0",
		"SELECT id,version,payload FROM item_history LIMIT 0",
		"SELECT key,version,data FROM drafts LIMIT 0",
	} {
		fields, err := db.QueryContext(ctx, query)
		if err != nil {
			return err
		}
		if err = fields.Close(); err != nil {
			return err
		}
	}
	rows, err := db.QueryContext(ctx, "PRAGMA quick_check")
	if err != nil {
		return err
	}
	defer rows.Close()
	count := 0
	for rows.Next() {
		var result string
		if err := rows.Scan(&result); err != nil {
			return err
		}
		count++
		if result != "ok" {
			return fmt.Errorf("SQLite quick_check: %s", result)
		}
	}
	if err := rows.Err(); err != nil {
		return err
	}
	if count != 1 {
		return fmt.Errorf("SQLite quick_check returned %d results", count)
	}
	return nil
}

func requirePrivateDir(path string) error {
	info, err := os.Lstat(path)
	if err != nil {
		return err
	}
	if !info.IsDir() || info.Mode().Perm()&0077 != 0 {
		return fmt.Errorf("directory %q must be private (mode 0700)", path)
	}
	return nil
}

func requirePrivateFile(path string) error {
	info, err := os.Lstat(path)
	if err != nil {
		return err
	}
	if !info.Mode().IsRegular() || info.Mode().Perm()&0077 != 0 {
		return fmt.Errorf("file %q must be regular and private (mode 0600)", path)
	}
	return nil
}

func sqliteURI(path, query string) string {
	u := url.URL{Scheme: "file", Path: filepath.ToSlash(path), RawQuery: query}
	return u.String()
}
