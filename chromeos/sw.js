/* Build replaces these tokens with a sorted asset list and content version. */
const CACHE_NAME = 'scratchpad-shell-__CACHE_VERSION__';
const PRECACHE_URLS = __PRECACHE_URLS__;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS)));
  // Deliberately leave this worker waiting. The running app must finish its
  // local work before an update can replace its current shell.
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter(name => name.startsWith('scratchpad-shell-') && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Only immutable shell assets are cached. API responses and user data never
  // enter the Cache API, even when they happen to be same-origin GET requests.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const shell = await cache.match(new URL('index.html', self.registration.scope).href);
      if (shell) return shell;
      return fetch(request);
    })());
    return;
  }

  if (PRECACHE_URLS.includes(url.pathname.slice(new URL(self.registration.scope).pathname.length))) {
    event.respondWith(caches.open(CACHE_NAME).then(cache => cache.match(request).then(hit => hit || fetch(request))));
  }
});
