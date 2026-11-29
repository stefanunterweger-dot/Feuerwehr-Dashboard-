// Rettungskarten am Gerät: zuletzt angesehene, mit Stern gemerkte und paketweise geladene Karten.
// Gespeichert wird im Cache-Speicher des Browsers (eigener Speicher "ffs-rk-v1", den App-Updates nicht löschen).
// Nur aktiv, wenn ein Admin die Offline-Speicherung erlaubt hat.

const CACHE = 'ffs-rk-v1';
const META_KEY = 'ffs-rk-offline';
const RECENT_LIMIT = 30;

export interface Entry {
  title: string;
  size: number;
  savedAt: number;
  viewedAt: number;
  pinned?: boolean;
  packs?: string[];
}
type Meta = Record<string, Entry>;

export const pdfPath = (url: string) => `/api/rk/pdf?u=${encodeURIComponent(url)}`;

function readMeta(): Meta {
  try {
    return JSON.parse(localStorage.getItem(META_KEY) ?? '{}') as Meta;
  } catch {
    return {};
  }
}
function writeMeta(m: Meta) {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(m));
  } catch {
    /* Speicher voll oder gesperrt – dann eben ohne Merkliste */
  }
  window.dispatchEvent(new Event('ffs-rk-offline'));
}

export const offlineEntries = () => readMeta();

const hasCaches = () => typeof caches !== 'undefined';

export class PdfError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function fetchPdf(url: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  let res: Response;
  try {
    res = await fetch(pdfPath(url), { credentials: 'same-origin', signal });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new PdfError(0, 'Keine Verbindung – diese Rettungskarte ist nicht offline gespeichert.');
  }
  if (!res.ok) {
    const msg = await res.json().then((d: { error?: string }) => d.error).catch(() => undefined);
    throw new PdfError(res.status, msg ?? `Fehler ${res.status}`);
  }
  if (!(res.headers.get('content-type') ?? '').includes('pdf')) {
    throw new PdfError(0, 'Unerwartete Antwort – evtl. WLAN-Anmeldung nötig.');
  }
  return res.arrayBuffer();
}

async function store(url: string, buf: ArrayBuffer, update: (e: Entry | undefined) => Entry) {
  if (!hasCaches()) return;
  const cache = await caches.open(CACHE);
  await cache.put(pdfPath(url), new Response(buf, { headers: { 'content-type': 'application/pdf' } }));
  const meta = readMeta();
  meta[url] = update(meta[url]);
  writeMeta(meta);
}

/** Zuletzt angesehene (nicht gemerkte, in keinem Paket) über dem Limit wieder entfernen */
async function trimRecent() {
  const meta = readMeta();
  const recent = Object.entries(meta).filter(([, e]) => !e.pinned && !e.packs?.length).sort((a, b) => b[1].viewedAt - a[1].viewedAt);
  const drop = recent.slice(RECENT_LIMIT);
  if (!drop.length || !hasCaches()) return;
  const cache = await caches.open(CACHE);
  for (const [url] of drop) {
    await cache.delete(pdfPath(url));
    delete meta[url];
  }
  writeMeta(meta);
}

/** Rettungskarte laden: zuerst vom Gerät (sofort), sonst über den Server; bei erlaubter Offline-Speicherung merken */
export async function getPdf(url: string, title: string, offlineAllowed: boolean): Promise<{ data: ArrayBuffer; fromDevice: boolean }> {
  if (hasCaches()) {
    const hit = await caches.open(CACHE).then(c => c.match(pdfPath(url))).catch(() => undefined);
    if (hit) {
      const meta = readMeta();
      if (meta[url]) {
        meta[url].viewedAt = Date.now();
        writeMeta(meta);
      }
      return { data: await hit.arrayBuffer(), fromDevice: true };
    }
  }
  const data = await fetchPdf(url);
  if (offlineAllowed) {
    const now = Date.now();
    await store(url, data.slice(0), e => ({ ...(e ?? { pinned: false }), title, size: data.byteLength, savedAt: now, viewedAt: now }))
      .then(trimRecent).catch(() => {});
  }
  return { data, fromDevice: false };
}

