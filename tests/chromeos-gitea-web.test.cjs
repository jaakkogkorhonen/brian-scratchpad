const test = require("node:test");
const assert = require("node:assert/strict");
const { createGiteaWeb } = require("../chromeos/gitea-web.js");
const SHA = "a".repeat(40);
function harness(google = {}) {
  let files = new Map(), commits = 0;
  const calls = [];
  const response = (value, status = 200) => ({ status, ok: status < 400, json: async () => value });
  const read = async (url, options) => {
    calls.push({ method: options.method, url, headers: options.headers });
    const pathname = decodeURIComponent(new URL(url).pathname);
    if (pathname === "/api/v1/user") return response({ login: "acme" });
    const path = pathname.replace("/api/v1/repos/acme/scratchpad-drive", "");
    if (path === "") return response({ id: 42, private: true, owner: { login: "acme" }, default_branch: "main" });
    if (path === "/contents") return response([...files.keys()].map((key) => ({ name: key.split("/")[0], type: "dir" })).filter((entry, i, all) => all.findIndex((x) => x.name === entry.name) === i));
    if (path === "/commits") {
      const requested = new URL(url).searchParams.get("path") || "";
      const id = requested.split("/")[0];
      const current = files.get(`${id}/metadata.json`);
      return response(current ? [{ sha: current.commit, commit: { author: { date: "2026-12-25T00:00:00Z" } } }] : []);
    }
    if (path.startsWith("/commits/")) {
      const requested = new URL(url).searchParams.get("path") || "";
      const id = requested.split("/")[0];
      return response({ files: [...files.keys()].filter((filename) => filename.startsWith(`${id}/`)).map((filename) => ({ filename })) });
    }
    const match = path.match(/^\/contents\/(\w+)\/(metadata\.json|document\.txt|draft\.md)$/);
    if (match) {
      const val = files.get(`${match[1]}/${match[2]}`);
      if (!val) return response({ message: "not found" }, 404);
      return response({ content: Buffer.from(val.text).toString("base64"), sha: val.sha, last_commit_sha: val.commit, encoding: "base64" });
    }
    throw Error(`Unexpected GET ${path}`);
  };
  const put = async (url, options) => {
    const path = decodeURIComponent(new URL(url).pathname.replace("/api/v1/repos/acme/scratchpad-drive", ""));
    const body = JSON.parse(options.body); calls.push({ method: options.method, url, body });
    if (path !== "/contents" || options.method !== "POST") throw Error(`Unexpected ${options.method} ${path}`);
    commits++;
    const commit = String(commits).padStart(40, "d");
    for (const item of body.files) {
      const prior = files.get(item.path);
      if (prior && (item.operation !== "update" || item.sha !== prior.sha)) return response({ message: "file changed" }, 422);
      if (!prior && item.operation !== "create") return response({ message: "invalid create" }, 422);
      files.set(item.path, { text: Buffer.from(item.content, "base64").toString(), sha: String(commits).padStart(40, "e"), commit });
    }
    return response({ files: body.files.map((item) => ({ path: item.path })), commit: { sha: commit } }, 201);
  };
  const adapter = createGiteaWeb({ read, put, config: { baseUrl: "https://gitea.example", owner: "acme", repo: "scratchpad-drive", token: "secret" }, google });
  return { adapter, calls, state: () => ({ files, commits }) };
}

test("connect verifies authenticated user and private repository without exposing token", async () => {
  const h = harness();
  const result = await h.adapter.connect();
  assert.equal(result.connected, true);
  assert.equal(result.repo, "scratchpad-drive");
  assert.deepEqual(h.calls.slice(0, 2).map((call) => new URL(call.url).pathname.endsWith("/user")), [true, false]);
  assert.equal(h.calls[0].headers.Authorization, "token secret");
  assert.equal(JSON.stringify(result).includes("secret"), false);
});

test("archive keeps flat Mac metadata and writes a draft in one contents commit", async () => {
  const h = harness({ async download({ id }) { return { file: { id, name: "Notes", mimeType: "text/plain", version: "g-v1" }, text: "source", account: "acct" }; } });
  await h.adapter.connect();
  const source = await h.adapter.drive({ action: "fetch", id: "doc_1" });
  const result = await h.adapter.drive({ action: "save", id: "doc_1", text: "first\nsecond", revision: source.revision });
  assert.equal(result.text, "source");
  assert.equal(result.draft, "first\nsecond");
  assert.equal(result.file.savedVersion, "g-v1");
  assert.equal(result.sha, h.state().files.get("doc_1/metadata.json").commit);
  assert.equal(result.versions[0].sha, result.sha);
  assert.equal(result.versions[0].kind, "draft");
  assert.equal(h.state().commits, 2);
  assert.deepEqual([...h.state().files.keys()].sort(), ["doc_1/document.txt", "doc_1/draft.md", "doc_1/metadata.json"]);
  const writes = h.calls.filter((call) => call.method === "POST");
  assert.equal(writes.length, 2);
  assert.equal(new URL(writes[1].url).pathname.endsWith("/contents"), true);
  assert.deepEqual(writes[1].body.files.map((file) => file.path).sort(), ["doc_1/draft.md", "doc_1/metadata.json"]);
  assert.deepEqual(writes[1].body.files.map((file) => [file.path, file.operation]).sort(), [["doc_1/draft.md", "create"], ["doc_1/metadata.json", "update"]]);
  const rawMeta = JSON.parse(Buffer.from(h.state().files.get("doc_1/metadata.json").text, "utf8"));
  assert.equal(rawMeta.name, "Notes");
  assert.equal(rawMeta.mimeType, "text/plain");
  assert.equal(rawMeta.version, "g-v1");
  assert.equal(rawMeta.file, undefined);
});

