// FF Sirnitz Service Worker - Network-first für HTML, Cache-first für Assets
const CACHE_VERSION = 'ff-sirnitz-v4';

self.addEventListener('install', (event) => { self.skipWaiting(); });

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // Live-APIs nicht cachen
  if (
    url.host.includes('api.open-meteo.com') ||
    url.host.includes('firestore.googleapis.com') ||
    url.host.includes('firebaseio.com') ||
    url.host.includes('googleapis.com') ||
    url.host.includes('gstatic.com') ||
    url.host.includes('nominatim.openstreetmap.org') ||
    url.host.includes('tile.openstreetmap.org') ||
    url.host.includes('windy.com')
  ) return;

  // HTML: network first (damit Updates sofort kommen)
  if (event.request.mode === 'navigate' || event.request.destination === 'document' || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetch(event.request).then(res => {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then(c => { try { c.put(event.request, copy); } catch(e){} });
        return res;
      }).catch(() => caches.match(event.request))
    );
    return;
  }

  // Assets: cache first
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then(c => { try { c.put(event.request, copy); } catch(e){} });
        }
        return res;
      }).catch(() => cached);
    })
  );
});
