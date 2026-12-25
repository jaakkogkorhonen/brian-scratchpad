'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createCalendarSchedule } = require('../web/calendar-schedule.js');

function fixture() {
  let time = 0;
  let visible = true;
  let attached = true;
  let lastAttemptAt = 0;
  let intervalCallback;
  let cleared = false;
  let calls = 0;
  let refreshResolve;
  const timer = createCalendarSchedule({
    now: () => time,
    periodMs: 30_000,
    refreshAfterMs: 300_000,
    getLastAttemptAt: () => lastAttemptAt,
    isVisible: () => visible,
    isAttached: () => attached,
    setInterval: (callback) => { intervalCallback = callback; return 42; },
    clearInterval: (id) => { assert.equal(id, 42); cleared = true; },
    refresh: () => { calls += 1; return new Promise((resolve) => { refreshResolve = resolve; }); },
  });
  return {
    timer,
    set time(value) { time = value; },
    set visible(value) { visible = value; },
    set attached(value) { attached = value; },
    set lastAttemptAt(value) { lastAttemptAt = value; },
    get calls() { return calls; },
    get cleared() { return cleared; },
    tick() { intervalCallback(); },
    finishRefresh() { refreshResolve?.(); },
  };
}

test('refreshes after five minutes while visible and does not overlap', async () => {
  const f = fixture();
  f.timer.start();
  f.time = 299_999;
  f.tick();
  assert.equal(f.calls, 0);
  f.time = 300_000;
  f.tick();
  assert.equal(f.calls, 1);
  f.time = 600_000;
  f.tick();
  assert.equal(f.calls, 1);
  f.finishRefresh();
  await Promise.resolve();
  await Promise.resolve();
  f.tick();
  assert.equal(f.calls, 2);
});

test('skips hidden interval ticks and refreshes on visibility return when stale', () => {
  const f = fixture();
  f.timer.start();
  f.visible = false;
  f.time = 600_000;
  f.tick();
  assert.equal(f.calls, 0);
  f.visible = true;
  f.timer.onVisibilityChange();
  assert.equal(f.calls, 1);
});

test('does not refresh on visibility return before the five minute threshold', () => {
  const f = fixture();
  f.timer.start();
  f.lastAttemptAt = 290_000;
  f.time = 300_000;
  f.timer.onVisibilityChange();
  assert.equal(f.calls, 0);
  f.time = 590_000;
  f.timer.onVisibilityChange();
  assert.equal(f.calls, 1);
});

test('disposal clears the timer and prevents interval or visibility refreshes', () => {
  const f = fixture();
  f.timer.start();
  f.timer.dispose();
  assert.equal(f.cleared, true);
  assert.equal(f.timer.disposed, true);
  f.attached = false;
  f.time = 900_000;
  f.tick();
  f.timer.onVisibilityChange();
  assert.equal(f.calls, 0);
});

test('interval tick disposes automatically after the component is detached', () => {
  const f = fixture();
  f.timer.start();
  f.attached = false;
  f.tick();
  assert.equal(f.cleared, true);
  assert.equal(f.timer.disposed, true);
  assert.equal(f.calls, 0);
});
