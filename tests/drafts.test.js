const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('web/drafts.js','utf8');
function client(api){
 const window={addEventListener(){}};
 vm.runInNewContext(source,{window,structuredClone,setTimeout});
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
test('a cleared draft does not hide first use, but an unfinished task does',async()=>{
 const rows=[{key:'editor:scratchpad',version:1,data:{title:'Ensimmäinen'}},
   {key:'workspace:form:task',version:2,data:null}];
 const [first]=client(async()=>rows);
 await first.load();
 assert.equal(first.hasContentExcept('editor:scratchpad'),false);
 rows[1].data={record:{kind:'task',title:'Jatka'}};
 const [next]=client(async()=>rows);
 await next.load();
 assert.equal(next.hasContentExcept('editor:scratchpad'),true);
});

test('backup waits for the latest draft and refuses failed writes', async()=>{
 let release;
 const first=new Promise(resolve=>{release=resolve});
 let saved;
 const [drafts]=client(async(_,options)=>{
   if(!options)return [];
   await first;
   const d=JSON.parse(options.body);
   if(d.data.fail)throw Error('offline storage unavailable');
   saved=d.data;
   return {version:d.version+1};
 });
 await drafts.load();
 drafts.put('editor:scratchpad',{title:'one'});
 drafts.put('editor:scratchpad',{title:'two'});
 const flushing=drafts.flushAll();
 release();
 await flushing;
 assert.equal(saved.title,'two');
 drafts.put('editor:scratchpad',{fail:true});
 await assert.rejects(drafts.flushAll(),/Tallenna/);
});
