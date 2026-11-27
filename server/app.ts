import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { csrf } from 'hono/csrf';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AppEnv } from './env';
import { ensureSchema } from './schema';
import { hashPin, randomHex, sha256Hex, verifyPin } from './crypto';
import {
  EVENT_CATEGORIES,
  PIN_RULE,
  RANKS,
  type EventItem,
  type LoginMember,
  type Me,
  type Member,
  type QuizCategory,
  type QuizQuestion,
  type QuizStatsMember,
  type Role,
} from '../shared/types';

const SESSION_COOKIE = 'ffs_session';
const DAY = 86_400_000;
const MAX_FAILS = 5;
const LOCK_BASE_MS = 15 * 60_000; // 15 min, verdoppelt sich bei jeder weiteren Sperre
const LOCK_MAX_MS = DAY;

type C = Context<AppEnv>;

const fail = (c: C, status: 400 | 401 | 403 | 404 | 409 | 429 | 500, message: string) =>
  c.json({ error: message }, status);

interface MemberRow {
  id: string;
  name: string;
  rank: string;
  role: Role;
  pin_hash: string;
  ai_access: number;
  quiz_access: string | null;
  active: number;
  created_at: number;
  last_login: number | null;
  login_count: number;
  failed_logins: number;
  lock_count: number;
  locked_until: number;
}

const toMe = (r: MemberRow): Me => ({
  id: r.id,
  name: r.name,
  rank: r.rank,
  role: r.role,
  aiAccess: !!r.ai_access,
});

const parseAccess = (v: string | null): string[] | null => (v ? (JSON.parse(v) as string[]) : null);

// ---------------------------------------------------------------- Middleware

const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return fail(c, 401, 'Nicht angemeldet');
  const row = await c.env.DB.prepare(
    `SELECT m.* FROM sessions s JOIN members m ON m.id = s.member_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND m.active = 1`,
  )
    .bind(await sha256Hex(token), Date.now())
    .first<MemberRow>();
  if (!row) {
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return fail(c, 401, 'Sitzung abgelaufen');
  }
  c.set('user', toMe(row));
  await next();
};

const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get('user').role !== 'admin') return fail(c, 403, 'Nur für Admins');
  await next();
};

async function body<T>(c: C): Promise<Partial<T>> {
  try {
    return (await c.req.json()) as Partial<T>;
  } catch {
    return {};
  }
}

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// ---------------------------------------------------------------- App

export const app = new Hono<AppEnv>().basePath('/api');

app.use('*', csrf());
app.use('*', async (c, next) => {
  if (!c.env.APP_SECRET) return fail(c, 500, 'APP_SECRET ist in Cloudflare nicht gesetzt');
  await ensureSchema(c.env.DB);
  await next();
  c.header('Cache-Control', 'no-store');
});

app.onError((err, c) => {
  console.error(err);
  return fail(c, 500, 'Serverfehler');
});

// ---------- Öffentlich

app.get('/status', async c => {
  const n = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM members`).first<{ n: number }>();
  return c.json({ setupRequired: !n?.n });
});

/** Ersteinrichtung: legt den ersten Admin an – nur möglich, solange es noch keine Mitglieder gibt */
app.post('/setup', async c => {
  const b = await body<{ code: string; name: string; rank: string; pin: string }>(c);
  if (!c.env.SETUP_CODE) return fail(c, 403, 'SETUP_CODE ist in Cloudflare nicht gesetzt');
  if (str(b.code) !== c.env.SETUP_CODE) return fail(c, 403, 'Einrichtungscode falsch');
  const name = str(b.name, 80);
  const pin = str(b.pin, 6);
  if (!name) return fail(c, 400, 'Name fehlt');
  if (!PIN_RULE.test(pin)) return fail(c, 400, 'PIN muss 4–6 Ziffern haben');

  const n = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM members`).first<{ n: number }>();
  if (n?.n) return fail(c, 409, 'Einrichtung bereits abgeschlossen');

  await c.env.DB.prepare(
    `INSERT INTO members (id, name, rank, role, pin_hash, ai_access, created_at) VALUES (?, ?, ?, 'admin', ?, 1, ?)`,
  )
    .bind(randomHex(8), name, str(b.rank, 60) || RANKS[0], await hashPin(pin, c.env.APP_SECRET), Date.now())
    .run();
  return c.json({ ok: true });
});