test("fetch is explicit, reads Google and archives are listable only after a save", async () => {
  let downloads = 0;
  const h = harness({ async download({ id }) { downloads++; return { file: { id, name: "Source", mimeType: "text/plain", version: "g-v2" }, text: "Google text", revision: 3, account: "acct" }; } });
  await h.adapter.connect();
  const fetched = await h.adapter.drive({ action: "fetch", id: "doc_2" });
  assert.equal(fetched.text, "Google text");
  assert.equal(downloads, 1);
  assert.equal(h.calls.filter((call) => call.method === "POST").length, 1);
  assert.equal(fetched.file.savedVersion, "g-v2");
  assert.equal(fetched.versions[0].kind, "source");
  const listed = await h.adapter.drive({ action: "list" });
  assert.equal(listed.files.length, 1);
  assert.equal(listed.files[0].name, "Source");
});

test("identity mismatch, public repositories and insecure origins are rejected", async () => {
  const identity = createGiteaWeb({ read: async (url) => new URL(url).pathname.endsWith("/user") ? { login: "someone-else" } : { private: true, owner: { login: "acme" } }, put: async () => ({}), config: { baseUrl: "https://gitea.example", owner: "acme", token: "x" } });
  await assert.rejects(identity.connect(), { status: 403 });
  const publicRepo = createGiteaWeb({ read: async (url) => new URL(url).pathname.endsWith("/user") ? { login: "acme" } : { private: false, owner: { login: "acme" } }, put: async () => ({}), config: { baseUrl: "https://gitea.example", owner: "acme", token: "x" } });
  await assert.rejects(publicRepo.connect(), { status: 403 });
  const insecure = createGiteaWeb({ read: async () => ({}), put: async () => ({}), config: { baseUrl: "http://gitea.example", owner: "acme", token: "x" } });
  await assert.rejects(insecure.connect(), { status: 400 });
});
test.after(() => { delete global.window; });

test("publication uses the archived source base and preserves the verified Google receipt", async () => {
  const publishedCalls = [];
  let downloads = 0;
  const google = {
    async download({ id }) {
      downloads++;
      return { file: { id, name: "Google Doc", mimeType: "application/vnd.google-apps.document", version: downloads === 1 ? "g-v1" : "g-v2" }, text: downloads === 1 ? "Source one" : "Source two", docsRevision: downloads === 1 ? "d-r1" : "d-r2", account: "acct" };
    },
    async publish(input) {
      publishedCalls.push(input);
      if (input.version !== "g-v1") throw Object.assign(Error("stale base"), { status: 409 });
      return { file: { id: input.id, name: "Google Doc", mimeType: "application/vnd.google-apps.document", version: "g-v2" }, text: input.text, docsRevision: "d-r2", account: "acct", receipt: { account: "acct", base: "d-r1", revision: "d-r2", verifiedAt: "now" } };
    },
  };
  const h = harness(google);
  await h.adapter.connect();
  const source = await h.adapter.drive({ action: "fetch", id: "doc_pub" });
  assert.equal(source.file.savedVersion, "g-v1");
  const staged = await h.adapter.drive({ action: "draft", id: "doc_pub", text: "Edited", revision: source.revision });
  const published = await h.adapter.drive({ action: "publish", id: "doc_pub", text: "Edited", revision: staged.revision, baseVersion: staged.baseVersion });
  assert.equal(publishedCalls[0].version, "g-v1");
  assert.equal(publishedCalls[0].docsRevision, "d-r1");
  assert.equal(published.file.savedVersion, "g-v2");
  assert.equal(published.baseVersion, "");
  assert.equal(published.receipt.base, "d-r1");
  const reopened = await h.adapter.drive({ action: "open", id: "doc_pub" });
  assert.deepEqual(reopened.receipt, published.receipt);
  assert.equal(reopened.versions[0].kind, "published");
  const stagedAgain = await h.adapter.drive({ action: "draft", id: "doc_pub", text: "Next", revision: reopened.revision });
  assert.equal(stagedAgain.baseVersion, "g-v2");
});

test("source refresh can archive a changed Google version", async () => {
  let version = "g-v1";
  const google = { async download({ id }) { return { file: { id, name: "Changed", mimeType: "text/plain", version }, text: version, docsRevision: "", account: "acct" }; } };
  const h = harness(google);
  await h.adapter.connect();
  const first = await h.adapter.drive({ action: "fetch", id: "doc_change" });
  version = "g-v2";
  const changed = await h.adapter.drive({ action: "fetch", id: "doc_change" });
  assert.equal(first.file.savedVersion, "g-v1");
  assert.equal(changed.file.savedVersion, "g-v2");
  assert.equal(changed.text, "g-v2");
  assert.equal(changed.versions.length, 2);
});
