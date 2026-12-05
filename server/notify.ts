// Benachrichtigungen: Warteschlange, Termin-Erinnerung (Standard 4 Tage vorher, im Admin-Bereich einstellbar), sofortige Termin-Info – jeweils nur an die
// Zielgruppen des Termins (leer = alle). Gesendet wird in kleinen Portionen, weil Cloudflare im Gratis-Tarif
// höchstens 50 Unteranfragen pro Aufruf erlaubt. Ausgelöst wird durch normale App-Aufrufe (höchstens alle
// 5 Minuten) und – falls eingerichtet – durch den täglichen Wecker (cron-worker/).
import type { Env } from './env';
import { createVapid, sendPush, type Vapid } from './push';

const DAY = 86400000;
export const REMIND_DAYS_DEFAULT = 4;

/** Vorlaufzeit der Termin-Erinnerung in Tagen (Einstellung der Admins, 1–30) */
export async function getRemindDays(db: D1Database): Promise<number> {
  const row = await db.prepare(`SELECT value FROM settings WHERE key = 'remindDays'`).first<{ value: string }>();
  const n = Number(row?.value);
  return Number.isInteger(n) && n >= 1 && n <= 30 ? n : REMIND_DAYS_DEFAULT;
}
// Gratis-Tarif: 10 ms CPU und 50 Unteranfragen je Aufruf – 20 Nachrichten ≈ 4–5 ms CPU
const BATCH = 20;