app.get('/login-members', async c => {
  const { results } = await c.env.DB.prepare(`SELECT id, name FROM members WHERE active = 1 ORDER BY name`).all<LoginMember>();
  return c.json(results);
});

app.post('/login', async c => {
  const b = await body<{ memberId: string; pin: string; remember: boolean }>(c);
  const now = Date.now();
  const m = await c.env.DB.prepare(`SELECT * FROM members WHERE id = ? AND active = 1`)
    .bind(str(b.memberId, 40))
    .first<MemberRow>();
  if (!m) return fail(c, 401, 'Benutzer oder PIN falsch');

  if (m.locked_until > now) {
    const min = Math.ceil((m.locked_until - now) / 60_000);
    return fail(c, 429, `Zu viele Fehlversuche. Gesperrt für ${min} Min.`);
  }

  if (!(await verifyPin(str(b.pin, 6), m.pin_hash, c.env.APP_SECRET))) {
    const fails = m.failed_logins + 1;
    if (fails >= MAX_FAILS) {
      const lockMs = Math.min(LOCK_BASE_MS * 2 ** m.lock_count, LOCK_MAX_MS);
      await c.env.DB.prepare(
        `UPDATE members SET failed_logins = 0, lock_count = lock_count + 1, locked_until = ? WHERE id = ?`,
      )
        .bind(now + lockMs, m.id)
        .run();
      return fail(c, 429, `Zu viele Fehlversuche. Gesperrt für ${Math.round(lockMs / 60_000)} Min.`);
    }
    await c.env.DB.prepare(`UPDATE members SET failed_logins = ? WHERE id = ?`).bind(fails, m.id).run();
    return fail(c, 401, `Benutzer oder PIN falsch (noch ${MAX_FAILS - fails} Versuche)`);
  }

  const token = randomHex(32);
  const ttl = b.remember ? 30 * DAY : DAY / 2;
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM sessions WHERE expires_at < ?`).bind(now),
    c.env.DB.prepare(`INSERT INTO sessions VALUES (?, ?, ?, ?)`).bind(await sha256Hex(token), m.id, now, now + ttl),
    c.env.DB.prepare(
      `UPDATE members SET failed_logins = 0, lock_count = 0, locked_until = 0,
              last_login = ?, login_count = login_count + 1 WHERE id = ?`,
    ).bind(now, m.id),
  ]);
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'Strict',
    path: '/',
    maxAge: ttl / 1000,
  });
  return c.json(toMe(m));
});

// ---------- Angemeldet

app.use('/me', requireUser);
app.use('/me/*', requireUser);
app.use('/logout', requireUser);
app.use('/settings', requireUser);
app.use('/quiz/*', requireUser);
app.use('/events', requireUser);
app.use('/events/*', requireUser);
app.use('/members', requireUser, requireAdmin);
app.use('/members/*', requireUser, requireAdmin);

app.get('/me', c => c.json(c.get('user')));

app.post('/logout', async c => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await c.env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(await sha256Hex(token)).run();
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

app.post('/me/pin', async c => {
  const b = await body<{ oldPin: string; newPin: string }>(c);
  const me = c.get('user');
  const row = await c.env.DB.prepare(`SELECT pin_hash FROM members WHERE id = ?`).bind(me.id).first<{ pin_hash: string }>();
  if (!row || !(await verifyPin(str(b.oldPin, 6), row.pin_hash, c.env.APP_SECRET))) return fail(c, 403, 'Aktuelle PIN falsch');
  const newPin = str(b.newPin, 6);
  if (!PIN_RULE.test(newPin)) return fail(c, 400, 'Neue PIN muss 4–6 Ziffern haben');
  await c.env.DB.prepare(`UPDATE members SET pin_hash = ? WHERE id = ?`).bind(await hashPin(newPin, c.env.APP_SECRET), me.id).run();
  return c.json({ ok: true });
});

app.get('/settings', async c => {
  const row = await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'liveUrl'`).first<{ value: string }>();
  return c.json({ liveUrl: row?.value ?? '' });
});

