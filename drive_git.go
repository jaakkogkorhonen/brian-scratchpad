package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

const driveRemoteEnv = "SCRATCHPAD_DRIVE_REMOTE"

var driveComponent = regexp.MustCompile(`^[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}$`)
var driveCommitID = regexp.MustCompile(`^[0-9a-f]{40,64}$`)

type driveGitConfig struct {
	Remote string `json:"remote"`
}

// driveRemote uses an explicit override first, then the existing Brain Gitea
// instance and owner. No credential is read from the Brain config file.
func driveRemote() (string, error) {
	if remote := strings.TrimSpace(os.Getenv(driveRemoteEnv)); remote != "" {
		return normalizeDriveRemote(remote)
	}
	if base := strings.TrimSpace(os.Getenv("SCRATCHPAD_GITEA_URL")); base != "" {
		owner := strings.TrimSpace(os.Getenv("SCRATCHPAD_GITEA_OWNER"))
		if owner == "" {
			return "", errors.New("SCRATCHPAD_GITEA_OWNER is required with SCRATCHPAD_GITEA_URL")
		}
		u, err := url.Parse(strings.TrimSuffix(base, "/"))
		if err != nil {
			return "", errors.New("invalid SCRATCHPAD_GITEA_URL")
		}
		u.Path = "/" + owner + "/scratchpad-drive.git"
		return normalizeDriveRemote(u.String())
	}
	p := strings.TrimSpace(os.Getenv("SCRATCHPAD_GITEA_CONFIG"))
	if p == "" {
		if strings.TrimSpace(os.Getenv("SCRATCHPAD_PROFILE")) != "" {
			return "", errors.New("configure a private Gitea repository in Scratchpad settings")
		}
		p = filepath.Join(os.Getenv("HOME"), ".config", "employee-scratchpad-brain", "config.json")
	}
	b, err := os.ReadFile(p)
	if err != nil {
		return "", fmt.Errorf("configure %s or provide the Brain Gitea config: %w", driveRemoteEnv, err)
	}
	var c struct {
		Work driveGitConfig `json:"work"`
	}
	if err := json.Unmarshal(b, &c); err != nil || c.Work.Remote == "" {
		return "", errors.New("Brain Gitea config has no work remote")
	}
	u, err := url.Parse(c.Work.Remote)
	if err != nil || u.Hostname() == "" || len(strings.Split(strings.Trim(u.Path, "/"), "/")) != 2 {
		return "", errors.New("Brain Gitea remote is not an owner/repository URL")
	}
	parts := strings.Split(strings.Trim(u.Path, "/"), "/")
	parts[1] = "scratchpad-drive.git"
	u.Path = "/" + strings.Join(parts, "/")
	return normalizeDriveRemote(u.String())
}

