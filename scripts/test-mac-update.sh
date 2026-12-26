#!/bin/bash
set -euo pipefail

usage() {
  echo "Usage: $0 old.pkg new.pkg private-scratchpad-backup.db" >&2
  exit 2
}

[[ $# -eq 3 ]] || usage
old_pkg=$1
new_pkg=$2
backup=$3
for input in "$old_pkg" "$new_pkg" "$backup"; do
  [[ -f "$input" && -r "$input" ]] || { echo "Input is missing or unreadable." >&2; exit 2; }
done
[[ "$(uname -s)" == Darwin ]] || { echo "This check requires macOS." >&2; exit 2; }
command -v pkgutil >/dev/null
command -v python3 >/dev/null

scratch=$(mktemp -d "${TMPDIR:-/tmp}/scratchpad-update.XXXXXX")
chmod 700 "$scratch"
trap 'rm -rf "$scratch"' EXIT HUP INT TERM
mkdir -p "$scratch/fake Applications" "$scratch/data" "$scratch/home"
chmod 700 "$scratch/data" "$scratch/home"
cp "$backup" "$scratch/data/scratchpad.db"
chmod 600 "$scratch/data/scratchpad.db"

expand_pkg() {
  local pkg=$1 destination=$2
  [[ ! -e "$destination" ]] || exit 1
  # This reads and expands the package payload; it does not invoke Installer.
  pkgutil --expand-full "$pkg" "$destination" >/dev/null 2>&1 || {
    echo "Package payload extraction failed." >&2; exit 1;
  }
}

find_app() {
  local root=$1 found
  found=$(find "$root" -type d -name Scratchpad.app -print -quit)
  [[ -n "$found" ]] || { echo "Scratchpad.app was not found in package payload." >&2; exit 1; }
  [[ -x "$found/Contents/Resources/scratchpad" ]] || {
    echo "Expected bundled executable is missing or not executable." >&2; exit 1;
  }
  printf '%s\n' "$found"
}

logical_hash() {
  python3 - "$1" <<'PY'
import hashlib, json, sqlite3, sys
db = sqlite3.connect("file:" + sys.argv[1] + "?mode=ro", uri=True)
tables = db.execute("SELECT name, sql FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").fetchall()
h = hashlib.sha256()
for name, sql in tables:
    h.update(json.dumps([name, sql], ensure_ascii=False, separators=(",", ":")).encode())
    cols = [row[1] for row in db.execute('PRAGMA table_info("' + name.replace('"', '""') + '")')]
    qname = '"' + name.replace('"', '""') + '"'
    order = ",".join('"' + c.replace('"', '""') + '"' for c in cols)
    for row in db.execute("SELECT * FROM " + qname + (" ORDER BY " + order if order else "")):
        h.update(json.dumps(row, ensure_ascii=False, separators=(",", ":"), default=str).encode())
db.close()
print(h.hexdigest())
PY
}

start_once() {
  local label=$1 executable=$2 before after
  before=$(logical_hash "$scratch/data/scratchpad.db")
  # Use a private HOME and data directory. Suppress app output to keep data private.
  if ! python3 - "$executable" "$scratch/home" "$scratch/data" <<'PY' >/dev/null 2>&1
import os, socket, subprocess, sys, time
exe, home, data = sys.argv[1:]
s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
env = dict(PATH="/usr/bin:/bin", HOME=home, SCRATCHPAD_DATA_DIR=data, SCRATCHPAD_ADDR=f"127.0.0.1:{port}")
p = subprocess.Popen([exe], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
try:
    deadline = time.time() + 15
    while time.time() < deadline:
        if p.poll() is not None: sys.exit(1)
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=.2): break
        except OSError: time.sleep(.1)
    else: sys.exit(1)
finally:
    try: os.killpg(p.pid, 15)
    except ProcessLookupError: pass
    try: p.wait(timeout=3)
    except subprocess.TimeoutExpired:
        try: os.killpg(p.pid, 9)
        except ProcessLookupError: pass
        p.wait()
PY
  then
    echo "$label startup failed." >&2
    exit 1
  fi
  after=$(logical_hash "$scratch/data/scratchpad.db")
  if [[ "$before" != "$after" ]]; then
    echo "$label startup changed the logical SQLite contents." >&2
    exit 1
  fi
  echo "$label startup preserved logical SQLite contents."
}

expand_pkg "$old_pkg" "$scratch/old-payload"
old_app=$(find_app "$scratch/old-payload")
codesign --verify --deep --strict "$old_app"
ditto "$old_app" "$scratch/fake Applications/Scratchpad.app"
start_once "Old package" "$scratch/fake Applications/Scratchpad.app/Contents/Resources/scratchpad"

expand_pkg "$new_pkg" "$scratch/new-payload"
new_app=$(find_app "$scratch/new-payload")
rm -rf "$scratch/fake Applications/Scratchpad.app"
codesign --verify --deep --strict "$new_app"
ditto "$new_app" "$scratch/fake Applications/Scratchpad.app"
start_once "New package" "$scratch/fake Applications/Scratchpad.app/Contents/Resources/scratchpad"

echo "Package payload replacement check passed. The macOS Installer was not run."
