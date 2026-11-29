// Web-Push (kostenlos, ohne Fremddienst-Konto): verschlüsselte Nachrichten nach RFC 8291 (aes128gcm) und
// VAPID-Anmeldung (RFC 8292). Die Schlüssel erzeugt der Server beim ersten Gebrauch selbst (in D1 gespeichert).
// Funktioniert für die Web-App auf Android, am PC und am iPhone (ab iOS 16.4, App am Home-Bildschirm).

const enc = new TextEncoder();

export const b64url = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
};
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

export interface Vapid {
  publicKey: string; // base64url, unkomprimierter Punkt (65 Byte)
  privateJwk: JsonWebKey;
}

/** VAPID-Schlüsselpaar erzeugen */
export async function createVapid(): Promise<Vapid> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const raw = await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer;
  return { publicKey: b64url(raw), privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey) as JsonWebKey };
}

async function vapidHeader(endpoint: string, vapid: Vapid, subject: string): Promise<string> {
  const aud = new URL(endpoint).origin;
  const header = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', vapid.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${header}.${claims}`));
  return `vapid t=${header}.${claims}.${b64url(sig)}, k=${vapid.publicKey}`;
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

/** Nachricht für ein Abo verschlüsseln (RFC 8291, ein Datensatz) */
export async function encryptPayload(payload: string, p256dh: string, auth: string): Promise<Uint8Array> {
  const uaPublic = fromB64url(p256dh);
  const authSecret = fromB64url(auth);
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  // (Typen der Workers-Laufzeit nennen den Parameter "$public", die Laufzeit erwartet "public")
  const ecdh = { name: 'ECDH', public: uaKey } as unknown as SubtleCryptoDeriveKeyAlgorithm;
  const shared = new Uint8Array(await crypto.subtle.deriveBits(ecdh, local.privateKey, 256));

  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const plain = concat(enc.encode(payload), new Uint8Array([2])); // 0x02 = letzter Datensatz
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plain));

  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, cipher);
}

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Eine Nachricht senden. Ergebnis: 'ok', 'gone' (Abo ungültig → löschen) oder 'retry' */
export async function sendPush(target: PushTarget, payload: object, vapid: Vapid, subject: string, urgency = 'normal'): Promise<'ok' | 'gone' | 'retry'> {
  try {
    const body = await encryptPayload(JSON.stringify(payload), target.p256dh, target.auth);
    const res = await fetch(target.endpoint, {
      method: 'POST',
      headers: {
        authorization: await vapidHeader(target.endpoint, vapid, subject),
        'content-encoding': 'aes128gcm',
        'content-type': 'application/octet-stream',
        ttl: String(3 * 86400),
        urgency,
      },
      body,
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 404 || res.status === 410) return 'gone';
    if (res.status === 400 || res.status === 403) return 'gone'; // Abo passt nicht (mehr) zu unseren Schlüsseln
    return res.ok ? 'ok' : 'retry';
  } catch {
    return 'retry';
  }
}

/** Nur echte Push-Dienste zulassen (keine beliebigen Adressen) */
export function validEndpoint(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !/^[\d.]+$/.test(u.hostname) && u.hostname.includes('.') && raw.length < 1000;
  } catch {
    return false;
  }
}
