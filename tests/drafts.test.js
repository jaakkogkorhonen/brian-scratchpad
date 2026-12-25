const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('web/drafts.js','utf8');
function client(api){
 const window={addEventListener(){}};
 vm.runInNewContext(source,{window,structuredClone});
 const statuses=[];
 return [window.localDrafts(api,s=>statuses.push(s)),statuses];
}
test('latest edit survives navigation and reload while the first save is pending',async()=>{
 let row,release;
 const wait=new Promise(resolve=>{release=resolve});
 const api=async(path,options)=>{
   if(!options)return row?[row]:[];
   const d=JSON.parse(options.body);await wait;
   assert.equal(d.version,row?.version||0);
   row={...d,version:d.version+1};return row;
 };
 const [drafts]=client(api);await drafts.load();
 drafts.put('morning:2027-01-07',{goals:['one']});
 drafts.put('morning:2027-01-07',{goals:['two']});
 assert.equal(drafts.get('morning:2027-01-07').goals[0],'two');
 release();await new Promise(setImmediate);
 const [second]=client(api);await second.load();
 assert.equal(second.get('morning:2027-01-07').goals[0],'two');
});
test('a failed save is never acknowledged',async()=>{
 const [drafts,statuses]=client(async(p,o)=>{if(o)throw Error('conflict');return []});
 await drafts.load();drafts.put('meeting',{title:'unfinished'});await new Promise(setImmediate);
 assert.match(statuses.at(-1),/tallentamatta/);
});
