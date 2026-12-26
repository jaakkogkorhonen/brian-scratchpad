const test = require("node:test");
const assert = require("node:assert/strict");

const { CACHE_PATH } = require("../chromeos/documents.js");

function harness(remote = async () => ({ files: [], updated: "" })) {
  let value = null;
  const calls = [];
  global.window = {
    scratchpadLocal: {
      async api(path, options = {}) {
        assert.equal(path, CACHE_PATH);
        if (options.method === "POST") value = JSON.parse(options.body);
        return value;
      },
    },
    scratchpadConnections: {
      async remote(path, options) {
        calls.push({ path, options, body: JSON.parse(options.body) });
        return remote(path, options);
      },
    },
  };
  delete require.cache[require.resolve("../chromeos/documents.js")];
  const { api } = require("../chromeos/documents.js");
  return { api, calls, get value() { return value; } };
}

test("startup listing reads only OPFS and does not call bridge", async () => {
  const h = harness();
  assert.deepEqual(await h.api("/api/drive", { method: "POST", body: '{"action":"list"}' }), { files: [], updated: "" });
  assert.equal(h.calls.length, 0);
});

test("explicit archive list reads bridge metadata and caches it locally", async () => {
  const archived = { id: "doc-1", name: "Ohje", mimeType: "text/plain", savedVersion: "v1" };
  const notArchived = { id: "doc-plain", name: "Vain metadata" };
  const h = harness(async (_path, options) => {
    assert.equal(options.method, "POST");
    assert.equal(JSON.parse(options.body).action, "list");
    return { files: [archived, notArchived], updated: "2026-12-25T10:00:00Z" };
  });
  await global.window.scratchpadLocal.api(CACHE_PATH, { method: "POST", body: JSON.stringify({ files: [{ ...archived, cachedDetail: "keep" }], documents: {} }) });
  const result = await h.api("/api/drive", { method: "POST", body: '{"action":"archive-list"}' });
  assert.deepEqual(result.files, [archived]);
  assert.equal(h.value.files[0].cachedDetail, "keep");
  assert.equal(h.value.files.some((file) => file.id === notArchived.id), false);
  assert.equal(h.calls.length, 1);
});

test("local draft is persisted without an external call and survives reopen", async () => {
  const file = { id: "doc-2", name: "Muistio", savedVersion: "v4" };
  const h = harness(async () => { throw Error("unexpected bridge call"); });
  // Seed the same cache contract used by a successful explicit source fetch.
  await global.window.scratchpadLocal.api(CACHE_PATH, { method: "POST", body: JSON.stringify({ files: [file], documents: { [file.id]: { file, text: "A", draft: null, baseVersion: "v4", revision: 0, versions: [] } } }) });
  const saved = await h.api("/api/drive", { method: "POST", body: JSON.stringify({ action: "draft", id: file.id, text: "B", revision: 0 }) });
  assert.equal(saved.draft, "B");
  assert.equal((await h.api("/api/drive", { method: "POST", body: JSON.stringify({ action: "open", id: file.id }) })).draft, "B");
  assert.equal(h.calls.length, 0);
});

test("explicit publication forwards through the bridge and caches its receipt", async () => {
  const file = { id: "doc-3", name: "Julkaisu", savedVersion: "v1" };
  const h = harness(async () => ({ file: { ...file, version: "v2" }, text: "Uusi", draft: null, baseVersion: "", revision: 2, versions: [], receipt: { verifiedVersion: "v2" } }));
  await global.window.scratchpadLocal.api(CACHE_PATH, { method: "POST", body: JSON.stringify({ files: [file], documents: { [file.id]: { file, text: "Vanha", draft: "Uusi", baseVersion: "v1", revision: 1 } } }) });
  const result = await h.api("/api/drive", { method: "POST", body: JSON.stringify({ action: "publish", id: file.id, text: "Uusi", revision: 1 }) });
  assert.equal(h.calls.length, 2);
  assert.deepEqual(h.calls.map((call) => call.body.action), ["draft", "publish"]);
  assert.equal(h.calls[0].body.revision, 1);
  assert.equal(h.calls[1].body.revision, 2);
  assert.equal(result.receipt.verifiedVersion, "v2");
  assert.equal(h.value.documents[file.id].receipt.verifiedVersion, "v2");
});

