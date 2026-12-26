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

test("Drive mount lists local files without refreshing the remote source", async () => {
  const { createDrive } = require("../web/drive.js");
  const originalDocument = global.document;
  class Node {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.listeners = {};
      this.classList = { add() {}, toggle() {} };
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
    global.renderDrive(new Node("root"), async (_path, options) => {
      requests.push(JSON.parse(options.body));
      return { file: { id: "doc-3", name: "Doc" }, draft: "v3" };
    }, "doc-3");
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(requests.map(({action, id}) => [action, id]), [["open", "doc-3"]]);
  } finally {
    global.document = originalDocument;
  }
});
