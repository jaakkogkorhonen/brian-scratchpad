import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("..", import.meta.url));

test("ChromeOS build injects classic helpers and stamps the loaded version", async () => {
  const output = await mkdtemp(join(tmpdir(), "scratchpad-build-"));
  try {
    execFileSync(process.execPath, [join(root, "scripts/build-chromeos.mjs"), output]);
    const html = await readFile(join(output, "index.html"), "utf8");
    const transfer = html.indexOf('src="transfer.js"');
    const update = html.indexOf('src="update.js"');
    const client = html.indexOf('src="client.js"');
    assert.ok(transfer >= 0 && transfer < update && update < client);
    assert.match(html, /name="scratchpad-version" content="[a-f0-9]{20}"/);
    for (const asset of ["transfer.js", "update.js"]) {
      assert.ok((await readdir(output)).includes(asset));
    }
    const sw = await readFile(join(output, "sw.js"), "utf8");
    assert.match(sw, /SCRATCHPAD_DATABASE_READY/);
    assert.doesNotMatch(sw, /skipWaiting\s*\(/);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

import vm from "node:vm";

test("database confirmation cannot remove an installing update or a working fallback prematurely", async () => {
  const handlers = {}, entries = new Map(), deleted = [];
  const names = ["scratchpad-shell-old", "scratchpad-shell-current", "other-app"];
  const self = {
    registration: { scope: "https://localhost/" },
    clients: { claim() {} },
    addEventListener(name, fn) { handlers[name] = fn; },
  };
  const caches = {
    keys: async () => names,
    delete: async name => deleted.push(name),
    open: async () => ({
      put: (key, response) => entries.set(key, response),
      match: key => entries.get(key)?.clone(),
      delete: key => entries.delete(key),
    }),
  };
  const js = (await readFile(join(root,"chromeos/sw.js"),"utf8"))
    .replace("__CACHE_VERSION__", "current").replace("__PRECACHE_URLS__", "[]");
  vm.runInNewContext(js, { self, caches, URL, Response });
  async function emit(type, version) {
    let pending;
    handlers[type]({data:{type:"SCRATCHPAD_DATABASE_READY",version},waitUntil(p){pending=p;}});
    await pending;
  }
  await emit("activate");
  names.push("scratchpad-shell-next");
  await emit("message","scratchpad-shell-old");
  assert.deepEqual(deleted, []);
  await emit("message","scratchpad-shell-current");
  assert.deepEqual(deleted, ["scratchpad-shell-old"]);
});

test('workspace switch excludes the current tab and authentication windows', async () => {
  const handlers = {};
  const scope = 'https://scratchpad.example.org/';
  const source = {url:scope, id:'current'};
  let focused = 0;
  const peer = {url:scope+'#note/abc',id:'other',focus:async()=>{focused++}};
  const windows = [source,{url:scope+'callback',id:'auth'}];
  const self = {registration:{scope},clients:{matchAll:async()=>windows},
    addEventListener:(type,fn)=>{handlers[type]=fn}};
  const code = (await readFile(join(root,'chromeos/sw.js'),'utf8')).replace('__PRECACHE_URLS__','[]');
  const {runInNewContext} = await import('node:vm');
  runInNewContext(code,{self,URL});
  async function ask(focus) {
    let result, done;
    handlers.message({source,data:{type:'SCRATCHPAD_OTHER_TAB',focus},
      ports:[{postMessage:value=>{result=value}}],waitUntil:p=>{done=p}});
    await done;
    return result;
  }
  assert.equal(await ask(true),false);
  windows.push(peer);
  assert.equal(await ask(false),true);
  assert.equal(focused,0);
  assert.equal(await ask(true),true);
  assert.equal(focused,1);
});
