import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { csrf } from 'hono/csrf';
import { HTTPException } from 'hono/http-exception';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AppEnv } from './env';
import { ensureSchema } from './schema';
import { hmacHex, randomCode, randomHex, safeEqual } from './crypto';
import { BlsError, einsatzStatus } from './blaulichtsms';
import {
  EVENT_CATEGORIES,
  RANKS,
  normalizeCode,
  type EventItem,
  type Me,
  type Member,
  type QuizCategory,
  type QuizQuestion,
  type QuizStatsMember,
  type RegisterMember,
  type Role,
} from '../shared/types';

// ---------------------------------------------------------------- Anmeldung per Gerät
//
// Ein Kamerad registriert sein Handy einmal: QR-Code im Feuerwehrhaus scannen (enthält einen geheimen
// Registrierungscode), Namen wählen – fertig. Das Gerät bekommt einen zufälligen Schlüssel als
// HttpOnly-Cookie; in der Datenbank liegt nur dessen HMAC. Pro Mitglied ist höchstens ein Gerät erlaubt.
// Admins sehen alle Geräte und können sie entfernen. Notfall-Zugang: mit dem SETUP_CODE kann man sich
// jederzeit als Admin registrieren (falls alle Admins ihr Handy verloren haben).

const DEVICE_COOKIE = 'ffs_device';
const DEVICE_MAX_AGE = 400 * 86_400; // Sekunden – Höchstwert, den Browser für Cookies akzeptieren
const DAY = 86_400_000;
const HOUR = 3_600_000;
const LIVE_HOST = 'feuerwehr.einsatz.or.at';

type C = Context<AppEnv>;

const fail = (c: C, status: 400 | 401 | 403 | 404 | 409 | 429 | 500 | 503, message: string) =>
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

function setDeviceCookie(c: C, token: string) {
  setCookie(c, DEVICE_COOKIE, token, { httpOnly: true, secure: true, sameSite: 'Strict', path: '/', maxAge: DEVICE_MAX_AGE });
}

