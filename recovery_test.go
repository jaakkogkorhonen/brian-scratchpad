package main

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

func TestBackupAndRestoreDatabase(t *testing.T) {
	ctx := context.Background()
	root := t.TempDir()
	sourceDir := filepath.Join(root, "source")
	db, err := openDB(filepath.Join(sourceDir, "scratchpad.db"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO items(id,title,body,next,done_when,source,kind,shared,target,previous,status,updated,version,due) VALUES('saved','title','body','next','done','','','','','','open','now',1,'')`); err != nil {
		t.Fatal(err)
	}
	// This confirmed write can still be in the WAL when the backup runs.
	backupDir := filepath.Join(root, "backups")
	if err := os.Mkdir(backupDir, 0700); err != nil {
		t.Fatal(err)
	}
	backup := filepath.Join(backupDir, "snapshot.db")
	if err := BackupDatabase(ctx, filepath.Join(sourceDir, "scratchpad.db"), backup); err != nil {
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	restoredDir := filepath.Join(root, "restored")
	if err := RestoreDatabase(ctx, backup, restoredDir); err != nil {
		t.Fatal(err)
	}
	if err := RestoreDatabase(ctx, backup, restoredDir); err == nil {
		t.Fatal("restore overwrote existing data")
	}
	restored, err := openDB(filepath.Join(restoredDir, "scratchpad.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer restored.Close()
	var title string
	if err := restored.QueryRow(`SELECT title FROM items WHERE id='saved'`).Scan(&title); err != nil {
		t.Fatal(err)
	}
	if title != "title" {
		t.Fatalf("restored title = %q", title)
	}
	if err := BackupDatabase(ctx, filepath.Join(sourceDir, "scratchpad.db"), backup); err == nil {
		t.Fatal("backup unexpectedly overwrote existing file")
	}
}

func TestRestoreDatabaseRefusesNonemptyDirectoryAndInvalidBackup(t *testing.T) {
	ctx := context.Background()
	root := t.TempDir()
	dataDir := filepath.Join(root, "not-empty")
	if err := os.Mkdir(dataDir, 0700); err != nil {
		t.Fatal(err)
	}
	empty := filepath.Join(root, "empty.db")
	if err := os.WriteFile(empty, nil, 0600); err != nil {
		t.Fatal(err)
	}
	if err := RestoreDatabase(ctx, empty, filepath.Join(root, "invalid")); err == nil {
		t.Fatal("accepted empty file")
	}
	marker := filepath.Join(dataDir, "keep")
	if err := os.WriteFile(marker, []byte("safe"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := RestoreDatabase(ctx, filepath.Join(root, "missing.db"), dataDir); err == nil {
		t.Fatal("restore unexpectedly accepted missing backup")
	}
	contents, err := os.ReadFile(marker)
	if err != nil || string(contents) != "safe" {
		t.Fatalf("existing data changed: %q, %v", contents, err)
	}
}
