#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile, cp } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputArg = process.argv[2];
if (!outputArg || process.argv.length !== 3) {
  console.error('Usage: node scripts/build-web.mjs OUTDIR');
  process.exit(2);
}
const output = resolve(outputArg);
if (output === projectRoot || output.startsWith(projectRoot + sep)) {
  console.error('OUTDIR must be outside the source tree.');
  process.exit(2);
}
await mkdir(output, { recursive: true });
if ((await readdir(output)).length) {
  console.error('OUTDIR must be empty.');
  process.exit(2);
}
await cp(join(projectRoot, 'web'), output, { recursive: true, force: true });
await cp(join(projectRoot, 'chromeos'), output, { recursive: true, force: true });

// PNGs are generated from fixed geometry and colors, so identical sources
// produce byte-identical install icons without requiring image dependencies.
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const name = Buffer.from(type, 'ascii');
  const body = Buffer.concat([name, data]);
  const head = Buffer.alloc(4); head.writeUInt32BE(data.length);
  const tail = Buffer.alloc(4); tail.writeUInt32BE(crc32(body));
  return Buffer.concat([head, body, tail]);
}
function makeIcon(size, maskable = false) {
  const pixels = Buffer.alloc(size * size * 4);
  const scale = size / 512;
  const round = (x, y, x0, y0, x1, y1, radius) => {
    const cx = Math.max(x0 + radius, Math.min(x1 - radius, x));
    const cy = Math.max(y0 + radius, Math.min(y1 - radius, y));
    return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = (x + .5) / scale, py = (y + .5) / scale;
    const inset = maskable ? 0 : 0;
    let color = maskable ? [45, 54, 46, 255] : [244, 243, 239, 255];
    if (!maskable && round(px, py, inset, inset, 512 - inset, 512 - inset, 108)) color = [45, 54, 46, 255];
    // A simple lowercase m mark, drawn as three rounded strokes.
    const stroke = 42, top = 168, bottom = 350;
    const inRect = (x0, y0, x1, y1) => px >= x0 && px <= x1 && py >= y0 && py <= y1;
    const m = inRect(140, top, 140 + stroke, bottom) ||
      inRect(140, top, 248, top + stroke) || inRect(210, top + stroke, 252, 248) ||
      inRect(238, top + 44, 340, top + 86) || inRect(298, top + 86, 340 + stroke, bottom) ||
      inRect(322, top + 86, 424, top + 128) || inRect(382, top + 128, 424 + stroke, bottom);
    if (m) color = [255, 255, 255, 255];
    const i = (y * size + x) * 4;
    pixels[i] = color[0]; pixels[i + 1] = color[1]; pixels[i + 2] = color[2]; pixels[i + 3] = color[3];
  }
  const rows = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) pixels.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), pngChunk('IHDR', header), pngChunk('IDAT', deflateSync(rows, { level: 9 })), pngChunk('IEND', Buffer.alloc(0))]);
}
await writeFile(join(output, 'icon-192.png'), makeIcon(192));
await writeFile(join(output, 'icon-512.png'), makeIcon(512));
await writeFile(join(output, 'icon-maskable-512.png'), makeIcon(512, true));