/** Registriert ein neues Gerät für ein Mitglied (ersetzt ein vorhandenes, wenn replace=true) */
async function registerDevice(c: C, memberId: string, label: string, replace: boolean): Promise<boolean> {
  const token = randomHex(32);
  const now = Date.now();
  const insert = c.env.DB.prepare(
    `INSERT ${replace ? 'OR REPLACE' : 'OR IGNORE'} INTO devices (id, member_id, token_hash, label, created_at, last_seen)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).bind(randomHex(8), memberId, await tokenHash(c, token), label, now, now);
  const res = await insert.run();
  if (!res.meta.changes) return false; // Mitglied hat schon ein Gerät (UNIQUE member_id)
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
  return (row?.count ?? 0) > limit;
}

async function registrationCode(c: C): Promise<string> {
  const row = await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'registrationCode'`).first<{ value: string }>();
  if (row) return row.value;
  await c.env.DB.prepare(`INSERT OR IGNORE INTO settings VALUES ('registrationCode', ?)`).bind(randomCode()).run();
  const again = await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'registrationCode'`).first<{ value: string }>();
  return again!.value;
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

const SETUP_CODE_HINT = 'SETUP_CODE in Cloudflare ist zu kurz – mindestens 8 Buchstaben/Ziffern (siehe Anleitung)';

/** Gerät, das diese Anfrage schickt (falls registriert) */
async function currentDevice(c: C): Promise<{ id: string; member_id: string; name: string } | null> {
  const token = getCookie(c, DEVICE_COOKIE);
  if (!token) return null;
  return c.env.DB.prepare(
    `SELECT d.id, d.member_id, m.name FROM devices d JOIN members m ON m.id = d.member_id WHERE d.token_hash = ?`,
  ).bind(await tokenHash(c, token)).first();
}

// ---------------------------------------------------------------- Middleware

const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, DEVICE_COOKIE);
  if (!token) return fail(c, 401, 'Dieses Gerät ist nicht registriert');
  const row = await c.env.DB.prepare(
    `SELECT m.*, d.id AS device_id, d.last_seen FROM devices d JOIN members m ON m.id = d.member_id
     WHERE d.token_hash = ? AND m.active = 1`,
  )
    .bind(await tokenHash(c, token))
    .first<MemberRow & { device_id: string; last_seen: number }>();
  if (!row) {
    deleteCookie(c, DEVICE_COOKIE, { path: '/' });
    return fail(c, 401, 'Dieses Gerät ist nicht (mehr) registriert');
  }
  c.set('user', toMe(row));
  // "zuletzt aktiv" höchstens stündlich schreiben und dabei das Cookie verlängern
  if (Date.now() - row.last_seen > HOUR) {
    await c.env.DB.prepare(`UPDATE devices SET last_seen = ? WHERE id = ?`).bind(Date.now(), row.device_id).run();
    setDeviceCookie(c, token);
  }
  await next();
};

const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get('user').role !== 'admin') return fail(c, 403, 'Nur für Admins');
  await next();
};

// ---------------------------------------------------------------- App

export const app = new Hono<AppEnv>().basePath('/api');

app.use('*', csrf());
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
  const b = await body<{ code: string; name: string; rank: string; deviceLabel: string }>(c);
  // erst prüfen, ob die Einrichtung schon erledigt ist – dann wird der Code gar nicht mehr geprüft
  const existing = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM members`).first<{ n: number }>();
  if (existing?.n) return fail(c, 409, 'Einrichtung bereits abgeschlossen');
  if (await setupThrottled(c)) return fail(c, 429, 'Zu viele Versuche. Bitte in einer Stunde erneut probieren.');
  if (normalizeCode(c.env.SETUP_CODE ?? '').length < 8) return fail(c, 503, SETUP_CODE_HINT);
  if (!setupCodeOk(c, b.code)) return fail(c, 403, 'Einrichtungscode falsch');
  const name = str(b.name, 80);
  if (!name) return fail(c, 400, 'Name fehlt');

  const id = randomHex(8);
  // nur einfügen, wenn es noch kein Mitglied gibt (atomar, auch bei gleichzeitigen Anfragen)
  const res = await c.env.DB.prepare(
    `INSERT INTO members (id, name, rank, role, pin_hash, ai_access, created_at)
     SELECT ?, ?, ?, 'admin', '', 1, ? WHERE NOT EXISTS (SELECT 1 FROM members)`,
  ).bind(id, name, str(b.rank, 60) || RANKS[0], Date.now()).run();
  if (!res.meta.changes) return fail(c, 409, 'Einrichtung bereits abgeschlossen');
  await registerDevice(c, id, deviceLabel(c, b.deviceLabel), true);
  const row = await c.env.DB.prepare(`SELECT * FROM members WHERE id = ?`).bind(id).first<MemberRow>();
  return c.json(toMe(row!));
});

/** Prüft den Registrierungscode aus dem QR-Code und liefert die Namen zur Auswahl */
app.post('/register/check', async c => {
  const b = await body<{ code: string }>(c);
  if (await throttled(c, 'register', 200, HOUR)) return fail(c, 429, 'Zu viele Versuche. Bitte in einer Stunde erneut probieren.');
  if (!safeEqual(normalizeCode(str(b.code, 40)), await registrationCode(c))) {
    return fail(c, 403, 'Code ungültig – bitte den aktuellen QR-Code im Feuerwehrhaus scannen');
  }
  const { results } = await c.env.DB.prepare(
    `SELECT m.id, m.name, m.role, EXISTS (SELECT 1 FROM devices d WHERE d.member_id = m.id) AS registered
     FROM members m WHERE m.active = 1 ORDER BY m.name`,
  ).all<{ id: string; name: string; role: Role; registered: number }>();
  return c.json(results.map((r): RegisterMember => ({ id: r.id, name: r.name, registered: !!r.registered, admin: r.role === 'admin' })));
});

