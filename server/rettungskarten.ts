// Rettungskarten: Abruf der offiziellen PDFs über unseren Server, damit die App sie selbst anzeigen kann
// (Hersteller erlauben fremden Seiten meist keinen direkten Abruf). Der Server reicht die Datei nur durch –
// er speichert nichts, auch keinen Zwischenspeicher.
import type { Drive } from '../shared/types';
import { DRIVES } from '../shared/types';
import { RK_HOSTS } from './rk-hosts';

export const MAX_PDF_BYTES = 15 * 1024 * 1024; // Rettungskarten sind meist 0,2–3 MB; schont die 128 MB Speicher

/** Ist der Rechner (Host) als Quelle freigegeben? Exakt oder als Unterdomain eines freigegebenen Eintrags */
export function hostAllowed(host: string, extra: string[] = []): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  return [...RK_HOSTS, ...extra].some(a => h === a || h.endsWith(`.${a}`));
}

/** Adresse prüfen: nur http(s), keine IP-Adressen, kein localhost */
export function parseSourceUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password) return null;
    const host = u.hostname;
    if (!host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':') || /(^|\.)localhost$/i.test(host)) return null;
    return u;
  } catch {
    return null;
  }
}

export const isPdf = (bytes: Uint8Array) => {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  return head.includes('%PDF-');
};

export class SourceError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** PDF von der offiziellen Quelle holen und prüfen (keine Speicherung) */
export async function fetchPdf(url: URL): Promise<ArrayBuffer> {
  let upstream: Response;
  try {
    upstream = await fetch(url.href, {
      headers: { 'user-agent': 'FF-Einsatz-App (Rettungskarten-Anzeige)', accept: 'application/pdf,*/*;q=0.8' },
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new SourceError(504, 'Die Quelle antwortet nicht. Bitte später nochmal probieren.');
  }
  if (!upstream.ok) {
    throw new SourceError(upstream.status === 404 || upstream.status === 410 ? 404 : 502,
      upstream.status === 404 || upstream.status === 410
        ? 'Diese Rettungskarte gibt es an der hinterlegten Adresse nicht mehr.'
        : `Die Quelle meldet einen Fehler (${upstream.status}).`);
  }
  if (Number(upstream.headers.get('content-length') ?? 0) > MAX_PDF_BYTES) throw new SourceError(413, 'Die Datei ist zu groß.');
  const buf = await upstream.arrayBuffer();
  if (buf.byteLength > MAX_PDF_BYTES) throw new SourceError(413, 'Die Datei ist zu groß.');
  if (!isPdf(new Uint8Array(buf))) throw new SourceError(422, 'An dieser Adresse liegt keine PDF-Datei (vermutlich eine Webseite).');
  return buf;
}

/** Erreichbarkeit einer Rettungskarte prüfen (für die Link-Prüfung im Admin-Bereich) */
export async function checkPdf(url: string): Promise<{ url: string; ok: boolean; status: number; reason: string }> {
  const u = parseSourceUrl(url);
  if (!u) return { url, ok: false, status: 0, reason: 'ungültige Adresse' };
  try {
    const res = await fetch(u.href, {
      headers: { 'user-agent': 'FF-Einsatz-App (Link-Prüfung)', range: 'bytes=0-2047' },
      redirect: 'follow',
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok && res.status !== 206) return { url, ok: false, status: res.status, reason: `Fehler ${res.status}` };
    const reader = res.body?.getReader();
    const first = reader ? (await reader.read()).value ?? new Uint8Array() : new Uint8Array();
    await reader?.cancel().catch(() => {});
    return isPdf(first) ? { url, ok: true, status: res.status, reason: '' } : { url, ok: false, status: res.status, reason: 'keine PDF-Datei' };
  } catch {
    return { url, ok: false, status: 0, reason: 'keine Antwort' };
  }
}

export function parseDrives(v: unknown): Drive[] {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split('') : [];
  return [...new Set(list.filter((d): d is Drive => typeof d === 'string' && d in DRIVES))];
}

export function parseYear(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1950 && n <= 2100 ? n : null;
}

/** Teilungs-Link der Kennzeichenabfrage: nur feuerwehrapp.at über https */
export function parsePlateLink(raw: string): string | null {
  const u = parseSourceUrl(raw);
  if (!u || u.protocol !== 'https:') return null;
  const host = u.hostname.toLowerCase();
  return host === 'feuerwehrapp.at' || host === 'www.feuerwehrapp.at' ? u.href : null;
}
