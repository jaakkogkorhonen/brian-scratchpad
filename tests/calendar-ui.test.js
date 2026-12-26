'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

class Element {
  constructor(tag) { this.tagName = tag; this.children = []; this.attributes = {}; this.className = ''; this.textContent = ''; this.isConnected = true; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener() {}
  closest() { return null; }
  querySelector() { return new Element('p'); }
  get text() { return this.textContent + this.children.map(child => child.text || child.textContent || '').join(''); }
}

test('calendar attendee cards show saved topics and promises without repeated empty copy', async () => {
  const source = fs.readFileSync(require.resolve('../web/calendar.js'), 'utf8');
  const document = {
    createElement: tag => new Element(tag),
    documentElement: { append() {}, isConnected: true },
  };
  const window = {};
  const context = vm.createContext({ window, document, Intl, Date, encodeURIComponent, MutationObserver: class { observe() {} disconnect() {} } });
  vm.runInContext(source, context);
  const host = new Element('main');
  window.renderCalendar(host, {
    date: '2026-12-28', plan: { verified: 'yes' },
    api: async () => ({ verifiedAt: '2026-12-28T08:00:00Z', events: [{ title: 'Planning', start: '2026-12-28T09:00:00Z', end: '2026-12-28T09:30:00Z', attendees: [{ name: 'Alex', topics: [
      { kind: 'topic', body: 'Discuss handover' },
      { kind: 'mine', body: 'Send the summary', due: '2026-12-29' },
    ] }] }] }),
  });
  await new Promise(resolve => setImmediate(resolve));
  const rendered = host.text;
  assert.match(rendered, /Discuss handover/);
  assert.match(rendered, /Send the summary/);
  assert.match(rendered, /Sovitut asiat ja lupaukset/);
  assert.match(rendered, /Avoimet aiheet/);
  assert.doesNotMatch(rendered, /Ei kirjattuja avoimia aiheita tai lupauksia/);
});