/** Registriert dieses Gerät für ein Mitglied (nur wenn für den Namen noch kein Gerät existiert) */
app.post('/register', async c => {
  const b = await body<{ code: string; memberId: string; deviceLabel: string }>(c);
  if (await throttled(c, 'register', 200, HOUR)) return fail(c, 429, 'Zu viele Versuche. Bitte in einer Stunde erneut probieren.');
  if (!safeEqual(normalizeCode(str(b.code, 40)), await registrationCode(c))) {
    return fail(c, 403, 'Code ungültig – bitte den aktuellen QR-Code im Feuerwehrhaus scannen');
  }
  const m = await c.env.DB.prepare(`SELECT * FROM members WHERE id = ? AND active = 1`).bind(str(b.memberId, 40)).first<MemberRow>();
  if (!m) return fail(c, 404, 'Name nicht gefunden');
  // Admin-Rechte gibt es nicht per QR-Code (sonst könnte jemand einen neu angelegten Admin "übernehmen")
  if (m.role === 'admin') {
    return fail(c, 403, 'Admins können sich nicht per QR-Code registrieren. Ein anderer Admin stellt die Rolle kurz auf „Mitglied“ – nach der Registrierung wieder auf „Administrator“.');
  }
  const already = await currentDevice(c);
  if (already) return fail(c, 409, `Dieses Gerät ist bereits für ${already.name} registriert.`);
  if (!(await registerDevice(c, m.id, deviceLabel(c, b.deviceLabel), false))) {
    return fail(c, 409, 'Für diesen Namen ist bereits ein Gerät registriert. Ein Admin kann das alte Gerät entfernen.');
  }
  return c.json(toMe(m));
});

/** Notfall-Zugang: mit dem SETUP_CODE dieses Gerät als Admin registrieren (ersetzt ein altes Gerät) */
app.post('/emergency/check', async c => {
  const b = await body<{ code: string }>(c);
  if (await setupThrottled(c)) return fail(c, 429, 'Zu viele Versuche. Bitte in einer Stunde erneut probieren.');
  if (normalizeCode(c.env.SETUP_CODE ?? '').length < 8) return fail(c, 503, SETUP_CODE_HINT);
  if (!setupCodeOk(c, b.code)) return fail(c, 403, 'Einrichtungscode falsch');
  const { results } = await c.env.DB.prepare(`SELECT id, name FROM members WHERE active = 1 ORDER BY name`).all<{ id: string; name: string }>();
  return c.json(results.map((r): RegisterMember => ({ ...r, registered: false })));
});

app.post('/emergency', async c => {
  const b = await body<{ code: string; memberId: string; deviceLabel: string }>(c);
  if (await setupThrottled(c)) return fail(c, 429, 'Zu viele Versuche. Bitte in einer Stunde erneut probieren.');
  if (normalizeCode(c.env.SETUP_CODE ?? '').length < 8) return fail(c, 503, SETUP_CODE_HINT);
  if (!setupCodeOk(c, b.code)) return fail(c, 403, 'Einrichtungscode falsch');
  const id = str(b.memberId, 40);
  // War dieses Gerät schon für jemand anderen registriert, diese alte Registrierung lösen
  const already = await currentDevice(c);
  if (already && already.member_id !== id) await c.env.DB.prepare(`DELETE FROM devices WHERE id = ?`).bind(already.id).run();
  const res = await c.env.DB.prepare(`UPDATE members SET role = 'admin' WHERE id = ? AND active = 1`).bind(id).run();
  if (!res.meta.changes) return fail(c, 404, 'Name nicht gefunden');
  await registerDevice(c, id, deviceLabel(c, b.deviceLabel), true);
  const m = await c.env.DB.prepare(`SELECT * FROM members WHERE id = ?`).bind(id).first<MemberRow>();
  return c.json(toMe(m!));
});

// ---------- Angemeldet

app.use('/me', requireUser);
app.use('/logout', requireUser);
app.use('/settings', requireUser);
app.use('/einsatz', requireUser);
app.use('/quiz/*', requireUser);
app.use('/events', requireUser);
app.use('/events/*', requireUser);
app.use('/members', requireUser, requireAdmin);
app.use('/members/*', requireUser, requireAdmin);
app.use('/admin/*', requireUser, requireAdmin);

app.get('/me', c => c.json(c.get('user')));