app.put('/settings', requireAdmin, async c => {
  const b = await body<{ liveUrl: string }>(c);
  const url = str(b.liveUrl, 2000);
  if (!/^https:\/\//.test(url)) return fail(c, 400, 'Bitte eine vollständige https://-Adresse eingeben');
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

// ---------- Mitglieder (Admin)

app.get('/members', async c => {
  const { results } = await c.env.DB.prepare(
    `SELECT m.*, (SELECT COUNT(*) FROM quiz_results r WHERE r.member_id = m.id) AS quiz_count
     FROM members m ORDER BY m.active DESC, m.name`,
  ).all<MemberRow & { quiz_count: number }>();
  const members: Member[] = results.map(r => ({
    ...toMe(r),
    active: !!r.active,
    quizAccess: parseAccess(r.quiz_access),
    createdAt: r.created_at,
    lastLogin: r.last_login,
    loginCount: r.login_count,
    quizCount: r.quiz_count,
  }));
  return c.json(members);
});

app.post('/members', async c => {
  const b = await body<{ name: string; rank: string; pin: string; role: Role }>(c);
  const name = str(b.name, 80);
  const pin = str(b.pin, 6);
  if (!name) return fail(c, 400, 'Name fehlt');
  if (!PIN_RULE.test(pin)) return fail(c, 400, 'PIN muss 4–6 Ziffern haben');
  const exists = await c.env.DB.prepare(`SELECT 1 FROM members WHERE lower(name) = lower(?)`).bind(name).first();
  if (exists) return fail(c, 409, 'Ein Mitglied mit diesem Namen gibt es schon');
  const id = randomHex(8);
  await c.env.DB.prepare(`INSERT INTO members (id, name, rank, role, pin_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(id, name, str(b.rank, 60) || RANKS[RANKS.length - 2], b.role === 'admin' ? 'admin' : 'member',
      await hashPin(pin, c.env.APP_SECRET), Date.now())
    .run();
  return c.json({ id });
});

app.patch('/members/:id', async c => {
  const id = c.req.param('id');
  const b = await body<{ name: string; rank: string; role: Role; aiAccess: boolean; quizAccess: string[] | null; active: boolean; pin: string }>(c);
  const me = c.get('user');
  const sets: string[] = [];
  const vals: unknown[] = [];
  const set = (col: string, v: unknown) => { sets.push(`${col} = ?`); vals.push(v); };

  if (b.name !== undefined) { const n = str(b.name, 80); if (!n) return fail(c, 400, 'Name fehlt'); set('name', n); }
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
  if (b.pin !== undefined) {
    const pin = str(b.pin, 6);
    if (!PIN_RULE.test(pin)) return fail(c, 400, 'PIN muss 4–6 Ziffern haben');
    set('pin_hash', await hashPin(pin, c.env.APP_SECRET));
    set('failed_logins', 0); set('lock_count', 0); set('locked_until', 0);
  }
  if (!sets.length) return fail(c, 400, 'Keine Änderung');

  const res = await c.env.DB.prepare(`UPDATE members SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, id).run();
  if (!res.meta.changes) return fail(c, 404, 'Mitglied nicht gefunden');
  // Wer deaktiviert wird oder eine neue PIN bekommt, wird überall abgemeldet
  if (b.active === false || b.pin !== undefined) {
    await c.env.DB.prepare(`DELETE FROM sessions WHERE member_id = ?`).bind(id).run();
  }
  return c.json({ ok: true });
});

app.delete('/members/:id', async c => {
  const id = c.req.param('id');
  if (id === c.get('user').id) return fail(c, 400, 'Du kannst dich nicht selbst löschen');
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM sessions WHERE member_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM quiz_results WHERE member_id = ?`).bind(id),
    c.env.DB.prepare(`DELETE FROM members WHERE id = ?`).bind(id),
  ]);
  return c.json({ ok: true });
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
  // Standard: ab heute (Zeitpunkt kommt vom Gerät, damit "heute" in Ortszeit gilt); mit past=1 auch das letzte Jahr
  const from = Number(c.req.query('from')) || Date.now() - DAY;
  const since = c.req.query('past') === '1' ? from - 365 * DAY : from;
  const { results } = await c.env.DB.prepare(
    `SELECT * FROM events WHERE COALESCE(ends_at, starts_at) >= ? ORDER BY starts_at LIMIT 500`,
  ).bind(since).all<EventRow>();
  return c.json(results.map(toEvent));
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
