import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../chromeos/odoo-web.js', import.meta.url), 'utf8');
function load() {
  const listeners = new Map();
  const window = { addEventListener: (name, fn) => listeners.set(name, fn) };
  vm.runInNewContext(source, { window, location: { href: 'http://127.0.0.1:18842/' }, URL, URLSearchParams, fetch, crypto: globalThis.crypto, btoa, TextEncoder, Date, setInterval, clearInterval });
  return { create: window.createOdooWeb, listeners };
}
test('requires isolated storage callbacks', () => {
  const { create } = load();
  assert.throws(() => create({}), /read and put are required/);
});
test('returns connect, disconnect and catalog methods', () => {
  const { create } = load();
  const adapter = create({ read: async () => null, put: async () => {} });
  assert.deepEqual(Object.keys(adapter).sort(), ['catalog', 'connect', 'disconnect', 'publish']);
});
test('disconnect is safe before authentication', async () => {
  const { create } = load();
  const adapter = create({ read: async () => null, put: async () => {} });
  assert.equal(adapter.disconnect(), undefined);
});
test('lost response leaves a durable receipt and retry only verifies',async()=>{
  const cache=new Map([['odoo-source-2026-01',{owner:{employeeId:1},projects:[{id:2,tasks:[]}]}]]);
  const row={id:'a',kind:'hours',version:1,date:'2026-01-01',minutes:15,body:'Review',refs:[{system:'odoo_test',kind:'project',id:'2'}]};
  const api=async(path,options)=>{
    if(path==='/api/workspace')return [row];
    const key=path.split('/').pop();
    if(options)cache.set(key,JSON.parse(options.body));
    return cache.get(key);
  };
  const actions=[];
  const publish=async(input,pending)=>{
    actions.push(input.action);
    assert.equal(input.entry.task_id,null);
    if(input.action==='preview')return {status:'ready',message:'Review'};
    if(input.action==='commit'){
      await pending(0);
      assert.equal(cache.get('odoo-receipts')[0].status,'pending');
      throw Error('lost');
    }
    return {status:'confirmed',odooId:23};
  };
  const window={scratchpadLocal:{api},scratchpadWebConfig:{},createOdooWeb:()=>({publish}),createGoogleWeb:()=>({})};
  vm.runInNewContext(await readFile(new URL('../chromeos/services.js',import.meta.url),'utf8'),{window,navigator:{locks:{request:(_,fn)=>fn()}}});
  const send=action=>window.scratchpadWeb.hourCommit({method:'POST',body:JSON.stringify({id:'a',version:1,action})});
  await assert.rejects(send('commit'));
  assert.equal((await send('preview')).status,'ready');
  assert.equal((await send('commit')).status,'pending');
  await assert.rejects(send('commit'));
  assert.equal((await send('verify')).odooId,23);
  await assert.rejects(send('preview'));
  assert.deepEqual(actions,['preview','commit','verify']);
});
