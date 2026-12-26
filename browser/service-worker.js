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

// A color change should not cost another 30 MB of mobile data. Only copy
// assets whose bytes still match the new manifest. Leave the active cache
// and the current page alone if any new file fails its integrity check.
async function install() {
  const previousName = (await caches.keys()).find((n) => n.startsWith(PREFIX) && n !== CACHE);
  const previous = previousName && (await caches.open(previousName));
  const next = await caches.open(CACHE);
  const download = [];
  try {
    for (const [url, integrity] of assets) {
      const prior = previous && (await previous.match(url));
      if (prior?.ok) {
        const bytes = await prior.clone().arrayBuffer();
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        if ('sha256-' + btoa(String.fromCharCode(...digest)) === integrity) {
          await next.put(url, prior);
          continue;
        }
      }
      download.push(new Request(url, { integrity, cache: 'no-cache' }));
    }
    await next.addAll(download);
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
  // Keep active tabs open. The next user-initiated reload gets the new UI.
  await self.skipWaiting();
}
self.addEventListener('install', (event) => event.waitUntil(install()));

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
