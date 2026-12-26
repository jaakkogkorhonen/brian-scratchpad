const test = require('node:test');
const assert = require('node:assert/strict');
const sources = require('../web/sources.js');

test('legacy time rows preserve explicit work, not planned minutes or adjacent links', () => {
  const text = [
    '09:00–12:00 · 180 min varaus',
    'Yritys · Ohjaus',
    'Odoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____',
    'Kohdistusehdotus (alustava odoo_test) · Tarkista https://example.org/doc',
    '',
    '13:00–15:00 · 120 min varaus',
    'Katselmus',
    'Odoo-projekti Oma projekti   Tehtävä Palaveri   Toteutuneet minuutit 25',
    '',
    'Kalenteriviitteet rivijärjestyksessä',
    'https://www.google.com/calendar/event?eid=a',
    'https://www.google.com/calendar/event?eid=b',
  ].join('\n');
  const [a, b] = sources.hours('hours:2027-01-02', { text }, 5);
  assert.equal(a.version, 5);
  assert.equal(a.minutes, 0);
  assert.equal(a.customer, 'Yritys');
  assert.equal(a.reason, 'Tarkista');
  assert.equal(a.refs[0].id, 'https://example.org/doc');
  assert.equal(b.project, 'Oma projekti');
  assert.equal(b.minutes, 25);
  assert.equal(b.task, 'Palaveri');
  assert.ok(b.sourceUrl.endsWith('eid=b'));
  assert.notEqual(a.id, b.id);
  assert.equal(
    sources.hours(
      'hours:2027-01-02',
      { text: text.split('eid=b')[0].trim().split('\n').slice(0, -1).join('\n') },
      5,
    )[0].sourceUrl,
    undefined,
  );
});

test('same-day events remain distinct and preserve source identity', () => {
  const a = sources.calendar({
    id: 'a',
    title: 'Kokous',
    date: '2027-02-02',
    allDay: true,
    attendees: [{ name: 'Lee' }, { name: 'Sam' }],
  });
  assert.equal(a.person, '');
  assert.equal(a.refs[0].id, 'a');
  assert.equal(a.id, 'calendar:2027-02-02:a');
  assert.equal(a.minutes, undefined);
});
