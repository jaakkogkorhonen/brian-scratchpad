"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { compareText } = require("../web/drive.js");
test("Drive comparison reports unchanged, removed, and added lines", () => {
  assert.deepEqual(compareText("alku\npoistuu\nloppu", "alku\nlisää\nloppu"), [
    { kind: "same", text: "alku" },
    { kind: "removed", text: "poistuu" },
    { kind: "added", text: "lisää" },
    { kind: "same", text: "loppu" },
  ]);
});
test("Drive comparison handles empty and unequal length versions", () => {
  assert.deepEqual(compareText("", "uusi"), [
    { kind: "removed", text: "" },
    { kind: "added", text: "uusi" },
  ]);
  assert.deepEqual(compareText("yksi\nkaksi", "yksi"), [
    { kind: "same", text: "yksi" },
    { kind: "removed", text: "kaksi" },
  ]);
});

test("Drive types use Finnish labels and folders do not open as files", () => {
  const { fileTypeLabel, isFolder } = require("../web/drive.js");
  assert.equal(
    fileTypeLabel("application/vnd.google-apps.document"),
    "Google Docs -asiakirja",
  );
  assert.equal(fileTypeLabel("application/vnd.google-apps.folder"), "Kansio");
  assert.equal(fileTypeLabel("application/x-custom"), "Drive-tiedosto");
  assert.equal(
    isFolder({ mimeType: "application/vnd.google-apps.folder" }),
    true,
  );
  assert.equal(
    isFolder({ mimeType: "application/vnd.google-apps.document" }),
    false,
  );
});

test("Drive reports an unverified Docs publish without offering a replay", async () => {
  const { createDrive } = require("../web/drive.js");
  const originalDocument = global.document;
  const originalStatus = global.scratchStatus;
  class Node {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.listeners = {};
      this.classList = { add() {}, toggle() {} };
      this.value = "";
      this.hidden = false;
      this.scrollIntoView = () => {};
      this.focus = () => {};
    }
    append(child) { this.children.push(child); }
    replaceChildren(...children) { this.children = children; }
    setAttribute() {}
    addEventListener(name, fn) { this.listeners[name] = fn; }
  }
  const walk = (node) => [node, ...(node.children || []).flatMap(walk)];
  global.document = { createElement: (tag) => new Node(tag) };
  const reports = [];
  global.scratchStatus = { render: (_host, report) => reports.push(report) };
  try {
    const root = new Node("root");
    const calls = [];
    const api = async (_path, options) => {
      const body = JSON.parse(options.body);
      calls.push(body.action);
      if (body.action === "open") return {
        file: { id: body.id, name: "Doc", mimeType: "application/vnd.google-apps.document", version: "2", savedVersion: "2" },
        text: "source", draft: "edited", baseVersion: "2", revision: 3,
      };
      throw new Error("Julkaisua ei voitu varmentaa. Valitse Hae tiedosto Giteaan. Tarkistus ei kirjoita Googleen uudelleen.");
    };
    createDrive(root, api, "doc-1");
    await new Promise((resolve) => setImmediate(resolve));
    let buttons = walk(root).filter((node) => node.tag === "button");
    buttons.find((node) => node.textContent === "Julkaise Google Docsiin").listeners.click();
    buttons = walk(root).filter((node) => node.tag === "button");
    buttons.find((node) => node.textContent === "Julkaise alkuperäiseen Google Docsiin").listeners.click();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(calls, ["open", "publish"]);
    assert.equal(reports.at(-1).state, "unknown");
    assert.match(reports.at(-1).message, /Älä julkaise uudelleen/);
    assert.match(reports.at(-1).action, /Giteaan/);
  } finally {
    global.document = originalDocument;
    global.scratchStatus = originalStatus;
  }
});

test("Drive mount lists local files without refreshing the remote source", async () => {
  const { createDrive } = require("../web/drive.js");
  const originalDocument = global.document;
  class Node {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.listeners = {};
      this.classList = { add() {}, toggle() {} };
      this.value = "";
      this.hidden = false;
      this.scrollIntoView = () => {};
      this.focus = () => {};
    }
    append(child) {
      this.children.push(child);
    }
    replaceChildren(...children) {
      this.children = children;
    }
    setAttribute() {}
    addEventListener(name, fn) {
      this.listeners[name] = fn;
    }
  }
  global.document = { createElement: (tag) => new Node(tag) };
  try {
    const root = new Node("root"),
      calls = [];
    const api = async (_path, options) => {
      const body = JSON.parse(options.body);
      calls.push(body.action);
      return { files: [] };
    };
    const first = global.renderDrive(root, api);
    const second = global.renderDrive(root, api);
    assert.equal(first, second);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(calls, ["list"]);

    const requests = [];
    global.renderDrive(
      new Node("root"),
      async (_path, options) => {
        requests.push(JSON.parse(options.body));
        return { file: { id: "doc-3", name: "Doc" }, draft: "v3" };
      },
      "doc-3",
    );
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(
      requests.map(({ action, id }) => [action, id]),
      [["open", "doc-3"]],
    );
  } finally {
    global.document = originalDocument;
  }
});

