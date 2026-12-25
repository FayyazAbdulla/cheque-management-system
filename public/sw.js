// Lets the diary open without a signal. Only the app's own files are kept here, never cheques.
const CACHE = 'diary-v1';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add('/')).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/__/')) return;
  if (e.request.mode === 'navigate') {
    // Newest version when there is a signal, the kept one when there is not.
    e.respondWith(fetch(e.request).then((r) => {
      if (r.ok && url.pathname === '/') { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put('/', copy))); }
      return r;
    }).catch(() => caches.match('/')));
  } else if (url.pathname.startsWith('/_next/static/')) {
    // These names change whenever the content does, so a kept copy is always right.
    e.respondWith(caches.match(e.request).then((hit) => hit ?? fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
      return r;
    })));
  }
});
