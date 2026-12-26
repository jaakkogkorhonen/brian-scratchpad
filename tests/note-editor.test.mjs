import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

class Element {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.listeners = new Map();
    this.attributes = {};
    this.dataset = {};
    this.hidden = false;
    this.textContent = "";
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parentNode?.removeChild(node);
      node.parentNode = this;
      this.children.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  insertAdjacentElement(position, node) {
    if (position !== "afterend" || !this.parentNode) throw new Error("unsupported insertion");
    this.parentNode.insertBefore(node, this.parentNode.children[this.parentNode.children.indexOf(this) + 1] ?? null);
    return node;
  }
  insertBefore(node, before) {
    node.parentNode?.removeChild(node);
    const index = this.children.indexOf(before);
    node.parentNode = this;
    this.children.splice(index < 0 ? this.children.length : index, 0, node);
  }
  removeChild(node) {
    const index = this.children.indexOf(node);
    if (index >= 0) this.children.splice(index, 1);
    node.parentNode = null;
    return node;
  }
  remove() { this.parentNode?.removeChild(this); }
  addEventListener(type, fn) {
    const entries = this.listeners.get(type) ?? [];
    entries.push(fn);
    this.listeners.set(type, entries);
  }
  removeEventListener(type, fn) {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter((entry) => entry !== fn));
  }
  dispatch(type, extra = {}) {
    const event = { type, target: this, preventDefault() {}, ...extra };
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn(event);
  }
  click() { this.dispatch("click"); }
  focus() { this.focused = true; }
  setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  querySelectorAll(tagName) {
    const found = [];
    for (const child of this.children) {
      if (child.tagName.toLowerCase() === tagName.toLowerCase()) found.push(child);
      found.push(...child.querySelectorAll(tagName));
    }
    return found;
  }
}

function loadEditor() {
  const document = { createElement: (tag) => new Element(tag) };
  const window = {};
  const source = fs.readFileSync(new URL("../web/note-editor.js", import.meta.url), "utf8");
  vm.runInNewContext(source, { window, document });
  return window;
}

function fixture(value = "alpha beta gamma") {
  const parent = new Element("div");
  const textarea = new Element("textarea");
  textarea.value = value;
  textarea.selectionStart = 0;
  textarea.selectionEnd = 0;
  textarea.scrollTop = 0;
  parent.append(textarea);
  return { parent, textarea };
}

function buttons(parent) {
  return parent.querySelectorAll("button");
}

test("public note editor offers all six pivots and sends the selected text and offsets", () => {
  const api = loadEditor();
  const { parent, textarea } = fixture("alpha beta gamma");
  textarea.selectionStart = 6;
  textarea.selectionEnd = 10;
  textarea.scrollTop = 73;
  const calls = [];
  const restore = api.attachNoteEditor(textarea, { onPivot: (...args) => calls.push(args) });

  const controls = buttons(parent);
  assert.equal(controls.length, 6);
  assert.deepEqual(controls.map((button) => button.textContent), [
    "Tehtävä", "Lupaus", "Puheeksi otettava aihe", "Korjaus", "Asiakirja", "Tunnit",
  ]);
  const correction = controls.find((button) => /korjaus/i.test(button.textContent));
  assert.ok(correction, "public notes include a correction pivot");
  correction.click();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "correction");
  assert.deepEqual({ ...calls[0][1] }, { text: "beta", start: 6, end: 10, scrollTop: 73 });
  assert.equal(typeof restore, "function");
});

test("private note editor exposes only task, promise, and topic pivots", async () => {
  const api = loadEditor();
  const { parent, textarea } = fixture("private note");
  const calls = [];
  api.attachNoteEditor(textarea, { privateText: true, onPivot: (...args) => calls.push(args) });

  const controls = buttons(parent);
  assert.equal(controls.length, 3);
  assert.deepEqual(controls.map((button) => button.textContent), ["Tehtävä", "Lupaus", "Puheeksi otettava aihe"]);
  for (const button of controls) {
    button.click();
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.deepEqual(calls.map(([kind]) => kind), ["task", "promise", "topic"]);
  for (const [, detail] of calls) {
    assert.deepEqual({ ...detail }, { text: "private note", start: 0, end: 12, scrollTop: 0 });
  }
});

test("a collapsed selection pivots the whole note; returned function restores focus and selection", () => {
  const api = loadEditor();
  const { parent, textarea } = fixture("whole note");
  textarea.selectionStart = 4;
  textarea.selectionEnd = 4;
  textarea.scrollTop = 18;
  const calls = [];
  const restore = api.attachNoteEditor(textarea, { onPivot: (...args) => calls.push(args) });
  buttons(parent)[0].click();
  assert.deepEqual({ ...calls[0][1] }, { text: "whole note", start: 0, end: 10, scrollTop: 18 });

  textarea.selectionStart = 0;
  textarea.selectionEnd = 0;
  textarea.scrollTop = 0;
  restore();
  assert.equal(textarea.focused, true);
  assert.deepEqual([textarea.selectionStart, textarea.selectionEnd, textarea.scrollTop], [0, 10, 18]);
  restore({ start: 2, end: 5, scrollTop: 9 });
  assert.deepEqual([textarea.selectionStart, textarea.selectionEnd, textarea.scrollTop], [2, 5, 9]);
  assert.equal(buttons(parent).length, 6);
});