test("Drive edits autosave as a local draft without publishing", async () => {
  const { createDrive } = require("../web/drive.js");
  const originalDocument = global.document;
  class Node {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.listeners = {};
      this.classList = { add() {}, toggle() {} };
      this.value = "";
      this.hidden = false;
      this.scrollIntoView = () => {};
      this.focus = () => {};
    }
    append(child) {
      this.children.push(child);
    }
    replaceChildren(...children) {
      this.children = children;
    }
    setAttribute() {}
    addEventListener(name, fn) {
      this.listeners[name] = fn;
    }
  }
  const find = (node, tag) =>
    node.tag === tag
      ? node
      : node.children.map((child) => find(child, tag)).find(Boolean);
  global.document = { createElement: (tag) => new Node(tag) };
  try {
    const root = new Node("root"),
      calls = [];
    const api = async (_path, options) => {
      const body = JSON.parse(options.body);
      calls.push(body);
      if (body.text === "conflict" && calls.length === 3) throw new Error("conflict");
      if (body.action === "open")
        return {
          file: {
            id: body.id,
            name: "Doc",
            mimeType: "application/vnd.google-apps.document",
            savedVersion: "1",
          },
          text: "source",
          draft: null,
          revision: 0,
        };
      return {
        file: {
          id: body.id,
          name: "Doc",
          mimeType: "application/vnd.google-apps.document",
          savedVersion: "1",
        },
        text: body.text,
        draft: body.text,
        revision: body.revision + 1,
      };
    };
    const drive = createDrive(root, api, "doc-1");
    await new Promise((resolve) => setImmediate(resolve));
    const area = find(root, "textarea");
    area.value = "my local edit";
    area.listeners.input();
    await new Promise((resolve) => setTimeout(resolve, 600));
    assert.deepEqual(
      calls.map(({ action }) => action),
      ["open", "draft"],
    );
    assert.equal(calls[1].text, "my local edit");
    assert.equal(calls[1].revision, 0);
    area.value = "conflict";
    area.listeners.input();
    await drive.open({ id: "doc-2" });
    assert.equal(calls.length, 3, "stop on conflict instead of retrying or switching");
    assert.equal(find(root, "textarea").value, "conflict");
  } finally {
    global.document = originalDocument;
  }
});

test("Drive autosave keeps a newer edit and retries it at the returned revision", async () => {
  const { createDrive } = require("../web/drive.js");
  const originalDocument = global.document;
  class Node {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.listeners = {};
      this.classList = { add() {}, toggle() {} };
      this.value = "";
      this.hidden = false;
      this.scrollIntoView = () => {};
      this.focus = () => {};
    }
    append(child) {
      this.children.push(child);
    }
    replaceChildren(...children) {
      this.children = children;
    }
    setAttribute() {}
    addEventListener(name, fn) {
      this.listeners[name] = fn;
    }
  }
  const find = (node, tag) =>
    node.tag === tag
      ? node
      : node.children.map((child) => find(child, tag)).find(Boolean);
  global.document = { createElement: (tag) => new Node(tag) };
  try {
    const root = new Node("root"),
      calls = [];
    let finishFirst;
    const api = (_path, options) => {
      const body = JSON.parse(options.body);
      calls.push(body);
      if (body.action === "open")
        return Promise.resolve({
          file: { id: "doc-2", name: "Doc", savedVersion: "1" },
          text: "source",
          draft: null,
          revision: 4,
        });
      if (calls.filter((c) => c.action === "draft").length === 1)
        return new Promise((resolve) => {
          finishFirst = () =>
            resolve({
              file: { id: "doc-2", name: "Doc", savedVersion: "1" },
              text: body.text,
              draft: body.text,
              revision: 5,
            });
        });
      return Promise.resolve({
        file: { id: "doc-2", name: "Doc", savedVersion: "1" },
        text: body.text,
        draft: body.text,
        revision: body.revision + 1,
      });
    };
    createDrive(root, api, "doc-2");
    await new Promise((resolve) => setImmediate(resolve));
    const area = find(root, "textarea");
    area.value = "first";
    area.listeners.input();
    await new Promise((resolve) => setTimeout(resolve, 550));
    area.value = "newer";
    area.listeners.input();
    finishFirst();
    await new Promise((resolve) => setTimeout(resolve, 600));
    const drafts = calls.filter((c) => c.action === "draft");
    assert.equal(drafts.length, 2);
    assert.deepEqual(
      drafts.map((c) => [c.text, c.revision]),
      [
        ["first", 4],
        ["newer", 5],
      ],
    );
  } finally {
    global.document = originalDocument;
  }
});
