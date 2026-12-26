/* Build replaces these tokens with a sorted asset list and content version. */
const CACHE_NAME = 'scratchpad-shell-__CACHE_VERSION__';
const PRECACHE_URLS = __PRECACHE_URLS__;
const PRIOR_CACHES_KEY = '__scratchpad_prior_caches__';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS)));
  // Deliberately leave this worker waiting. The running app must finish its
  // local work before an update can replace its current shell.
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const priorCacheNames = names.filter(name => name.startsWith('scratchpad-shell-') && name !== CACHE_NAME);
    const cache = await caches.open(CACHE_NAME);
    const marker = new URL(PRIOR_CACHES_KEY, self.registration.scope).href;
    await cache.put(marker, new Response(JSON.stringify(priorCacheNames), {
      headers: { 'Content-Type': 'application/json' }
    }));
    await self.clients.claim();
  })());
});

// Keep the previous shell available until the application has opened and
// checked its local database. A failed startup must leave the prior cache in
// place so the user can reopen the older shell.
self.addEventListener('message', event => {
  if (event.data?.type === 'SCRATCHPAD_OTHER_TAB') return focusWorkspace(event);
  if (event.data?.type === 'SCRATCHPAD_DATABASE_READY' && event.data.version === CACHE_NAME) {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE_NAME);
      const marker = new URL(PRIOR_CACHES_KEY, self.registration.scope).href;
      const response = await cache.match(marker);
      if (!response) return;
      const priorCacheNames = await response.json();
      if (!Array.isArray(priorCacheNames)) return;
      await Promise.all(priorCacheNames
        .filter(name => typeof name === 'string' && name.startsWith('scratchpad-shell-') && name !== CACHE_NAME)
        .map(name => caches.delete(name)));
      await cache.delete(marker);
    })());
  } else if (event.data?.type === 'SCRATCHPAD_GET_VERSION') {
    event.ports?.[0]?.postMessage({ version: CACHE_NAME });
  }
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Only immutable shell assets are cached. API responses and user data never
  // enter the Cache API, even when they happen to be same-origin GET requests.
  if (request.mode === 'navigate' && /^\/(callback|odoo-callback\.html)$/.test(url.pathname)) return;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const shell = await cache.match(new URL('index.html', self.registration.scope).href);
      if (shell?.redirected) return new Response(shell.body, {
        headers: shell.headers, status: shell.status, statusText: shell.statusText
      });
      if (shell) return shell;
      return fetch(request);
    })());
    return;
  }

  if (PRECACHE_URLS.includes(url.pathname.slice(new URL(self.registration.scope).pathname.length))) {
    event.respondWith(caches.open(CACHE_NAME).then(cache => cache.match(request).then(hit => hit || fetch(request))));
  }
});

// Use the most recently focused other Scratchpad window. Never activate an
// OAuth popup or change the destination tab's current document.
function focusWorkspace(event) {
  if (!event.source) return;
  event.waitUntil((async () => {
    const scope = new URL(self.registration.scope);
    const isWorkspace = client => {
      const url = new URL(client.url);
      return url.origin === scope.origin && (url.pathname === scope.pathname ||
        url.pathname === scope.pathname + 'index.html');
    };
    let found = false;
    try {
      if (isWorkspace(event.source)) {
        const windows = await self.clients.matchAll({type:'window'});
        const other = windows.find(client => client.id !== event.source.id && isWorkspace(client));
        found = !!other;
        if (other && event.data.focus === true) {
          try { await other.focus(); }
          catch {
            other.postMessage({type:'SCRATCHPAD_MARK_TAB'});
            found = 'marked';
          }
        }
      }
    } catch { /* Chrome may deny focus or the tab may already be gone. */ }
    event.ports[0]?.postMessage(found);
  })());
}
