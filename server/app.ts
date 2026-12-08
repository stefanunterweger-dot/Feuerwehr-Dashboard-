import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { csrf } from 'hono/csrf';
import { HTTPException } from 'hono/http-exception';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AppEnv, Env } from './env';
import { ensureSchema, LIVE_BASE, liveUrlFromCode } from './schema';
import { enqueue, eventAudience, eventLine, getRemindDays, getVapid, markReminder, processQueue, pushTick, queueReminders, queueSize, readPublicGroups } from './notify';
import { validEndpoint } from './push';
import { mailConfigured, parseEmails, sendMail } from './mail';
import {
  checkPdf, fetchPdf, hostAllowed, parseDrives, parsePlateLink, parseSourceUrl, parseYear, SourceError,
} from './rettungskarten';
import { base64ToBytes, bytesToBase64, hmacHex, randomCode, randomHex, safeEqual } from './crypto';
import { blaulichtConfigured, BlsError, einsatzStatus } from './blaulichtsms';
import { archiveAlarms, importBls, importFwei, parseFweiDate, toEntry, type ArchiveRow } from './archiv';
import {
  EVENT_CATEGORIES,
  FEEDBACK_KINDS,
  foldName,
  normalizeCode,
  normalizePass,
  normalizePhone,
  normalizeTabOrder,
  isDesignId,
  DEFAULT_DESIGN,
  lfsRange,
  type EventItem,
  type LfsCourse,
  type LfsDate,
  type LfsProgram,
  type LfsRequest,
  type LfsRequestList,
  type LfsRequestResult,
  type LfsTeam,
  type LfsUpload,
  type LfsYearInfo,
  type Me,
  type ArchiveImportRow,
  type ArchiveList,
  type BlsExportRow,
  type EventImport,
  type FeedbackItem,
  type Broadcast,
  type BroadcastInfo,
  type FeedbackList,
  type EventImportResult,
  type Member,
  type Settings,
  type OwnDevice,
  type PairCode,
  type QuizCategory,
  type QuizQuestion,
  type QuizStatsMember,
  type DocList,
  type Group,
  type ImportResult,
  type PlateLinkInfo,
  type RescuePack,
  type RescueSheet,
  type ResetRequest,
  type ImportRow,
  type RegisterMember,
  type Role,
} from '../shared/types';

// ---------------------------------------------------------------- Anmeldung per Gerät
//
// Ein Kamerad registriert sein Handy einmal mit Vorname, Nachname und Feuerwehrpassnummer – diese Daten
// pflegen die Admins. Stimmen alle drei, bekommt das Gerät einen zufälligen Schlüssel als HttpOnly-Cookie
// (in der Datenbank liegt nur dessen HMAC) und bleibt angemeldet. Pro Mitglied höchstens ein Gerät –
// Administratoren bis zu MAX_ADMIN_DEVICES: weitere Geräte schaltet ein schon angemeldetes Admin-Gerät mit
// einem Kopplungscode frei (Name + Passnummer allein reichen dafür nicht).
// Admins sehen alle Geräte und können sie entfernen. Notfall-Zugang: mit dem SETUP_CODE kann man sich
// jederzeit als Admin registrieren (falls alle Admins ihr Handy verloren haben).

const DEVICE_COOKIE = 'ffs_device';
const DEVICE_MAX_AGE = 400 * 86_400; // Sekunden – Höchstwert, den Browser für Cookies akzeptieren
const DAY = 86_400_000;
const HOUR = 3_600_000;
/**
 * „Zuletzt aktiv“ höchstens alle 5 Minuten schreiben (Admin-Übersicht „Aktivität“; nur letzter Zeitpunkt, kein Verlauf):
 * je Gerät (devices.last_seen) und je Mitglied (members.last_login – bleibt erhalten, wenn ein Gerät entfernt wird)
 */
const SEEN_STEP = 5 * 60_000;
const MAX_ADMIN_DEVICES = 5;
const PAIR_TTL = 10 * 60_000;
const LIVE_HOST = 'feuerwehr.einsatz.or.at';
const PASS_RULE = /^[A-Z0-9]{3,20}$/;
const LOGIN_FAILED = 'Daten falsch – bitte geben Sie die korrekten Daten ein (Vorname, Nachname und Feuerwehrpassnummer wie im Feuerwehrpass).';

type C = Context<AppEnv>;

const fail = (c: C, status: 400 | 401 | 403 | 404 | 409 | 413 | 422 | 429 | 500 | 502 | 503 | 504, message: string) =>
  c.json({ error: message }, status);

interface MemberRow {
  id: string;
  name: string;
  rank: string;
  role: Role;
  ai_access: number;
  quiz_access: string | null;
  active: number;
  created_at: number;
}

const toMe = (r: MemberRow): Me => ({ id: r.id, name: r.name, rank: r.rank, role: r.role, aiAccess: !!r.ai_access });

const parseAccess = (v: string | null): string[] | null => (v ? (JSON.parse(v) as string[]) : null);

async function body<T>(c: C): Promise<Partial<T>> {
  try {
    return (await c.req.json()) as Partial<T>;
  } catch {
    return {};
  }
}

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const tokenHash = (c: C, token: string) => hmacHex(c.env.APP_SECRET, `device:${token}`);

function deviceLabel(c: C, given: unknown): string {
  const label = str(given, 60);
  if (label) return label;
  const ua = c.req.header('user-agent') ?? '';
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return 'Android-Gerät';
  if (/Windows/.test(ua)) return 'Windows-PC';
  if (/Macintosh/.test(ua)) return 'Mac';
  return 'Gerät';
}

/**
 * Geräte-Cookie heißt __Host-ffs_device: so ein Cookie kann keine Unteradresse (z. B. die Einsatzkarten-Durchleitung
 * fwei.<app>) setzen oder überschreiben. Der alte Name ffs_device wird beim nächsten Aufruf umgezogen.
 */
function setDeviceCookie(c: C, token: string) {
  setCookie(c, DEVICE_COOKIE, token, { prefix: 'host', httpOnly: true, secure: true, sameSite: 'Strict', path: '/', maxAge: DEVICE_MAX_AGE });
  if (getCookie(c, DEVICE_COOKIE)) deleteCookie(c, DEVICE_COOKIE, { path: '/' });
}

/** Geräte-Schlüssel aus dem Cookie (neuer Name zuerst, sonst alter Name) */
function readDeviceToken(c: C): { token: string; legacy: boolean } | null {
  const host = getCookie(c, DEVICE_COOKIE, 'host');
  if (host) return { token: host, legacy: false };
  const old = getCookie(c, DEVICE_COOKIE);
  return old ? { token: old, legacy: true } : null;
}

function clearDeviceCookie(c: C) {
  deleteCookie(c, DEVICE_COOKIE, { prefix: 'host', path: '/', secure: true });
  if (getCookie(c, DEVICE_COOKIE)) deleteCookie(c, DEVICE_COOKIE, { path: '/' });
}

/** Push-Abos, deren Gerät es nicht mehr gibt, löschen (nach jedem Entfernen von Geräten mitschicken) */
const ORPHAN_SUBS = `DELETE FROM push_subs WHERE id IN (SELECT sub_id FROM push_sub_device WHERE device_id NOT IN (SELECT id FROM devices))`;

/**
 * Registriert ein neues Gerät für ein Mitglied:
 *  - 'replace': alle bisherigen Geräte des Mitglieds ersetzen (Einrichtung, Notfall-Zugang)
 *  - 'first':   nur, wenn das Mitglied noch kein Gerät hat (normale Registrierung)
 *  - 'add':     zusätzliches Gerät (nur Admins, per Kopplungscode), höchstens MAX_ADMIN_DEVICES
 */
async function registerDevice(c: C, memberId: string, label: string, mode: 'replace' | 'first' | 'add'): Promise<boolean> {
  const token = randomHex(32);
  const now = Date.now();
  const db = c.env.DB;
  const values = [randomHex(8), memberId, await tokenHash(c, token), label, now, now];
  const insert = `INSERT INTO devices (id, member_id, token_hash, label, created_at, last_seen) SELECT ?, ?, ?, ?, ?, ?`;
  const seen = db.prepare(`UPDATE members SET last_login = ? WHERE id = ?`).bind(now, memberId); // „zuletzt aktiv“ je Mitglied
  if (mode === 'replace') {
    await db.batch([
      db.prepare(`DELETE FROM push_subs WHERE member_id = ?`).bind(memberId), // neues Gerät = neues Abo
      db.prepare(`DELETE FROM devices WHERE member_id = ?`).bind(memberId),
      db.prepare(insert).bind(...values),
      seen,
    ]);
  } else {
    const res = await db.prepare(
      mode === 'first'
        ? `${insert} WHERE NOT EXISTS (SELECT 1 FROM devices WHERE member_id = ?)`
        : `${insert} WHERE (SELECT COUNT(*) FROM devices WHERE member_id = ?) < ${MAX_ADMIN_DEVICES}`,
    ).bind(...values, memberId).run();
    if (!res.meta.changes) return false; // schon ein Gerät bzw. Höchstzahl erreicht
    // erstes Gerät: alte Abos ohne Gerät (z. B. vom entfernten Handy) aufräumen
    await db.batch(mode === 'first' ? [db.prepare(`DELETE FROM push_subs WHERE member_id = ?`).bind(memberId), seen] : [seen]);
  }
  setDeviceCookie(c, token);
  return true;
}

/**
 * Zählt einen Versuch atomar (pro IP und Zweck) und meldet, ob das Limit überschritten ist.
 * Gezählt wird VOR der Prüfung, damit auch viele gleichzeitige Anfragen nicht durchrutschen.
 */
async function throttled(c: C, purpose: string, limit: number, windowMs: number, global = false): Promise<boolean> {
  const raw = c.req.header('cf-connecting-ip') ?? 'local';
  // IPv6: ein Anschluss hat meist ein ganzes /64-Netz – deshalb nur die ersten 4 Blöcke zählen
  const ip = global ? '*' : raw.includes(':') ? raw.split(':').slice(0, 4).join(':') : raw;
  const now = Date.now();
  const row = await c.env.DB.prepare(
    `INSERT INTO throttle (key, count, window_start) VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN window_start <= ? THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN window_start <= ? THEN excluded.window_start ELSE window_start END
     RETURNING count`,
  ).bind(`${purpose}:${ip}`, now, now - windowMs, now - windowMs).first<{ count: number }>();
  // gelegentlich alte Einträge aufräumen, damit die Tabelle nicht wächst
  if (Math.random() < 0.02) await c.env.DB.prepare(`DELETE FROM throttle WHERE window_start < ?`).bind(now - DAY).run();
  return (row?.count ?? 0) > limit;
}

/** SETUP_CODE prüfen. Groß-/Kleinschreibung und Bindestriche egal; es zählen nur Buchstaben A–Z und Ziffern. */
function setupCodeOk(c: C, given: unknown): boolean {
  const expected = normalizeCode(c.env.SETUP_CODE ?? '');
  const input = normalizeCode(str(given, 100));
  return expected.length >= 8 && input.length >= 8 && safeEqual(input, expected);
}

/** Notfall-Zugang und Einrichtung teilen sich ein Limit: 10 Versuche/Stunde je Anschluss, 30/Stunde insgesamt */
async function setupThrottled(c: C): Promise<boolean> {
  return (await throttled(c, 'emergency', 10, HOUR)) || (await throttled(c, 'emergency-all', 30, HOUR, true));
}

const SETUP_CODE_HINT = 'SETUP_CODE fehlt in Cloudflare oder ist zu kurz – mindestens 8 Buchstaben/Ziffern (siehe Anleitung)';

/** Gerät, das diese Anfrage schickt (falls registriert) */
async function currentDevice(c: C): Promise<{ id: string; member_id: string; name: string } | null> {
  const token = readDeviceToken(c)?.token;
  if (!token) return null;
  return c.env.DB.prepare(
    `SELECT d.id, d.member_id, m.name FROM devices d JOIN members m ON m.id = d.member_id WHERE d.token_hash = ?`,
  ).bind(await tokenHash(c, token)).first();
}

// ---------------------------------------------------------------- Middleware

const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const found = readDeviceToken(c);
  if (!found) return fail(c, 401, 'Dieses Gerät ist nicht registriert');
  const token = found.token;
  const row = await c.env.DB.prepare(
    `SELECT m.*, d.id AS device_id, d.last_seen FROM devices d JOIN members m ON m.id = d.member_id
     WHERE d.token_hash = ? AND m.active = 1`,
  )
    .bind(await tokenHash(c, token))
    .first<MemberRow & { device_id: string; last_seen: number }>();
  if (!row) {
    clearDeviceCookie(c);
    return fail(c, 401, 'Dieses Gerät ist nicht (mehr) registriert');
  }
  c.set('user', toMe(row));
  c.set('deviceId', row.device_id);
  // "zuletzt aktiv" höchstens alle 5 Minuten schreiben und dabei das Cookie verlängern (altes Cookie sofort umziehen)
  if (Date.now() - row.last_seen > SEEN_STEP) {
    const now = Date.now();
    await c.env.DB.batch([
      c.env.DB.prepare(`UPDATE devices SET last_seen = ? WHERE id = ?`).bind(now, row.device_id),
      c.env.DB.prepare(`UPDATE members SET last_login = ? WHERE id = ?`).bind(now, row.id),
    ]);
    setDeviceCookie(c, token);
  } else if (found.legacy) {
    setDeviceCookie(c, token);
  }
  await next();
  // nebenbei fällige Termin-Erinnerungen senden (höchstens alle 5 Minuten, blockiert die Antwort nicht)
  try {
    c.executionCtx.waitUntil(pushTick(c.env, new URL(c.req.url).origin).catch(() => {}));
    c.executionCtx.waitUntil(archiveTick(c.env).catch(() => {}));
  } catch {
    /* ohne Ausführungskontext (Tests) */
  }
};

const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get('user').role !== 'admin') return fail(c, 403, 'Nur für Admins');
  await next();
};

// ---------------------------------------------------------------- App

export const app = new Hono<AppEnv>().basePath('/api');

// Schutz vor fremden Webseiten (CSRF) – nicht für den Wecker: der ist kein Browser und hat seinen eigenen Schlüssel
const csrfCheck = csrf();
app.use('*', (c, next) => (c.req.path === '/api/cron/run' ? next() : csrfCheck(c, next)));
let secretChecked = '';

/**
 * Wurde APP_SECRET geändert, passen die gespeicherten Geräte-Schlüssel nicht mehr. Dann alle Geräte
 * entfernen, damit sich jeder (auch Admins) einfach neu per QR-Code registrieren kann.
 */
async function checkSecret(c: C) {
  if (secretChecked === c.env.APP_SECRET) return;
  const fp = await hmacHex(c.env.APP_SECRET, 'fingerprint');
  const row = await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'secretFingerprint'`).first<{ value: string }>();
  if (!row) await c.env.DB.prepare(`INSERT OR IGNORE INTO settings VALUES ('secretFingerprint', ?)`).bind(fp).run();
  else if (row.value !== fp) {
    await c.env.DB.batch([
      c.env.DB.prepare(`DELETE FROM devices`),
      c.env.DB.prepare(`DELETE FROM push_subs`),
      c.env.DB.prepare(`DELETE FROM pair_codes`),
      c.env.DB.prepare(`UPDATE settings SET value = ? WHERE key = 'secretFingerprint'`).bind(fp),
    ]);
  }
  secretChecked = c.env.APP_SECRET;
}

app.use('*', async (c, next) => {
  if (!c.env.DB) return fail(c, 503, 'Die Datenbank (DB) ist in Cloudflare nicht verknüpft – siehe Anleitung Schritt 4');
  if (!c.env.APP_SECRET) return fail(c, 503, 'APP_SECRET ist in Cloudflare nicht gesetzt – siehe Anleitung Schritt 4');
  await ensureSchema(c.env.DB);
  await checkSecret(c);
  await next();
  c.header('Cache-Control', 'no-store');
});

app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse(); // z. B. CSRF-Ablehnung (403)
  console.error(err);
  return fail(c, 500, 'Serverfehler');
});

// ---------- Öffentlich: Einrichtung, Registrierung, Notfall-Zugang

app.get('/status', async c => {
  const n = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM members`).first<{ n: number }>();
  return c.json({ setupRequired: !n?.n });
});

