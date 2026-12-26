import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../web/index.html', import.meta.url), 'utf8');

function attributesOfButtons(markup) {
  return [...markup.matchAll(/<button\b([^>]*)>/gi)].map(([, attributes]) => attributes);
}

function attributeValues(buttons, attribute) {
  const escaped = attribute.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`\\b${escaped}\\s*=\\s*["']([^"']+)["']`, 'i');
  return buttons.flatMap((attributes) => {
    const match = attributes.match(pattern);
    return match ? [match[1]] : [];
  });
}

test('grouped navigation has exactly one button for each view and day action', () => {
  const nav = html.match(/<nav\b[^>]*class=["'][^"']*\bmain-nav\b[^"']*["'][^>]*>([\s\S]*?)<\/nav>/i);
  assert.ok(nav, 'main navigation exists');
  const buttons = attributesOfButtons(nav[1]);
  const expectedViews = ['home', 'workspace', 'catchup', 'meeting', 'correction', 'hours', 'drive', 'connections'];
  const expectedActions = ['start-day', 'end-day'];

  assert.deepEqual(attributeValues(buttons, 'data-view').sort(), [...expectedViews].sort());
  assert.deepEqual(attributeValues(buttons, 'data-action').sort(), [...expectedActions].sort());
});

test('navigation controls and new note button have unique IDs', () => {
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/gi)].map(([, id]) => id);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual(duplicates, [], 'each HTML id is unique');
  assert.equal(ids.filter((id) => id === 'new-note-button').length, 1);
});

test('day controls stay together and clearing a meeting draft is secondary and reversible', () => {
  const day = html.match(/<div[^>]*aria-labelledby="nav-day"[^>]*>([\s\S]*?)<\/div>/);
  assert.ok(day);
  assert.deepEqual(attributeValues(attributesOfButtons(day[1]), 'data-action'), ['start-day','end-day']);
  assert.match(html, /<details[^>]+id="meeting-more"[^>]*>[^]*?id="meeting-cancel"[^]*?<\/details>/);
  assert.match(html, /id="meeting-undo">Peru tyhjennys/);
  assert.match(html, /aria-controls="main-nav" aria-expanded="false"/);
});

test('the closed workspace menu still reports a waiting update and check failure', async () => {
  const {runInNewContext} = await import('node:vm');
  const js = await readFile(new URL('../chromeos/update.js', import.meta.url), 'utf8');
  const window = {};
  const document = {
    querySelector: () => ({content:'test'}),
    createElement: () => ({setAttribute(){}, addEventListener(type, cb){this[type]=cb;}}),
  };
  class MessageChannel {
    port1 = {close(){}};
    port2 = {reply: () => this.port1.onmessage({data:{version:'scratchpad-shell-test'}})};
  }
  runInNewContext(js, {window,document,MessageChannel,setTimeout,clearTimeout});
  const tools = {dataset:{}, append(...children){this.children=children;}};
  const alert = {};
  const registration = {
    waiting: {}, addEventListener(){},
    active: {postMessage(_,ports){ports?.[0].reply();}},
    async update(){throw Error('offline');},
  };
  await window.setupScratchpadUpdate(registration,tools,alert);
  assert.equal(alert.hidden,false);
  assert.match(alert.textContent,/Päivitys odottaa/);
  await tools.children.find(el=>el.textContent==='Tarkista päivitykset').click();
  assert.equal(alert.hidden,false);
  assert.match(alert.textContent,/tarkistus epäonnistui/);
});
