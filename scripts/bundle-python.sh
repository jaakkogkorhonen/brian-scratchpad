#!/bin/bash
set -euo pipefail

usage() {
  echo 'Usage: scripts/bundle-python.sh RUNTIME_DESTINATION' >&2
  exit 2
}
[[ $# == 1 ]] || usage
[[ "$(uname -s)" == Darwin ]] || { echo 'Python runtime bundling requires macOS' >&2; exit 1; }
command -v uv >/dev/null || { echo 'Missing required build tool: uv' >&2; exit 1; }

repo=$(cd "$(dirname "$0")/.." && pwd)
dest=$1
[[ ! -e "$dest" ]] || { echo "Destination already exists: $dest" >&2; exit 1; }
mkdir -p "$(dirname "$dest")"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/scratchpad-python.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
export UV_CACHE_DIR="$tmp/uv-cache"

# Pin the interpreter patch release. uv verifies the downloaded standalone
# distribution against its pinned release metadata. Prefer the already-installed
# managed copy so offline local package builds work when it is present.
source_python=$(uv python find --managed-python 3.12.12 2>/dev/null || true)
if [[ -z "$source_python" ]]; then
  UV_PYTHON_INSTALL_DIR="$tmp/python" uv python install 3.12.12 --no-bin >/dev/null
  source_python=$(find "$tmp/python" -type f -path '*/bin/python3.12' -print -quit)
fi
[[ -n "$source_python" && -x "$source_python" ]] || { echo 'Could not locate pinned CPython 3.12.12' >&2; exit 1; }
[[ "$($source_python -I -c 'import platform,sys; print(platform.python_version())')" == 3.12.12 ]] || {
  echo "Expected CPython 3.12.12 at $source_python" >&2; exit 1;
}
arch=$($source_python -I -c 'import platform; print(platform.machine())')
[[ "$arch" == arm64 || "$arch" == x86_64 ]] || { echo "Unsupported macOS architecture: $arch" >&2; exit 1; }

install_root=$(cd "$(dirname "$source_python")/.." && pwd)
mkdir -p "$dest"
# Copy the standalone Python installation, not an activated venv or user config.
cp -R "$install_root" "$dest/python"
mkdir -p "$dest/bin"
ln -s ../python/bin/python3.12 "$dest/bin/python3"
ln -s python3 "$dest/bin/python"

# Install only hash-locked wheels into the bundled interpreter.
uv pip install --python "$dest/bin/python3" --target "$dest/python/lib/python3.12/site-packages" --only-binary :all: --require-hashes \
  -r "$repo/scripts/python-runtime.lock"
"$dest/bin/python3" -I -B -c 'import google.auth, google_auth_oauthlib, requests; print("python runtime ready")'
