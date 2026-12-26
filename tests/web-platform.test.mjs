import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {serve} from '../scripts/serve-web.mjs';


test('One web package serves Chrome on every desktop and retains the installed workspace origin',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'scratchpad web '));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  for(const name of ['web','chromeos']) {
    execFileSync(process.execPath,['scripts/build-'+name+'.mjs',join(dir,name)],{env:{PATH:process.env.PATH}});
  }
  for(const name of ['index.html','sw.js','manifest.webmanifest','web-config.js']) {
    assert.ok((await readFile(join(dir,'web',name))).equals(await readFile(join(dir,'chromeos',name))),name);
  }
  const manifest=JSON.parse(await readFile(join(dir,'web','manifest.webmanifest')));
  assert.equal(manifest.id,'./');
  assert.equal(manifest.start_url,'./');
  const server=serve(join(dir,'web'),'http://127.0.0.1:18766','');
  for(const os of ['Windows NT 10.0; Win64; x64','Macintosh; Intel Mac OS X','X11; Linux x86_64','X11; CrOS x86_64']) {
    const req={method:'GET',url:'/',headers:{host:'127.0.0.1:18766','user-agent':'Mozilla/5.0 ('+os+') Chrome/159.0.0.0'}};
    const body=await new Promise(resolve=>server.emit('request',req,{setHeader(){},end(data){resolve([this.statusCode,data])}}));
    assert.equal(body[0],200);
    assert.ok(body[1].equals(await readFile(join(dir,'web','index.html'))));
  }
});

test('GKE health checks ignore Host while application routes retain the origin check',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'scratchpad health '));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const server=serve(dir,'https://scratchpad.example');
  const request=(method,url,host)=>new Promise(resolve=>server.emit('request',
    {method,url,headers:{host}},
    {setHeader(){},end(data){resolve([this.statusCode,data])}}));
  assert.deepEqual(await request('GET','/healthz','10.0.0.4:8080'),[200,'ok']);
  assert.deepEqual(await request('POST','/healthz','10.0.0.4:8080'),[405,'']);
  assert.deepEqual(await request('GET','/','10.0.0.4:8080'),[403,'']);
});
