'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { obligations, eveningResult } = require('../web/evening.js');

function allChecks() {
  return { answers: true, delivery: true, blocked: true };
}

test('does not give an all-clear while open obligations remain undecided', () => {
  const rows = obligations({
    date: '2026-12-25',
    items: [{ id: 'a', version: 1, title: 'Send the agreed update', kind: 'task', status: 'open', due: '2026-12-25' }],
    tasks: [],
    data: {}
  });
  const result = eveningResult(rows, {}, allChecks());
  assert.equal(result.pending, 1);
  assert.equal(result.urgent, 1);
  assert.equal(result.ready, false);
});

test('a due item cannot be deferred with the later decision', () => {
  const rows = [{ key: 'due', due: true }];
  const result = eveningResult(rows, { due: 'later' }, allChecks());
  assert.equal(result.pending, 1);
  assert.equal(result.urgent, 1);
  assert.equal(result.ready, false);
});

test('a confirmed delegation resolves its obligation', () => {
  const rows = [{ key: 'delegated', due: true }];
  const result = eveningResult(rows, { delegated: 'delegated' }, allChecks());
  assert.deepEqual(result, { pending: 0, urgent: 0, ready: true });
});

test('an empty open-task list still requires all human checks', () => {
  const rows = obligations({ date: '2026-12-25', items: [], tasks: [], data: {} });
  assert.deepEqual(rows, []);
  assert.deepEqual(eveningResult(rows, {}, {}), { pending: 0, urgent: 0, ready: false });
  assert.equal(eveningResult(rows, {}, { answers: true, delivery: true }).ready, false);
  assert.equal(eveningResult(rows, {}, allChecks()).ready, true);
});

test('a meeting date is not treated as an overdue task deadline', () => {
  const rows = obligations({
    date: '2026-12-25',
    items: [{ id: 'm', version: 2, title: 'Customer review', kind: 'meeting', status: 'open', due: '2026-12-20' }],
    tasks: [],
    data: {}
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].due, false);
  assert.equal(rows[0].label, 'Tapaamisen jatkotoimi');
  const result = eveningResult(rows, { [rows[0].key]: 'later' }, allChecks());
  assert.deepEqual(result, { pending: 0, urgent: 0, ready: true });
});

test('workspace promises and tasks share the review, hours stay separate',()=>{
 const {daily}=require('../web/sources.js');
 const rows=['task','promise','hours'].map((kind,i)=>({id:String(i),kind,title:kind,version:2,status:'open',due:'2026-12-26',question:'Milloin?'}));
 const items=daily([{id:'0',kind:'task',title:'legacy',version:2}],rows);
 const review=()=>obligations({items,tasks:[],data:{},date:'2026-12-26'});
 assert.equal(review().length,3);
 assert.equal(new Set(review().map(r=>r.key)).size,3);
 assert.equal(review().filter(r=>r.due).length,2);
 assert.equal(review()[0].detail,'Milloin?');
 items[1].status='done';
 assert.equal(review().length,2);
});