const htmlPath = join(output, 'index.html');
let html = await readFile(htmlPath, 'utf8');
const google = process.env.SCRATCHPAD_GOOGLE_WEB_CLIENT_ID || '';
const holidays = process.env.SCRATCHPAD_HOLIDAY_CALENDAR || 'en-gb.finnish#holiday@group.v.calendar.google.com';
if (!/^en(?:-[a-z]{2})?\.[a-z0-9._-]+#holiday@group\.v\.calendar\.google\.com$/i.test(holidays))
  throw Error('Expected an English-language Google holiday calendar ID');
const archive = process.env.SCRATCHPAD_GITEA_REPO || '';
const relay = process.env.SCRATCHPAD_GITEA_RELAY === '1';
const bridge = process.env.SCRATCHPAD_CHROMEOS_BRIDGE === '1';
if (google && !/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(google)) throw Error('Invalid public Google client ID');
let host = '';
if (archive) {
  const url = new URL(archive);
  if ((url.protocol !== 'https:' && !(relay && url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname))) || url.username || url.password || url.search || url.hash ||
      !/^\/[\w.-]+\/scratchpad-drive$/.test(url.pathname)) throw Error('Expected https://host/owner/scratchpad-drive');
  host = relay ? '' : url.origin;
}
await writeFile(join(output,'web-config.js'),'window.scratchpadWebConfig=Object.freeze('+JSON.stringify({google,archive,bridge,relay,holidays})+');');
const policy = "default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self' 'wasm-unsafe-eval' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' https://accounts.google.com https://www.googleapis.com https://oauth2.googleapis.com https://docs.googleapis.com https://drive.googleapis.com https://calendar.googleapis.com " + host + "; frame-src https://accounts.google.com; form-action 'self'";
if (!html.includes('http-equiv="Content-Security-Policy"')) {
  html = html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${policy}">`);
}
if (!html.includes('href="manifest.webmanifest"')) {
  html = html.replace('<meta name="viewport"', '  <link rel="manifest" href="manifest.webmanifest">\n  <meta name="viewport"');
}
if (!html.includes('href="local.css"')) {
  html = html.replace('<meta name="viewport"', '  <link rel="stylesheet" href="local.css">\n  <meta name="viewport"');
}
if (!html.includes('src="client.js"')) {
  const appScript = /(<script\s+src="app\.js"\s+defer><\/script>)/;
  if (!appScript.test(html)) throw new Error('Could not find app.js script tag in web/index.html');
  html = html.replace(appScript, '<script src="transfer.js" defer></script>\n  <script src="update.js" defer></script>\n  <script src="client.js" defer></script>\n  $1');
} else {
  const clientScript = /(<script\s+src="client\.js"\s+defer><\/script>)/;
  if (!html.includes('src="transfer.js"')) html = html.replace(clientScript, '<script src="transfer.js" defer></script>\n  $1');
  if (!html.includes('src="update.js"')) html = html.replace(clientScript, '<script src="update.js" defer></script>\n  $1');
}
html = html.replace('<script src="client.js" defer>', '<script src="documents.js" defer></script>\n  <script src="hours.js" defer></script>\n  <script src="web-config.js" defer></script>\n  <script src="google-web.js" defer></script>\n  <script src="odoo-web.js" defer></script>\n  <script src="gitea-web.js" defer></script>\n  <script src="services.js" defer></script>\n  <script src="connections.js" defer></script>\n  <script src="client.js" defer>');
html = html.replace('<script src="client.js" defer></script>', '$&\n  <script src="tabs.js" defer></script>');
if (!html.includes('name="scratchpad-version"')) {
  html = html.replace('<meta name="viewport"', '<meta name="scratchpad-version" content="__BUILD_VERSION__">\n  <meta name="viewport"');
}
const release = process.env.SCRATCHPAD_RELEASE_VERSION;
if (release) {
  if (!/^v\d+\.\d+\.\d+-rc\.\d+$/.test(release)) throw Error('Invalid release version');
  html = html.replace('</title>', ' · ' + release + '</title>');
}
await writeFile(htmlPath, html);

async function filesUnder(directory) {
  const found = [];
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    const full = join(directory, entry.name);
    if (entry.isDirectory()) found.push(...await filesUnder(full));
    else if (entry.isFile()) found.push(full);
  }
  return found;
}
const swTemplatePath = join(output, 'sw.js');
const template = await readFile(swTemplatePath, 'utf8');
const assets = (await filesUnder(output)).filter(file => file !== swTemplatePath)
  .map(file => ({ file, url: relative(output, file).split(sep).join('/') }))
  .sort((a, b) => a.url.localeCompare(b.url, 'en'));
const hash = createHash('sha256');
for (const asset of assets) {
  hash.update(asset.url).update('\0').update(await readFile(asset.file)).update('\0');
}
hash.update('sw-template\0').update(template);
const version = hash.digest('hex').slice(0, 20);
const urls = assets.map(asset => asset.url);
const sw = template.replace('__CACHE_VERSION__', version).replace('__PRECACHE_URLS__', JSON.stringify(urls));
await writeFile(swTemplatePath, sw);
const builtHTML = (await readFile(htmlPath, 'utf8')).replace('__BUILD_VERSION__', version);
await writeFile(htmlPath, builtHTML);

console.log(`Built offline shell (${version}) to ${output}`);
