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

test('calendar attendee action includes the attendee name visibly', () => {
  const calendar = read('web/calendar.js');
  assert.match(calendar, /node\('button', 'text-button calendar-catchup', `Avaa \$\{personName\}`\)/);
  assert.match(calendar, /setAttribute\('aria-label', `Avaa kollega \$\{personName\}`\)/);
});

test('calendar refresh failures keep the last local timestamp and give a next step without exposing codes', () => {
  const calendar = read('web/calendar.js');
  assert.match(calendar, /window\.scratchStatus\?\.render\(statusHost, \{\s*state: 'error'/);
  assert.match(calendar, /Käytössä aiemmin haettu kalenteritieto · \$\{lastLocal\}/);
  assert.match(calendar, /Tarkista yhteys ja yritä uudelleen\./);
  assert.doesNotMatch(calendar, /error\?\.message/);
  assert.doesNotMatch(calendar, /detail:\s*typeof data\?\.error/);
  assert.match(calendar, /state: 'pending'/);
  assert.match(calendar, /state: 'unknown'/);
  assert.match(calendar, /state: 'confirmed'/);
});

test('morning date actions wrap and return button names its default date', () => {
  const morning = read('web/morning.js');
  const css = read('web/morning.css');
  assert.match(morning, /morning-date-controls/);
  assert.ok(morning.includes("home.textContent = 'Palaa päivään ' + new Date(defaultPlan.date"));
  assert.match(morning, /ctx\.api\('\/api\/workday\?date='\+today\)/);
  assert.match(css, /@media\(max-width:380px\)\{\.morning-date-actions\{display:grid/);
});

test('Brian JSON import posts the chosen raw file contents to the local cache endpoint', () => {
  const app = read('web/app.js');
  assert.match(app, /file\.text\(\)/);
  assert.match(app, /api\('\/api\/brian\/cache',[\s\S]*?body: raw/);
  assert.match(app, /Brianin tiedot tallennettiin tälle laitteelle/);
});