/** Ersteinrichtung: legt den ersten Admin an und registriert dieses Gerät – nur ohne Mitglieder möglich */
app.post('/setup', async c => {
  const b = await body<{ code: string; firstName: string; lastName: string; passNumber: string; deviceLabel: string }>(c);
  // erst prüfen, ob die Einrichtung schon erledigt ist – dann wird der Code gar nicht mehr geprüft
  const existing = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM members`).first<{ n: number }>();
  if (existing?.n) return fail(c, 409, 'Einrichtung bereits abgeschlossen');
  if (await setupThrottled(c)) return fail(c, 429, 'Zu viele Versuche. Bitte in einer Stunde erneut probieren.');
  if (normalizeCode(c.env.SETUP_CODE ?? '').length < 8) return fail(c, 503, SETUP_CODE_HINT);
  if (!setupCodeOk(c, b.code)) return fail(c, 403, 'Einrichtungscode falsch');
  const login = readLogin(b);
  if (typeof login === 'string') return fail(c, 400, login);

  const id = randomHex(8);
  // nur einfügen, wenn es noch kein Mitglied gibt (atomar, auch bei gleichzeitigen Anfragen)
  const res = await c.env.DB.prepare(
    `INSERT INTO members (id, name, rank, role, pin_hash, ai_access, created_at)
     SELECT ?, ?, ?, 'admin', '', 1, ? WHERE NOT EXISTS (SELECT 1 FROM members)`,
  ).bind(id, `${login.firstName} ${login.lastName}`, '', Date.now()).run(); // Funktion trägt man später im Admin-Bereich ein
  if (!res.meta.changes) return fail(c, 409, 'Einrichtung bereits abgeschlossen');
  await c.env.DB.prepare(`INSERT OR REPLACE INTO member_login VALUES (?, ?, ?, ?)`)
    .bind(id, login.firstName, login.lastName, login.passNumber).run();
  await registerDevice(c, id, deviceLabel(c, b.deviceLabel), 'replace');
  const row = await c.env.DB.prepare(`SELECT * FROM members WHERE id = ?`).bind(id).first<MemberRow>();
  return c.json(toMe(row!));
});

/**
 * Registrierung: Vorname + Nachname + Feuerwehrpassnummer müssen zu einem Mitglied passen.
 * Limits (gezählt vor der Prüfung): 100 Versuche/Stunde je Anschluss (ganze Mannschaft im Feuerwehrhaus-WLAN)
 * und 10 Versuche/Stunde je Name – so lässt sich eine Passnummer nicht durchprobieren.
 */
type LoginRow = MemberRow & { first_name: string; last_name: string; pass_number: string };

/** Vorname + Nachname + Feuerwehrpassnummer prüfen (mit Begrenzung der Versuche); Mitglied oder Fehlerantwort */
async function verifyLogin(c: C, b: { firstName?: unknown; lastName?: unknown; passNumber?: unknown }): Promise<LoginRow | Response> {
  const first = foldName(str(b.firstName, 80));
  const last = foldName(str(b.lastName, 80));
  const pass = normalizePass(str(b.passNumber, 40));
  if (!first || !last || !pass) return fail(c, 400, 'Bitte Vorname, Nachname und Feuerwehrpassnummer eingeben.');
  if (await throttled(c, 'register', 100, HOUR)) return fail(c, 429, 'Zu viele Versuche. Bitte in einer Stunde erneut probieren.');
  if (await throttled(c, `register-name:${first} ${last}`, 10, HOUR, true)) {
    return fail(c, 429, 'Zu viele Versuche für diesen Namen. Bitte in einer Stunde erneut probieren oder einen Admin fragen.');
  }
  const row = await c.env.DB.prepare(
    `SELECT m.*, l.first_name, l.last_name, l.pass_number FROM member_login l JOIN members m ON m.id = l.member_id
     WHERE l.pass_number = ? AND m.active = 1`,
  ).bind(pass).first<LoginRow>();
  // Doppelte Vornamen („Adolf Johann“, „Peter Paul“): auch nur der erste Vorname genügt – die Passnummer bleibt das Geheimnis
  const firstOk = (stored: string) => safeEqual(stored, first) || safeEqual(stored.split(' ')[0], first) || safeEqual(first.split(' ')[0], stored);
  const ok = !!row && firstOk(foldName(row.first_name)) && safeEqual(foldName(row.last_name), last);
  return row && ok ? row : fail(c, 403, LOGIN_FAILED);
}

app.post('/register', async c => {
  const b = await body<{ firstName: string; lastName: string; passNumber: string; deviceLabel: string }>(c);
  const row = await verifyLogin(c, b);
  if (row instanceof Response) return row;

  const already = await currentDevice(c);
  if (already && already.member_id !== row.id) return fail(c, 409, `Dieses Gerät ist bereits für ${already.name} registriert.`);
  if (already) return c.json(toMe(row)); // schon für diese Person registriert
  if (!(await registerDevice(c, row.id, deviceLabel(c, b.deviceLabel), 'first'))) {
    // altes Handy noch registriert → die App bietet „Admin um Freigabe bitten“ an
    // (Admins koppeln weitere Geräte am bereits angemeldeten Gerät – das erklärt die App allgemein, ohne die Rolle zu verraten)
    return c.json({ error: 'Für dich ist bereits ein anderes Gerät registriert (z. B. dein altes Handy).', code: 'device-exists' }, 409);
  }
  return c.json(toMe(row));
});

/** Neues Handy, altes noch registriert: mit den (geprüften) Anmeldedaten die Admins um Freigabe bitten */
app.post('/register/request-reset', async c => {
  const b = await body<{ firstName: string; lastName: string; passNumber: string; deviceLabel: string; message: string }>(c);
  const row = await verifyLogin(c, b);
  if (row instanceof Response) return row;
  const device = await c.env.DB.prepare(`SELECT label FROM devices WHERE member_id = ? ORDER BY last_seen DESC LIMIT 1`)
    .bind(row.id).first<{ label: string }>();
  if (!device) return c.json({ ok: true, registerNow: true, message: 'Es ist kein altes Gerät mehr registriert – du kannst dich jetzt registrieren.' });
  const label = deviceLabel(c, b.deviceLabel);
  const message = str(b.message, 300);
  if (await createResetRequest(c, row.id, label, message)) {
    notifyReset(c, { id: row.id, name: row.name, device: device.label }, label, message,
      'Vorname, Nachname und Feuerwehrpassnummer stimmen (Registrierung am neuen Gerät).');
  }
  return c.json({ ok: true, registerNow: false, message: 'Anfrage gesendet. Sobald ein Admin dein altes Gerät entfernt hat, tippe nochmal auf „Gerät registrieren“.' });
});

/** Notfall-Zugang: mit dem SETUP_CODE dieses Gerät als Admin registrieren (ersetzt ein altes Gerät) */
app.post('/emergency/check', async c => {
  const b = await body<{ code: string }>(c);
  if (await setupThrottled(c)) return fail(c, 429, 'Zu viele Versuche. Bitte in einer Stunde erneut probieren.');
  if (normalizeCode(c.env.SETUP_CODE ?? '').length < 8) return fail(c, 503, SETUP_CODE_HINT);
  if (!setupCodeOk(c, b.code)) return fail(c, 403, 'Einrichtungscode falsch');
  const { results } = await c.env.DB.prepare(`SELECT id, name FROM members WHERE active = 1 ORDER BY name`).all<{ id: string; name: string }>();
  return c.json(results satisfies RegisterMember[]);
});

app.post('/emergency', async c => {
  const b = await body<{ code: string; memberId: string; deviceLabel: string }>(c);
  if (await setupThrottled(c)) return fail(c, 429, 'Zu viele Versuche. Bitte in einer Stunde erneut probieren.');
  if (normalizeCode(c.env.SETUP_CODE ?? '').length < 8) return fail(c, 503, SETUP_CODE_HINT);
  if (!setupCodeOk(c, b.code)) return fail(c, 403, 'Einrichtungscode falsch');
  const id = str(b.memberId, 40);
  // War dieses Gerät schon für jemand anderen registriert, diese alte Registrierung lösen
  const already = await currentDevice(c);
  if (already && already.member_id !== id) {
    await c.env.DB.batch([c.env.DB.prepare(`DELETE FROM devices WHERE id = ?`).bind(already.id), c.env.DB.prepare(ORPHAN_SUBS)]);
  }
  const res = await c.env.DB.prepare(`UPDATE members SET role = 'admin' WHERE id = ? AND active = 1`).bind(id).run();
  if (!res.meta.changes) return fail(c, 404, 'Name nicht gefunden');
  await registerDevice(c, id, deviceLabel(c, b.deviceLabel), 'replace');
  const m = await c.env.DB.prepare(`SELECT * FROM members WHERE id = ?`).bind(id).first<MemberRow>();
  return c.json(toMe(m!));
});

// ---------- Zurücksetzung beantragen (neues Handy, Daten vergessen)

const RESET_DONE = 'Zurücksetzung wurde beantragt. Ein Admin meldet sich bei dir.';

/** Admins informieren (Push + E-Mail), im Hintergrund */
function notifyReset(c: C, member: { id: string; name: string; device: string | null }, label: string, message: string, check: string) {
  const origin = new URL(c.req.url).origin;
  const notify = async () => {
    const payload = JSON.stringify({ title: 'Zurücksetzung beantragt', body: `${member.name} – bitte im Admin-Bereich erledigen`, url: '/#admin', tag: `reset-${member.id}` });
    await c.env.DB.prepare(
      `INSERT INTO push_queue (sub_id, payload, next_at)
       SELECT s.id, ?, ? FROM push_subs s JOIN members m ON m.id = s.member_id WHERE m.role = 'admin' AND m.active = 1`,
    ).bind(payload, Date.now()).run();
    await processQueue(c.env.DB, origin, undefined, payload);
    const row = await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'notifyEmail'`).first<{ value: string }>();
    const when = new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'medium', timeStyle: 'short' }).format(new Date());
    await sendMail(c.env, parseEmails(row?.value ?? ''), `FF Sirnitz App: Zurücksetzung beantragt – ${member.name}`, [
      `${member.name} hat am ${when} eine Zurücksetzung beantragt.`,
      check,
      '',
      `Bisher registriertes Gerät: ${member.device ?? 'keines'}`,
      `Gerät der Anfrage: ${label}`,
      message ? `Nachricht: ${message}` : '',
      '',
      `Erledigen im Admin-Bereich der App (altes Gerät entfernen): ${origin}/#admin`,
      'Danach kann sich der Kamerad am neuen Gerät mit Vorname, Nachname und Feuerwehrpassnummer registrieren.',
      '',
      'Diese E-Mail wurde automatisch von der FF-Sirnitz-App verschickt.',
    ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n'));
  };
  try {
    c.executionCtx.waitUntil(notify().catch(() => {}));
  } catch {
    void notify().catch(() => {});
  }
}

/** Offene Anfrage anlegen (höchstens eine pro Stunde und Mitglied); true = neu angelegt */
async function createResetRequest(c: C, memberId: string, label: string, message: string): Promise<boolean> {
  const recent = await c.env.DB.prepare(`SELECT 1 FROM reset_requests WHERE member_id = ? AND status = 'open' AND created_at > ?`)
    .bind(memberId, Date.now() - HOUR).first();
  if (recent) return false;
  await c.env.DB.prepare(`INSERT INTO reset_requests (id, member_id, created_at, device_label, message) VALUES (?, ?, ?, ?, ?)`)
    .bind(randomHex(8), memberId, Date.now(), label, message).run();
  return true;
}

/**
 * Stimmen Vorname, Nachname und die hinterlegte Telefonnummer überein, werden die Admins informiert
 * (E-Mail, Push, Liste im Admin-Bereich). Die Antwort ist IMMER dieselbe – so lässt sich nicht ausprobieren,
 * welche Namen oder Nummern es gibt. Zurückgesetzt wird nie automatisch, das macht ein Admin.
 */
app.post('/reset-request', async c => {
  const b = await body<{ firstName: string; lastName: string; phone: string; message: string; deviceLabel: string }>(c);
  const first = foldName(str(b.firstName, 80));
  const last = foldName(str(b.lastName, 80));
  const phone = normalizePhone(str(b.phone, 40));
  if (!first || !last || phone.length < 6) return fail(c, 400, 'Bitte Vorname, Nachname und Telefonnummer eingeben.');
  if ((await throttled(c, 'reset', 10, HOUR)) || (await throttled(c, 'reset-all', 60, HOUR, true))) {
    return fail(c, 429, 'Zu viele Anfragen. Bitte später nochmal probieren oder einen Admin direkt anrufen.');
  }
  const { results } = await c.env.DB.prepare(
    `SELECT m.id, m.name, l.first_name, l.last_name,
            (SELECT d.label FROM devices d WHERE d.member_id = m.id ORDER BY d.last_seen DESC LIMIT 1) AS device
     FROM member_phone p JOIN members m ON m.id = p.member_id AND m.active = 1
     JOIN member_login l ON l.member_id = m.id
     WHERE p.phone = ?`,
  ).bind(phone).all<{ id: string; name: string; first_name: string; last_name: string; device: string | null }>();
  const hit = results.find(r => foldName(r.first_name) === first && foldName(r.last_name) === last);
  if (hit) {
    const label = deviceLabel(c, b.deviceLabel);
    const message = str(b.message, 300);
    if (await createResetRequest(c, hit.id, label, message)) {
      notifyReset(c, hit, label, message, 'Vorname, Nachname und Telefonnummer stimmen mit den hinterlegten Daten überein.');
    }
  }
  return c.json({ ok: true, message: RESET_DONE });
});

// ---------- Angemeldet

app.use('/me', requireUser);
app.use('/ping', requireUser);
app.use('/logout', requireUser);
app.use('/settings', requireUser);
app.use('/einsatz', requireUser);
app.use('/quiz/*', requireUser);
app.use('/events', requireUser);
app.use('/events/*', requireUser);
app.use('/members', requireUser, requireAdmin);
app.use('/members/*', requireUser, requireAdmin);
app.use('/admin/*', requireUser, requireAdmin);
app.use('/rk/*', requireUser);

/** Lebenszeichen der offenen App (alle paar Minuten, solange sie im Vordergrund ist) – zählt für „zuletzt aktiv“ */
app.post('/ping', c => c.json({ ok: true }));

app.get('/me', async c => {
  const { results } = await c.env.DB.prepare(`SELECT key, value FROM settings WHERE key IN ('archiveVisibility', 'tabOrder', 'design')`)
    .all<{ key: string; value: string }>();
  const get = (k: string) => results.find(r => r.key === k)?.value;
  const archive = get('archiveVisibility') === 'all' || (await isCommand(c, c.get('user')));
  let tabOrder: string[] | undefined;
  try {
    const raw = get('tabOrder');
    if (raw) tabOrder = normalizeTabOrder(JSON.parse(raw));
  } catch {
    /* ungültig → Standard */
  }
  const design = isDesignId(get('design')) ? get('design')! : DEFAULT_DESIGN;
  return c.json({ ...c.get('user'), archive, design, ...(tabOrder ? { tabOrder } : {}) } satisfies Me);
});

