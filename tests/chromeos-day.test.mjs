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