func normalizeDriveRemote(remote string) (string, error) {
	if filepath.IsAbs(remote) {
		return remote, nil
	}
	u, err := url.Parse(remote)
	if err != nil || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" ||
		(u.Scheme != "https" && !(u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1" || u.Hostname() == "::1"))) {
		return "", errors.New("Scratchpad Drive remote must be a credential-free HTTPS URL or local Gitea URL")
	}
	parts := strings.Split(strings.Trim(u.Path, "/"), "/")
	if len(parts) != 2 || !driveComponent.MatchString(parts[0]) || strings.TrimSuffix(parts[1], ".git") != "scratchpad-drive" {
		return "", errors.New("Scratchpad Drive remote must name owner/scratchpad-drive.git")
	}
	return strings.TrimSuffix(remote, "/"), nil
}

// saveDriveVersion publishes one document as one commit. Files are relative to
// the document folder; only temporary Git metadata is created locally.
func saveDriveVersion(ctx context.Context, id string, files map[string][]byte) (string, error) {
	remote, err := driveRemote()
	if err != nil {
		return "", err
	}
	return saveDriveVersionRemote(ctx, remote, id, files)
}

func saveDriveVersionRemote(ctx context.Context, remote, id string, files map[string][]byte) (string, error) {
	if !driveComponent.MatchString(id) || len(files) == 0 {
		return "", errors.New("invalid document ID or empty document")
	}
	var err error
	if err := ensureDriveRepo(ctx, remote, true); err != nil {
		return "", err
	}
	root, err := os.MkdirTemp("", "scratchpad-drive-git-*")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(root)
	gitDir := filepath.Join(root, "repo.git")
	if _, err = driveGit(ctx, gitDir, root, nil, "init", "--bare", "--initial-branch=main", gitDir); err != nil {
		return "", err
	}
	if _, err = driveGit(ctx, gitDir, root, nil, "remote", "add", "origin", remote); err != nil {
		return "", err
	}
	var parent string
	listing, fetchErr := driveGit(ctx, gitDir, root, nil, "ls-remote", "--heads", "origin", "refs/heads/main")
	if fetchErr != nil {
		return "", fetchErr
	}
	if strings.TrimSpace(string(listing)) != "" {
		if _, err = driveGit(ctx, gitDir, root, nil, "fetch", "--depth=1", "--no-tags", "origin", "+refs/heads/main:refs/remotes/origin/main"); err != nil {
			return "", err
		}
		parent, err = driveLine(ctx, gitDir, root, "rev-parse", "refs/remotes/origin/main")
		if err != nil {
			return "", err
		}
	}
	idx := filepath.Join(root, "index")
	if parent == "" {
		if _, err = driveGitWithIndex(ctx, gitDir, root, idx, nil, "read-tree", "--empty"); err != nil {
			return "", err
		}
	} else {
		if _, err = driveGitWithIndex(ctx, gitDir, root, idx, nil, "read-tree", parent); err != nil {
			return "", err
		}
	}
	var input bytes.Buffer
	var lfsObjects []string
	for name, data := range files {
		if !validDriveRelativePath(name) {
			return "", fmt.Errorf("invalid document path %q", name)
		}
		if name == "original.bin" && len(data) >= 10*1024*1024 {
			pointer, oid, e := writeDriveLFSObject(gitDir, data)
			if e != nil {
				return "", e
			}
			data = pointer
			lfsObjects = append(lfsObjects, oid)
		}
		hash, e := driveLineInput(ctx, gitDir, root, data, "hash-object", "-w", "--stdin")
		if e != nil {
			return "", e
		}
		fmt.Fprintf(&input, "100644 %s\t%s/%s\x00", hash, id, name)
	}
	if _, err = driveGitWithIndex(ctx, gitDir, root, idx, input.Bytes(), "update-index", "-z", "--index-info"); err != nil {
		return "", err
	}
	tree, err := driveLineWithIndex(ctx, gitDir, root, idx, "write-tree")
	if err != nil {
		return "", err
	}
	args := []string{"commit-tree", tree, "-m", "Save Scratchpad document " + id}
	if parent != "" {
		args = append(args, "-p", parent)
	}
	commit, err := driveLineWithIndex(ctx, gitDir, root, idx, args...)
	if err != nil {
		return "", err
	}
	if len(lfsObjects) > 0 {
		if _, err = driveGit(ctx, gitDir, root, nil, "lfs", "push", "--object-id", "origin", lfsObjects[0]); err != nil {
			return "", fmt.Errorf("Gitea LFS upload failed; document was not published: %w", err)
		}
	}
	if _, err = driveGit(ctx, gitDir, root, nil, "push", "origin", commit+":refs/heads/main"); err != nil {
		return "", err
	}
	return commit, nil
}

func readDriveVersion(ctx context.Context, id, sha, name string) ([]byte, error) {
	remote, err := driveRemote()
	if err != nil {
		return nil, err
	}
	return readDriveVersionRemote(ctx, remote, id, sha, name)
}

func readDriveVersionRemote(ctx context.Context, remote, id, sha, name string) ([]byte, error) {
	if !driveComponent.MatchString(id) || !driveCommitID.MatchString(sha) || !validDriveRelativePath(name) {
		return nil, errors.New("invalid document ID, version, or path")
	}
	var err error
	if err := ensureDriveRepo(ctx, remote, false); err != nil {
		return nil, err
	}
	root, err := os.MkdirTemp("", "scratchpad-drive-read-*")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(root)
	gitDir := filepath.Join(root, "repo.git")
	if _, err = driveGit(ctx, gitDir, root, nil, "init", "--bare", gitDir); err != nil {
		return nil, err
	}
	if _, err = driveGit(ctx, gitDir, root, nil, "fetch", "--depth=1", "--no-tags", remote, sha); err != nil {
		return nil, err
	}
	data, err := driveGit(ctx, gitDir, root, nil, "show", sha+":"+id+"/"+name)
	if err != nil {
		return nil, err
	}
	if name == "original.bin" && isDriveLFSPointer(data) {
		if _, err = driveGit(ctx, gitDir, root, nil, "remote", "add", "origin", remote); err != nil {
			return nil, err
		}
		if _, err = driveGit(ctx, gitDir, root, nil, "lfs", "fetch", "--include="+id+"/"+name, "origin", sha); err != nil {
			return nil, fmt.Errorf("Gitea LFS download failed: %w", err)
		}
		body, e := driveGit(ctx, gitDir, root, data, "lfs", "smudge", id+"/"+name)
		if e != nil || !bytes.Contains(data, []byte(fmt.Sprintf("oid sha256:%x\nsize %d\n", sha256.Sum256(body), len(body)))) {
			return nil, errors.New("LFS content verification failed")
		}
		return body, nil
	}
	return data, nil
}

func validDriveRelativePath(p string) bool {
	if p == "" || path.IsAbs(p) || strings.Contains(p, `\`) {
		return false
	}
	for _, part := range strings.Split(p, "/") {
		if !driveComponent.MatchString(part) || part == "." || part == ".." {
			return false
		}
	}
	return path.Clean(p) == p
}

func ensureDriveRepo(ctx context.Context, remote string, create bool) error {
	if filepath.IsAbs(remote) {
		return nil
	} // Local bare remotes are used by isolated tests.
	u, _ := url.Parse(remote)
	parts := strings.Split(strings.Trim(u.Path, "/"), "/")
	owner := parts[0]
	api := *u
	api.Path = "/api/v1/repos/" + url.PathEscape(owner) + "/scratchpad-drive"
	getRepo := func() (*http.Response, error) {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, api.String(), nil)
		if err != nil {
			return nil, err
		}
		if err = driveAuth(req, u); err != nil {
			return nil, err
		}
		return driveHTTPClient().Do(req)
	}
	resp, err := getRepo()
	if err != nil {
		return fmt.Errorf("Gitea repository check unavailable: %w", err)
	}
	if resp.StatusCode == http.StatusNotFound && create {
		resp.Body.Close()
		api.Path = "/api/v1/user/repos"
		body, _ := json.Marshal(map[string]any{"name": "scratchpad-drive", "private": true, "auto_init": false})
		req, e := http.NewRequestWithContext(ctx, http.MethodPost, api.String(), bytes.NewReader(body))
		if e != nil {
			return e
		}
		req.Header.Set("Content-Type", "application/json")
		if e = driveAuth(req, u); e != nil {
			return e
		}
		created, e := driveHTTPClient().Do(req)
		if e != nil {
			return fmt.Errorf("Gitea repository creation unavailable: %w", e)
		}
		created.Body.Close()
		if created.StatusCode != http.StatusCreated && created.StatusCode != http.StatusConflict {
			return fmt.Errorf("Gitea repository creation returned HTTP %d", created.StatusCode)
		}
		api.Path = "/api/v1/repos/" + url.PathEscape(owner) + "/scratchpad-drive"
		resp, err = getRepo()
		if err != nil {
			return fmt.Errorf("Gitea repository verification unavailable: %w", err)
		}
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("Gitea repository check returned HTTP %d", resp.StatusCode)
	}
	var repo struct {
		Name    string `json:"name"`
		Private bool   `json:"private"`
		Owner   struct {
			Login string `json:"login"`
		} `json:"owner"`
	}
	if json.NewDecoder(resp.Body).Decode(&repo) != nil || !repo.Private || !strings.EqualFold(repo.Name, "scratchpad-drive") || !strings.EqualFold(repo.Owner.Login, owner) {
		return errors.New("Scratchpad Drive repository must exist under the configured owner and be private")
	}
	return nil
}

func driveAuth(req *http.Request, u *url.URL) error {
	cmd := exec.CommandContext(req.Context(), "git", "credential", "fill")
	cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0", "GIT_ASKPASS=/usr/bin/false", "SSH_ASKPASS=/usr/bin/false")
	cmd.Stdin = strings.NewReader("protocol=" + u.Scheme + "\nhost=" + u.Host + "\npath=" + strings.Trim(u.Path, "/") + "\n\n")
	b, err := cmd.Output()
	if err != nil {
		return errors.New("Gitea credential helper did not provide API credentials")
	}
	var user, pass string
	for _, line := range strings.Split(string(b), "\n") {
		k, v, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		if k == "username" {
			user = v
		}
		if k == "password" {
			pass = v
		}
	}
	if user == "" || pass == "" {
		return errors.New("Gitea API credentials are unavailable")
	}
	req.SetBasicAuth(user, pass)
	return nil
}
func driveHTTPClient() *http.Client {
	return &http.Client{Timeout: 15 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
}

func driveGit(ctx context.Context, dir, temp string, input []byte, args ...string) ([]byte, error) {
	return driveGitWithIndex(ctx, dir, temp, "", input, args...)
}
func driveGitWithIndex(ctx context.Context, dir, temp, index string, input []byte, args ...string) ([]byte, error) {
	c, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	cmd := exec.CommandContext(c, "git", append([]string{"--git-dir", dir, "-c", "core.hooksPath=/dev/null", "-c", "http.followRedirects=false", "-c", "protocol.ext.allow=never"}, args...)...)
	cmd.Dir = temp
	cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0", "GIT_NO_REPLACE_OBJECTS=1", "GIT_AUTHOR_NAME=Scratchpad", "GIT_AUTHOR_EMAIL=scratchpad@localhost", "GIT_COMMITTER_NAME=Scratchpad", "GIT_COMMITTER_EMAIL=scratchpad@localhost")
	if index != "" {
		cmd.Env = append(cmd.Env, "GIT_INDEX_FILE="+index)
	}
	if input != nil {
		cmd.Stdin = bytes.NewReader(input)
	}
	out, err := cmd.Output()
	if c.Err() != nil {
		return nil, c.Err()
	}
	if err != nil {
		return nil, fmt.Errorf("git %s failed", args[0])
	}
	return out, nil
}
func driveLine(ctx context.Context, dir, temp string, args ...string) (string, error) {
	return driveLineWithIndex(ctx, dir, temp, "", args...)
}
func driveLineWithIndex(ctx context.Context, dir, temp, index string, args ...string) (string, error) {
	b, e := driveGitWithIndex(ctx, dir, temp, index, nil, args...)
	return strings.TrimSpace(string(b)), e
}
func driveLineInput(ctx context.Context, dir, temp string, input []byte, args ...string) (string, error) {
	b, e := driveGit(ctx, dir, temp, input, args...)
	return strings.TrimSpace(string(b)), e
}

func writeDriveLFSObject(gitDir string, data []byte) ([]byte, string, error) {
	sum := sha256.Sum256(data)
	oid := fmt.Sprintf("%x", sum)
	dir := filepath.Join(gitDir, "lfs", "objects", oid[:2], oid[2:4])
	if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, "", err
	}
	if err := os.WriteFile(filepath.Join(dir, oid), data, 0600); err != nil {
		return nil, "", err
	}
	pointer := []byte(fmt.Sprintf("version https://git-lfs.github.com/spec/v1\noid sha256:%s\nsize %d\n", oid, len(data)))
	return pointer, oid, nil
}
func isDriveLFSPointer(data []byte) bool {
	return bytes.HasPrefix(data, []byte("version https://git-lfs.github.com/spec/v1\n")) && bytes.Contains(data, []byte("\noid sha256:"))
}
