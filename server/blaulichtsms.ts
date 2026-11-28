// Anbindung an das BlaulichtSMS-Dashboard (offizielle Schnittstelle, Doku: github.com/blaulichtSMS/docs).
// Die Alarmierung selbst bleibt bei BlaulichtSMS – die App zeigt nur die Einsatzdaten und Rückmeldungen.
//
// Ablauf: Login mit dem Dashboard-Zugang → Sitzungs-ID (in der DB gemerkt) → Alarme abrufen.
// Läuft die Sitzung ab (401), wird automatisch neu angemeldet. Pro Zugang ist nur EINE Sitzung möglich –
// deshalb einen eigenen Dashboard-Benutzer nur für diese App anlegen.

import type { Env } from './env';
import type { Alarm, AlarmResponder, EinsatzStatus } from '../shared/types';

const DEFAULT_API = 'https://api.blaulichtsms.net/blaulicht';
const CACHE_MS = 15_000; // viele Kameraden öffnen gleichzeitig die App → nicht jedes Mal abfragen
const TIMEOUT_MS = 8_000;

let cache: { at: number; key: string; data: EinsatzStatus } | null = null;

export const blaulichtConfigured = (env: Env) =>
  !!(env.BLAULICHTSMS_CUSTOMER_ID && env.BLAULICHTSMS_USERNAME && env.BLAULICHTSMS_PASSWORD);

class BlsError extends Error {}

async function call(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new BlsError('BlaulichtSMS ist gerade nicht erreichbar');
  }
}

async function login(env: Env, api: string): Promise<string> {
  const res = await call(`${api}/api/alarm/v1/dashboard/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      customerId: env.BLAULICHTSMS_CUSTOMER_ID,
      username: env.BLAULICHTSMS_USERNAME,
      password: env.BLAULICHTSMS_PASSWORD,
    }),
  });
  const data = (await res.json().catch(() => null)) as { success?: boolean; sessionId?: string; error?: string } | null;
  if (!res.ok || !data?.success || !data.sessionId) {
    throw new BlsError(
      data?.error === 'INVALID_CREDENTIALS'
        ? 'BlaulichtSMS: Zugangsdaten falsch (Kundennummer, Benutzer oder Passwort in Cloudflare prüfen)'
        : `BlaulichtSMS-Anmeldung fehlgeschlagen${data?.error ? ` (${data.error})` : ''}`,
    );
  }
  await env.DB.prepare(`INSERT OR REPLACE INTO settings VALUES ('blaulichtsmsSession', ?)`).bind(data.sessionId).run();
  return data.sessionId;
}

// ---------- Antwort der Schnittstelle (nur die Felder, die wir brauchen)
interface BlsRecipient {
  name?: string;
  participation?: string;
  participationMessage?: string | null;
  functions?: { name?: string; shortForm?: string; order?: number; backgroundHexColorCode?: string; foregroundHexColorCode?: string }[];
}
interface BlsAlarm {
  alarmId: string;
  alarmDate: string;
  endDate?: string | null;
  authorName?: string;
  alarmText?: string;
  needsAcknowledgement?: boolean;
  usersAlertedCount?: number;
  alarmGroups?: { groupName?: string }[];
  geolocation?: { coordinates?: { lat?: number; lon?: number } | null; address?: string | null } | null;
  recipients?: BlsRecipient[];
}

const participation = (v: string | undefined): AlarmResponder['participation'] =>
  v === 'yes' ? 'yes' : v === 'no' ? 'no' : 'pending';

/** Telefonnummern (msisdn) werden bewusst NICHT übernommen */
function toAlarm(a: BlsAlarm): Alarm {
  const responders: AlarmResponder[] = (a.recipients ?? []).map(r => ({
    name: r.name ?? '',
    participation: participation(r.participation),
    message: r.participationMessage ?? '',
    functions: (r.functions ?? [])
      .slice()
      .sort((x, y) => (x.order ?? 0) - (y.order ?? 0))
      .map(f => ({ short: f.shortForm || f.name || '', name: f.name || f.shortForm || '', bg: f.backgroundHexColorCode ?? null, fg: f.foregroundHexColorCode ?? null })),
  }));
  const lat = a.geolocation?.coordinates?.lat;
  const lon = a.geolocation?.coordinates?.lon;
  return {
    id: a.alarmId,
    date: Date.parse(a.alarmDate),
    endDate: a.endDate ? Date.parse(a.endDate) : null,
    author: a.authorName ?? '',
    text: a.alarmText ?? '',
    groups: (a.alarmGroups ?? []).map(g => g.groupName ?? '').filter(Boolean),
    needsAcknowledgement: !!a.needsAcknowledgement,
    alertedCount: a.usersAlertedCount ?? responders.length,
    location: typeof lat === 'number' && typeof lon === 'number' ? { lat, lng: lon, address: a.geolocation?.address ?? '' }
      : a.geolocation?.address ? { lat: null, lng: null, address: a.geolocation.address } : null,
    responders,
  };
}

export async function einsatzStatus(env: Env): Promise<EinsatzStatus> {
  if (!blaulichtConfigured(env)) return { configured: false, alarms: [], fetchedAt: Date.now() };
  const api = (env.BLAULICHTSMS_API || DEFAULT_API).replace(/\/$/, '');
  const key = `${api}|${env.BLAULICHTSMS_CUSTOMER_ID}|${env.BLAULICHTSMS_USERNAME}`;
  if (cache && cache.key === key && Date.now() - cache.at < CACHE_MS) return cache.data;

  let session = (await env.DB.prepare(`SELECT value FROM settings WHERE key = 'blaulichtsmsSession'`).first<{ value: string }>())?.value
    ?? await login(env, api);
  let res = await call(`${api}/api/alarm/v1/dashboard/${encodeURIComponent(session)}`);
  if (res.status === 401) {
    session = await login(env, api);
    res = await call(`${api}/api/alarm/v1/dashboard/${encodeURIComponent(session)}`);
  }
  if (!res.ok) throw new BlsError(`BlaulichtSMS antwortet mit Fehler ${res.status}`);
  const data = (await res.json().catch(() => null)) as { alarms?: BlsAlarm[] } | null;
  if (!data) throw new BlsError('BlaulichtSMS: unerwartete Antwort');

  const alarms = (data.alarms ?? []).map(toAlarm).filter(a => Number.isFinite(a.date)).sort((x, y) => y.date - x.date);
  const result: EinsatzStatus = { configured: true, alarms, fetchedAt: Date.now() };
  cache = { at: Date.now(), key, data: result };
  return result;
}

export { BlsError };
