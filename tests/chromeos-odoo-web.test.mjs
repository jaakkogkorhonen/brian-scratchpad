import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../chromeos/odoo-web.js', import.meta.url), 'utf8');
function load() {
  const listeners = new Map();
  const window = { addEventListener: (name, fn) => listeners.set(name, fn) };
  vm.runInNewContext(source, { window, location: { href: 'http://127.0.0.1:18842/' }, URL, URLSearchParams, fetch, crypto: globalThis.crypto, btoa, TextEncoder, Date, setInterval, clearInterval });
  return { create: window.createOdooWeb, listeners };
}
test('requires isolated storage callbacks', () => {
  const { create } = load();
  assert.throws(() => create({}), /read and put are required/);
});
test('returns connect, disconnect and catalog methods', () => {
  const { create } = load();
  const adapter = create({ read: async () => null, put: async () => {} });
  assert.deepEqual(Object.keys(adapter).sort(), ['catalog', 'connect', 'disconnect']);
});
test('disconnect is safe before authentication', async () => {
  const { create } = load();
  const adapter = create({ read: async () => null, put: async () => {} });
  assert.equal(adapter.disconnect(), undefined);
});