export async function getVapid(db: D1Database): Promise<Vapid> {
  const row = await db.prepare(`SELECT value FROM settings WHERE key = 'vapid'`).first<{ value: string }>();
  if (row) return JSON.parse(row.value) as Vapid;
  const fresh = await createVapid();
  await db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('vapid', ?)`).bind(JSON.stringify(fresh)).run();
  // falls zwei Aufrufe gleichzeitig Schlüssel erzeugt haben: es gilt der gespeicherte
  const saved = await db.prepare(`SELECT value FROM settings WHERE key = 'vapid'`).first<{ value: string }>();
  return JSON.parse(saved!.value) as Vapid;
}

export interface Payload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** Anweisung: Nachricht für alle Abos der Zielgruppen einreihen (leer = alle aktiven Mitglieder).
 *  Mit guard nur, wenn die Termin-Erinnerung genau mit diesem Zeitstempel als erledigt markiert ist (für Batches)
 *  und der Termin nicht „nur im Kalender“ steht. */
export function enqueueStatement(db: D1Database, groups: string[], payload: Payload, guard?: { eventId: string; at: number }): D1PreparedStatement {
  const now = Date.now();
  const json = JSON.stringify(payload);
  const guardSql = guard
    ? `EXISTS (SELECT 1 FROM event_push WHERE event_id = ? AND reminder_at = ?) AND NOT EXISTS (SELECT 1 FROM event_silent WHERE event_id = ?)`
    : '';
  const guardVals = guard ? [guard.eventId, guard.at, guard.eventId] : [];
  return groups.length
    ? db.prepare(
      `INSERT INTO push_queue (sub_id, payload, next_at)
       SELECT DISTINCT s.id, ?, ? FROM push_subs s JOIN members m ON m.id = s.member_id AND m.active = 1
       JOIN member_groups g ON g.member_id = s.member_id
       WHERE g.group_id IN (${groups.map(() => '?').join(',')})${guard ? ` AND ${guardSql}` : ''}`,
    ).bind(json, now, ...groups, ...guardVals)
    : db.prepare(
      `INSERT INTO push_queue (sub_id, payload, next_at)
       SELECT s.id, ?, ? FROM push_subs s JOIN members m ON m.id = s.member_id AND m.active = 1${guard ? ` WHERE ${guardSql}` : ''}`,
    ).bind(json, now, ...guardVals);
}

/** Nachricht für alle Abos der Zielgruppen einreihen (leer = alle aktiven Mitglieder) */
export async function enqueue(db: D1Database, groups: string[], payload: Payload): Promise<number> {
  const res = await enqueueStatement(db, groups, payload).run();
  return res.meta.changes ?? 0;
}

/** Bis zu BATCH Nachrichten senden; ungültige Abos löschen, Fehlschläge später erneut versuchen.
 *  first = gerade eingereihte Nachricht (Payload-Text): die geht vor älteren Nachrichten in der Warteschlange hinaus,
 *  damit z. B. ein Anmeldewunsch nicht hinter einer großen „Nachricht an alle“ wartet. */
export async function processQueue(db: D1Database, subject: string, max = BATCH, first?: string): Promise<number> {
  const now = Date.now();
  const { results } = await db.prepare(
    `SELECT q.id, q.payload, q.attempts, s.id AS sub_id, s.endpoint, s.p256dh, s.auth
     FROM push_queue q JOIN push_subs s ON s.id = q.sub_id WHERE q.next_at <= ? ORDER BY (q.payload = ?) DESC, q.id LIMIT ?`,
  ).bind(now, first ?? '', max).all<{ id: number; payload: string; attempts: number; sub_id: string; endpoint: string; p256dh: string; auth: string }>();
  if (!results.length) return 0;
  const vapid = await getVapid(db);
  const stmts: D1PreparedStatement[] = [];
  for (let i = 0; i < results.length; i += 8) {
    const part = results.slice(i, i + 8);
    const outcomes = await Promise.all(part.map(r => sendPush(r, JSON.parse(r.payload), vapid, subject)));
    part.forEach((r, j) => {
      if (outcomes[j] === 'ok') {
        stmts.push(db.prepare(`DELETE FROM push_queue WHERE id = ?`).bind(r.id));
        stmts.push(db.prepare(`UPDATE push_subs SET last_ok = ? WHERE id = ?`).bind(now, r.sub_id));
      } else if (outcomes[j] === 'gone' || r.attempts >= 5) {
        stmts.push(db.prepare(`DELETE FROM push_queue WHERE id = ?`).bind(r.id));
        if (outcomes[j] === 'gone') stmts.push(db.prepare(`DELETE FROM push_subs WHERE id = ?`).bind(r.sub_id));
      } else {
        stmts.push(db.prepare(`UPDATE push_queue SET attempts = attempts + 1, next_at = ? WHERE id = ?`)
          .bind(now + 5 * 60000 * 2 ** r.attempts, r.id));
      }
    });
  }
  if (stmts.length) await db.batch(stmts);
  return results.length;
}

const fmtDate = (ms: number, allDay: boolean) => new Intl.DateTimeFormat('de-AT', {
  timeZone: 'Europe/Vienna', weekday: 'short', day: 'numeric', month: 'numeric',
  ...(allDay ? {} : { hour: '2-digit', minute: '2-digit' }),
}).format(new Date(ms)).replace(/,(?=\s\d{1,2}:)/, ',');

export function eventLine(e: { title: string; starts_at: number; all_day: number; location: string }): string {
  return [e.title, fmtDate(e.starts_at, !!e.all_day), e.location].filter(Boolean).join(' · ');
}

function daysLabel(startsAt: number): string {
  const days = Math.round((startsAt - Date.now()) / DAY);
  if (days <= 0) return 'Termin heute';
  if (days === 1) return 'Termin morgen';
  return `Termin in ${days} Tagen`;
}

/** Gruppen, deren Termine alle sehen (Admin-Einstellung je Gruppe, z. B. 1. Zug, 2. Zug, Einsatzgruppe) */
export async function readPublicGroups(db: D1Database): Promise<string[]> {
  const row = await db.prepare(`SELECT value FROM settings WHERE key = 'publicGroups'`).first<{ value: string }>();
  try {
    const list = JSON.parse(row?.value ?? '[]');
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Empfänger eines Termin-Push nach demselben Prinzip wie die Sichtbarkeit: wer den Termin sieht, bekommt die Nachricht.
 * Gehört der Termin zu einer Gruppe, deren Termine alle sehen → an alle ([]); sonst nur an die Gruppen.
 */
export function eventAudience(groups: string[], publicGroups: string[]): string[] {
  return groups.some(g => publicGroups.includes(g)) ? [] : groups;
}

/** Fällige Erinnerungen (Termin innerhalb der Vorlaufzeit, noch nicht erinnert) einreihen.
 *  Fest 5 Abfragen, egal wie viele Termine: Markieren und Einreihen laufen je Termin gemeinsam in einem Batch
 *  (eine Transaktion) – schlägt etwas fehl, bleibt der Termin unmarkiert und wird beim nächsten Mal erinnert.
 *  Doppelte Erinnerungen bei gleichzeitigen Aufrufen verhindert die Bedingung „reminder_at = dieser Zeitstempel“. */
export async function queueReminders(db: D1Database): Promise<number> {
  const now = Date.now();
  const days = await getRemindDays(db);
  const { results } = await db.prepare(
    `SELECT e.id, e.title, e.starts_at, e.all_day, e.location FROM events e
     LEFT JOIN event_push p ON p.event_id = e.id
     WHERE e.starts_at > ? AND e.starts_at <= ? AND (p.event_id IS NULL OR p.reminder_at IS NULL)
       AND NOT EXISTS (SELECT 1 FROM event_silent s WHERE s.event_id = e.id)
     ORDER BY e.starts_at LIMIT 8`,
  ).bind(now, now + days * DAY).all<{ id: string; title: string; starts_at: number; all_day: number; location: string }>();
  if (!results.length) return 0;
  const [pub, groupRows] = await Promise.all([
    readPublicGroups(db),
    db.prepare(`SELECT event_id, group_id FROM event_groups WHERE event_id IN (${results.map(() => '?').join(',')})`)
      .bind(...results.map(e => e.id)).all<{ event_id: string; group_id: string }>(),
  ]);
  const stmts: D1PreparedStatement[] = [];
  for (const e of results) {
    const groups = groupRows.results.filter(r => r.event_id === e.id).map(r => r.group_id);
    stmts.push(db.prepare(
      `INSERT INTO event_push (event_id, reminder_at) VALUES (?, ?)
       ON CONFLICT (event_id) DO UPDATE SET reminder_at = excluded.reminder_at WHERE event_push.reminder_at IS NULL`,
    ).bind(e.id, now));
    stmts.push(enqueueStatement(db, eventAudience(groups, pub),
      { title: daysLabel(e.starts_at), body: eventLine(e), url: '/#termine', tag: `event-${e.id}` }, { eventId: e.id, at: now }));
  }
  await db.batch(stmts);
  return results.length;
}

/** Erinnerungs-Status nach Anlegen/Ändern: kurzfristige Termine (innerhalb der Vorlaufzeit) werden nicht mehr
 *  automatisch erinnert – dafür gibt es beim Anlegen „Push sofort versenden“ */
export function markReminder(db: D1Database, eventId: string, startsAt: number, days: number): D1PreparedStatement {
  const now = Date.now();
  return startsAt <= now + days * DAY
    ? db.prepare(
      `INSERT INTO event_push (event_id, reminder_at) VALUES (?, ?)
       ON CONFLICT (event_id) DO UPDATE SET reminder_at = COALESCE(event_push.reminder_at, excluded.reminder_at)`,
    ).bind(eventId, now)
    : db.prepare(
      `INSERT INTO event_push (event_id, reminder_at) VALUES (?, NULL)
       ON CONFLICT (event_id) DO UPDATE SET reminder_at = NULL`,
    ).bind(eventId);
}

/** Bei normalen App-Aufrufen: höchstens alle 5 Minuten Erinnerungen prüfen und eine Portion senden */
export async function pushTick(env: Env, subject: string): Promise<void> {
  const now = Date.now();
  const claim = await env.DB.prepare(`UPDATE settings SET value = ? WHERE key = 'pushTick' AND CAST(value AS INTEGER) < ?`)
    .bind(String(now), now - 5 * 60000).run();
  if (!claim.meta.changes) return;
  await queueReminders(env.DB);
  await processQueue(env.DB, subject, 10);
}

export async function queueSize(db: D1Database): Promise<number> {
  return (await db.prepare(`SELECT COUNT(*) AS n FROM push_queue WHERE next_at <= ?`).bind(Date.now()).first<{ n: number }>())?.n ?? 0;
}
