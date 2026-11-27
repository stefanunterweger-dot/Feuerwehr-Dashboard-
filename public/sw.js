// Service Worker der FF-Sirnitz-App
// - Seite (HTML): erst Netz, sonst Cache → Updates kommen sofort, offline startet die App trotzdem
// - Dateien unter /assets/ (mit Hash im Namen): aus dem Cache
// - /data/ (Gefahrgut): aus dem Cache, im Hintergrund aktualisiert
// - /api/* und fremde Dienste (Wetter, Karten): nie cachen – Daten-Offline-Puffer macht die App selbst
const CACHE = 'ff-sirnitz-v3';
const SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put('/', copy));
          return res;
        })
        .catch(() => caches.match('/')),
    );
    return;
  }

  // Gefahrgut-Daten: sofort aus dem Cache, im Hintergrund aktualisieren (offline im Einsatz verfügbar)
  if (url.pathname.startsWith('/data/')) {
    event.respondWith(
      caches.open(CACHE).then(async cache => {
        const cached = await cache.match(req);
        const update = fetch(req)
          .then(res => { if (res.ok) cache.put(req, res.clone()); return res; })
          .catch(() => cached);
        return cached ?? update;
      }),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(
      cached =>
        cached ??
        fetch(req).then(res => {
          if (res.ok && (url.pathname.startsWith('/assets/') || SHELL.includes(url.pathname))) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