/** Design der App – auch ohne Anmeldung (Anmeldeseite eines neuen Geräts), enthält nichts Geheimes */
app.get('/design', async c => {
  const row = await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'design'`).first<{ value: string }>();
  return c.json({ design: isDesignId(row?.value) ? row!.value : DEFAULT_DESIGN });
});

/** Admin: Design für alle festlegen */
app.put('/admin/design', async c => {
  const { design } = await body<{ design: string }>(c);
  if (!isDesignId(design)) return fail(c, 400, 'Unbekanntes Design');
  await c.env.DB.prepare(`INSERT OR REPLACE INTO settings VALUES ('design', ?)`).bind(design).run();
  return c.json({ design });
});

/** Reihenfolge der Reiter für alle (Admin); leere Liste = zurück zum Standard */
app.put('/admin/tab-order', async c => {
  const b = await body<{ order: unknown }>(c);
  if (!Array.isArray(b.order)) return fail(c, 400, 'Reihenfolge fehlt');
  if (!b.order.length) {
    await c.env.DB.prepare(`DELETE FROM settings WHERE key = 'tabOrder'`).run();
    return c.json({ tabOrder: null });
  }
  const order = normalizeTabOrder(b.order);
  await c.env.DB.prepare(`INSERT OR REPLACE INTO settings VALUES ('tabOrder', ?)`).bind(JSON.stringify(order)).run();
  return c.json({ tabOrder: order });
});

/** Ein Gerät entfernen: seine Push-Abos (und Abos ohne Gerätezuordnung) gleich mit */
function removeDeviceStmts(db: D1Database, memberId: string, deviceId: string): D1PreparedStatement[] {
  return [
    db.prepare(
      `DELETE FROM push_subs WHERE member_id = ? AND (id IN (SELECT sub_id FROM push_sub_device WHERE device_id = ?)
         OR id NOT IN (SELECT sub_id FROM push_sub_device))`,
    ).bind(memberId, deviceId),
    db.prepare(`DELETE FROM devices WHERE id = ? AND member_id = ?`).bind(deviceId, memberId),
  ];
}

/** Dieses Gerät abmelden (andere Geräte eines Admins bleiben angemeldet) */
app.post('/logout', async c => {
  await c.env.DB.batch(removeDeviceStmts(c.env.DB, c.get('user').id, c.get('deviceId')));
  clearDeviceCookie(c);
  return c.json({ ok: true });
});

// ---------- Eigene Geräte, weiteres Gerät koppeln (Admins)

app.use('/account/*', requireUser);

app.get('/account/devices', async c => {
  const { results } = await c.env.DB.prepare(
    `SELECT id, label, created_at, last_seen FROM devices WHERE member_id = ? ORDER BY last_seen DESC`,
  ).bind(c.get('user').id).all<{ id: string; label: string; created_at: number; last_seen: number }>();
  const current = c.get('deviceId');
  return c.json({
    max: c.get('user').role === 'admin' ? MAX_ADMIN_DEVICES : 1,
    devices: results.map((d): OwnDevice => ({ id: d.id, label: d.label, createdAt: d.created_at, lastSeen: d.last_seen, current: d.id === current })),
  });
});

/** Eines der eigenen Geräte abmelden (z. B. alter PC); das eigene aktuelle Gerät = Abmelden */
app.delete('/account/devices/:id', async c => {
  const id = c.req.param('id');
  const me = c.get('user');
  const res = await c.env.DB.batch(removeDeviceStmts(c.env.DB, me.id, id));
  if (!res[1].meta.changes) return fail(c, 404, 'Gerät nicht gefunden');
  if (id === c.get('deviceId')) clearDeviceCookie(c);
  return c.json({ ok: true });
});

const pairHash = (c: C, code: string) => hmacHex(c.env.APP_SECRET, `pair:${code}`);
const normalizePair = (v: unknown) => str(v, 40).toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Kopplungscode für ein weiteres Gerät erzeugen (nur Admins; 10 Minuten gültig, einmalig) */
app.post('/account/pair', async c => {
  const me = c.get('user');
  if (me.role !== 'admin') return fail(c, 403, 'Nur Administratoren können weitere Geräte registrieren');
  const count = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM devices WHERE member_id = ?`).bind(me.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_ADMIN_DEVICES) {
    return fail(c, 409, `Du hast schon ${MAX_ADMIN_DEVICES} Geräte – zuerst ein altes Gerät abmelden.`);
  }
  const code = randomCode(8);
  const now = Date.now();
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM pair_codes WHERE member_id = ? OR expires_at < ?`).bind(me.id, now),
    c.env.DB.prepare(`INSERT INTO pair_codes (code_hash, member_id, created_at, expires_at) VALUES (?, ?, ?, ?)`)
      .bind(await pairHash(c, code), me.id, now, now + PAIR_TTL),
  ]);
  const origin = new URL(c.req.url).origin;
  return c.json({ code, expiresAt: now + PAIR_TTL, url: `${origin}/?koppeln=${code}` } satisfies PairCode);
});

/** Neues Gerät mit Kopplungscode registrieren (öffentlich, begrenzt: 10 Versuche/Stunde je Anschluss, 60 insgesamt) */
app.post('/register/pair', async c => {
  const b = await body<{ code: string; deviceLabel: string }>(c);
  const code = normalizePair(b.code);
  if (code.length !== 8) return fail(c, 400, 'Bitte den 8-stelligen Kopplungscode eingeben.');
  if ((await throttled(c, 'pair', 10, HOUR)) || (await throttled(c, 'pair-all', 60, HOUR, true))) {
    return fail(c, 429, 'Zu viele Versuche. Bitte in einer Stunde erneut probieren.');
  }
  const row = await c.env.DB.prepare(
    `DELETE FROM pair_codes WHERE code_hash = ? AND expires_at > ? RETURNING member_id`,
  ).bind(await pairHash(c, code), Date.now()).first<{ member_id: string }>();
  const member = row && await c.env.DB.prepare(`SELECT * FROM members WHERE id = ? AND active = 1 AND role = 'admin'`)
    .bind(row.member_id).first<MemberRow>();
  if (!member) return fail(c, 403, 'Kopplungscode falsch oder abgelaufen – am angemeldeten Gerät einen neuen erzeugen.');
  const already = await currentDevice(c);
  if (already && already.member_id === member.id) return c.json(toMe(member)); // schon gekoppelt
  if (already) return fail(c, 409, `Dieses Gerät ist bereits für ${already.name} registriert – dort zuerst abmelden.`);
  if (!(await registerDevice(c, member.id, deviceLabel(c, b.deviceLabel), 'add'))) {
    return fail(c, 409, `Höchstens ${MAX_ADMIN_DEVICES} Geräte – zuerst ein altes Gerät abmelden.`);
  }
  return c.json(toMe(member));
});

/** Aktuelle Einsätze aus BlaulichtSMS (nur Anzeige – alarmiert wird weiter über BlaulichtSMS) */
app.get('/einsatz', async c => {
  try {
    const status = await einsatzStatus(c.env);
    // frisch von BlaulichtSMS geholt → ins Einsatzarchiv übernehmen (im Hintergrund, nur Änderungen werden geschrieben)
    if (Date.now() - status.fetchedAt < 3000 && status.alarms.length) {
      try {
        c.executionCtx.waitUntil(archiveAlarms(c.env.DB, status.alarms).catch(() => {}));
      } catch {
        await archiveAlarms(c.env.DB, status.alarms).catch(() => {});
      }
    }
    return c.json(status);
  } catch (err) {
    if (err instanceof BlsError) return fail(c, 503, err.message);
    throw err;
  }
});

const liveCodeOf = (url: string) => (url.match(/\/l\/([A-Za-z0-9]+)/) ?? [])[1] ?? '';

/** Gehört das Mitglied zum Kommando? Admins immer, sonst Mitglieder der Gruppe „Kommandantschaft“ */
async function isCommand(c: C, user: Me): Promise<boolean> {
  if (user.role === 'admin') return true;
  const row = await c.env.DB.prepare(
    `SELECT 1 FROM member_groups mg JOIN groups g ON g.id = mg.group_id
     WHERE mg.member_id = ? AND lower(trim(g.name)) = 'kommandantschaft' LIMIT 1`,
  ).bind(user.id).first();
  return !!row;
}

/**
 * Einsatzkarte (Feuerwehr Einsatz Info): zwei Logins – Mannschaft und Kommando.
 * Der Server wählt den passenden Link: Kommando (Admins + Gruppe Kommandantschaft) bekommt den Kommando-Login,
 * alle anderen den Mannschafts-Login. Den Kommando-Code bekommt ein anderes Gerät nie zu sehen.
 */
app.get('/settings', async c => {
  const user = c.get('user');
  const { results } = await c.env.DB.prepare(`SELECT key, value FROM settings WHERE key IN ('liveUrl', 'liveUrlCommand')`)
    .all<{ key: string; value: string }>();
  const crew = results.find(r => r.key === 'liveUrl')?.value ?? '';
  const command = results.find(r => r.key === 'liveUrlCommand')?.value ?? '';
  const useCommand = !!command && (await isCommand(c, user));
  const out: Settings = { liveUrl: liveView(useCommand ? command : crew), liveLogin: useCommand ? 'command' : 'crew' };
  if (user.role === 'admin') {
    out.liveCode = liveCodeOf(crew);
    out.liveCodeCommand = liveCodeOf(command);
  }
  return c.json(out);
});

/**
 * Einsatzkarte ohne „Schnellstart“-Fenster (Kommando-Login zeigt es sonst bei jedem Öffnen über der Karte):
 * Feuerwehr Einsatz Info kennt dafür in der Kartenansicht (c=…) den Schalter qsw („Schnellstart Fenster“, 0 = aus).
 * Wird beim Ausliefern ergänzt – so gilt es auch für schon gespeicherte Links. Eine eigene Angabe qsw bleibt.
 */
function liveView(url: string): string {
  if (!url) return url;
  const m = url.match(/([?&]c=)([^&#]*)/);
  if (!m) return `${url}${url.includes('?') ? '&' : '?'}c={qsw:0}`;
  let raw = m[2];
  let encoded = false;
  try {
    const dec = decodeURIComponent(raw);
    encoded = dec !== raw;
    raw = dec;
  } catch {
    return url;
  }
  const v = raw.trim();
  if (!v.startsWith('{') || !v.endsWith('}') || /[{,]qsw:/.test(v)) return url;
  const next = v === '{}' ? '{qsw:0}' : `${v.slice(0, -1)},qsw:0}`;
  return url.replace(m[0], m[1] + (encoded ? encodeURIComponent(next) : next));
}

/** Login-Code (oder ganzer Link) → Link mit der gewohnten Kartenansicht; '' = löschen, null = ungültig */
function readLiveInput(v: unknown): string | null {
  const input = str(v, 2000);
  if (!input) return '';
  if (/^[A-Za-z0-9]{4,40}$/.test(input)) return liveUrlFromCode(input);
  try {
    const u = new URL(input);
    if (u.protocol === 'https:' && u.hostname === LIVE_HOST && liveCodeOf(u.pathname)) return input;
  } catch {
    /* ungültig */
  }
  return null;
}

/**
 * Feuerwehr Einsatz Info: Admin trägt die Login-Codes ein (oder ganze Links).
 * liveCode = Mannschafts-Login (Pflicht), liveCodeCommand = Kommando-Login (optional, leer = alle mit Mannschafts-Login).
 */
app.put('/settings', requireAdmin, async c => {
  const b = await body<{ liveUrl: string; liveCode: string; liveCodeCommand: string }>(c);
  const stmts: D1PreparedStatement[] = [];
  const bad = `Bitte den Login-Code (nur Buchstaben und Ziffern) oder einen Link ${LIVE_BASE}… eingeben`;
  const current = (await c.env.DB.prepare(`SELECT key, value FROM settings WHERE key IN ('liveUrl', 'liveUrlCommand')`)
    .all<{ key: string; value: string }>()).results;
  let newCrew = current.find(r => r.key === 'liveUrl')?.value ?? '';
  let newCommand = current.find(r => r.key === 'liveUrlCommand')?.value ?? '';
  if (b.liveCode !== undefined || b.liveUrl !== undefined) {
    const crew = readLiveInput(b.liveCode ?? b.liveUrl);
    if (!crew) return fail(c, 400, bad);
    newCrew = crew;
    stmts.push(c.env.DB.prepare(`INSERT OR REPLACE INTO settings VALUES ('liveUrl', ?)`).bind(crew));
  }
  if (b.liveCodeCommand !== undefined) {
    const command = readLiveInput(b.liveCodeCommand);
    if (command === null) return fail(c, 400, `Kommando-Login: ${bad}`);
    newCommand = command;
  }
  if (newCrew && newCommand && liveCodeOf(newCrew) === liveCodeOf(newCommand)) {
    return fail(c, 400, 'Mannschafts- und Kommando-Login sind gleich – bitte zwei verschiedene Codes eintragen (oder den Kommando-Login leer lassen)');
  }
  if (b.liveCodeCommand !== undefined) {
    const command = newCommand;
    stmts.push(command
      ? c.env.DB.prepare(`INSERT OR REPLACE INTO settings VALUES ('liveUrlCommand', ?)`).bind(command)
      : c.env.DB.prepare(`DELETE FROM settings WHERE key = 'liveUrlCommand'`));
  }
  if (!stmts.length) return fail(c, 400, bad);
  await c.env.DB.batch(stmts);
  const { results } = await c.env.DB.prepare(`SELECT key, value FROM settings WHERE key IN ('liveUrl', 'liveUrlCommand')`)
    .all<{ key: string; value: string }>();
  const crew = results.find(r => r.key === 'liveUrl')?.value ?? '';
  const command = results.find(r => r.key === 'liveUrlCommand')?.value ?? '';
  return c.json({ liveUrl: liveView(command || crew), liveLogin: command ? 'command' : 'crew', liveCode: liveCodeOf(crew), liveCodeCommand: liveCodeOf(command) } satisfies Settings);
});

// ---------- Ausbildung

async function allowedCategories(c: C): Promise<string[] | null> {
  const me = c.get('user');
  if (me.role === 'admin') return null;
  const row = await c.env.DB.prepare(`SELECT quiz_access FROM members WHERE id = ?`).bind(me.id).first<{ quiz_access: string | null }>();
  return parseAccess(row?.quiz_access ?? null);
}

app.get('/quiz/categories', async c => {
  const allowed = await allowedCategories(c);
  const { results } = await c.env.DB.prepare(
    `SELECT category AS name, COUNT(*) AS count FROM quiz_questions GROUP BY category ORDER BY MIN(id)`,
  ).all<QuizCategory>();
  return c.json(allowed ? results.filter(r => allowed.includes(r.name)) : results);
});

app.get('/quiz/questions', async c => {
  const category = c.req.query('category') ?? '';
  const allowed = await allowedCategories(c);
  if (allowed && !allowed.includes(category)) return fail(c, 403, 'Kategorie nicht freigegeben');
  const { results } = await c.env.DB.prepare(
    `SELECT id, question, answers, correct, explanation FROM quiz_questions WHERE category = ? ORDER BY position`,
  )
    .bind(category)
    .all<Omit<QuizQuestion, 'answers'> & { answers: string }>();
  return c.json(results.map(q => ({ ...q, answers: JSON.parse(q.answers) as string[] })));
});

app.post('/quiz/results', async c => {
  const b = await body<{ category: string; score: number; total: number }>(c);
  const total = Math.trunc(Number(b.total));
  const score = Math.trunc(Number(b.score));
  const category = str(b.category, 80);
  if (!category || !(total > 0) || !(score >= 0) || score > total) return fail(c, 400, 'Ungültiges Ergebnis');
  await c.env.DB.prepare(`INSERT INTO quiz_results (member_id, category, score, total, created_at) VALUES (?, ?, ?, ?, ?)`)
    .bind(c.get('user').id, category, score, total, Date.now())
    .run();
  return c.json({ ok: true });
});

app.get('/quiz/stats', requireAdmin, async c => {
  const { results } = await c.env.DB.prepare(
    `SELECT m.id AS memberId, m.name, r.category, COUNT(*) AS count,
            ROUND(AVG(100.0 * r.score / r.total)) AS average
     FROM quiz_results r JOIN members m ON m.id = r.member_id
     GROUP BY m.id, r.category ORDER BY m.name, r.category`,
  ).all<{ memberId: string; name: string; category: string; count: number; average: number }>();

  const byMember = new Map<string, QuizStatsMember>();
  for (const r of results) {
    const m = byMember.get(r.memberId) ?? { memberId: r.memberId, name: r.name, quizCount: 0, average: 0, categories: [] };
    m.categories.push({ category: r.category, average: r.average, count: r.count });
    m.average = (m.average * m.quizCount + r.average * r.count) / (m.quizCount + r.count);
    m.quizCount += r.count;
    byMember.set(r.memberId, m);
  }
  return c.json([...byMember.values()].map(m => ({ ...m, average: Math.round(m.average) })));
});

// ---------- Administration: Mitglieder, Geräte, QR-Code

app.get('/members', async c => {
  const { results } = await c.env.DB.prepare(
    `SELECT m.*, d.label AS device_label, d.created_at AS device_created, d.last_seen AS device_seen,
            (SELECT COUNT(*) FROM devices x WHERE x.member_id = m.id) AS device_count,
            l.first_name, l.last_name, l.pass_number,
            (SELECT GROUP_CONCAT(g.group_id) FROM member_groups g WHERE g.member_id = m.id) AS group_ids,
            (SELECT p.phone FROM member_phone p WHERE p.member_id = m.id) AS phone,
            (SELECT COUNT(*) FROM quiz_results r WHERE r.member_id = m.id) AS quiz_count
     FROM members m
     LEFT JOIN devices d ON d.id = (SELECT x.id FROM devices x WHERE x.member_id = m.id ORDER BY x.last_seen DESC LIMIT 1)
     LEFT JOIN member_login l ON l.member_id = m.id
     ORDER BY m.name`,
  ).all<MemberRow & {
    device_label: string | null; device_created: number | null; device_seen: number | null; device_count: number; quiz_count: number; last_login: number | null;
    first_name: string | null; last_name: string | null; pass_number: string | null; group_ids: string | null; phone: string | null;
  }>();
  const members: Member[] = results.map(r => ({
    ...toMe(r),
    lastSeen: Math.max(r.device_seen ?? 0, r.last_login ?? 0) || null,
    firstName: r.first_name ?? r.name.split(' ').slice(0, -1).join(' '),
    lastName: r.last_name ?? r.name.split(' ').slice(-1).join(''),
    passNumber: r.pass_number,
    active: !!r.active,
    quizAccess: parseAccess(r.quiz_access),
    createdAt: r.created_at,
    device: r.device_created ? { label: r.device_label ?? '', createdAt: r.device_created, lastSeen: r.device_seen ?? r.device_created } : null,
    deviceCount: r.device_count,
    quizCount: r.quiz_count,
    groups: r.group_ids ? r.group_ids.split(',') : [],
    phone: r.phone,
  }));
  // nach Nachname, dann Vorname (ä wie ae – wie im Telefonbuch)
  const key = (m: Member) => `${foldName(m.lastName)}\u0000${foldName(m.firstName)}`;
  members.sort((a, b) => Number(b.active) - Number(a.active) || (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  return c.json(members);
});

/** Telefonnummer prüfen: leer = keine; sonst 6–15 Ziffern (international) */
function readPhone(v: unknown): string | null | 'invalid' {
  if (v === undefined) return null;
  const raw = str(v, 40);
  if (!raw) return '';
  const p = normalizePhone(raw);
  return p.length >= 6 && p.length <= 15 ? p : 'invalid';
}

/** Gruppen-IDs prüfen: nur vorhandene Gruppen, ohne Doppelte */
async function validGroups(c: C, v: unknown): Promise<string[] | null> {
  if (!Array.isArray(v)) return null;
  const { results } = await c.env.DB.prepare(`SELECT id FROM groups`).all<{ id: string }>();
  const known = new Set(results.map(g => g.id));
  return [...new Set(v.map(x => str(x, 40)))].filter(g => known.has(g));
}

/** Vorname, Nachname, Feuerwehrpassnummer prüfen und vereinheitlichen; Fehlertext oder Werte */
function readLogin(b: { firstName?: unknown; lastName?: unknown; passNumber?: unknown }) {
  const firstName = str(b.firstName, 60).replace(/\s+/g, ' ');
  const lastName = str(b.lastName, 60).replace(/\s+/g, ' ');
  const passNumber = normalizePass(str(b.passNumber, 40));
  if (!firstName || !lastName) return 'Vorname und Nachname angeben';
  if (!PASS_RULE.test(passNumber)) return 'Feuerwehrpassnummer angeben (3–20 Buchstaben/Ziffern)';
  return { firstName, lastName, passNumber };
}

/** Ist die Passnummer schon bei einem anderen Mitglied hinterlegt? Liefert dessen Namen */
async function passTakenBy(c: C, pass: string, exceptId = ''): Promise<string | null> {
  const row = await c.env.DB.prepare(
    `SELECT m.name FROM member_login l JOIN members m ON m.id = l.member_id WHERE l.pass_number = ? AND l.member_id <> ?`,
  ).bind(pass, exceptId).first<{ name: string }>();
  return row?.name ?? null;
}

app.post('/members', async c => {
  const b = await body<{ firstName: string; lastName: string; passNumber: string; rank: string; groups: string[]; phone: string }>(c);
  const login = readLogin(b);
  if (typeof login === 'string') return fail(c, 400, login);
  const taken = await passTakenBy(c, login.passNumber);
  if (taken) return fail(c, 409, `Diese Feuerwehrpassnummer ist schon bei ${taken} hinterlegt`);
  const phone = readPhone(b.phone);
  if (phone === 'invalid') return fail(c, 400, 'Telefonnummer ungültig');
  const id = randomHex(8);
  // Neue Mitglieder sind immer "Mitglied" – die Admin-Rolle vergibt ein Admin danach
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO members (id, name, rank, role, pin_hash, created_at) VALUES (?, ?, ?, 'member', '', ?)`)
      .bind(id, `${login.firstName} ${login.lastName}`, str(b.rank, 60) || 'Feuerwehrmann/-frau', Date.now()),
    c.env.DB.prepare(`INSERT INTO member_login VALUES (?, ?, ?, ?)`).bind(id, login.firstName, login.lastName, login.passNumber),
    ...((await validGroups(c, b.groups)) ?? []).map(g => c.env.DB.prepare(`INSERT INTO member_groups VALUES (?, ?)`).bind(id, g)),
    ...(phone ? [c.env.DB.prepare(`INSERT INTO member_phone VALUES (?, ?)`).bind(id, phone)] : []),
  ]);
  return c.json({ id });
});

