#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
arch=${1:-$(go env GOARCH)}
case "$arch" in amd64|arm64) ;; *) echo "Use amd64 or arm64" >&2; exit 2;; esac
out=${2:-dist}
mkdir -p "$out"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
app="$stage/scratchpad-linux-$arch"
mkdir -p "$app/bin" "$app/scripts"
CGO_ENABLED=0 GOOS=linux GOARCH="$arch" go build -trimpath -buildvcs=false -o "$app/bin/scratchpad" .
cp linux/scratchpad "$app/"
cp scripts/{calendar-auth.py,calendar-token,connect-calendar,drive,drive.py,odoo-test-read,odoo-test-commit,python-runtime.lock} "$app/scripts/"
cp docs/linux.md "$app/"
chmod 755 "$app/scratchpad" "$app/scripts/"{calendar-token,connect-calendar,drive,odoo-test-read,odoo-test-commit}
COPYFILE_DISABLE=1 tar --format=ustar -czf "$out/scratchpad-linux-$arch.tar.gz" -C "$stage" "scratchpad-linux-$arch"
