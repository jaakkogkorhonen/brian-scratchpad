'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const wrappers = path.join(root, 'scripts');

test('calendar connect and token wrappers use the selected private Python runtime', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scratchpad-calendar-'));
  try {
    const fakePython = path.join(dir, 'python shim');
    fs.writeFileSync(fakePython, '#!/bin/sh\nprintf "%s\\n" "$@"\n', { mode: 0o700 });
    const client = path.join(dir, 'client config.json');
    fs.writeFileSync(client, '{}');
    const env = { ...process.env, SCRATCHPAD_CALENDAR_PYTHON: fakePython };
    const connected = spawnSync(path.join(wrappers, 'connect-calendar'), [client], { env, encoding: 'utf8' });
    assert.equal(connected.status, 0, connected.stderr);
    assert.deepEqual(connected.stdout.trim().split('\n').slice(-2), ['connect', client]);
    const reconnect = spawnSync(path.join(wrappers, 'connect-calendar'), [], { env, encoding: 'utf8' });
    assert.equal(reconnect.status, 0, reconnect.stderr);
    assert.equal(reconnect.stdout.trim().split('\n').at(-1), 'connect');
    const token = spawnSync(path.join(wrappers, 'calendar-token'), [], { env, encoding: 'utf8' });
    assert.equal(token.status, 0, token.stderr);
    assert.equal(token.stdout.trim().split('\n').at(-1), 'token');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('calendar auth keeps the user token and OAuth client in the configured profile', () => {
  const auth = fs.readFileSync(path.join(wrappers, 'calendar-auth.py'), 'utf8');
  assert.match(auth, /SCRATCHPAD_GOOGLE_CONFIG/);
  assert.match(auth, /CLIENT_FILE = ROOT\/'calendar-client\.json'/);
  assert.match(auth, /calendar\.events\.readonly/);
  assert.match(auth, /explicit_client = len\(sys\.argv\) == 3/);
  assert.match(auth, /client_id': user\['client_id'\]/);
  assert.match(auth, /client_secret': user\['client_secret'\]/);
  assert.match(auth, /if explicit_client:\s+store_client_config\(config\)/);
  assert.doesNotMatch(auth, /codex|gcloud/i);
});