/** Mehrere Mitglieder auf einmal anlegen (z. B. aus einer Excel-Liste eingefügt) */
app.post('/members/import', async c => {
  const b = await body<{ rows: ImportRow[] }>(c);
  const rows = Array.isArray(b.rows) ? b.rows.slice(0, 300) : [];
  if (!rows.length) return fail(c, 400, 'Keine Zeilen');
  const { results } = await c.env.DB.prepare(
    `SELECT l.pass_number, l.first_name, l.last_name, m.id, m.name FROM member_login l JOIN members m ON m.id = l.member_id`,
  ).all<{ pass_number: string; first_name: string; last_name: string; id: string; name: string }>();
  const holder = new Map(results.map(r => [r.pass_number, r]));
  const knownGroups = new Set((await c.env.DB.prepare(`SELECT id FROM groups`).all<{ id: string }>()).results.map(g => g.id));
  const out: ImportResult = { created: 0, updated: 0, skipped: [] };
  const sameName = (a: string, b: string) => {
    const x = foldName(a), y = foldName(b);
    return x === y || x.split(' ')[0] === y || y.split(' ')[0] === x;
  };
  const stmts: D1PreparedStatement[] = [];
  const now = Date.now();
  rows.forEach((row, i) => {
    const login = readLogin(row ?? {});
    const name = `${str(row?.firstName, 60)} ${str(row?.lastName, 60)}`.trim() || '–';
    if (typeof login === 'string') return out.skipped.push({ line: i + 1, name, reason: login });
    const taken = holder.get(login.passNumber);
    if (taken) {
      // dieselbe Person schon angelegt → nur die Zuteilung ergänzen (nie etwas wegnehmen)
      const groups = [...new Set(Array.isArray(row.groups) ? row.groups : [])].filter(g => knownGroups.has(g));
      if (sameName(taken.first_name, login.firstName) && foldName(taken.last_name) === foldName(login.lastName)) {
        if (groups.length) {
          stmts.push(...groups.map(g => c.env.DB.prepare(`INSERT OR IGNORE INTO member_groups VALUES (?, ?)`).bind(taken.id, g)));
          out.updated!++;
        } else out.skipped.push({ line: i + 1, name, reason: 'schon angelegt' });
        return;
      }
      return out.skipped.push({ line: i + 1, name, reason: `Passnummer schon bei ${taken.name}` });
    }
    const id = randomHex(8);
    const full = `${login.firstName} ${login.lastName}`;
    holder.set(login.passNumber, { pass_number: login.passNumber, first_name: login.firstName, last_name: login.lastName, id, name: full });
    stmts.push(
      c.env.DB.prepare(`INSERT INTO members (id, name, rank, role, pin_hash, created_at) VALUES (?, ?, ?, 'member', '', ?)`)
        .bind(id, full, str(row.rank, 60) || 'Feuerwehrmann/-frau', now),
      c.env.DB.prepare(`INSERT INTO member_login VALUES (?, ?, ?, ?)`).bind(id, login.firstName, login.lastName, login.passNumber),
      ...[...new Set(Array.isArray(row.groups) ? row.groups : [])].filter(g => knownGroups.has(g))
        .map(g => c.env.DB.prepare(`INSERT INTO member_groups VALUES (?, ?)`).bind(id, g)),
      ...((p => (p && p !== 'invalid' ? [c.env.DB.prepare(`INSERT INTO member_phone VALUES (?, ?)`).bind(id, p)] : []))(readPhone(row.phone))),
    );
    out.created++;
  });
  if (stmts.length) await c.env.DB.batch(stmts);
  return c.json(out);
});

app.patch('/members/:id', async c => {
  const id = c.req.param('id');
  const b = await body<{
    firstName: string; lastName: string; passNumber: string; rank: string; role: Role; aiAccess: boolean;
    quizAccess: string[] | null; active: boolean; groups: string[]; phone: string;
  }>(c);
  const me = c.get('user');
  const sets: string[] = [];
  const vals: unknown[] = [];
  const set = (col: string, v: unknown) => { sets.push(`${col} = ?`); vals.push(v); };

  const exists = await c.env.DB.prepare(`SELECT 1 FROM members WHERE id = ?`).bind(id).first();
  if (!exists) return fail(c, 404, 'Mitglied nicht gefunden');

  let login: { firstName: string; lastName: string; passNumber: string } | null = null;
  if (b.firstName !== undefined || b.lastName !== undefined || b.passNumber !== undefined) {
    const current = await c.env.DB.prepare(`SELECT first_name, last_name, pass_number FROM member_login WHERE member_id = ?`)
      .bind(id).first<{ first_name: string; last_name: string; pass_number: string }>();
    const checked = readLogin({
      firstName: b.firstName ?? current?.first_name, lastName: b.lastName ?? current?.last_name, passNumber: b.passNumber ?? current?.pass_number,
    });
    if (typeof checked === 'string') return fail(c, 400, checked);
    const taken = await passTakenBy(c, checked.passNumber, id);
    if (taken) return fail(c, 409, `Diese Feuerwehrpassnummer ist schon bei ${taken} hinterlegt`);
    login = checked;
    set('name', `${checked.firstName} ${checked.lastName}`);
  }
  if (b.rank !== undefined) set('rank', str(b.rank, 60));
  if (b.role !== undefined) {
    if (id === me.id && b.role !== 'admin') return fail(c, 400, 'Du kannst dir die Admin-Rolle nicht selbst entziehen');
    set('role', b.role === 'admin' ? 'admin' : 'member');
  }
  if (b.aiAccess !== undefined) set('ai_access', b.aiAccess ? 1 : 0);
  if (b.quizAccess !== undefined) {
    set('quiz_access', Array.isArray(b.quizAccess) ? JSON.stringify(b.quizAccess.map(x => str(x, 80))) : null);
  }
  if (b.active !== undefined) {
    if (id === me.id && !b.active) return fail(c, 400, 'Du kannst dich nicht selbst deaktivieren');
    set('active', b.active ? 1 : 0);
  }
  const groupIds = b.groups !== undefined ? await validGroups(c, b.groups) : null;
  const phone = readPhone(b.phone);
  if (phone === 'invalid') return fail(c, 400, 'Telefonnummer ungültig');
  if (!sets.length && !groupIds && phone === null) return fail(c, 400, 'Keine Änderung');

  const stmts = sets.length ? [c.env.DB.prepare(`UPDATE members SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, id)] : [];
  if (login) {
    stmts.push(c.env.DB.prepare(`INSERT OR REPLACE INTO member_login VALUES (?, ?, ?, ?)`)
      .bind(id, login.firstName, login.lastName, login.passNumber));
  }
  if (phone !== null) {
    stmts.push(phone
      ? c.env.DB.prepare(`INSERT OR REPLACE INTO member_phone VALUES (?, ?)`).bind(id, phone)
      : c.env.DB.prepare(`DELETE FROM member_phone WHERE member_id = ?`).bind(id));
  }
  if (groupIds) {
    stmts.push(c.env.DB.prepare(`DELETE FROM member_groups WHERE member_id = ?`).bind(id));
    for (const g of groupIds) stmts.push(c.env.DB.prepare(`INSERT INTO member_groups VALUES (?, ?)`).bind(id, g));
  }
  if (b.active === false) {
    stmts.push(c.env.DB.prepare(`DELETE FROM devices WHERE member_id = ?`).bind(id));
    stmts.push(c.env.DB.prepare(`DELETE FROM push_subs WHERE member_id = ?`).bind(id));
    stmts.push(c.env.DB.prepare(`DELETE FROM pair_codes WHERE member_id = ?`).bind(id));
  }
  if (b.role !== undefined && b.role !== 'admin') {
    // kein Admin mehr: nur das zuletzt benutzte Gerät behalten, offene Kopplungscodes verfallen
    stmts.push(c.env.DB.prepare(
      `DELETE FROM devices WHERE member_id = ? AND id <> COALESCE((SELECT id FROM devices WHERE member_id = ? ORDER BY last_seen DESC LIMIT 1), '')`,
    ).bind(id, id));
    stmts.push(c.env.DB.prepare(ORPHAN_SUBS));
    stmts.push(c.env.DB.prepare(`DELETE FROM pair_codes WHERE member_id = ?`).bind(id));
  }
  await c.env.DB.batch(stmts);
  return c.json({ ok: true });
});

/** Registrierte Geräte eines Mitglieds entfernen (Handy verloren, neues Handy, falsche Registrierung) – bei Admins alle */
app.delete('/members/:id/device', async c => {
  const id = c.req.param('id');
  if (id === c.get('user').id) return fail(c, 400, 'Dein eigenes Gerät meldest du unter „Mein Konto“ ab');
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM push_subs WHERE member_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM devices WHERE member_id = ?`).bind(id),
  ]);
  return c.json({ ok: true });
});

app.delete('/members/:id', async c => {
  const id = c.req.param('id');
  if (id === c.get('user').id) return fail(c, 400, 'Du kannst dich nicht selbst löschen');
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM push_subs WHERE member_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM member_groups WHERE member_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM member_phone WHERE member_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM reset_requests WHERE member_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM pair_codes WHERE member_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM devices WHERE member_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM member_login WHERE member_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM quiz_results WHERE member_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM members WHERE id = ?`).bind(id),
  ]);
  return c.json({ ok: true });
});

// ---------- Termine (alle lesen, Admins pflegen)

interface EventRow {
  id: string; title: string; category: string; starts_at: number; ends_at: number | null; all_day: number;
  location: string; description: string; created_by: string; updated_at: number; silent?: number;
}
const toEvent = (r: EventRow, groups: string[] = []): EventItem => ({
  id: r.id, title: r.title, category: r.category, startsAt: r.starts_at, endsAt: r.ends_at, allDay: !!r.all_day,
  location: r.location, description: r.description, groups, silent: !!r.silent, createdBy: r.created_by, updatedAt: r.updated_at,
});
/** Noch nicht verschickte Erinnerungen und „Termin geändert“-Nachrichten eines Termins verwerfen
 *  (Termin gelöscht oder auf „nur im Kalender“ gestellt). Die ID ist hex – keine LIKE-Platzhalter. */
const dropQueuedStmt = (db: D1Database, id: string) =>
  db.prepare(`DELETE FROM push_queue WHERE payload LIKE ?`).bind(`%"tag":"event-${id}"%`);
/** „Nur im Kalender“ (niemand wird benachrichtigt) setzen oder aufheben */
const silentStmt = (db: D1Database, id: string, silent: boolean) => silent
  ? db.prepare(`INSERT OR IGNORE INTO event_silent (event_id) VALUES (?)`).bind(id)
  : db.prepare(`DELETE FROM event_silent WHERE event_id = ?`).bind(id);

/** Prüft und normalisiert die Eingaben eines Termins; Fehlertext oder Werte */
function readEvent(b: Partial<EventItem>): string | Omit<EventItem, 'id' | 'createdBy' | 'updatedAt' | 'groups'> {
  const title = str(b.title, 120);
  const startsAt = Number(b.startsAt);
  const endsAt = b.endsAt == null || b.endsAt === ('' as unknown) ? null : Number(b.endsAt);
  if (!title) return 'Titel fehlt';
  if (!Number.isFinite(startsAt) || startsAt <= 0) return 'Beginn fehlt';
  if (endsAt !== null && (!Number.isFinite(endsAt) || endsAt < startsAt)) return 'Ende liegt vor dem Beginn';
  const category = (EVENT_CATEGORIES as readonly string[]).includes(str(b.category)) ? str(b.category) : 'Sonstiges';
  return {
    title, category, startsAt, endsAt, allDay: !!b.allDay,
    location: str(b.location, 200), description: str(b.description, 2000),
  };
}

app.get('/events', async c => {
  // Zeitraum kommt vom Gerät (Ortszeit): from = ab (Standard: heute), to = bis ausschließlich (z. B. Jahresansicht)
  const from = Number(c.req.query('from')) || Date.now() - DAY;
  const since = c.req.query('past') === '1' ? from - 365 * DAY : from;
  const to = Number(c.req.query('to')) || Number.MAX_SAFE_INTEGER;
  const { results } = await c.env.DB.prepare(
    `SELECT e.*, EXISTS (SELECT 1 FROM event_silent s WHERE s.event_id = e.id) AS silent FROM events e
     WHERE e.starts_at >= ? AND COALESCE(e.ends_at, e.starts_at) >= ? AND e.starts_at < ? ORDER BY e.starts_at LIMIT 1000`,
  ).bind(since - 62 * DAY, since, to).all<EventRow>(); // mehrtägige Termine bis 2 Monate; der Index begrenzt nach unten
  const { results: eg } = await c.env.DB.prepare(
    `SELECT g.event_id, g.group_id FROM event_groups g JOIN events e ON e.id = g.event_id
     WHERE e.starts_at >= ? AND COALESCE(e.ends_at, e.starts_at) >= ? AND e.starts_at < ?`,
  ).bind(since - 62 * DAY, since, to).all<{ event_id: string; group_id: string }>();
  const byEvent = new Map<string, string[]>();
  for (const x of eg) byEvent.set(x.event_id, [...(byEvent.get(x.event_id) ?? []), x.group_id]);
  // Termine für bestimmte Gruppen sehen nur deren Mitglieder (Administratoren sehen alle, sie pflegen die Termine)
  const me = c.get('user');
  const mine = me.role === 'admin' ? null : new Set((await c.env.DB.prepare(`SELECT group_id FROM member_groups WHERE member_id = ?`)
    .bind(me.id).all<{ group_id: string }>()).results.map(r => r.group_id));
  const pub = mine ? await publicGroups(c) : new Set<string>();
  const visible = results.filter(r => {
    const groups = byEvent.get(r.id) ?? [];
    // sichtbar: Termin für alle, für eine eigene Gruppe oder für eine Gruppe, deren Termine alle sehen (z. B. Einsatzgruppe)
    return !mine || !groups.length || groups.some(g => mine.has(g) || pub.has(g));
  });
  return c.json(visible.map(r => toEvent(r, byEvent.get(r.id))));
});

/** Serie anlegen: gleicher Termin an mehreren Tagen (z. B. Monatsübung jeden 1. Freitag) */
app.post('/events/series', requireAdmin, async c => {
  const b = await body<EventItem & { starts: number[]; notifyNow?: boolean }>(c);
  const e = readEvent(b);
  if (typeof e === 'string') return fail(c, 400, e);
  const groups = (await validGroups(c, b.groups)) ?? [];
  const silent = !groups.length && b.silent === true; // nur im Kalender – niemand wird benachrichtigt
  const days = await getRemindDays(c.env.DB);
  const starts = Array.isArray(b.starts) ? [...new Set(b.starts.map(Number))].filter(n => Number.isFinite(n) && n > 0) : [];
  if (!starts.length) return fail(c, 400, 'Keine Termine in der Serie');
  if (starts.length > 120) return fail(c, 400, 'Höchstens 120 Termine auf einmal');
  const duration = e.endsAt === null ? null : e.endsAt - e.startsAt;
  const now = Date.now();
  const by = c.get('user').name;
  await c.env.DB.batch(starts.flatMap(s => {
    const id = randomHex(8);
    return [
      c.env.DB.prepare(
        `INSERT INTO events (id, title, category, starts_at, ends_at, all_day, location, description, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(id, e.title, e.category, s, duration === null ? null : s + duration, e.allDay ? 1 : 0, e.location, e.description, by, now, now),
      ...groups.map(g => c.env.DB.prepare(`INSERT INTO event_groups VALUES (?, ?)`).bind(id, g)),
      ...(silent ? [silentStmt(c.env.DB, id, true)] : []),
      markReminder(c.env.DB, id, s, days),
    ];
  }));
  let notified = 0;
  if (b.notifyNow && !silent) {
    const first = Math.min(...starts);
    notified = await enqueue(c.env.DB, eventAudience(groups, await readPublicGroups(c.env.DB)), {
      title: `Neue Termine: ${e.title}`,
      body: `${starts.length} Termine ab ${eventLine({ title: '', starts_at: first, all_day: e.allDay ? 1 : 0, location: e.location }).replace(/^ · /, '')}`,
      url: '/#termine', tag: `series-${now}`,
    });
    await processQueue(c.env.DB, new URL(c.req.url).origin);
  }
  return c.json({ created: starts.length, notified });
});

/** „Push sofort versenden“: Termin-Info an die Zielgruppen, erste Portion gleich senden */
async function notifyEvent(c: C, id: string, e: { title: string; startsAt: number; allDay: boolean; location: string }, groups: string[], changed: boolean) {
  // wer den Termin sieht, bekommt die Nachricht (Gruppen, deren Termine alle sehen → an alle)
  const n = await enqueue(c.env.DB, eventAudience(groups, await readPublicGroups(c.env.DB)), {
    title: changed ? 'Termin geändert' : 'Neuer Termin',
    body: eventLine({ title: e.title, starts_at: e.startsAt, all_day: e.allDay ? 1 : 0, location: e.location }),
    url: '/#termine', tag: `event-${id}`,
  });
  await processQueue(c.env.DB, new URL(c.req.url).origin);
  return n;
}

