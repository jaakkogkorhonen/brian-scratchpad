import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createDay } from '../chromeos/day.js';

function fixture() {
  const native = new DatabaseSync(':memory:');
  const db = {
    exec(arg) { return typeof arg === 'string' ? native.exec(arg) : native.prepare(arg.sql).run(...(arg.bind || [])); },
    selectObjects(sql, bind = []) { return native.prepare(sql).all(...bind); },
  };
  native.exec('CREATE TABLE items(id TEXT,kind TEXT,target TEXT,body TEXT,due TEXT,status TEXT)');
  return { native, api: createDay(db), db };
}

test('calendar route reads only the cached selected day and has a clear empty state', () => {
  const { native, api, db } = fixture();
  try {
    assert.deepEqual(api('/api/calendar?date=2026-12-28').body, { date: '2026-12-28', verifiedAt: '', events: [] });
    const payload = { date: '2026-12-28', verifiedAt: '2026-12-25T10:00:00Z', events: [{ id: 'evt', title: 'Suunnittelu', attendees: [] }] };
    db.exec({ sql: 'INSERT INTO local_cache VALUES(?,?)', bind: ['calendar:2026-12-28', JSON.stringify(payload)] });
    assert.deepEqual(api('/api/calendar?date=2026-12-28').body, payload);
    assert.deepEqual(api('/api/calendar?date=2026-12-29').body.events, []);
    assert.equal(api('/api/calendar?date=2026-02-31').status, 400);
    assert.equal(api('/api/calendar?date=2026-12-28', { method: 'POST' }), undefined);
  } finally { native.close(); }
});

test('workspace calendar exposes cached source events with date and verification time', () => {
  const { native, api, db } = fixture();
  try {
    const event = { id: 'evt', title: 'Suunnittelu', start: '2026-12-28T09:00:00+02:00', end: '2026-12-28T09:30:00+02:00', attendees: [] };
    db.exec({ sql: 'INSERT INTO local_cache VALUES(?,?)', bind: ['calendar:2026-12-28', JSON.stringify({ date: '2026-12-28', verifiedAt: '2026-12-25T10:00:00Z', events: [event] })] });
    assert.deepEqual(api('/api/workspace/calendar').body, [{ ...event, date: '2026-12-28', verifiedAt: '2026-12-25T10:00:00Z' }]);
  } finally { native.close(); }
});

test('calendar attendee topics include open local workspace topics and promises by exact email', () => {
  const { native, api, db } = fixture();
  try {
    native.exec(`
      CREATE TABLE workspace_records(id TEXT,kind TEXT,person TEXT,body TEXT);
      CREATE TABLE workspace_progress(record_id TEXT,status TEXT,due TEXT);
    `);
    db.exec({ sql: 'INSERT INTO workspace_records VALUES(?,?,?,?)', bind: ['topic-1', 'topic', 'alex@example.com', 'Discuss roadmap'] });
    db.exec({ sql: 'INSERT INTO workspace_progress VALUES(?,?,?)', bind: ['topic-1', 'open', '2026-12-28'] });
    db.exec({ sql: 'INSERT INTO workspace_records VALUES(?,?,?,?)', bind: ['promise-1', 'promise', 'alex@example.com', 'Send the draft'] });
    db.exec({ sql: 'INSERT INTO workspace_progress VALUES(?,?,?)', bind: ['promise-1', 'open', '2026-12-29'] });
    db.exec({ sql: 'INSERT INTO workspace_records VALUES(?,?,?,?)', bind: ['done-1', 'topic', 'alex@example.com', 'Already resolved'] });
    db.exec({ sql: 'INSERT INTO workspace_progress VALUES(?,?,?)', bind: ['done-1', 'done', ''] });
    db.exec({ sql: 'INSERT INTO workspace_records VALUES(?,?,?,?)', bind: ['other-1', 'topic', 'alexandra@example.com', 'Different person'] });
    const event = { id: 'evt', title: 'Planning', attendees: [
      { email: 'alex@example.com', name: 'Alex' },
      { email: 'alexander@example.com', name: 'Alex adjacent' },
    ] };
    db.exec({ sql: 'INSERT INTO local_cache VALUES(?,?)', bind: ['calendar:2026-12-28', JSON.stringify({ date: '2026-12-28', verifiedAt: '', events: [event] })] });

    const result = api('/api/calendar?date=2026-12-28').body;
    assert.deepEqual(result.events[0].attendees[0].topics, [
      { kind: 'topic', body: 'Discuss roadmap', due: '2026-12-28' },
      { kind: 'mine', body: 'Send the draft', due: '2026-12-29' },
    ]);
    assert.deepEqual(result.events[0].attendees[1].topics, []);
  } finally { native.close(); }
});

test('calendar attendee enrichment tolerates missing workspace tables', () => {
  const { native, api, db } = fixture();
  try {
    const event = { id: 'evt', attendees: [{ email: 'alex@example.com' }] };
    db.exec({ sql: 'INSERT INTO local_cache VALUES(?,?)', bind: ['calendar:2026-12-28', JSON.stringify({ date: '2026-12-28', events: [event] })] });
    assert.deepEqual(api('/api/calendar?date=2026-12-28').body.events[0].attendees[0].topics, []);
  } finally { native.close(); }
});

test('calendar attendee enrichment treats workspace records as open when progress table is absent', () => {
  const { native, api, db } = fixture();
  try {
    native.exec('CREATE TABLE workspace_records(id TEXT,kind TEXT,person TEXT,body TEXT)');
    db.exec({ sql: 'INSERT INTO workspace_records VALUES(?,?,?,?)', bind: ['topic-1', 'topic', 'alex@example.com', 'Bring up access'] });
    const event = { id: 'evt', attendees: [{ email: 'alex@example.com' }] };
    db.exec({ sql: 'INSERT INTO local_cache VALUES(?,?)', bind: ['calendar:2026-12-28', JSON.stringify({ date: '2026-12-28', events: [event] })] });
    assert.deepEqual(api('/api/calendar?date=2026-12-28').body.events[0].attendees[0].topics, [
      { kind: 'topic', body: 'Bring up access', due: '' },
    ]);
  } finally { native.close(); }
});
