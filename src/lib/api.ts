// Zugriff auf die eigene Schnittstelle (/api). Die App spricht ausschließlich hiermit –
// so lässt sich der Server-Anbieter später wechseln, ohne die Oberfläche anzufassen.

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

/** Keine (brauchbare) Verbindung: Netzwerkfehler, Zeitüberschreitung oder fremde Antwort (z. B. WLAN-Anmeldeseite) */
export class OfflineError extends Error {
  constructor(message = 'Keine Verbindung zum Server') {
    super(message);
  }
}

const TIMEOUT_MS = 8000;

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      // schwaches Netz: nicht ewig warten (ältere Browser ohne AbortSignal.timeout warten wie bisher)
      signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(TIMEOUT_MS) : undefined,
    });
  } catch {
    throw new OfflineError();
  }
  if (!(res.headers.get('content-type') ?? '').includes('application/json')) {
    throw res.ok ? new OfflineError('Unerwartete Antwort – evtl. WLAN-Anmeldung nötig') : new ApiError(res.status, `Serverfehler ${res.status}`);
  }
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new OfflineError(); // Antwort abgebrochen (schwaches Netz) – nie als leeren Erfolg werten
  }
  if (!res.ok) {
    const d = data as { error?: string; code?: string };
    throw new ApiError(res.status, d.error ?? `Fehler ${res.status}`, d.code);
  }
  window.dispatchEvent(new Event('ffs-server-ok')); // App weiß: Server ist wieder erreichbar
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
};

/** Server nicht erreichbar oder gestört – dann mit gespeicherten Daten weiterarbeiten */
export const isServerTrouble = (err: unknown) =>
  err instanceof OfflineError || (err instanceof ApiError && (err.status >= 500 || err.status === 429));

// ---------- Offline-Puffer: zuletzt geladene Daten im Gerät merken

const CACHE_PREFIX = 'ffs-cache:';

export function readCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export const currentCacheEpoch = () => cacheEpoch;

export function writeCache(key: string, value: unknown) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
  } catch {
    /* Speicher voll oder gesperrt – dann eben ohne Puffer */
  }
}

/** Zähler: erhöht bei jedem Leeren – verhindert, dass eine noch laufende Anfrage nach dem Abmelden wieder Daten speichert */
let cacheEpoch = 0;

export function removeCache(key: string) {
  try {
    localStorage.removeItem(CACHE_PREFIX + key);
  } catch {
    /* ignorieren */
  }
}

export function clearCache() {
  cacheEpoch++;
  try {
    Object.keys(localStorage)
      .filter(k => k.startsWith(CACHE_PREFIX))
      .forEach(k => localStorage.removeItem(k));
  } catch {
    /* ignorieren */
  }
}

/**
 * Lädt Daten vom Server; ist er nicht erreichbar oder gestört, kommt der letzte gespeicherte Stand.
 * cacheKey: fester Speicherschlüssel, wenn sich die Adresse ändert (z. B. Datum im Parameter).
 */
export async function getCached<T>(path: string, cacheKey = path): Promise<{ data: T; offline: boolean }> {
  try {
    const epoch = cacheEpoch;
    const data = await api.get<T>(path);
    if (epoch === cacheEpoch) writeCache(cacheKey, data);
    return { data, offline: false };
  } catch (err) {
    const cached = readCache<T>(cacheKey);
    if (isServerTrouble(err) && cached !== null) return { data: cached, offline: true };
    throw err;
  }
}

export const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));
