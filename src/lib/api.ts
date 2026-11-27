// Zugriff auf die eigene Schnittstelle (/api). Die App spricht ausschließlich hiermit –
// so lässt sich der Server-Anbieter später wechseln, ohne die Oberfläche anzufassen.

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Netzwerkfehler (offline) – im Gegensatz zu einer Antwort des Servers */
export class OfflineError extends Error {
  constructor() {
    super('Keine Verbindung zum Server');
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new OfflineError();
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Fehler ${res.status}`);
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
};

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

export function writeCache(key: string, value: unknown) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
  } catch {
    /* Speicher voll oder gesperrt – dann eben ohne Puffer */
  }
}

export function clearCache() {
  try {
    Object.keys(localStorage)
      .filter(k => k.startsWith(CACHE_PREFIX))
      .forEach(k => localStorage.removeItem(k));
  } catch {
    /* ignorieren */
  }
}

/** Lädt Daten vom Server; ohne Verbindung kommt der letzte gespeicherte Stand. */
export async function getCached<T>(path: string): Promise<{ data: T; offline: boolean }> {
  try {
    const data = await api.get<T>(path);
    writeCache(path, data);
    return { data, offline: false };
  } catch (err) {
    const cached = readCache<T>(path);
    if (err instanceof OfflineError && cached !== null) return { data: cached, offline: true };
    throw err;
  }
}

export const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));
