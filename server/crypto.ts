// PINs werden mit PBKDF2 + individuellem Salt + geheimem Server-Schlüssel (APP_SECRET) gehasht.
// Ohne APP_SECRET lassen sich die Hashes auch bei einem Datenbank-Leck nicht durchprobieren.

const enc = new TextEncoder();
const ITERATIONS = 10_000; // bewusst moderat: der Cloudflare-Gratis-Tarif hat ein knappes CPU-Limit

const toHex = (buf: ArrayBuffer | Uint8Array) =>
  Array.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');

const fromHex = (hex: string) => new Uint8Array((hex.match(/../g) ?? []).map(h => parseInt(h, 16)));

export function randomHex(bytes = 32): string {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function sha256Hex(text: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

async function pbkdf2(pin: string, salt: Uint8Array, secret: string, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(`${secret}:${pin}`), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return toHex(bits);
}

/** Ergebnis-Format: pbkdf2$<iterationen>$<salt>$<hash> */
export async function hashPin(pin: string, secret: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERATIONS}$${toHex(salt)}$${await pbkdf2(pin, salt, secret, ITERATIONS)}`;
}

export async function verifyPin(pin: string, stored: string, secret: string): Promise<boolean> {
  const [algo, iter, saltHex, hash] = stored.split('$');
  if (algo !== 'pbkdf2' || !iter || !saltHex || !hash) return false;
  const candidate = await pbkdf2(pin, fromHex(saltHex), secret, Number(iter));
  if (candidate.length !== hash.length) return false;
  let diff = 0; // Vergleich in konstanter Zeit
  for (let i = 0; i < hash.length; i++) diff |= candidate.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}