export async function setPinned(url: string, title: string, pinned: boolean) {
  const meta = readMeta();
  if (pinned) {
    if (!meta[url] || !(await isStored(url))) {
      const data = await fetchPdf(url);
      const now = Date.now();
      await store(url, data, e => ({ ...(e ?? {}), title, size: data.byteLength, savedAt: now, viewedAt: e?.viewedAt ?? now, pinned: true }));
      void requestPersist();
      return;
    }
    meta[url] = { ...meta[url], pinned: true };
    writeMeta(meta);
    void requestPersist();
  } else if (meta[url]) {
    meta[url] = { ...meta[url], pinned: false };
    writeMeta(meta);
    await trimRecent();
  }
}

export async function isStored(url: string): Promise<boolean> {
  if (!hasCaches()) return false;
  return !!(await caches.open(CACHE).then(c => c.match(pdfPath(url))).catch(() => undefined));
}

/** Gerät bitten, die Daten nicht von selbst zu löschen (Android/Chrome und neuere iPhones) */
export async function requestPersist(): Promise<boolean> {
  try {
    if (await navigator.storage?.persisted?.()) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export interface PackProgress {
  done: number;
  total: number;
  failed: number;
  bytes: number;
}

/** Paket laden: alle Karten der Liste speichern (3 gleichzeitig), bereits gespeicherte werden übersprungen */
export async function downloadPack(
  name: string, items: { url: string; title: string }[], onProgress: (p: PackProgress) => void, signal: AbortSignal,
): Promise<PackProgress> {
  void requestPersist();
  const p: PackProgress = { done: 0, total: items.length, failed: 0, bytes: 0 };
  let next = 0;
  const worker = async () => {
    while (next < items.length && !signal.aborted) {
      const item = items[next++];
      try {
        const meta = readMeta();
        if (meta[item.url] && (await isStored(item.url))) {
          if (!meta[item.url].packs?.includes(name)) {
            meta[item.url] = { ...meta[item.url], packs: [...(meta[item.url].packs ?? []), name] };
            writeMeta(meta);
          }
          p.bytes += meta[item.url].size;
        } else {
          const data = await fetchPdf(item.url, signal);
          const now = Date.now();
          await store(item.url, data, e => ({
            ...(e ?? {}), title: item.title, size: data.byteLength, savedAt: now, viewedAt: e?.viewedAt ?? 0,
            packs: [...new Set([...(e?.packs ?? []), name])],
          }));
          p.bytes += data.byteLength;
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') break;
        p.failed++;
        // Tageslimit erreicht: nicht weiter anfragen (morgen erneut laden)
        if (err instanceof PdfError && err.status === 429) next = items.length;
      }
      p.done++;
      onProgress({ ...p });
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return p;
}

/** Paket entfernen: Karten, die nur in diesem Paket sind und nicht gemerkt wurden, werden gelöscht */
export async function removePack(name: string) {
  const meta = readMeta();
  const cache = hasCaches() ? await caches.open(CACHE) : null;
  for (const [url, e] of Object.entries(meta)) {
    if (!e.packs?.includes(name)) continue;
    const packs = e.packs.filter(x => x !== name);
    if (!packs.length && !e.pinned) {
      await cache?.delete(pdfPath(url));
      delete meta[url];
    } else meta[url] = { ...e, packs };
  }
  writeMeta(meta);
}

/** Alles löschen (z. B. wenn ein Admin die Offline-Speicherung abschaltet) */
export async function clearAll() {
  if (hasCaches()) await caches.delete(CACHE);
  writeMeta({});
}

export function packStats(name?: string) {
  const list = Object.values(readMeta()).filter(e => (name ? e.packs?.includes(name) : true));
  return { count: list.length, bytes: list.reduce((n, e) => n + e.size, 0) };
}

export const formatBytes = (n: number) =>
  n >= 1e9 ? `${(n / 1e9).toFixed(1).replace('.', ',')} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} kB`;