app.post('/events', requireAdmin, async c => {
  const b = await body<EventItem & { notifyNow?: boolean }>(c);
  const e = readEvent(b);
  if (typeof e === 'string') return fail(c, 400, e);
  const groups = (await validGroups(c, b.groups)) ?? [];
  const silent = !groups.length && b.silent === true; // nur im Kalender – niemand wird benachrichtigt
  const id = randomHex(8);
  const now = Date.now();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO events (id, title, category, starts_at, ends_at, all_day, location, description, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, e.title, e.category, e.startsAt, e.endsAt, e.allDay ? 1 : 0, e.location, e.description, c.get('user').name, now, now),
    ...groups.map(g => c.env.DB.prepare(`INSERT INTO event_groups VALUES (?, ?)`).bind(id, g)),
    ...(silent ? [silentStmt(c.env.DB, id, true)] : []),
    markReminder(c.env.DB, id, e.startsAt, await getRemindDays(c.env.DB)),
  ]);
  const notified = b.notifyNow && !silent && e.startsAt > now - DAY ? await notifyEvent(c, id, e, groups, false) : 0;
  return c.json({ id, notified });
});

app.put('/events/:id', requireAdmin, async c => {
  const b = await body<EventItem & { notifyNow?: boolean }>(c);
  const e = readEvent(b);
  if (typeof e === 'string') return fail(c, 400, e);
  const id = c.req.param('id');
  const groups = await validGroups(c, b.groups);
  const res = await c.env.DB.prepare(
    `UPDATE events SET title = ?, category = ?, starts_at = ?, ends_at = ?, all_day = ?, location = ?, description = ?, updated_at = ?
     WHERE id = ?`,
  ).bind(e.title, e.category, e.startsAt, e.endsAt, e.allDay ? 1 : 0, e.location, e.description, Date.now(), id).run();
  if (!res.meta.changes) return fail(c, 404, 'Termin nicht gefunden');
  const target = groups ?? (await c.env.DB.prepare(`SELECT group_id FROM event_groups WHERE event_id = ?`).bind(id)
    .all<{ group_id: string }>()).results.map(x => x.group_id);
  // „nur im Kalender“ gibt es nur ohne Zielgruppe; fehlt die Angabe (ältere App-Version), bleibt es, wie es war
  const silentIn = target.length ? false : typeof b.silent === 'boolean' ? b.silent : null;
  await c.env.DB.batch([
    ...(groups ? [
      c.env.DB.prepare(`DELETE FROM event_groups WHERE event_id = ?`).bind(id),
      ...groups.map(g => c.env.DB.prepare(`INSERT INTO event_groups VALUES (?, ?)`).bind(id, g)),
    ] : []),
    ...(silentIn === null ? [] : [silentStmt(c.env.DB, id, silentIn)]),
    ...(silentIn ? [dropQueuedStmt(c.env.DB, id)] : []),
    markReminder(c.env.DB, id, e.startsAt, await getRemindDays(c.env.DB)),
  ]);
  const silent = silentIn ?? !!(await c.env.DB.prepare(`SELECT 1 AS x FROM event_silent WHERE event_id = ?`).bind(id).first());
  const notified = b.notifyNow && !silent && e.startsAt > Date.now() - DAY ? await notifyEvent(c, id, e, target, true) : 0;
  return c.json({ ok: true, notified });
});

app.delete('/events/:id', requireAdmin, async c => {
  const id = c.req.param('id');
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM event_groups WHERE event_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM event_push WHERE event_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM plan_events WHERE event_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM event_silent WHERE event_id = ?`).bind(id),
    dropQueuedStmt(c.env.DB, id),
    c.env.DB.prepare(`DELETE FROM events WHERE id = ?`).bind(id),
  ]);
  return c.json({ ok: true });
});

// ---------- Sammel-Import von Terminen (Admin): aus dem Übungsplan-PDF oder einer CSV-Datei.
// Gelesen wird die Datei im Browser; hier kommen fertige Termine an. Wenige Abfragen + ein batch
// (Cloudflare Gratis-Tarif: höchstens 50 Abfragen pro Aufruf). Es wird keine Sofort-Benachrichtigung verschickt;
// die Erinnerung (Vorlaufzeit) kommt wie bei jedem Termin.

const foldTitle = (t: string) => t.toLowerCase().replace(/[^a-z0-9äöüß]+/g, '');
const planDeleteStmts = (db: D1Database, ids: string[]) => ids.flatMap(id => [
  db.prepare(`DELETE FROM event_groups WHERE event_id = ?`).bind(id),
  db.prepare(`DELETE FROM event_push WHERE event_id = ?`).bind(id),
  db.prepare(`DELETE FROM plan_events WHERE event_id = ?`).bind(id),
  db.prepare(`DELETE FROM event_silent WHERE event_id = ?`).bind(id),
  dropQueuedStmt(db, id),
  db.prepare(`DELETE FROM events WHERE id = ?`).bind(id),
]);

app.post('/admin/termine/import', async c => {
  const b = await body<{ events: EventImport[]; planYear?: number }>(c);
  if (!Array.isArray(b.events)) return fail(c, 400, 'Keine Termine');
  if (b.events.length > 400) return fail(c, 413, 'Höchstens 400 Termine auf einmal');
  const planYear = b.planYear === undefined ? null : Number(b.planYear);
  if (planYear !== null && (!Number.isInteger(planYear) || planYear < 2020 || planYear > 2100)) return fail(c, 400, 'Ungültiges Jahr');
  const list: Exclude<ReturnType<typeof readEvent>, string>[] = [];
  const groupsOf: string[][] = [];
  const knownGroups = new Set((await c.env.DB.prepare(`SELECT id FROM groups`).all<{ id: string }>()).results.map(g => g.id));
  for (const [i, raw] of b.events.entries()) {
    const e = readEvent(raw);
    if (typeof e === 'string') return fail(c, 400, `Termin ${i + 1}: ${e}`);
    list.push(e);
    groupsOf.push(Array.isArray(raw.groups) ? [...new Set(raw.groups.map(g => str(g, 40)))].filter(g => knownGroups.has(g)) : []);
  }
  const out: EventImportResult = { created: 0, skipped: 0, replaced: 0 };
  const stmts: D1PreparedStatement[] = [];
  // früher aus diesem Übungsplan übernommene Termine werden ersetzt
  const oldPlan = planYear === null ? [] : (await c.env.DB.prepare(`SELECT event_id FROM plan_events WHERE year = ?`).bind(planYear)
    .all<{ event_id: string }>()).results.map(r => r.event_id);
  stmts.push(...planDeleteStmts(c.env.DB, oldPlan));
  out.replaced = oldPlan.length;
  // vorhandene Termine im Zeitraum (für die Doppelten-Prüfung)
  const starts = list.map(e => e.startsAt);
  const existing = list.length ? (await c.env.DB.prepare(`SELECT id, title, starts_at FROM events WHERE starts_at BETWEEN ? AND ?`)
    .bind(Math.min(...starts), Math.max(...starts)).all<{ id: string; title: string; starts_at: number }>()).results
    .filter(r => !oldPlan.includes(r.id)) : [];
  const seen = new Set(existing.map(r => `${r.starts_at}|${foldTitle(r.title)}`));
  const busy = new Set(existing.map(r => r.starts_at));
  const days = await getRemindDays(c.env.DB);
  const now = Date.now();
  const author = c.get('user').name;
  list.forEach((e, i) => {
    const key = `${e.startsAt}|${foldTitle(e.title)}`;
    // gleicher Termin schon da – beim Übungsplan zählt auch ein selbst angelegter Termin zur selben Zeit
    if (seen.has(key) || (planYear !== null && busy.has(e.startsAt) && !e.allDay)) { out.skipped++; return; }
    seen.add(key);
    const id = randomHex(8);
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO events (id, title, category, starts_at, ends_at, all_day, location, description, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(id, e.title, e.category, e.startsAt, e.endsAt, e.allDay ? 1 : 0, e.location, e.description, author, now, now),
      ...groupsOf[i].map(g => c.env.DB.prepare(`INSERT INTO event_groups VALUES (?, ?)`).bind(id, g)),
      markReminder(c.env.DB, id, e.startsAt, days),
      ...(planYear !== null ? [c.env.DB.prepare(`INSERT INTO plan_events VALUES (?, ?)`).bind(id, planYear)] : []),
    );
    out.created++;
  });
  if (stmts.length) await c.env.DB.batch(stmts);
  return c.json(out);
});

/** Wie viele Termine wurden aus dem Übungsplan eines Jahres übernommen? */
app.get('/admin/termine/plan/:year', async c => {
  const row = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM plan_events WHERE year = ?`).bind(Number(c.req.param('year'))).first<{ n: number }>();
  return c.json({ count: row?.n ?? 0 });
});

/** Aus dem Übungsplan übernommene Termine wieder entfernen */
app.delete('/admin/termine/plan/:year', async c => {
  const ids = (await c.env.DB.prepare(`SELECT event_id FROM plan_events WHERE year = ?`).bind(Number(c.req.param('year')))
    .all<{ event_id: string }>()).results.map(r => r.event_id);
  if (ids.length) await c.env.DB.batch(planDeleteStmts(c.env.DB, ids));
  return c.json({ removed: ids.length });
});

// ---------------------------------------------------------------- Nachrichten an alle (Push, nur Administratoren)

type BroadcastRow = { id: string; title: string; body: string; groups_json: string; sent_by: string; sent_at: number; devices: number };
const toBroadcast = (r: BroadcastRow): Broadcast => {
  let groups: string[] = [];
  try { groups = JSON.parse(r.groups_json); } catch { /* leer = alle */ }
  return { id: r.id, title: r.title, body: r.body, groups, sentBy: r.sent_by, sentAt: r.sent_at, devices: r.devices };
};

/** Protokoll und wie viele Mitglieder Benachrichtigungen eingeschaltet haben (gesamt und je Gruppe) */
app.get('/admin/nachrichten', async c => {
  const [log, totals, byGroup] = await c.env.DB.batch([
    c.env.DB.prepare(`SELECT * FROM broadcasts ORDER BY sent_at DESC LIMIT 30`),
    c.env.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM members WHERE active = 1) AS members,
              (SELECT COUNT(DISTINCT s.member_id) FROM push_subs s JOIN members m ON m.id = s.member_id AND m.active = 1) AS push_members`,
    ),
    c.env.DB.prepare(
      `SELECT g.group_id, COUNT(DISTINCT s.member_id) AS n FROM member_groups g
       JOIN push_subs s ON s.member_id = g.member_id JOIN members m ON m.id = g.member_id AND m.active = 1 GROUP BY g.group_id`,
    ),
  ]);
  const t = (totals.results[0] ?? {}) as { members?: number; push_members?: number };
  return c.json({
    log: (log.results as BroadcastRow[]).map(toBroadcast),
    members: t.members ?? 0,
    pushMembers: t.push_members ?? 0,
    pushByGroup: Object.fromEntries((byGroup.results as { group_id: string; n: number }[]).map(r => [r.group_id, r.n])),
  } satisfies BroadcastInfo);
});

/** Nachricht senden: an alle oder an Gruppen; wird abgewartet (kein paralleler Doppelversand) */
app.post('/admin/nachrichten', async c => {
  const b = await body<{ title: string; body: string; groups: string[] }>(c);
  const text = str(b.body, 500);
  if (text.length < 2) return fail(c, 400, 'Bitte einen Text eingeben.');
  const title = str(b.title, 80) || 'Mitteilung FF Sirnitz';
  const groups = (await validGroups(c, b.groups)) ?? [];
  const me = c.get('user');
  if (await throttled(c, `broadcast-${me.id}`, 20, HOUR)) return fail(c, 429, 'Zu viele Nachrichten in kurzer Zeit – bitte später nochmal.');
  const id = randomHex(8);
  const devices = await enqueue(c.env.DB, groups, { title, body: text, url: '/#live', tag: `msg-${id}` });
  await c.env.DB.prepare(`INSERT INTO broadcasts (id, title, body, groups_json, sent_by, sent_at, devices) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, title, text, JSON.stringify(groups), me.name, Date.now(), devices).run();
  await processQueue(c.env.DB, new URL(c.req.url).origin).catch(() => 0);
  return c.json({ id, devices });
});

app.delete('/admin/nachrichten/:id', async c => {
  await c.env.DB.prepare(`DELETE FROM broadcasts WHERE id = ?`).bind(c.req.param('id')).run();
  return c.json({ ok: true });
});

