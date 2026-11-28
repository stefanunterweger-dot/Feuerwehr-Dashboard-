// Hilfsfunktionen für Geräte-Schlüssel und Codes.
// Ein Gerät meldet sich mit einem zufälligen 256-Bit-Schlüssel (Cookie) an. In der Datenbank liegt nur
// ein HMAC davon (Schlüssel: APP_SECRET) – ein Datenbank-Auszug allein reicht nicht zum Anmelden.

const enc = new TextEncoder();

const toHex = (buf: ArrayBuffer | Uint8Array) =>
  Array.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');

export function randomHex(bytes = 32): string {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** Gut abtippbarer Code ohne verwechselbare Zeichen (kein 0/O, 1/I/L) – 10 Stellen ≈ 49 Bit */
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function randomCode(length = 10): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length * 2));
  let out = '';
  for (let i = 0; out.length < length && i < bytes.length; i++) {
    const v = bytes[i];
    if (v < 248) out += CODE_CHARS[v % CODE_CHARS.length]; // 248 = 8 × 31 → keine Verzerrung
  }
  return out.length === length ? out : randomCode(length);
}

const keys = new Map<string, Promise<CryptoKey>>();
function hmacKey(secret: string): Promise<CryptoKey> {
  let k = keys.get(secret);
  if (!k) {
    k = crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    keys.set(secret, k);
  }
  return k;
}

export async function hmacHex(secret: string, value: string): Promise<string> {
  return toHex(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(value)));
}

/** Vergleich in konstanter Zeit */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
