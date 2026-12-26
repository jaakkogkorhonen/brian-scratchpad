#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cat > "$tmp/main.swift" <<'SWIFT'
import Foundation
let address = CommandLine.arguments[1]
let result = WorkspaceListener.check(address, profile: "")
if String(describing: result) != CommandLine.arguments[2] { print("Unexpected listener:",result); exit(1) }
precondition(WorkspaceListener.check("example.com:18765", profile:"") == .absent)
SWIFT
swiftc -module-cache-path "${SWIFT_MODULE_CACHE_PATH:-$tmp/cache}" cmd/mac-launcher/WorkspaceListener.swift "$tmp/main.swift" -o "$tmp/probe"
python3 - "$tmp" "$1" <<'PY'
import os, select, socket, subprocess, sys
tmp, executable = sys.argv[1:]
env = dict(HOME=tmp, PATH='/usr/bin:/bin', SCRATCHPAD_DATA_DIR=tmp+'/data')
def check(expected):
    subprocess.run([tmp+'/probe', addr, expected], env=env, check=True)
with socket.socket() as other:
    other.bind(('127.0.0.1',0))
    other.listen()
    addr = '127.0.0.1:'+str(other.getsockname()[1])
    check('occupied')
check('absent')
server = subprocess.Popen([executable], env=dict(env,SCRATCHPAD_ADDR=addr),stdout=subprocess.PIPE)
try:
    assert select.select([server.stdout], [], [], 10)[0] and server.stdout.readline()
    check('matching')
    os.mkdir(tmp+'/other')
    env['SCRATCHPAD_DATA_DIR']=tmp+'/other'
    check('occupied')
    assert server.poll() is None
finally:
    server.terminate()
    server.wait()
print('Mac reopen checks passed')
PY
