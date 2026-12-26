const VERSION = '3c07ff3de7ee373ce260';
const FILES = {
  "analysis.mjs": "sha256-3uTMbeYs6+zP4ZWHFSgJ7/ukpn/2ezmBMRKD+JmnDQM=",
  "app.js": "sha256-bUVwHsi1gzrUuYsNTbTr/Rr1SGA6TpyWQP8Iw+wWfBQ=",
  "canvas.js": "sha256-jtyRnha13MET7qgc7q5wrkmY9E8+O8McDGYpfPzzuEg=",
  "classic.css": "sha256-5e0oOOZjySHw+xFIxGpBHxd82W0uuUMLsa1qPxLtyrk=",
  "engine.js": "sha256-n72gcBfTr5PcIkpdu/3MGcqN5L4FaVjPGPc39w3vigE=",
  "icons.js": "sha256-5nJX+8UfQCHGUnE61Y4Jz3yuR4qX9jukf4fNo2tR/qc=",
  "index.html": "sha256-bqvLuM6nOulycBdQsFWRW5870Lskk/OrmHpuzd2lkeY=",
  "leaders.js": "sha256-1onTEbN5TnS4KXaOMh+hhDB6S0sesXb7HCCPObP7mC0=",
  "logo.svg": "sha256-aRFnrW8Om4EG+dW0nOMn9p9nqeHGPEnxLqEyTdFIxsw=",
  "panels.js": "sha256-juTkNKQmmzhhuHTW6CTv9+yUkVbuKMqn7aQxfUUpG5w=",
  "photos.js": "sha256-3B9TJOPCojA47xhNrOhitPW/VaQ3CvkmsbDDIlQvtVM=",
  "preview.js": "sha256-UWYvt5dSsQAC+R/BMjsTIQSUp3+ruNZvl/FfOC1M/Fw=",
  "projection.js": "sha256-r86fUlaROP5J2kJ2kLUb+Ym4wu/DDOcDOPGtG9ePNpU=",
  "region.js": "sha256-GL7qfn9kKhE/keQLioWiEKXVM3jmngfmaWf7SdP7vQY=",
  "runtime/LICENSE.txt": "sha256-jtv05Eyx/xIjf5JS07g+jFGoBT8dDjqLSQ07gsD2nJ4=",
  "runtime/numpy-2.2.5-cp313-cp313-pyemscripten_2025_0_wasm32.whl": "sha256-gAyY7cDIZN+knwcAVoDGmbS0K4Tq4fjLGdNbNjTn8Fw=",
  "runtime/opencv_python-4.11.0.86-cp313-cp313-pyemscripten_2025_0_wasm32.whl": "sha256-65/rFRRbYz8r3H6aR1jXPatb4pBNNEMzkchuhzTAM9k=",
  "runtime/pillow-11.3.0-cp313-cp313-pyemscripten_2025_0_wasm32.whl": "sha256-V9iOKsKDwhgwtO6SDLc/u/XEbfYtlnCJ/OX+xGVIvXs=",
  "runtime/pyodide-lock.json": "sha256-FNLC26EBJ3mZ4XE15lPY8VOJrRQ39T6uITvww83/cj0=",
  "runtime/pyodide.asm.js": "sha256-/nXpfvLHoQxB8juWNExVPHwcYoIbsgYIDbsklBwG1fM=",
  "runtime/pyodide.asm.wasm": "sha256-EAkP5B4BmuZp1RLh90cCGo2yqqsPbdb4X6k2jFXWgeM=",
  "runtime/pyodide.mjs": "sha256-j9/tXq+BveFLzeruoR8mcmdbI2Ikj4U3RGtv2l5KR1E=",
  "runtime/python_stdlib.zip": "sha256-kssk+qVGgY8+9AUP1b0rZIe9IELv7SETrxQdA18w77Q=",
  "sample/board.jpg": "sha256-/2zSFr5SbOf9m1C7Y6KkBNbgSMxwrUV4mPne7wJtCFY=",
  "sample/city.png": "sha256-eVcESZ2sqkFrUgjvE8Pl/gONcTBIlTNwfZ060n46AYg=",
  "sample/corner.jpg": "sha256-29az0LuVtbsF9+KKIqao5SnzygWnxgOM7XZkO/yhOd8=",
  "sample/left.jpg": "sha256-jSWaKiM+iv4K+vAESZ+bBQWoLJjxRxX1GctAtN1kDE4=",
  "sample/moon.png": "sha256-Rgl1QMBWnuZc7jlJvxBcCTV+EZ9d6WikF4m1CVLQem4=",
  "sample/right.jpg": "sha256-kpDfoxk0mCd7oT9PKerm+75QBoAdxp49E4E2jy4SpBs=",
  "sample/single.jpg": "sha256-taX04xEpW791lq0QBScn2uVdf6APsfUyhPDtWddM9lQ=",
  "sample/title.jpg": "sha256-H8J3kl01TA158g0wRDBMYIQZXGJudmU1YajaAO2UG4A=",
  "sample/tower.png": "sha256-kLfVMLgBlj0jEsjQB5q8wrIuxGm8zVbZw0kg6oG9XpI=",
  "sample/windows.jpg": "sha256-vAZ5qq+hFHnmroE1t7txBDDJBVFJo85YVHyQX3/wCCU=",
  "solver.json": "sha256-9V4GIMdJjB6ps38HwT/IPCGU3FzmScO3eJxDLtP+7bA=",
  "store.js": "sha256-gBI/Olmngv0gv78/VcdZzSVpWktcimwhlOpuPm4NRYM=",
  "style.css": "sha256-VU9P5Dg8j0eBpVizUfwQfuGsLhvi7wDkNZDJJYqsWPM=",
  "theme.js": "sha256-t38O7R7LTkfca9f+7mfEf3Q00FN6yCCXbd+ykiFwOMc=",
  "worker.js": "sha256-8ohirD2RZw46JOtf6hoFtwnSIwQJlWQiB5vn8LIat9o=",
  "workspace.js": "sha256-sJIRwgp0pYD3BAAG/BNBHna3eHhBkAFyuZzsiwKH0eE="
};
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
