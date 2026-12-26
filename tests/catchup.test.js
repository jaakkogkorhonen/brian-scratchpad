const test=require('node:test');
const assert=require('node:assert/strict');
const {catchupRows}=require('../web/catchup.js');
const {obligations}=require('../web/evening.js');
test('conversation lookup keeps names distinct and includes earlier closed topics',()=>{
  const item={target:'Tiimi Ä',kind:'topic',updated:'2026-12-25',status:'done'};
  assert.deepEqual(catchupRows([item,{...item,target:'Tiimi B'},{...item,kind:'meeting'}],' tiimi   A\u0308 '),[item]);
});
test('only an open promise I made is my deadline',()=>{
  const items=['mine','topic','theirs','mine'].map((kind,id)=>({id,kind,due:'2026-12-25',status:id===3?'done':'open',version:1}));
  const rows=obligations({items,tasks:[],data:{},date:'2026-12-25'});
  assert.equal(rows.length,1);assert.equal(rows[0].key,'local:0:1');assert.equal(rows[0].due,true);
});

test('one answer releases only work with no other open questions',()=>{
 const {waiting}=require('../web/sources.js');
 const rows=[{kind:'waiting',status:'open',depends:['a','workspace:b']},
   {kind:'waiting',status:'open',depends:['workspace:b']}];
 assert.equal(waiting(rows,'workspace:b').length,2);
 rows[0].status='done';
 assert.equal(waiting(rows,'a').length,0);
 assert.equal(waiting(rows,'workspace:b').length,1);
 rows[1].status='done';
 assert.equal(waiting(rows,'workspace:b').length,0);
});
