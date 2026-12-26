import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const context = { window: {}, Intl, Date, URL, atob };
vm.runInNewContext(fs.readFileSync('chromeos/hours.js', 'utf8'), context);
const matching = context.window.chromeHoursMatching;

test('ChromeOS matching mirrors exact customer and task rules without touching source text', () => {
  const projects = [
    { id: 8, name: 'Client Alpha Delivery', customer: 'Client Alpha', tasks: [{ id: 81, name: 'Security review' }] },
    { id: 7, name: 'Delivery Internal Work (5720)', customer: '', tasks: [] },
  ];
  const text = [
    'Client Alpha · Security review',
    'Odoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____',
    'Daily team planning',
    'Odoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____',
  ].join('\n');
  const result = matching.matchText(text, projects);
  assert.equal(result.rows.length, 2);
  assert.deepEqual(
    Array.from(result.rows, ({ projectId, taskId }) => [projectId, taskId]),
    [[8, 81], [7, 0]],
  );
  assert.equal(result.matched, 1);
  assert.ok(result.text.includes('Client Alpha · Security review'));
  assert.ok(text.includes('Odoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____'));
});

test('ambiguous and generic customer rows remain unresolved', () => {
  const projects = [
    { id: 1, name: 'A project', customer: 'Acme', tasks: [{ id: 11, name: 'Migration' }] },
    { id: 2, name: 'B project', customer: 'Acme', tasks: [{ id: 22, name: 'Migration' }] },
  ];
  const result = matching.matchText([
    'Acme · Migration', 'Odoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____',
    'Tiimi · Migration', 'Odoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____',
  ].join('\n'), projects);
  assert.deepEqual(Array.from(result.rows, (row) => row.projectId), [0, 0]);
  assert.equal(result.unresolved, 2);
});

test('matching recovery removes generated annotations while preserving source minutes and manual assignments', () => {
  const raw = [
    'Wiz visit',
    'Odoo-projekti INT - Pre-sales   Tehtävä ____   Toteutuneet minuutit 45',
    'Kohdistusehdotus (alustava odoo_test) · generated matcher detail',
    'Manual row',
    'Odoo-projekti Client Project   Tehtävä Named Task   Toteutuneet minuutit ____',
  ].join('\n');
  const recovered = matching.recoverMatchingText(raw);
  assert.ok(recovered.includes('Odoo-projekti INT - Pre-sales   Tehtävä ____   Toteutuneet minuutit 45'));
  assert.ok(recovered.includes('Odoo-projekti Client Project   Tehtävä Named Task   Toteutuneet minuutit ____'));
  assert.equal(recovered.includes('generated matcher detail'), false);
});
