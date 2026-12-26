package main

import (
	"bytes"
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

func TestSaveAndReadDriveVersion(t *testing.T) {
	if _, err := exec.LookPath("git"); err != nil {
		t.Skip("git unavailable")
	}
	root := t.TempDir()
	remote := filepath.Join(root, "scratchpad-drive.git")
	if out, err := exec.Command("git", "init", "--bare", "--initial-branch=main", remote).CombinedOutput(); err != nil {
		t.Fatalf("git init: %s (%v)", out, err)
	}
	t.Setenv(driveRemoteEnv, remote)
	sha, err := saveDriveVersion(context.Background(), "task_1", map[string][]byte{"note.md": []byte("first version\n"), "assets/ref.txt": []byte("ref\n")})
	if err != nil {
		t.Fatal(err)
	}
	if len(sha) != 40 {
		t.Fatalf("commit SHA length = %d", len(sha))
	}
	got, err := readDriveVersion(context.Background(), "task_1", sha, "note.md")
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != "first version\n" {
		t.Fatalf("read = %q", got)
	}
	sha2, err := saveDriveVersion(context.Background(), "task_1", map[string][]byte{"note.md": []byte("second version\n")})
	if err != nil {
		t.Fatal(err)
	}
	if sha2 == sha {
		t.Fatal("second save did not create a commit")
	}
	got, err = readDriveVersion(context.Background(), "task_1", sha, "assets/ref.txt")
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != "ref\n" {
		t.Fatalf("old version read = %q", got)
	}
	if _, err := os.Stat(filepath.Join(root, "repo.git")); !os.IsNotExist(err) {
		t.Fatal("unexpected permanent local work copy")
	}
}

func TestDrivePathValidation(t *testing.T) {
	for _, p := range []string{"", "../x", "/x", "a/../x", "a//b", "a\\b", ".git/config"} {
		if validDriveRelativePath(p) {
			t.Errorf("accepted %q", p)
		}
	}
	for _, p := range []string{"note.md", "assets/ref.txt", "_hidden-name.md", "-draft.md"} {
		if !validDriveRelativePath(p) {
			t.Errorf("rejected %q", p)
		}
	}
}

func TestLargeOriginalLFSRoundTripOrUnpublished(t *testing.T) {
	if _, err := exec.LookPath("git-lfs"); err != nil {
		t.Skip("git-lfs unavailable")
	}
	root := t.TempDir()
	remote := filepath.Join(root, "scratchpad-drive.git")
	if out, err := exec.Command("git", "init", "--bare", "--initial-branch=main", remote).CombinedOutput(); err != nil {
		t.Fatalf("git init: %s (%v)", out, err)
	}
	t.Setenv(driveRemoteEnv, remote)
	large := make([]byte, 10*1024*1024)
	for i := range large {
		large[i] = byte(i % 251)
	}
	sha, err := saveDriveVersion(context.Background(), "_item-1", map[string][]byte{"original.bin": large})
	if err == nil {
		got, e := readDriveVersion(context.Background(), "_item-1", sha, "original.bin")
		if e != nil || !bytes.Equal(got, large) {
			t.Fatal("invalid LFS round trip", e)
		}
		return
	}
	if out, e := exec.Command("git", "--git-dir", remote, "show-ref", "--heads").CombinedOutput(); e == nil && len(out) != 0 {
		t.Fatalf("Git ref published despite failed LFS upload: %s", out)
	}
}
