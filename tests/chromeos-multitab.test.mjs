import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("..", import.meta.url));

class Element {
  constructor() { this.children = []; this.hidden = false; this.open = false; this.textContent = ""; }
  append(...items) { this.children.push(...items); }
  after() {}
  setAttribute() {}
  addEventListener() {}
  contains() { return false; }
  closest() { return null; }
  querySelector() { return new Element(); }
  showModal() {}
  close() {}
}

async function setupFollower() {
  const channels = [];
  class BroadcastChannel {
    constructor(name) { this.name = name; channels.push(this); }
    postMessage(data) { this.sent ??= []; this.sent.push(data); }
    close() {}
  }
  const workers = [];
  class Worker {
    constructor() { workers.push(this); }
    terminate() { this.terminated = true; }
    postMessage(data) { this.sent ??= []; this.sent.push(data); }
  }
  const shell = new Element();
  const topbar = new Element();
  const document = {
    body: new Element(),
    createElement: () => new Element(),
    querySelector: selector => selector === ".app-shell" ? shell : selector === ".topbar" ? topbar : null,
    getElementById: () => new Element(),
    addEventListener() {},
  };
  const window = { BroadcastChannel, addEventListener() {}, setupScratchpadUpdate: async () => {} };
  const navigator = {
    locks: {}, storage: { getDirectory() {}, persisted: async () => true, estimate: async () => ({ usage: 0, quota: 1e9 }) },
    serviceWorker: { register: async () => ({}), ready: Promise.resolve({}) },
  };
  const context = {
    document, window, navigator, BroadcastChannel, Worker, isSecureContext: true,
    crypto: { randomUUID: () => "test-tab" }, location: { hash: "", reload() {} },
    setInterval() {}, setTimeout, clearTimeout, console,
  };
  vm.runInNewContext(await readFile(`${root}/chromeos/client.js`, "utf8"), context);
  return { window, channels, workers, shell };
}

test("a follower waits for owner readiness, sends one RPC, and resolves its matching response", async () => {
  const { window, channels, workers } = await setupFollower();
  const db = channels.find(channel => channel.name === "scratchpad-database-v1");
  assert.ok(db);
  workers[0].onmessage({ data: { type: "locked" } });
  const resultPromise = window.scratchpadLocal.api("/api/drafts", { method: "POST", body: { text: "draft" } });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(db.sent.at(-1).type, "hello");
  db.onmessage({ data: { type: "owner-ready" } });
  await Promise.resolve();
  const request = db.sent.at(-1);
  assert.equal(request.type, "rpc");
  assert.equal(request.path, "/api/drafts");
  assert.equal(JSON.stringify(request.options), JSON.stringify({ method: "POST", body: { text: "draft" } }));
  db.onmessage({ data: { type: "rpc-result", tab: request.tab, id: request.id, status: 201, body: { saved: true } } });
  assert.deepEqual(await resultPromise, { saved: true });
  assert.equal(db.sent.filter(message => message.type === "rpc").length, 1);
});
