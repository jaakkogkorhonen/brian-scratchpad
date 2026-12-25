const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync('web/drafts.js','utf8');
function client(api){
  const window={addEventListener(){}};
  vm.runInNewContext(source,{window,structuredClone,setTimeout});
  return window.localDrafts(api,()=>{});
}

test('Odoo results update the matching hours version without replacing edits made during the request',async()=>{
  let saved;
  const api=async(path,options)=>{
    if(!options)return saved?[saved]:[];
    const body=JSON.parse(options.body);saved={...body,version:(body.version||0)+1};return saved;
  };
  const drafts=client(api);await drafts.load();
  const key='hours:2027-01-08';
  drafts.put(key,{text:'alkuperäinen'});await drafts.settle([key]);
  assert.deepEqual(JSON.parse(JSON.stringify(drafts.versionSnapshot([key]))),{[key]:1});
  const snapshot=new Map([[key,JSON.stringify(drafts.get(key))]]);
  const resume=drafts.pause([key]);
  drafts.put(key,{text:'uusi käyttäjän muutos'});
  drafts.applyMatched([{key,version:9,data:{text:'täsmennetty Odoo'}}],snapshot);
  assert.equal(drafts.get(key).text,'uusi käyttäjän muutos');
  resume();await drafts.settle([key]);
  assert.equal(saved.data.text,'uusi käyttäjän muutos');
  assert.equal(saved.version,10);
});

test('Odoo result only replaces a draft that has not changed since matching began',async()=>{
  const drafts=client(async(path,options)=>options?{version:1}:[]);await drafts.load();
  const key='hours:2027-02-04';drafts.put(key,{text:'ennen'});await drafts.settle([key]);
  const snapshot=new Map([[key,JSON.stringify(drafts.get(key))]]);
  drafts.applyMatched([{key,version:4,data:{text:'Odoon täsmennetty teksti'}}],snapshot);
  assert.equal(drafts.get(key).text,'Odoon täsmennetty teksti');
});

test('a concurrent edit is saved after a failed Odoo request, while unchanged paused drafts are not resent',async()=>{
  let saved,calls=0;
  const api=async(path,options)=>{
    if(!options)return saved?[saved]:[];
    calls++;
    const body=JSON.parse(options.body);saved={...body,version:(body.version||0)+1};return saved;
  };
  const drafts=client(api);await drafts.load();
  const key='hours:2027-03-11';drafts.put(key,{text:'ennen'});await drafts.settle([key]);
  const resume=drafts.pause([key]);
  let rejectMatch;
  const pendingMatch=new Promise((resolve,reject)=>{rejectMatch=reject;});
  const failedMatch=pendingMatch.catch(error=>error);
  try{
    assert.equal(typeof failedMatch.then,'function');
    drafts.put(key,{text:'muutos täsmäytyksen aikana'});
    rejectMatch(new Error('testipalvelimen virhe'));
    const error=await failedMatch;
    assert.match(error.message,/testipalvelimen virhe/);
  }catch(error){assert.match(error.message,/testipalvelimen virhe/);}
  finally{resume();}
  await drafts.settle([key]);
  assert.equal(calls,2);
  assert.equal(saved.data.text,'muutos täsmäytyksen aikana');
});