/** Zum Nachlesen im Live-Reiter: Nachrichten der letzten 7 Tage, die an alle oder an eine eigene Gruppe gingen */
app.use('/mitteilungen', requireUser);
app.get('/mitteilungen', async c => {
  const me = c.get('user');
  const [{ results }, { results: mine }] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM broadcasts WHERE sent_at > ? ORDER BY sent_at DESC LIMIT 10`).bind(Date.now() - 7 * DAY).all<BroadcastRow>(),
    c.env.DB.prepare(`SELECT group_id FROM member_groups WHERE member_id = ?`).bind(me.id).all<{ group_id: string }>(),
  ]);
  const my = new Set(mine.map(r => r.group_id));
  const list = results.map(toBroadcast).filter(m => me.role === 'admin' || !m.groups.length || m.groups.some(g => my.has(g)));
  return c.json(list.slice(0, 3).map(m => ({ ...m, devices: 0 })));
});

// ---------------------------------------------------------------- Feedback (Probleme, Änderungswünsche)

app.use('/feedback', requireUser);

type FeedbackRow = {
  id: string; member_id: string | null; kind: string; area: string; text: string; status: string; reply: string;
  done_by: string; done_at: number | null; created_at: number; author: string | null;
};
const toFeedback = (r: FeedbackRow, me: string, admin: boolean): FeedbackItem => ({
  id: r.id, kind: r.kind, area: r.area, text: r.text, status: r.status === 'done' ? 'done' : 'open', reply: r.reply,
  doneBy: r.done_by, doneAt: r.done_at, createdAt: r.created_at, mine: r.member_id === me,
  ...(admin ? { author: r.author ?? 'gelöschtes Mitglied' } : {}),
});

/** Eigene Meldungen; Admins zusätzlich den ganzen Eingang (offene zuerst) */
app.get('/feedback', async c => {
  const me = c.get('user');
  const admin = me.role === 'admin';
  const { results } = await c.env.DB.prepare(
    `SELECT f.*, m.name AS author FROM feedback f LEFT JOIN members m ON m.id = f.member_id
     ${admin ? '' : 'WHERE f.member_id = ?'} ORDER BY f.status = 'open' DESC, f.created_at DESC LIMIT 300`,
  ).bind(...(admin ? [] : [me.id])).all<FeedbackRow>();
  const items = results.map(r => toFeedback(r, me.id, admin));
  return c.json({ mine: items.filter(i => i.mine), ...(admin ? { inbox: items } : {}) } satisfies FeedbackList);
});

/** Neue Meldung → Push an alle Administratoren (außer dem Absender selbst) */
app.post('/feedback', async c => {
  const me = c.get('user');
  const b = await body<{ kind: string; area: string; text: string }>(c);
  const text = str(b.text, 2000);
  if (text.length < 3) return fail(c, 400, 'Bitte beschreibe kurz, worum es geht.');
  const kind = (FEEDBACK_KINDS as readonly string[]).includes(str(b.kind)) ? str(b.kind) : 'Sonstiges';
  const area = str(b.area, 60);
  if (await throttled(c, `feedback-${me.id}`, 10, HOUR)) return fail(c, 429, 'Zu viele Meldungen in kurzer Zeit – bitte später nochmal.');
  const id = randomHex(8);
  const now = Date.now();
  await c.env.DB.prepare(`INSERT INTO feedback (id, member_id, kind, area, text, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(id, me.id, kind, area, text, now).run();
  const origin = new URL(c.req.url).origin;
  const short = text.length > 110 ? `${text.slice(0, 107)}…` : text;
  const notify = async () => {
    const payload = JSON.stringify({ title: `Feedback: ${kind}`, body: `${me.name}${area ? ` (${area})` : ''}: ${short}`, url: '/#feedback', tag: `feedback-${id}` });
    await c.env.DB.prepare(
      `INSERT INTO push_queue (sub_id, payload, next_at)
       SELECT s.id, ?, ? FROM push_subs s JOIN members m ON m.id = s.member_id
       WHERE m.role = 'admin' AND m.active = 1 AND m.id != ?`,
    ).bind(payload, now, me.id).run();
    await processQueue(c.env.DB, origin, undefined, payload);
  };
  // abwarten (wie bei Terminen): sonst kann der Hintergrund-Versand parallel dieselben Nachrichten nochmal schicken
  await notify().catch(() => {});
  return c.json({ id });
});

/** Admin: erledigt/offen setzen, Antwort hinterlegen */
app.put('/admin/feedback/:id', async c => {
  const b = await body<{ status: string; reply: string }>(c);
  const done = b.status === 'done';
  const reply = b.reply === undefined ? null : str(b.reply, 1000);
  // done_by = wer die Antwort geschrieben hat – nur bei geänderter Antwort neu setzen, ein Statuswechsel lässt es stehen
  const res = await c.env.DB.prepare(
    `UPDATE feedback SET status = ?4, done_at = ?5,
       done_by = CASE WHEN ?1 IS NOT NULL AND ?1 != reply THEN ?2 ELSE done_by END,
       reply = COALESCE(?1, reply)
     WHERE id = ?3`,
  ).bind(reply, c.get('user').name, c.req.param('id'), done ? 'done' : 'open', done ? Date.now() : null).run();
  if (!res.meta.changes) return fail(c, 404, 'Meldung nicht gefunden');
  return c.json({ ok: true });
});

app.delete('/admin/feedback/:id', async c => {
  await c.env.DB.prepare(`DELETE FROM feedback WHERE id = ?`).bind(c.req.param('id')).run();
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- Ausbildung: Lehrgänge der Landesfeuerwehrschule (LFS)
//
// Ein Admin lädt jedes Jahr die beiden PDFs der LFS Kärnten hoch (Lehrveranstaltungsprogramm + Voraussetzungen).
// Ausgelesen wird im Browser des Admins (pdf.js); hierher kommen nur die fertigen Termine und Lehrgänge.
// Kameraden melden „Ich möchte teilnehmen“ → Push an die Gruppe „Ausbildung“ (nie an den Absender; niemand erreichbar und
// Absender nicht selbst in der Gruppe: an die Admins).
// Bestätigt jemand aus der Gruppe (oder ein Admin) die Anmeldung → Push an den Kameraden „Kurs wurde vorangemeldet“.

app.use('/lfs', requireUser);
app.use('/lfs/*', requireUser);

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Darf Anmeldewünsche sehen und bestätigen: Admin oder Mitglied der Gruppe Ausbildung */
async function canManageLfs(c: C): Promise<boolean> {
  const me = c.get('user');
  if (me.role === 'admin') return true;
  const row = await c.env.DB.prepare(
    `SELECT 1 AS ok FROM member_groups mg JOIN groups g ON g.id = mg.group_id
     WHERE mg.member_id = ? AND (g.id = 'ausbildung' OR lower(trim(g.name)) = 'ausbildung') LIMIT 1`,
  ).bind(me.id).first<{ ok: number }>();
  return !!row;
}

/** Wer bekommt Anmeldewünsche? Mitglieder der Gruppe Ausbildung (mit/ohne Push) und Admins mit Push – für den Hinweis an die Admins */
async function lfsTeam(c: C): Promise<LfsTeam> {
  const row = await c.env.DB.prepare(
    `SELECT
       (SELECT COUNT(DISTINCT m.id) FROM members m JOIN member_groups mg ON mg.member_id = m.id JOIN groups g ON g.id = mg.group_id
        WHERE m.active = 1 AND (g.id = 'ausbildung' OR lower(trim(g.name)) = 'ausbildung')) AS members,
       (SELECT COUNT(DISTINCT m.id) FROM members m JOIN member_groups mg ON mg.member_id = m.id JOIN groups g ON g.id = mg.group_id
        JOIN push_subs s ON s.member_id = m.id
        WHERE m.active = 1 AND (g.id = 'ausbildung' OR lower(trim(g.name)) = 'ausbildung')) AS with_push,
       (SELECT COUNT(DISTINCT m.id) FROM members m JOIN push_subs s ON s.member_id = m.id
        WHERE m.active = 1 AND m.role = 'admin') AS admins_push`,
  ).first<{ members: number; with_push: number; admins_push: number }>();
  return { members: row?.members ?? 0, withPush: row?.with_push ?? 0, adminsWithPush: row?.admins_push ?? 0 };
}

/** stabile Kennung eines Termins: gleicher Kurs am gleichen Tag behält sie beim erneuten Hochladen (FNV-1a, 2 × 32 Bit) */
function lfsDateId(d: { title: string; start: string; end: string }): string {
  const text = `${d.title}|${d.start}|${d.end}`;
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    a = Math.imul(a ^ ch, 0x01000193) >>> 0;
    b = Math.imul(b ^ ch, 0x01000193 + 2) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

type LfsDateRow = { id: string; year: number; title: string; course: string | null; category: string; start: string; end: string; days: number };
const toLfsDate = (r: LfsDateRow): LfsDate => ({ id: r.id, title: r.title, course: r.course, category: r.category, start: r.start, end: r.end, days: r.days });

/** Termine: ohne ?year das aktuelle und alle kommenden Jahre (gibt es keine: das neueste hochgeladene) */
app.get('/lfs', async c => {
  const asked = Number(c.req.query('year'));
  const [yearsRes, manage] = await Promise.all([
    c.env.DB.prepare(
      `SELECT y.year, y.uploaded_at, y.uploaded_by, (SELECT COUNT(*) FROM lfs_dates d WHERE d.year = y.year) AS n,
              json_array_length(y.courses_json) AS courses
       FROM lfs_years y ORDER BY y.year DESC`,
    ).all<{ year: number; uploaded_at: number; uploaded_by: string; n: number; courses: number | null }>(),
    canManageLfs(c),
  ]);
  const years: LfsYearInfo[] = yearsRes.results.map(r => ({ year: r.year, uploadedAt: r.uploaded_at, uploadedBy: r.uploaded_by, dates: r.n, courses: r.courses ?? 0 }));
  const team = c.get('user').role === 'admin' ? await lfsTeam(c) : undefined;
  const now = viennaYear();
  let show = Number.isInteger(asked) && years.some(y => y.year === asked)
    ? [asked]
    : years.filter(y => y.year >= now).map(y => y.year);
  if (!show.length && years.length) show = [years[0].year];
  if (!show.length) return c.json({ years, dates: [], catalogs: {}, canManage: manage, ...(team ? { team } : {}) } satisfies LfsProgram);
  const marks = show.map(() => '?').join(',');
  const [dates, cats] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM lfs_dates WHERE year IN (${marks}) ORDER BY start, title`).bind(...show).all<LfsDateRow>(),
    c.env.DB.prepare(`SELECT year, courses_json FROM lfs_years WHERE year IN (${marks})`).bind(...show).all<{ year: number; courses_json: string }>(),
  ]);
  const catalogs: Record<string, LfsCourse[]> = {};
  for (const r of cats.results) {
    try { catalogs[r.year] = JSON.parse(r.courses_json) as LfsCourse[]; } catch { catalogs[r.year] = []; }
  }
  return c.json({ years, dates: dates.results.map(toLfsDate), catalogs, canManage: manage, ...(team ? { team } : {}) } satisfies LfsProgram);
});

/** Admin: Programm eines Jahres speichern (ersetzt das bisherige dieses Jahres) */
app.put('/admin/lfs/:year', async c => {
  const year = Number(c.req.param('year'));
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return fail(c, 400, 'Ungültiges Jahr');
  const b = await body<LfsUpload>(c);
  const rawDates = Array.isArray(b.dates) ? b.dates.slice(0, 1500) : [];
  const rawCourses = Array.isArray(b.courses) ? b.courses.slice(0, 400) : [];
  const courses: LfsCourse[] = rawCourses
    .map(x => ({
      name: str(x?.name, 200), category: str(x?.category, 80), duration: str(x?.duration, 30),
      days: Number.isFinite(Number(x?.days)) && Number(x?.days) > 0 ? Math.min(30, Math.round(Number(x?.days))) : null,
      note: str(x?.note, 200), requirements: str(x?.requirements, 3000),
    }))
    .filter(x => x.name.length >= 2);
  const seen = new Set<string>();
  const dates: LfsDateRow[] = [];
  for (const x of rawDates) {
    const title = str(x?.title, 200);
    const start = str(x?.start, 10);
    const end = str(x?.end, 10) || start;
    if (title.length < 2 || !ISO_DAY.test(start) || !ISO_DAY.test(end) || end < start) continue;
    if (Number(start.slice(0, 4)) !== year) continue;
    const id = lfsDateId({ title, start, end });
    if (seen.has(id)) continue;
    seen.add(id);
    const days = Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / DAY) + 1;
    dates.push({ id, year, title, course: str(x?.course, 200) || null, category: str(x?.category, 80), start, end, days: Math.min(days, 60) });
  }
  if (!dates.length) return fail(c, 400, `Keine Termine für ${year} gefunden – passt das Jahr zum PDF?`);
  // ein Batch = eine Transaktion; Termine per json_each in einer Anweisung (D1: höchstens 100 Parameter je Anweisung)
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM lfs_dates WHERE year = ?`).bind(year),
    c.env.DB.prepare(
      `INSERT OR IGNORE INTO lfs_dates (id, year, title, course, category, start, end, days)
       SELECT json_extract(j.value, '$.id'), json_extract(j.value, '$.year'), json_extract(j.value, '$.title'),
              json_extract(j.value, '$.course'), json_extract(j.value, '$.category'), json_extract(j.value, '$.start'),
              json_extract(j.value, '$.end'), json_extract(j.value, '$.days')
       FROM json_each(?) j`,
    ).bind(JSON.stringify(dates)),
    c.env.DB.prepare(
      `INSERT INTO lfs_years (year, courses_json, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(year) DO UPDATE SET courses_json = excluded.courses_json, uploaded_by = excluded.uploaded_by, uploaded_at = excluded.uploaded_at`,
    ).bind(year, JSON.stringify(courses), c.get('user').name, Date.now()),
  ]);
  return c.json({ year, dates: dates.length, courses: courses.length });
});

app.delete('/admin/lfs/:year', async c => {
  const year = Number(c.req.param('year'));
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM lfs_dates WHERE year = ?`).bind(year),
    c.env.DB.prepare(`DELETE FROM lfs_years WHERE year = ?`).bind(year),
  ]);
  return c.json({ ok: true });
});

type LfsRequestRow = {
  id: string; member_id: string; date_id: string; title: string; start: string; end: string; note: string; status: string;
  created_at: number; confirmed_by: string; confirmed_at: number | null; member_name: string | null;
};
const toLfsRequest = (r: LfsRequestRow, me: string, manage: boolean): LfsRequest => ({
  id: r.id, dateId: r.date_id, title: r.title, start: r.start, end: r.end, note: r.note,
  status: r.status === 'confirmed' ? 'confirmed' : 'open', createdAt: r.created_at, confirmedBy: r.confirmed_by,
  confirmedAt: r.confirmed_at, mine: r.member_id === me, ...(manage ? { memberName: r.member_name ?? 'gelöschtes Mitglied' } : {}),
});

/** Eigene Anmeldewünsche; Gruppe Ausbildung und Admins zusätzlich alle (offene zuerst, ein Jahr zurück) */
app.get('/lfs/requests', async c => {
  const me = c.get('user');
  const manage = await canManageLfs(c);
  const { results } = await c.env.DB.prepare(
    `SELECT r.*, m.name AS member_name FROM lfs_requests r LEFT JOIN members m ON m.id = r.member_id
     WHERE ${manage ? '(r.status = \'open\' OR r.created_at > ?)' : 'r.member_id = ?'}
     ORDER BY r.status = 'open' DESC, r.start, r.created_at DESC LIMIT 500`,
  ).bind(manage ? Date.now() - 365 * DAY : me.id).all<LfsRequestRow>();
  const all = results.map(r => toLfsRequest(r, me.id, manage));
  return c.json({ mine: all.filter(r => r.mine), ...(manage ? { inbox: all } : {}) } satisfies LfsRequestList);
});

/** Gruppe „Ausbildung“ als Unterabfrage (Kennung ausbildung oder so benannt) – spart eine eigene Abfrage */
const AUSBILDUNG_IDS = `(SELECT id FROM groups WHERE id = 'ausbildung' OR lower(trim(name)) = 'ausbildung')`;
/** aktive Abos von Mitgliedern der Gruppe Ausbildung außer ?1 (Absender) */
const LFS_GROUP_SUBS = `FROM push_subs s JOIN members m ON m.id = s.member_id AND m.active = 1
  WHERE m.id != ?1 AND EXISTS (SELECT 1 FROM member_groups g WHERE g.member_id = m.id AND g.group_id IN ${AUSBILDUNG_IDS})`;
/** aktive Abos der Administratoren außer ?1 (Absender) */
const LFS_ADMIN_SUBS = `FROM push_subs s JOIN members m ON m.id = s.member_id AND m.active = 1 WHERE m.role = 'admin' AND m.id != ?1`;

/**
 * Push einreihen, sofort zuerst senden und zählen, wie viele Abos danach noch gültig sind (zugestellt oder später
 * erneut versucht). Tote Abos (App gelöscht) löscht processQueue – sie zählen also nicht als „benachrichtigt“.
 */
async function pushNow(c: C, from: string, payload: string): Promise<number> {
  const queued = await c.env.DB.prepare(`INSERT INTO push_queue (sub_id, payload, next_at) SELECT s.id, ?2, ?3 ${from}`)
    .bind(c.get('user').id, payload, Date.now()).run();
  if (!queued.meta.changes) return 0;
  await processQueue(c.env.DB, new URL(c.req.url).origin, 10, payload);
  const left = await c.env.DB.prepare(`SELECT COUNT(*) AS n ${from}`).bind(c.get('user').id).first<{ n: number }>();
  return left?.n ?? 0;
}

/** „Ich möchte teilnehmen“ → Push an die Gruppe Ausbildung (sonst an die Admins) – nie an den Absender selbst */
app.post('/lfs/requests', async c => {
  const me = c.get('user');
  const b = await body<{ dateId: string; note: string }>(c);
  const d = await c.env.DB.prepare(`SELECT * FROM lfs_dates WHERE id = ?`).bind(str(b.dateId, 40)).first<LfsDateRow>();
  if (!d) return fail(c, 404, 'Diesen Termin gibt es nicht mehr – bitte die Seite neu laden.');
  const dup = await c.env.DB.prepare(`SELECT id FROM lfs_requests WHERE member_id = ? AND date_id = ?`).bind(me.id, d.id).first<{ id: string }>();
  if (dup) return fail(c, 409, 'Für diesen Termin hast du schon einen Anmeldewunsch abgegeben.');
  if (await throttled(c, `lfs-${me.id}`, 20, HOUR)) return fail(c, 429, 'Zu viele Anmeldewünsche in kurzer Zeit – bitte später nochmal.');
  const note = str(b.note, 500);
  const id = randomHex(8);
  const now = Date.now();
  await c.env.DB.prepare(
    `INSERT INTO lfs_requests (id, member_id, date_id, title, start, end, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, me.id, d.id, d.title, d.start, d.end, note, now).run();
  const payload = JSON.stringify({
    title: 'Anmeldewunsch Ausbildung',
    body: `${me.name} möchte zu: ${d.title} (${lfsRange(d.start, d.end)})${note ? ` – ${note.slice(0, 80)}` : ''}`,
    url: '/#ausbildung', tag: `lfs-${id}`,
  });
  const result: LfsRequestResult = { id, devices: 0, fallback: false, self: me.role === 'admin', inGroup: false, groupMembers: 0, ownDevices: 0 };
  try {
    // An den Absender selbst geht nie ein Push (er weiß von seinem Wunsch). Die Antwort erklärt, wer benachrichtigt wurde.
    const stats = await c.env.DB.prepare(
      `SELECT
         (SELECT COUNT(DISTINCT m.id) FROM members m JOIN member_groups g ON g.member_id = m.id
          WHERE m.active = 1 AND m.id != ?1 AND g.group_id IN ${AUSBILDUNG_IDS}) AS others,
         (SELECT COUNT(*) FROM member_groups g WHERE g.member_id = ?1 AND g.group_id IN ${AUSBILDUNG_IDS}) AS in_group,
         (SELECT COUNT(*) FROM push_subs WHERE member_id = ?1) AS own`,
    ).bind(me.id).first<{ others: number; in_group: number; own: number }>();
    result.groupMembers = stats?.others ?? 0;
    result.inGroup = !!stats?.in_group;
    result.self = result.self || result.inGroup;
    result.ownDevices = stats?.own ?? 0;
    result.devices = await pushNow(c, LFS_GROUP_SUBS, payload);
    if (!result.devices && !result.inGroup) {
      // aus der Gruppe Ausbildung niemand erreichbar → Admins, damit der Wunsch nicht untergeht.
      // Ist der Absender selbst in der Gruppe Ausbildung, weiß die Gruppe Bescheid – dann kein Ersatz.
      result.fallback = true;
      result.devices = await pushNow(c, LFS_ADMIN_SUBS, payload);
    }
  } catch {
    /* Wunsch ist gespeichert – Push ist nur Zusatz */
  }
  return c.json(result);
});

/** Gruppe Ausbildung/Admin: Anmeldung bestätigen → Push an den Kameraden „Kurs wurde vorangemeldet“ */
app.post('/lfs/requests/:id/confirm', async c => {
  if (!(await canManageLfs(c))) return fail(c, 403, 'Nur für die Gruppe Ausbildung und Admins');
  const me = c.get('user');
  const now = Date.now();
  const r = await c.env.DB.prepare(
    `UPDATE lfs_requests SET status = 'confirmed', confirmed_by = ?, confirmed_at = ? WHERE id = ? AND status = 'open'
     RETURNING member_id, title, start, end`,
  ).bind(me.name, now, c.req.param('id')).first<{ member_id: string; title: string; start: string; end: string }>();
  if (!r) return fail(c, 409, 'Dieser Anmeldewunsch ist schon bestätigt oder wurde zurückgezogen.');
  let devices = 0;
  try {
    const payload = JSON.stringify({
      title: 'Kurs wurde vorangemeldet',
      body: `${r.title} (${lfsRange(r.start, r.end)}) – vorangemeldet von ${me.name}`,
      url: '/#ausbildung', tag: `lfs-ok-${c.req.param('id')}`,
    });
    const from = `FROM push_subs s JOIN members m ON m.id = s.member_id AND m.active = 1 WHERE m.id = ?1`;
    const queued = await c.env.DB.prepare(`INSERT INTO push_queue (sub_id, payload, next_at) SELECT s.id, ?2, ?3 ${from}`)
      .bind(r.member_id, payload, now).run();
    if (queued.meta.changes) {
      await processQueue(c.env.DB, new URL(c.req.url).origin, 10, payload);
      devices = (await c.env.DB.prepare(`SELECT COUNT(*) AS n ${from}`).bind(r.member_id).first<{ n: number }>())?.n ?? 0;
    }
  } catch {
    /* bestätigt ist bestätigt – Push ist nur Zusatz */
  }
  return c.json({ ok: true, devices });
});

/** Zurückziehen (eigener offener Wunsch) bzw. entfernen (Gruppe Ausbildung/Admin) */
app.delete('/lfs/requests/:id', async c => {
  const me = c.get('user');
  const manage = await canManageLfs(c);
  const res = manage
    ? await c.env.DB.prepare(`DELETE FROM lfs_requests WHERE id = ?`).bind(c.req.param('id')).run()
    : await c.env.DB.prepare(`DELETE FROM lfs_requests WHERE id = ? AND member_id = ? AND status = 'open'`).bind(c.req.param('id'), me.id).run();
  if (!res.meta.changes) return fail(c, 404, 'Nicht gefunden – bereits bestätigte Wünsche kann nur die Gruppe Ausbildung entfernen.');
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- Anfragen auf Zurücksetzung (Admin)

app.get('/admin/reset-requests', async c => {
  const { results } = await c.env.DB.prepare(
    `SELECT r.*, m.name,
            (SELECT d.label FROM devices d WHERE d.member_id = r.member_id ORDER BY d.last_seen DESC LIMIT 1) AS current_device
     FROM reset_requests r JOIN members m ON m.id = r.member_id
     WHERE r.status = 'open' OR r.created_at > ? ORDER BY r.status = 'open' DESC, r.created_at DESC LIMIT 50`,
  ).bind(Date.now() - 30 * DAY).all<{
    id: string; member_id: string; name: string; created_at: number; device_label: string; message: string;
    status: 'open' | 'done'; done_by: string; done_at: number | null; current_device: string | null;
  }>();
  return c.json(results.map((r): ResetRequest => ({
    id: r.id, memberId: r.member_id, name: r.name, createdAt: r.created_at, deviceLabel: r.device_label, message: r.message,
    status: r.status, doneBy: r.done_by, doneAt: r.done_at, currentDevice: r.current_device,
  })));
});

/** Erledigen – auf Wunsch das alte Gerät gleich entfernen (dann kann sich der Kamerad neu registrieren) */
app.post('/admin/reset-requests/:id/done', async c => {
  const b = await body<{ removeDevice: boolean }>(c);
  const req = await c.env.DB.prepare(`SELECT member_id FROM reset_requests WHERE id = ?`).bind(c.req.param('id')).first<{ member_id: string }>();
  if (!req) return fail(c, 404, 'Anfrage nicht gefunden');
  const me = c.get('user');
  if (b.removeDevice && req.member_id === me.id) return fail(c, 400, 'Dein eigenes Gerät meldest du unter „Mein Konto“ ab');
  await c.env.DB.batch([
    ...(b.removeDevice ? [
      c.env.DB.prepare(`DELETE FROM push_subs WHERE member_id = ?`).bind(req.member_id),
      c.env.DB.prepare(`DELETE FROM devices WHERE member_id = ?`).bind(req.member_id),
    ] : []),
    // alle offenen Anfragen dieses Mitglieds erledigen
    c.env.DB.prepare(`UPDATE reset_requests SET status = 'done', done_by = ?, done_at = ? WHERE member_id = ? AND status = 'open'`)
      .bind(me.name, Date.now(), req.member_id),
  ]);
  return c.json({ ok: true });
});

app.get('/admin/notify-settings', async c => {
  const row = await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'notifyEmail'`).first<{ value: string }>();
  return c.json({ email: row?.value ?? '', mailConfigured: mailConfigured(c.env) });
});

app.put('/admin/notify-settings', async c => {
  const raw = str((await body<{ email: string }>(c)).email, 300);
  const emails = parseEmails(raw);
  if (raw && !emails.length) return fail(c, 400, 'Bitte eine gültige E-Mail-Adresse eingeben');
  await c.env.DB.prepare(`INSERT OR REPLACE INTO settings VALUES ('notifyEmail', ?)`).bind(emails.join(', ')).run();
  return c.json({ email: emails.join(', ') });
});

app.post('/admin/notify-settings/test', async c => {
  const row = await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'notifyEmail'`).first<{ value: string }>();
  const res = await sendMail(c.env, parseEmails(row?.value ?? ''), 'FF Sirnitz App: Probe-E-Mail',
    `Diese Probe-E-Mail hat ${c.get('user').name} im Admin-Bereich ausgelöst. Der E-Mail-Versand funktioniert.`);
  return res.ok ? c.json({ ok: true }) : fail(c, 503, res.error ?? 'Versand fehlgeschlagen');
});

// ---------------------------------------------------------------- Gruppen (Züge, Atemschutz, Maschinisten …)

app.use('/groups', requireUser);

/** Alle Gruppen und die eigenen Zuteilungen (für „Nur meine Termine“) */
/** Gruppen, deren Termine alle sehen dürfen (Einstellung je Gruppe) */
async function publicGroups(c: C): Promise<Set<string>> {
  return new Set(await readPublicGroups(c.env.DB));
}

app.get('/groups', async c => {
  const [{ results: groups }, { results: mine }, pub] = await Promise.all([
    c.env.DB.prepare(`SELECT id, name FROM groups ORDER BY sort, name`).all<Group>(),
    c.env.DB.prepare(`SELECT group_id FROM member_groups WHERE member_id = ?`).bind(c.get('user').id).all<{ group_id: string }>(),
    publicGroups(c),
  ]);
  return c.json({ groups: groups.map(g => ({ ...g, public: pub.has(g.id) })), mine: mine.map(m => m.group_id) });
});

/** Admin: Termine dieser Gruppe für alle sichtbar machen (oder wieder nur für die Gruppe) */
app.put('/admin/groups/:id/public', async c => {
  const id = c.req.param('id');
  const on = !!(await body<{ public: boolean }>(c)).public;
  const exists = await c.env.DB.prepare(`SELECT 1 FROM groups WHERE id = ?`).bind(id).first();
  if (!exists) return fail(c, 404, 'Gruppe nicht gefunden');
  const pub = await publicGroups(c);
  if (on) pub.add(id); else pub.delete(id);
  await c.env.DB.prepare(`INSERT OR REPLACE INTO settings VALUES ('publicGroups', ?)`).bind(JSON.stringify([...pub])).run();
  return c.json({ ok: true });
});

app.post('/admin/groups', async c => {
  const name = str((await body<{ name: string }>(c)).name, 40);
  if (!name) return fail(c, 400, 'Name fehlt');
  const dup = await c.env.DB.prepare(`SELECT 1 FROM groups WHERE lower(name) = lower(?)`).bind(name).first();
  if (dup) return fail(c, 409, 'Diese Gruppe gibt es schon');
  const id = randomHex(4);
  await c.env.DB.prepare(`INSERT INTO groups (id, name, sort) VALUES (?, ?, (SELECT COALESCE(MAX(sort), 0) + 1 FROM groups))`).bind(id, name).run();
  return c.json({ id });
});

app.put('/admin/groups/:id', async c => {
  const name = str((await body<{ name: string }>(c)).name, 40);
  if (!name) return fail(c, 400, 'Name fehlt');
  const dup = await c.env.DB.prepare(`SELECT 1 FROM groups WHERE lower(name) = lower(?) AND id != ?`).bind(name, c.req.param('id')).first();
  if (dup) return fail(c, 409, 'Diese Gruppe gibt es schon');
  const res = await c.env.DB.prepare(`UPDATE groups SET name = ? WHERE id = ?`).bind(name, c.req.param('id')).run();
  if (!res.meta.changes) return fail(c, 404, 'Gruppe nicht gefunden');
  return c.json({ ok: true });
});

app.delete('/admin/groups/:id', async c => {
  const id = c.req.param('id');
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM member_groups WHERE group_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM event_groups WHERE group_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM groups WHERE id = ?`).bind(id),
  ]);
  return c.json({ ok: true });
});

/** Eine Person einer Gruppe zuteilen bzw. aus ihr entfernen (Auswahlfeld im Admin-Bereich) */
app.post('/admin/groups/:id/members/:member', async c => {
  const [g, m] = await Promise.all([
    c.env.DB.prepare(`SELECT 1 FROM groups WHERE id = ?`).bind(c.req.param('id')).first(),
    c.env.DB.prepare(`SELECT 1 FROM members WHERE id = ?`).bind(c.req.param('member')).first(),
  ]);
  if (!g || !m) return fail(c, 404, 'Gruppe oder Mitglied nicht gefunden');
  await c.env.DB.prepare(`INSERT OR IGNORE INTO member_groups VALUES (?, ?)`).bind(c.req.param('member'), c.req.param('id')).run();
  return c.json({ ok: true });
});
app.delete('/admin/groups/:id/members/:member', async c => {
  await c.env.DB.prepare(`DELETE FROM member_groups WHERE member_id = ? AND group_id = ?`).bind(c.req.param('member'), c.req.param('id')).run();
  return c.json({ ok: true });
});

/** Mitglieder einer Gruppe auf einmal festlegen (auch sich selbst) */
app.put('/admin/groups/:id/members', async c => {
  const id = c.req.param('id');
  const b = await body<{ memberIds: unknown }>(c);
  if (!Array.isArray(b.memberIds) || b.memberIds.length > 500) return fail(c, 400, 'Mitgliederliste fehlt');
  const group = await c.env.DB.prepare(`SELECT 1 FROM groups WHERE id = ?`).bind(id).first();
  if (!group) return fail(c, 404, 'Gruppe nicht gefunden');
  const { results } = await c.env.DB.prepare(`SELECT id FROM members`).all<{ id: string }>();
  const known = new Set(results.map(m => m.id));
  const ids = [...new Set(b.memberIds.map(x => str(x, 40)))].filter(m => known.has(m));
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM member_groups WHERE group_id = ?`).bind(id),
    ...ids.map(m => c.env.DB.prepare(`INSERT INTO member_groups VALUES (?, ?)`).bind(m, id)),
  ]);
  return c.json({ count: ids.length });
});