/** Dieses Gerät abmelden – danach ist eine neue Registrierung per QR-Code nötig */
app.post('/logout', async c => {
  await c.env.DB.prepare(`DELETE FROM devices WHERE member_id = ?`).bind(c.get('user').id).run();
  deleteCookie(c, DEVICE_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

/** Aktuelle Einsätze aus BlaulichtSMS (nur Anzeige – alarmiert wird weiter über BlaulichtSMS) */
app.get('/einsatz', async c => {
  try {
    return c.json(await einsatzStatus(c.env));
  } catch (err) {
    if (err instanceof BlsError) return fail(c, 503, err.message);
    throw err;
  }
});

app.get('/settings', async c => {
  const row = await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'liveUrl'`).first<{ value: string }>();
  return c.json({ liveUrl: row?.value ?? '' });
});

app.put('/settings', requireAdmin, async c => {
  const b = await body<{ liveUrl: string }>(c);
  const url = str(b.liveUrl, 2000);
  let host = '';
  try {
    const u = new URL(url);
    host = u.protocol === 'https:' ? u.hostname : '';
  } catch {
    /* ungültig */
  }
  if (host !== LIVE_HOST) return fail(c, 400, `Bitte einen Link von https://${LIVE_HOST} eingeben`);
  await c.env.DB.prepare(`INSERT OR REPLACE INTO settings VALUES ('liveUrl', ?)`).bind(url).run();
  return c.json({ liveUrl: url });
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
            (SELECT COUNT(*) FROM quiz_results r WHERE r.member_id = m.id) AS quiz_count
     FROM members m LEFT JOIN devices d ON d.member_id = m.id
     ORDER BY m.active DESC, m.name`,
  ).all<MemberRow & { device_label: string | null; device_created: number | null; device_seen: number | null; quiz_count: number }>();
  const members: Member[] = results.map(r => ({
    ...toMe(r),
    active: !!r.active,
    quizAccess: parseAccess(r.quiz_access),
    createdAt: r.created_at,
    device: r.device_created ? { label: r.device_label ?? '', createdAt: r.device_created, lastSeen: r.device_seen ?? r.device_created } : null,
    quizCount: r.quiz_count,
  }));
  return c.json(members);
});

async function nameTaken(c: C, name: string, exceptId = ''): Promise<boolean> {
  return !!(await c.env.DB.prepare(`SELECT 1 FROM members WHERE lower(name) = lower(?) AND id <> ?`).bind(name, exceptId).first());
}

app.post('/members', async c => {
  const b = await body<{ name: string; rank: string }>(c);
  const name = str(b.name, 80);
  if (!name) return fail(c, 400, 'Name fehlt');
  if (await nameTaken(c, name)) return fail(c, 409, 'Ein Mitglied mit diesem Namen gibt es schon');
  const id = randomHex(8);
  // Neue Mitglieder sind immer "Mitglied" – die Admin-Rolle vergibt ein Admin erst nach der Registrierung
  await c.env.DB.prepare(`INSERT INTO members (id, name, rank, role, pin_hash, created_at) VALUES (?, ?, ?, 'member', '', ?)`)
    .bind(id, name, str(b.rank, 60) || 'Feuerwehrmann/-frau', Date.now())
    .run();
  return c.json({ id });
});

app.patch('/members/:id', async c => {
  const id = c.req.param('id');
  const b = await body<{ name: string; rank: string; role: Role; aiAccess: boolean; quizAccess: string[] | null; active: boolean }>(c);
  const me = c.get('user');
  const sets: string[] = [];
  const vals: unknown[] = [];
  const set = (col: string, v: unknown) => { sets.push(`${col} = ?`); vals.push(v); };

  if (b.name !== undefined) {
    const n = str(b.name, 80);
    if (!n) return fail(c, 400, 'Name fehlt');
    if (await nameTaken(c, n, id)) return fail(c, 409, 'Ein Mitglied mit diesem Namen gibt es schon');
    set('name', n);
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
  if (!sets.length) return fail(c, 400, 'Keine Änderung');

  const res = await c.env.DB.prepare(`UPDATE members SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, id).run();
  if (!res.meta.changes) return fail(c, 404, 'Mitglied nicht gefunden');
  if (b.active === false) await c.env.DB.prepare(`DELETE FROM devices WHERE member_id = ?`).bind(id).run();
  return c.json({ ok: true });
});

/** Registriertes Gerät eines Mitglieds entfernen (Handy verloren, neues Handy, falsche Registrierung) */
app.delete('/members/:id/device', async c => {
  const id = c.req.param('id');
  if (id === c.get('user').id) return fail(c, 400, 'Dein eigenes Gerät meldest du unter „Mein Konto“ ab');
  await c.env.DB.prepare(`DELETE FROM devices WHERE member_id = ?`).bind(id).run();
  return c.json({ ok: true });
});

app.delete('/members/:id', async c => {
  const id = c.req.param('id');
  if (id === c.get('user').id) return fail(c, 400, 'Du kannst dich nicht selbst löschen');
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM devices WHERE member_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM quiz_results WHERE member_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM members WHERE id = ?`).bind(id),
  ]);
  return c.json({ ok: true });
});

app.get('/admin/registration', async c => c.json({ code: await registrationCode(c) }));

/** Neuen QR-Code erzeugen – der alte wird sofort ungültig (bereits registrierte Geräte bleiben angemeldet) */
app.post('/admin/registration/rotate', async c => {
  const code = randomCode();
  await c.env.DB.prepare(`INSERT OR REPLACE INTO settings VALUES ('registrationCode', ?)`).bind(code).run();
  return c.json({ code });
});

// ---------- Termine (alle lesen, Admins pflegen)

interface EventRow {
  id: string; title: string; category: string; starts_at: number; ends_at: number | null; all_day: number;
  location: string; description: string; created_by: string; updated_at: number;
}
const toEvent = (r: EventRow): EventItem => ({
  id: r.id, title: r.title, category: r.category, startsAt: r.starts_at, endsAt: r.ends_at, allDay: !!r.all_day,
  location: r.location, description: r.description, createdBy: r.created_by, updatedAt: r.updated_at,
});

/** Prüft und normalisiert die Eingaben eines Termins; Fehlertext oder Werte */
function readEvent(b: Partial<EventItem>): string | Omit<EventItem, 'id' | 'createdBy' | 'updatedAt'> {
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
    `SELECT * FROM events WHERE COALESCE(ends_at, starts_at) >= ? AND starts_at < ? ORDER BY starts_at LIMIT 1000`,
  ).bind(since, to).all<EventRow>();
  return c.json(results.map(toEvent));
});

/** Serie anlegen: gleicher Termin an mehreren Tagen (z. B. Monatsübung jeden 1. Freitag) */
app.post('/events/series', requireAdmin, async c => {
  const b = await body<EventItem & { starts: number[] }>(c);
  const e = readEvent(b);
  if (typeof e === 'string') return fail(c, 400, e);
  const starts = Array.isArray(b.starts) ? [...new Set(b.starts.map(Number))].filter(n => Number.isFinite(n) && n > 0) : [];
  if (!starts.length) return fail(c, 400, 'Keine Termine in der Serie');
  if (starts.length > 120) return fail(c, 400, 'Höchstens 120 Termine auf einmal');
  const duration = e.endsAt === null ? null : e.endsAt - e.startsAt;
  const now = Date.now();
  const by = c.get('user').name;
  await c.env.DB.batch(starts.map(s =>
    c.env.DB.prepare(
      `INSERT INTO events (id, title, category, starts_at, ends_at, all_day, location, description, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(randomHex(8), e.title, e.category, s, duration === null ? null : s + duration, e.allDay ? 1 : 0, e.location, e.description, by, now, now),
  ));
  return c.json({ created: starts.length });
});

app.post('/events', requireAdmin, async c => {
  const e = readEvent(await body<EventItem>(c));
  if (typeof e === 'string') return fail(c, 400, e);
  const id = randomHex(8);
  const now = Date.now();
  await c.env.DB.prepare(
    `INSERT INTO events (id, title, category, starts_at, ends_at, all_day, location, description, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, e.title, e.category, e.startsAt, e.endsAt, e.allDay ? 1 : 0, e.location, e.description, c.get('user').name, now, now).run();
  return c.json({ id });
});

app.put('/events/:id', requireAdmin, async c => {
  const e = readEvent(await body<EventItem>(c));
  if (typeof e === 'string') return fail(c, 400, e);
  const res = await c.env.DB.prepare(
    `UPDATE events SET title = ?, category = ?, starts_at = ?, ends_at = ?, all_day = ?, location = ?, description = ?, updated_at = ?
     WHERE id = ?`,
  ).bind(e.title, e.category, e.startsAt, e.endsAt, e.allDay ? 1 : 0, e.location, e.description, Date.now(), c.req.param('id')).run();
  if (!res.meta.changes) return fail(c, 404, 'Termin nicht gefunden');
  return c.json({ ok: true });
});

app.delete('/events/:id', requireAdmin, async c => {
  await c.env.DB.prepare(`DELETE FROM events WHERE id = ?`).bind(c.req.param('id')).run();
  return c.json({ ok: true });
});

app.notFound(c => fail(c, 404, 'Nicht gefunden'));