test("Gitea save uses bridge revision while local draft revisions stay local", async () => {
  const file = { id: "doc-4", name: "Luonnos", savedVersion: "v1" };
  const h = harness(async (_path, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.action, "save");
    assert.equal(body.revision, 3);
    return { file, text: "A", draft: body.text, baseVersion: "v1", revision: 4, versions: [] };
  });
  await global.window.scratchpadLocal.api(CACHE_PATH, { method: "POST", body: JSON.stringify({ files: [file], documents: { [file.id]: { file, text: "A", draft: "B", baseVersion: "v1", revision: 5, bridgeRevision: 3 } } }) });
  const result = await h.api("/api/drive", { method: "POST", body: JSON.stringify({ action: "save", id: file.id, text: "B", revision: 5 }) });
  assert.equal(result.revision, 4);
  assert.equal(h.value.documents[file.id].bridgeRevision, 4);
});

test("fetch refreshes the source while preserving an offline local draft", async () => {
  const file = { id: "doc-5", name: "Muuttunut", version: "v2", savedVersion: "v2" };
  const h = harness(async () => ({ file, text: "Uusin lähde", draft: null, baseVersion: "v2", revision: 4, versions: [] }));
  await global.window.scratchpadLocal.api(CACHE_PATH, { method: "POST", body: JSON.stringify({ files: [file], documents: { [file.id]: { file, text: "Vanha lähde", draft: "Oma työ", baseVersion: "v1", revision: 6, bridgeRevision: 4 } } }) });
  const result = await h.api("/api/drive", { method: "POST", body: JSON.stringify({ action: "fetch", id: file.id, text: "", revision: 6 }) });
  assert.equal(result.text, "Uusin lähde");
  assert.equal(result.draft, "Oma työ");
  assert.equal(h.value.documents[file.id].draft, "Oma työ");
  assert.equal(h.value.documents[file.id].baseVersion, "v1");
  assert.equal(h.value.documents[file.id].bridgeRevision, 4);
});

test("unverified publication requires readback before another write", async () => {
  const file = { id: "doc-6", name: "Retry", savedVersion: "v1" };
  let firstPublish = true;
  const h = harness(async (_path, options) => {
    const body = JSON.parse(options.body);
    if (body.action === "draft")
      return { file, text: "A", draft: body.text, baseVersion: "v1", revision: body.revision + 1, versions: [] };
    if (body.action === "publish" && firstPublish) {
      firstPublish = false;
      throw Object.assign(Error("publication not verified"), { status: 502 });
    }
    return { file: { ...file, version: "v2" }, text: "B", draft: null, baseVersion: "", revision: body.revision + 1, versions: [], receipt: { version: "v2", base: "v1", revision: 3 } };
  });
  await global.window.scratchpadLocal.api(CACHE_PATH, { method: "POST", body: JSON.stringify({ files: [file], documents: { [file.id]: { file, text: "A", draft: "B", baseVersion: "v1", revision: 2, bridgeRevision: 1 } } }) });
  const request = { id: file.id, text: "B", revision: 2 };
  await assert.rejects(h.api("/api/drive", { method: "POST", body: JSON.stringify({ action: "publish", ...request }) }));
  assert.equal(h.value.documents[file.id].draft, "B");
  assert.equal(h.value.documents[file.id].bridgeRevision, 2);
  await assert.rejects(h.api("/api/drive", { method:"POST", body:JSON.stringify({action:"publish",...request}) }), {status:409});
  assert.equal(h.calls.length, 2);
  await h.api("/api/drive", { method:"POST", body:JSON.stringify({action:"fetch",...request,preserveDraft:true}) });
  assert.equal(h.calls[2].body.action,"fetch");
  assert.equal(Object.hasOwn(h.calls[2].body,"preserveDraft"),false);
  assert.equal(h.value.documents[file.id].pendingPublication,undefined);
});

test("unknown Drive actions are rejected locally", async () => {
  const h = harness();
  await assert.rejects(h.api("/api/drive", { method: "POST", body: '{"action":"delete"}' }), { status: 400 });
  assert.equal(h.calls.length, 0);
});

test.after(() => { delete global.window; });