// ---------------------------------------------------------------- Push-Benachrichtigungen

app.use('/push/*', requireUser);

app.get('/push/key', async c => c.json({ publicKey: (await getVapid(c.env.DB)).publicKey }));

/** Abos dieses Geräts (plus ältere Abos ohne Gerätezuordnung) */
const MY_SUBS = `SELECT s.id FROM push_subs s LEFT JOIN push_sub_device d ON d.sub_id = s.id
  WHERE s.member_id = ? AND (d.device_id = ? OR d.device_id IS NULL)`;

app.get('/push/status', async c => {
  const row = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM (${MY_SUBS})`).bind(c.get('user').id, c.get('deviceId')).first<{ n: number }>();
  return c.json({ subscribed: (row?.n ?? 0) > 0, remindDays: await getRemindDays(c.env.DB) });
});

/** Abo dieses Geräts speichern (ein Abo pro Gerät; Admins können mehrere Geräte haben) */
app.post('/push/subscribe', async c => {
  const b = await body<{ endpoint: string; keys: { p256dh: string; auth: string } }>(c);
  const endpoint = str(b.endpoint, 1000);
  const p256dh = str(b.keys?.p256dh, 200);
  const auth = str(b.keys?.auth, 100);
  if (!validEndpoint(endpoint) || !/^[\w-]{80,100}$/.test(p256dh) || !/^[\w-]{16,30}$/.test(auth)) return fail(c, 400, 'Ungültiges Abo');
  const me = c.get('user').id;
  const device = c.get('deviceId');
  const id = randomHex(8);
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM push_subs WHERE endpoint = ? OR id IN (${MY_SUBS})`).bind(endpoint, me, device),
    c.env.DB.prepare(`INSERT INTO push_subs (id, member_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(id, me, endpoint, p256dh, auth, Date.now()),
    c.env.DB.prepare(`INSERT OR REPLACE INTO push_sub_device (sub_id, device_id) VALUES (?, ?)`).bind(id, device),
  ]);
  return c.json({ ok: true });
});

app.delete('/push/subscribe', async c => {
  await c.env.DB.prepare(`DELETE FROM push_subs WHERE id IN (${MY_SUBS})`).bind(c.get('user').id, c.get('deviceId')).run();
  return c.json({ ok: true });
});

/** Probe-Benachrichtigung an das eigene Gerät */
app.post('/push/test', async c => {
  const me = c.get('user');
  const payload = JSON.stringify({ title: 'FF Sirnitz', body: `Benachrichtigungen funktionieren, ${me.name.split(' ')[0]}!`, url: '/#termine', tag: 'test' });
  const n = await c.env.DB.prepare(
    `INSERT INTO push_queue (sub_id, payload, next_at) SELECT id, ?, ? FROM (${MY_SUBS})`,
  ).bind(payload, Date.now(), me.id, c.get('deviceId')).run();
  if (!n.meta.changes) return fail(c, 404, 'Dieses Gerät hat Benachrichtigungen noch nicht eingeschaltet');
  await processQueue(c.env.DB, new URL(c.req.url).origin, undefined, payload);
  return c.json({ ok: true });
});

app.put('/admin/push-settings', async c => {
  const days = Number((await body<{ remindDays: number }>(c)).remindDays);
  if (!Number.isInteger(days) || days < 1 || days > 30) return fail(c, 400, 'Bitte 1 bis 30 Tage angeben');
  await c.env.DB.prepare(`INSERT OR REPLACE INTO settings VALUES ('remindDays', ?)`).bind(String(days)).run();
  return c.json({ remindDays: days });
});

/** Täglicher Wecker (cron-worker/): Erinnerungen einreihen und eine Portion senden; ruft sich bis zu 10× auf */
app.post('/cron/run', async c => {
  const key = c.env.CRON_KEY ?? '';
  if (key.length < 24 || !safeEqual(c.req.header('x-cron-key') ?? '', key)) return fail(c, 403, 'Kein Zugriff');
  await queueReminders(c.env.DB);
  const sent = await processQueue(c.env.DB, new URL(c.req.url).origin);
  await archiveTick(c.env, true).catch(() => {});
  return c.json({ sent, remaining: await queueSize(c.env.DB) });
});

// ---------------------------------------------------------------- Einsatzarchiv

let lastArchiveTick = 0;
/**
 * Im Hintergrund (bei normalen App-Aufrufen, höchstens alle 10 Minuten; Wecker immer) BlaulichtSMS abfragen und neue
 * Alarme samt Rückmeldungen archivieren – so fehlt kein Einsatz, auch wenn gerade niemand den Live-Tab offen hat.
 * BlaulichtSMS liefert jeweils die Alarme der letzten 24 Stunden plus den letzten.
 */
async function archiveTick(env: Env, force = false): Promise<void> {
  if (!blaulichtConfigured(env)) return;
  const now = Date.now();
  if (!force) {
    if (now - lastArchiveTick < 60_000) return; // je Server-Instanz höchstens jede Minute die DB fragen
    lastArchiveTick = now;
    await env.DB.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('archiveTick', '0')`).run();
    const claim = await env.DB.prepare(`UPDATE settings SET value = ? WHERE key = 'archiveTick' AND CAST(value AS INTEGER) < ?`)
      .bind(String(now), now - 10 * 60_000).run();
    if (!claim.meta.changes) return;
  }
  const status = await einsatzStatus(env);
  await archiveAlarms(env.DB, status.alarms);
}

