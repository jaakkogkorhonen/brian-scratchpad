'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { filterRecords, isExternalSource, derivativeFrom, odooIdsFromRefs, odooRefsWithIds, createWorkspace } = require('../web/workspace.js');

const records = [
  {
    id: 'w1',
    kind: 'meeting',
    title: 'Käyttöönotto',
    customer: 'Åbo Oy',
    person: 'Aino',
    project: 'Uusi palvelu',
    date: '2027-01-08',
    body: 'Sisäinen keskustelu',
  },
  {
    id: 'w2',
    kind: 'task',
    title: 'Testaa kirjautuminen',
    customer: 'Åbo Oy',
    person: 'Mika',
    project: 'Uusi palvelu',
    date: '2027-01-09',
  },
  {
    id: 'w3',
    kind: 'promise',
    title: 'Palauta tarjous',
    customer: 'Muu Oy',
    person: 'Aino',
    project: 'Tarjous',
    date: '2027-01-08',
  },
];

test('workspace filters combine Finnish search with customer, person, project and day', () => {
  assert.deepEqual(
    filterRecords(records, {
      customer: 'åbo oy',
      person: 'Aino',
      project: 'Uusi palvelu',
      day: '2027-01-08',
    }).map((x) => x.id),
    ['w1'],
  );
  assert.deepEqual(
    filterRecords(records, { q: 'KÄYTTÖÖNOTTO' }).map((x) => x.id),
    ['w1'],
  );
  assert.deepEqual(filterRecords(records, { day: '2027-01-10' }), []);
});

test('external ids are classified read only by the supported source prefixes', () => {
  for (const id of ['item:42', 'hours:2027-01-01', 'calendar:event-1']) {
    assert.equal(isExternalSource({ id }), true);
  }
  assert.equal(isExternalSource({ id: 'workspace:42' }), false);
});

test('meeting derivative uses only explicitly shared text for HubSpot, documents, Gitea and hours', () => {
  const meeting = {
    id: 'item:7',
    version: 4,
    kind: 'meeting',
    title: 'Katselmus',
    body: 'Yksityiset muistiinpanot',
    shared: 'Tiimille jaettava teksti',
    sourceUrl: 'https://example.test/7',
    refs: [{ system: 'hubspot', kind: 'meeting', id: '7' }],
  };
  for (const kind of ['hubspot', 'document', 'gitea', 'hours']) {
    const derived = derivativeFrom(meeting, kind);
    assert.equal(derived.body, meeting.shared);
    const {shared,...withoutShared}=meeting;
    assert.equal(derivativeFrom(withoutShared,kind).body,'');
    assert.equal(derived.sourceId, meeting.id);
    assert.equal(derived.sourceVersion, 4);
    assert.equal(derived.sourceUrl, meeting.sourceUrl);
    assert.deepEqual(derived.refs, meeting.refs);
  }
  assert.equal(derivativeFrom(meeting, 'note').body, meeting.body);
});

test('legacy hours can seed a new hours record', () => {
  const derived = derivativeFrom(
    {
      id: 'hours:2027-01-08',
      kind: 'hours',
      text: 'Asiakkaan testaus',
      minutes: 45,
      day: '2027-01-08',
    },
    'hours',
  );
  assert.equal(derived.body, 'Asiakkaan testaus');
  assert.equal(derived.minutes, 45);
  assert.equal(derived.date, '2027-01-08');
});

test('Odoo project and task identifiers round trip as editable string references', () => {
  const refs = [{ system: 'other', kind: 'project', id: 'keep' }, { system: 'odoo_test', kind: 'project', id: 17 }];
  assert.deepEqual(odooIdsFromRefs(refs), { projectId: '17', taskId: '' });
  const updated = odooRefsWithIds(refs, '  29  ', 'task-x');
  assert.deepEqual(updated, [
    { system: 'other', kind: 'project', id: 'keep' },
    { system: 'odoo_test', kind: 'project', id: '29' },
    { system: 'odoo_test', kind: 'task', id: 'task-x' },
  ]);
});

test('local workspace refresh reads only locally stored work records', async () => {
  const calls = [];
  const workspace = createWorkspace({
    root: {},
    localOnly: true,
    api: async (path) => {
      calls.push(path);
      return [];
    },
  });
  assert.deepEqual(await workspace.refresh(), []);
  assert.deepEqual(calls, ['/api/workspace']);
});

test('PWA includes local calendar and notes without requesting remote receipts',async t=>{
  const original=globalThis.workspaceSources;
  t.after(()=>{globalThis.workspaceSources=original;});
  const sources=[{id:'item:7'},{id:'calendar:2027-01-07:time'}];
  globalThis.workspaceSources=async()=>sources;
  const calls=[];
  const workspace=createWorkspace({root:{},localOnly:true,api:async path=>{
    calls.push(path);
    return [{id:'local'}];
  }});
  assert.deepEqual(await workspace.refresh(),[{id:'local'},...sources]);
  assert.deepEqual(calls,['/api/workspace']);
});
