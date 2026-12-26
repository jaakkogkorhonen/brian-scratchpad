'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const dayPlan=require('../web/day-plan.js');
const date='2027-01-07';
const at=time=>new Date(date+'T'+time+':00').getTime();
const calendar=(...times)=>({verifiedAt:'2026-12-26',events:times.map(([a,b])=>({start:new Date(at(a)).toISOString(),end:new Date(at(b)).toISOString()}))});
const task={kind:'task',status:'open',id:'w',due:date};
test('clips and merges overlapping bookings and preserves free gaps',()=>{
 const p=dayPlan(date,calendar(['10:00','11:00'],['08:00','09:30'],['09:00','09:30'],['10:30','11:30'],['16:00','18:00']),{},[],0);
 assert.equal(p.free,300);
 assert.deepEqual(p.first,[at('09:30'),at('10:00')]);
 assert.equal(p.slot,30);
});
test('remaining time starts now and stops at shift end',()=>{
 const c=calendar(['12:00','13:00']);
 const m={workStart:'10:00',workEnd:'14:30'};
 assert.equal(dayPlan(date,c,m,[],at('12:10')).free,90);
 assert.equal(dayPlan(date,c,m,[],at('14:30')).free,0);
 assert.equal(dayPlan(date,c,{workEnd:'08:00'},[],0).capacity,null);
});
test('missing calendar is unknown, manual cap is not reduced twice',()=>{
 assert.equal(dayPlan(date,null,{},[],0).capacity,null);
 assert.equal(dayPlan(date,null,{availableMinutes:0},[],0).capacity,0);
 assert.equal(dayPlan(date,calendar(['09:00','11:00']),{availableMinutes:240},[],0).capacity,240);
 assert.equal(dayPlan(date,calendar(['09:00','11:00']),{availableMinutes:420},[],0).capacity,360);
});
test('blocked deadlines, missing estimates and answered questions',()=>{
 const q={id:'q',kind:'waiting',status:'open',depends:['w']};
 const m={selected:['w'],allocations:{w:60},availableMinutes:30};
 const plan=()=>dayPlan(date,calendar(),m,[task,q],0);
 assert.equal(plan().ready.length,0);
 assert.equal(plan().allocated,0);
 assert.match(plan().risks[0].reason,/Odottaa/);
 q.status='done';
 assert.equal(plan().ready[0].item.id,'w');
 assert.equal(plan().urgent-plan().capacity,30);
 m.allocations={};
 assert.equal(plan().unknown,1);
 assert.match(plan().risks[0].reason,/Kesto/);
 m.selected=[];
 assert.match(plan().risks[0].reason,/suunnitelmassa/);
});
test('past due comes first, closed work and hours are not suggested',()=>{
 const late={...task,id:'late',due:'2027-01-06'};
 const p=dayPlan(date,calendar(),{},[task,late,{...task,status:'done'},{kind:'hours'}],0);
 assert.deepEqual(p.ready.map(r=>r.item.id),['late','w']);
 assert.ok(p.risks.some(r=>r.reason.includes('Myöhässä')));
});
