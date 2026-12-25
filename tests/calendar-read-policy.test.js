'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('calendar reads stay local and Google refresh is wired only to the manual button', () => {
  const calendar = read('web/calendar.js');
  const index = read('web/index.html');
  assert.match(calendar, /ctx\.api\(urlForDate\('GET'\)/);
  assert.match(calendar, /const refreshCalendar = async \(\) =>[\s\S]*?urlForDate\('POST'\)/);
  assert.match(calendar, /refresh\.addEventListener\('click', \(\) => \{ void refreshCalendar\(\); \}\)/);
  assert.doesNotMatch(calendar, /visibilitychange|setInterval|CalendarSchedule|queueMicrotask/);
  assert.doesNotMatch(index, /calendar-schedule\.js/);
});

test('attendee context strings render below the attendee heading', () => {
  const calendar = read('web/calendar.js');
  assert.match(calendar, /Array\.isArray\(attendee\.context\)/);
  assert.match(calendar, /person\.append\(contextList\)/);
});

test('Brian JSON import posts the chosen raw file contents to the local cache endpoint', () => {
  const app = read('web/app.js');
  assert.match(app, /file\.text\(\)/);
  assert.match(app, /api\('\/api\/brian\/cache',[\s\S]*?body: raw/);
  assert.match(app, /Brianin tiedot tallennettiin tälle laitteelle/);
});