/** Wer darf das Einsatzarchiv sehen? Standard: Kommando (Admins + Kommandantschaft); Admins können es für alle freigeben */
async function archiveVisibility(c: C): Promise<'command' | 'all'> {
  const row = await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'archiveVisibility'`).first<{ value: string }>();
  return row?.value === 'all' ? 'all' : 'command';
}
async function archiveAllowed(c: C): Promise<boolean> {
  return (await archiveVisibility(c)) === 'all' || isCommand(c, c.get('user'));
}

app.use('/einsaetze', requireUser);

app.get('/einsaetze', async c => {
  if (!(await archiveAllowed(c))) return fail(c, 403, 'Das Einsatzarchiv ist nur für das Kommando freigegeben');
  const { results: years } = await c.env.DB.prepare(
    `SELECT CAST(strftime('%Y', started_at / 1000 + 3600, 'unixepoch') AS INTEGER) AS year, COUNT(*) AS count
     FROM einsaetze GROUP BY year ORDER BY year DESC`,
  ).all<{ year: number; count: number }>();
  const thisYear = viennaYear();
  const year = Number(c.req.query('year')) || years[0]?.year || thisYear;
  // Jahresgrenzen in österreichischer Zeit
  const from = Date.parse(`${year}-01-01T00:00:00+01:00`);
  const to = Date.parse(`${year + 1}-01-01T00:00:00+01:00`);
  const { results } = await c.env.DB.prepare(
    `SELECT e.*, k.yes AS c_yes, k.no AS c_no, k.other AS c_other, k.pending AS c_pending
     FROM einsaetze e LEFT JOIN einsatz_counts k ON k.einsatz_id = e.id
     WHERE e.started_at >= ? AND e.started_at < ? ORDER BY e.started_at DESC LIMIT 1000`,
  ).bind(from, to).all<ArchiveRow>();
  const out: ArchiveList = { years, year, entries: results.map(toEntry) };
  if (c.get('user').role === 'admin') out.visibility = await archiveVisibility(c);
  return c.json(out);
});

app.put('/admin/einsaetze-sichtbarkeit', async c => {
  const v = (await body<{ visibility: string }>(c)).visibility === 'all' ? 'all' : 'command';
  await c.env.DB.prepare(`INSERT OR REPLACE INTO settings VALUES ('archiveVisibility', ?)`).bind(v).run();
  return c.json({ visibility: v });
});

/** Import der Einsatz-Info-Übersichtsliste (CSV wird im Browser gelesen, hier kommen die Zeilen an) */
app.post('/admin/einsaetze/import', async c => {
  const b = await body<{ rows: ArchiveImportRow[] }>(c);
  if (!Array.isArray(b.rows) || !b.rows.length) return fail(c, 400, 'Keine Zeilen');
  if (b.rows.length > 200) return fail(c, 413, 'Höchstens 200 Zeilen auf einmal');
  return c.json(await importFwei(c.env.DB, b.rows));
});

/** Import des BlaulichtSMS-Alarmexports (Excel wird im Browser gelesen) */
app.post('/admin/einsaetze/import-bls', async c => {
  const b = await body<{ rows: BlsExportRow[] }>(c);
  if (!Array.isArray(b.rows) || !b.rows.length) return fail(c, 400, 'Keine Zeilen');
  if (b.rows.length > 200) return fail(c, 413, 'Höchstens 200 Zeilen auf einmal');
  return c.json(await importBls(c.env.DB, b.rows));
});

type ArchiveEdit = {
  startedAt: string; title: string; description: string; address: string; municipality: string; units: string;
  note: string; lat: number | null; lng: number | null;
};

/** Felder eines Eintrags prüfen (alle optional) */
function readArchiveEdit(b: Partial<ArchiveEdit>): { sets: string[]; vals: unknown[] } | string {
  const sets: string[] = [];
  const vals: unknown[] = [];
  const text = (k: keyof ArchiveEdit, col: string, max: number) => {
    if (b[k] === undefined) return;
    sets.push(`${col} = ?`);
    vals.push(str(b[k], max));
  };
  if (b.startedAt !== undefined) {
    const t = parseFweiDate(str(b.startedAt, 40));
    if (!t) return 'Datum/Uhrzeit ungültig (z. B. 26.11.2026 09:04)';
    sets.push('started_at = ?');
    vals.push(t);
  }
  text('title', 'title', 200);
  text('description', 'description', 2000);
  text('address', 'address', 300);
  text('municipality', 'municipality', 120);
  text('units', 'units', 1000);
  text('note', 'note', 2000);
  if (b.lat !== undefined || b.lng !== undefined) {
    const ok = typeof b.lat === 'number' && typeof b.lng === 'number' && b.lat > 46 && b.lat < 49.1 && b.lng > 9.4 && b.lng < 17.2;
    if (!ok && !(b.lat === null && b.lng === null)) return 'Koordinaten ungültig';
    sets.push('lat = ?', 'lng = ?');
    vals.push(ok ? b.lat : null, ok ? b.lng : null);
  }
  return { sets, vals };
}

// Einsätze von Hand anlegen gibt es bewusst nicht: das Archiv füllen nur BlaulichtSMS (automatisch) und die Importe.

app.put('/admin/einsaetze/:id', async c => {
  const e = readArchiveEdit(await body<ArchiveEdit>(c));
  if (typeof e === 'string') return fail(c, 400, e);
  if (!e.sets.length) return fail(c, 400, 'Keine Änderung');
  const res = await c.env.DB.prepare(`UPDATE einsaetze SET ${e.sets.join(', ')}, updated_at = ? WHERE id = ?`)
    .bind(...e.vals, Date.now(), c.req.param('id')).run();
  if (!res.meta.changes) return fail(c, 404, 'Eintrag nicht gefunden');
  return c.json({ ok: true });
});

app.delete('/admin/einsaetze/:id', async c => {
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM einsatz_counts WHERE einsatz_id = ?`).bind(c.req.param('id')),
    c.env.DB.prepare(`DELETE FROM einsaetze WHERE id = ?`).bind(c.req.param('id')),
  ]);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- Rettungskarten

type CustomRow = {
  id: string; make: string; model: string; variant: string; year_from: number | null; year_to: number | null;
  drives: string; url: string; note: string;
};
const toSheet = (r: CustomRow): RescueSheet => ({
  id: `c-${r.id}`, make: r.make, model: r.model, variant: r.variant || undefined, from: r.year_from, to: r.year_to,
  drives: parseDrives(r.drives), url: r.url, custom: true, note: r.note || undefined,
});

async function customHosts(c: C): Promise<string[]> {
  const { results } = await c.env.DB.prepare(`SELECT url FROM rescue_custom`).all<{ url: string }>();
  return results.map(r => parseSourceUrl(r.url)?.hostname.toLowerCase() ?? '').filter(Boolean);
}

/** Von Admins ergänzte Fahrzeuge (zusätzlich zur eingebauten Hersteller-Liste) */
app.get('/rk/custom', async c => {
  const { results } = await c.env.DB.prepare(`SELECT * FROM rescue_custom ORDER BY make, model, year_from`).all<CustomRow>();
  return c.json(results.map(toSheet));
});

function readCustom(b: Partial<RescueSheet>) {
  const make = str(b.make, 60);
  const model = str(b.model, 80);
  const url = parseSourceUrl(str(b.url, 1000));
  if (!make || !model) return 'Hersteller und Modell angeben';
  if (!url) return 'Bitte die vollständige Adresse der Rettungskarte (https://…) angeben';
  const from = parseYear(b.from);
  const to = parseYear(b.to);
  if (from && to && to < from) return 'Baujahr „bis“ liegt vor „von“';
  return { make, model, variant: str(b.variant, 80), from, to, drives: parseDrives(b.drives).join(''), url: url.href, note: str(b.note, 300) };
}

app.post('/rk/custom', requireAdmin, async c => {
  const v = readCustom(await body<RescueSheet>(c));
  if (typeof v === 'string') return fail(c, 400, v);
  const id = randomHex(6);
  await c.env.DB.prepare(`INSERT INTO rescue_custom VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, v.make, v.model, v.variant, v.from, v.to, v.drives, v.url, v.note, c.get('user').name, Date.now()).run();
  return c.json({ id: `c-${id}` });
});

app.put('/rk/custom/:id', requireAdmin, async c => {
  const v = readCustom(await body<RescueSheet>(c));
  if (typeof v === 'string') return fail(c, 400, v);
  const res = await c.env.DB.prepare(
    `UPDATE rescue_custom SET make = ?, model = ?, variant = ?, year_from = ?, year_to = ?, drives = ?, url = ?, note = ? WHERE id = ?`,
  ).bind(v.make, v.model, v.variant, v.from, v.to, v.drives, v.url, v.note, c.req.param('id').replace(/^c-/, '')).run();
  if (!res.meta.changes) return fail(c, 404, 'Eintrag nicht gefunden');
  return c.json({ ok: true });
});

app.delete('/rk/custom/:id', requireAdmin, async c => {
  await c.env.DB.prepare(`DELETE FROM rescue_custom WHERE id = ?`).bind(c.req.param('id').replace(/^c-/, '')).run();
  return c.json({ ok: true });
});

/** Rettungskarte (PDF) von der offiziellen Quelle holen und an die App weiterreichen – nur für registrierte Geräte */
app.get('/rk/pdf', async c => {
  const url = parseSourceUrl(c.req.query('u') ?? '');
  if (!url) return fail(c, 400, 'Ungültige Adresse');
  if (!(await rescuePack(c)).inApp) {
    return fail(c, 403, 'Die Anzeige in der App ist ausgeschaltet – bitte das Original beim Hersteller öffnen.');
  }
  // Gratis-Tarif: 100.000 Anfragen und 100.000 geschriebene Zeilen pro Tag für die ganze App. Jeder Abruf zählt
  // genau einmal (= eine geschriebene Zeile); Rettungskarten bekommen höchstens 25.000 pro Tag, damit
  // Offline-Pakete nie den Rest der App (Anmeldung, Termine …) lahmlegen
  if (await throttled(c, 'rk-day', 25000, DAY, true)) {
    return fail(c, 429, 'Tageslimit für Rettungskarten erreicht (Gratis-Tarif). Morgen geht es wieder – bereits gespeicherte Karten funktionieren.');
  }
  if (!hostAllowed(url.hostname, await customHosts(c))) {
    return fail(c, 403, 'Diese Quelle ist nicht freigegeben. Ein Admin kann das Fahrzeug mit dieser Adresse ergänzen.');
  }
  try {
    const pdf = await fetchPdf(url);
    return new Response(pdf, {
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': 'inline',
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch (err) {
    if (err instanceof SourceError) return fail(c, err.status as 400 | 404 | 413 | 422 | 502 | 504, err.message);
    throw err;
  }
});

/** Link-Prüfung (Admin): bis zu 40 Adressen je Aufruf (Grenze für Unteranfragen im Gratis-Tarif) */
app.post('/rk/check', requireAdmin, async c => {
  const b = await body<{ urls: string[] }>(c);
  const urls = (Array.isArray(b.urls) ? b.urls : []).map(u => str(u, 1000)).filter(Boolean).slice(0, 20); // Weiterleitungen zählen mit: 20 × 2 < 50 Unteranfragen
  const results = [];
  for (let i = 0; i < urls.length; i += 8) results.push(...(await Promise.all(urls.slice(i, i + 8).map(checkPdf))));
  return c.json(results);
});

/** Feuerwehr-Paket für offline: welche Fahrzeuge alle Geräte speichern sollen (legt ein Admin fest) */
app.get('/rk/pack', async c => c.json(await rescuePack(c)));

async function rescuePack(c: C): Promise<RescuePack> {
  const row = await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'rkPack'`).first<{ value: string }>();
  const fallback: RescuePack = { inApp: false, offline: false, drives: ['E', 'P', 'H', 'W', 'G'], makes: [], from: null };
  try {
    const p = row ? { ...fallback, ...JSON.parse(row.value) } as RescuePack : fallback;
    return { ...p, offline: p.inApp && p.offline };
  } catch {
    return fallback;
  }
}

app.put('/admin/rk-pack', async c => {
  const b = await body<RescuePack>(c);
  const pack: RescuePack = {
    inApp: b.inApp === true,
    offline: b.inApp === true && b.offline === true,
    drives: parseDrives(b.drives),
    makes: (Array.isArray(b.makes) ? b.makes : []).map(m => str(m, 40)).filter(Boolean).slice(0, 100),
    from: parseYear(b.from),
  };
  await c.env.DB.prepare(`INSERT OR REPLACE INTO settings VALUES ('rkPack', ?)`).bind(JSON.stringify(pack)).run();
  return c.json(pack);
});

// ---------- Kennzeichenabfrage (feuerwehrapp.at, Teilungs-Link)

async function plateLink(c: C): Promise<{ url: string; owner: string; groups: string[] } | null> {
  const row = await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'plateLink'`).first<{ value: string }>();
  if (!row) return null;
  try {
    const v = JSON.parse(row.value) as { url: string; owner: string; groups?: string[] };
    return v.url ? { ...v, groups: Array.isArray(v.groups) ? v.groups : [] } : null;
  } catch {
    return null;
  }
}

/** Darf dieses Mitglied die Kennzeichenabfrage verwenden? (Admins immer; sonst alle oder nur bestimmte Gruppen) */
/** Kennzeichenabfrage: nur Administratoren und Mitglieder der Gruppe „Kommandantschaft“ (gleiche Regel wie Kommando-Login) */
async function mayUsePlate(c: C): Promise<boolean> {
  return isCommand(c, c.get('user'));
}

app.get('/rk/plate', async c => {
  const link = await plateLink(c);
  const allowed = !!link && (await mayUsePlate(c));
  return c.json({ configured: allowed, owner: allowed ? link.owner : '' } satisfies PlateLinkInfo);
});

/** Link erst beim Antippen herausgeben – und vermerken, wer ihn geöffnet hat */
app.post('/rk/plate/open', async c => {
  const link = await plateLink(c);
  if (!link) return fail(c, 404, 'Es ist noch kein Link für die Kennzeichenabfrage hinterlegt.');
  if (!(await mayUsePlate(c))) return fail(c, 403, 'Die Kennzeichenabfrage ist nur für Administratoren und die Kommandantschaft freigegeben.');
  const me = c.get('user');
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO plate_log (member_id, name, at) VALUES (?, ?, ?)`).bind(me.id, me.name, Date.now()),
    c.env.DB.prepare(`DELETE FROM plate_log WHERE at < ?`).bind(Date.now() - 3 * 365 * DAY),
  ]);
  return c.json({ url: link.url });
});

app.get('/admin/plate', async c => {
  const link = await plateLink(c);
  const { results } = await c.env.DB.prepare(`SELECT name, at FROM plate_log ORDER BY at DESC LIMIT 100`).all<{ name: string; at: number }>();
  return c.json({ url: link?.url ?? '', owner: link?.owner ?? '', groups: link?.groups ?? [], log: results });
});

app.put('/admin/plate', async c => {
  const b = await body<{ url: string; owner: string; groups: string[] }>(c);
  const url = parsePlateLink(str(b.url, 2000));
  if (!url) return fail(c, 400, 'Bitte den vollständigen Teilungs-Link von https://www.feuerwehrapp.at einfügen.');
  const groups = (await validGroups(c, b.groups)) ?? [];
  await c.env.DB.prepare(`INSERT OR REPLACE INTO settings VALUES ('plateLink', ?)`)
    .bind(JSON.stringify({ url, owner: str(b.owner, 80), groups })).run();
  return c.json({ ok: true });
});

app.delete('/admin/plate', async c => {
  await c.env.DB.prepare(`DELETE FROM settings WHERE key = 'plateLink'`).run();
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- Übungsplan (PDF je Jahr)

const DOC_KINDS = new Set(['uebungsplan']);
// Gratis-Tarif: 10 ms CPU je Anfrage – auch der Transport zu/von D1 kostet Rechenzeit, deshalb höchstens 2 MB
const MAX_DOC_BYTES = 2 * 1024 * 1024;
const CHUNK = 1_000_000; // Bytes je Stück (als Base64 ≈ 1,34 MB – unter der D1-Grenze von 2 MB)

const viennaYear = () => Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Vienna', year: 'numeric' }).format(new Date()));

app.use('/docs/*', requireUser);

app.get('/docs/:kind', async c => {
  const kind = c.req.param('kind');
  if (!DOC_KINDS.has(kind)) return fail(c, 404, 'Unbekanntes Dokument');
  const year = viennaYear();
  const admin = c.get('user').role === 'admin';
  const { results } = await c.env.DB.prepare(
    `SELECT year, name, size, uploaded_by, uploaded_at FROM documents WHERE kind = ? ${admin ? '' : 'AND year = ?'} ORDER BY year DESC`,
  ).bind(...(admin ? [kind] : [kind, year])).all<{ year: number; name: string; size: number; uploaded_by: string; uploaded_at: number }>();
  return c.json({
    currentYear: year,
    docs: results.map(r => ({ year: r.year, name: r.name, size: r.size, uploadedBy: r.uploaded_by, uploadedAt: r.uploaded_at })),
  } satisfies DocList);
});

/** PDF ausliefern – Kameraden nur das aktuelle Jahr, Admins jedes (Vorschau) */
app.get('/docs/:kind/:year/pdf', async c => {
  const kind = c.req.param('kind');
  const year = Number(c.req.param('year'));
  if (!DOC_KINDS.has(kind) || !Number.isInteger(year)) return fail(c, 404, 'Nicht gefunden');
  if (c.get('user').role !== 'admin' && year !== viennaYear()) return fail(c, 403, 'Dieser Übungsplan ist noch nicht freigegeben');
  const { results } = await c.env.DB.prepare(`SELECT data FROM document_chunks WHERE kind = ? AND year = ? ORDER BY idx`)
    .bind(kind, year).all<{ data: string }>();
  if (!results.length) return fail(c, 404, 'Kein Übungsplan für dieses Jahr');
  const parts = results.map(r => base64ToBytes(r.data));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return new Response(out, {
    headers: { 'content-type': 'application/pdf', 'content-disposition': 'inline', 'cache-control': 'private, no-cache', 'x-content-type-options': 'nosniff' },
  });
});

const DOC_TOO_BIG = 'Die Datei ist zu groß (höchstens 2 MB). Bitte das PDF verkleinern, z. B. beim Speichern als PDF „Minimale Größe“ wählen.';

/** Hochladen/Ersetzen (Admin): Rohdaten des PDFs im Body, Dateiname im Kopf x-filename */
app.put('/admin/docs/:kind/:year', async c => {
  const kind = c.req.param('kind');
  const year = Number(c.req.param('year'));
  if (!DOC_KINDS.has(kind)) return fail(c, 404, 'Unbekanntes Dokument');
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return fail(c, 400, 'Ungültiges Jahr');
  if (Number(c.req.header('content-length') ?? 0) > MAX_DOC_BYTES) return fail(c, 413, DOC_TOO_BIG);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (!bytes.length) return fail(c, 400, 'Keine Datei');
  if (bytes.length > MAX_DOC_BYTES) return fail(c, 413, DOC_TOO_BIG);
  if (!new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-')) return fail(c, 400, 'Bitte eine PDF-Datei wählen');
  let name = 'Übungsplan.pdf';
  try {
    name = str(decodeURIComponent(c.req.header('x-filename') ?? ''), 120) || name;
  } catch { /* Dateiname unlesbar – Standardname */ }
  const stmts = [
    c.env.DB.prepare(`DELETE FROM document_chunks WHERE kind = ? AND year = ?`).bind(kind, year),
    c.env.DB.prepare(`INSERT OR REPLACE INTO documents (kind, year, name, size, pages, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, NULL, ?, ?)`)
      .bind(kind, year, name, bytes.length, c.get('user').name, Date.now()),
  ];
  for (let i = 0, idx = 0; i < bytes.length; i += CHUNK, idx++) {
    const data = bytesToBase64(bytes.subarray(i, i + CHUNK));
    stmts.push(c.env.DB.prepare(`INSERT INTO document_chunks (kind, year, idx, data) VALUES (?, ?, ?, ?)`).bind(kind, year, idx, data));
  }
  await c.env.DB.batch(stmts);
  return c.json({ ok: true, size: bytes.length });
});

app.delete('/admin/docs/:kind/:year', async c => {
  const kind = c.req.param('kind');
  const year = Number(c.req.param('year'));
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM document_chunks WHERE kind = ? AND year = ?`).bind(kind, year),
    c.env.DB.prepare(`DELETE FROM documents WHERE kind = ? AND year = ?`).bind(kind, year),
  ]);
  return c.json({ ok: true });
});

app.notFound(c => fail(c, 404, 'Nicht gefunden'));
