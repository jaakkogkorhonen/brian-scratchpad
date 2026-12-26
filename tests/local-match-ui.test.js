'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync('web/local-match.js', 'utf8');
const hours = fs.readFileSync('web/drafts.js', 'utf8');
const workspace = fs.readFileSync('web/workspace.js', 'utf8');

test('local matching submits empty legacy versions and preserves workspace record identity', () => {
  assert.match(app, /body: JSON\.stringify\(\{ month: month\(\), versions: \{\} \}\)/);
  assert.match(app, /recordId: row\.recordId/);
  assert.match(app, /records\.find\(\(r\) => r\.id === row\.recordId\)/);
  assert.match(app, /sourceId:s\.id/);
});

test('split parents are excluded from metrics and Odoo preview controls', () => {
  assert.match(app, /rows\.filter\(\(r\) => !r\.excluded\)/);
  assert.match(workspace, /!current\.excluded/);
});

test('hours view uses structured records and exposes imported day text as read only', () => {
  assert.match(hours, /api\('\/api\/workspace'\)/);
  assert.match(hours, /api\('\/api\/drafts'\)/);
  assert.match(hours, /alkuperäinen päiväkirjaus/);
  assert.doesNotMatch(hours, /api\('\/api\/odoo\/match'/);
  assert.doesNotMatch(hours, /workspaceSource\.hours\(/);
});

test('new hour uses the selected working day', () => {
  assert.match(hours, /date:picker.value\|\|today/);
});

test('catalog failures retain the latest successful time and offer a next step', () => {
  assert.match(app, /Viimeisin onnistunut luettelohaku/);
  assert.match(app, /Tarkista yhteys ja yritä päivitystä uudelleen/);
  assert.match(app, /local\/cache\/odoo-source-/);
});

test('Odoo receipt distinguishes local preview, external confirmation, and uncertain writes', () => {
  assert.match(workspace, /Esikatselu valmis\. Tunteja ei ole vielä kirjattu Odoohon\./);
  assert.match(workspace, /Odoo kuittasi tuntikirjauksen\./);
  assert.match(workspace, /Odoon kirjaus voi olla vastaanotettu/);
  assert.match(workspace, /älä lähetä sitä uudelleen/);
  assert.match(workspace, /Tekniset lisätiedot/);
  assert.doesNotMatch(workspace, /' · Odoo ' \+ receipt\.odooId/);
});
