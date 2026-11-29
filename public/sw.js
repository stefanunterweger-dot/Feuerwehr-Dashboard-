// Service Worker der FF-Sirnitz-App
//
// Beim Installieren wird die ganze App vorab gespeichert (alle Programmteile, Schriften, Icons und die
// Gefahrgut-Daten) – damit funktioniert sie nach dem ersten Öffnen auch ohne Netz, inklusive Gefahrgut.
// Die Liste PRECACHE und die Version BUILD setzt der Build automatisch ein (vite.config.ts).
//
// - Seite (HTML): erst Netz (max. 3 s), sonst gespeicherte Version
// - /assets/ (Dateinamen mit Hash), Icons: aus dem Speicher
// - /data/ (Gefahrgut): sofort aus dem Speicher, im Hintergrund aktualisiert
// - /api/ und fremde Dienste (Wetter, Karten): nie speichern – den Offline-Puffer dafür macht die App selbst
// - /pdfjs/ (Schriften und Hilfsdateien des PDF-Viewers): beim ersten Gebrauch dauerhaft speichern
// - Offline gespeicherte Rettungskarten liegen in eigenen Speichern (ffs-rk-…), die ein Update nie löscht
const BUILD = '__BUILD__';
const PRECACHE = /*__PRECACHE__*/ [];
const CACHE = `ff-sirnitz-${BUILD}`;
const PDFJS_CACHE = 'ffs-pdfjs-v1';
// Diese Speicher gehören der App selbst (Rettungskarten, PDF-Viewer) und bleiben bei Updates erhalten
const KEEP = key => key === CACHE || key.startsWith('ffs-rk-') || key === PDFJS_CACHE;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(['/', ...PRECACHE])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !KEEP(k)).map(k => caches.delete(k)))) // alte Versionen aufräumen
      .then(() => self.clients.claim()),
  );
});

const isHtml = res => (res.headers.get('content-type') || '').includes('text/html');

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
  });
}

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  // Download-/Anleitungsseiten für die Apps (/app/…) sind eigene Seiten – nicht als App-Seite speichern
  if (url.pathname.startsWith('/app/')) return;

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const network = fetch(req).then(res => {
        // nur eine echte App-Seite speichern – keine Fehlerseiten
        if (res.ok && !res.redirected && isHtml(res)) cache.put('/', res.clone());
        return res;
      });
      try {
        return await withTimeout(network, 3000);
      } catch {
        return (await cache.match('/')) || network;
      }
    })());
    return;
  }

  if (url.pathname.startsWith('/pdfjs/')) {
    event.respondWith((async () => {
      const cache = await caches.open(PDFJS_CACHE);
      const cached = await cache.match(req);
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok && !isHtml(res)) cache.put(req, res.clone());
      return res;
    })());
    return;
  }

  if (url.pathname.startsWith('/data/')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(req, { ignoreSearch: true });
      const update = fetch(req)
        .then(res => { if (res.ok && !isHtml(res)) cache.put(req, res.clone()); return res; })
        .catch(() => cached);
      return cached || update;
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req);
    if (cached) return cached;
    const res = await fetch(req);
    // Programmteile nur speichern, wenn es wirklich welche sind (nie eine HTML-Ersatzseite)
    if (res.ok && !isHtml(res) && (url.pathname.startsWith('/assets/') || /\.(png|ico|webmanifest)$/.test(url.pathname))) {
      cache.put(req, res.clone());
    }
    return res;
  })());
});

// ---------- Benachrichtigungen (Termin-Erinnerungen, Termin-Infos)
self.addEventListener('push', event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'FF Sirnitz', body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(self.registration.showNotification(data.title || 'FF Sirnitz', {
    body: data.body || '',
    icon: '/icon-192.png', // Wappen + Feuerwehr-Logo
    badge: '/badge-96.png', // einfarbige Flamme für die Statusleiste (Android)
    tag: data.tag || undefined,
    data: { url: data.url || '/' },
    lang: 'de-AT',
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of all) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target).catch(() => {});
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
