// VERSION and FILES are injected by build.py. Install the complete bundle
// atomically so a partially downloaded update never replaces the working app.
// Project sites share an origin. Keep their offline bundles independent and
// retain the existing prefix for root-level deployments on Azure.
const scope = new URL(self.registration.scope).pathname;
const PREFIX = scope === '/' ? 'puzzle-locator-static-' : 'puzzle-locator:' + scope + ':';
const CACHE = PREFIX + VERSION;
const assets = new Map(
  Object.entries(FILES).map(([path, integrity]) => [
    new URL(path, self.registration.scope).href,
    integrity,
  ]),
);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(
          [...assets].map(([url, integrity]) => new Request(url, { integrity, cache: 'no-cache' })),
        ),
      ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

// Only build-time, same-origin GETs are cached. User uploads are never requests.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  if (url.href === self.registration.scope) url.pathname += 'index.html';
  if (!assets.has(url.href)) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => (await cache.match(url.href)) ?? fetch(event.request)),
  );
});
