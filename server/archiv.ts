// Einsatzarchiv: jeder Einsatz eine Zeile in D1 (Tabelle einsaetze).
//
// Quellen:
//  - BlaulichtSMS (automatisch): Alarmtext, Zeit, Gruppen, Ort und die Rückmeldungen (Name, Funktion, zugesagt/
//    abgesagt). Die Dashboard-Schnittstelle liefert die Alarme der letzten 24 Stunden plus den letzten Alarm – die App
//    speichert sie bei jedem Abruf (Live-Tab, im Hintergrund höchstens alle 10 Minuten, Wecker). Geschrieben wird nur,
//    wenn sich etwas geändert hat (Prüfsumme).
//  - Feuerwehr Einsatz Info (Import): die „Übersichtsliste“ des Kommando-Logins als CSV (Stichwort, Beschreibung,
//    Ort, Gemeinde, Dienststellen …), etwa 3 Monate zurück.
//  - Admins können Einträge anlegen, ergänzen (z. B. Fahrzeuge in der Notiz) und löschen.
// Gehören ein BlaulichtSMS-Alarm und ein Einsatz-Info-Eintrag zusammen (Zeitabstand ≤ 20 Minuten), werden sie zu
// einem Eintrag zusammengeführt.
import type { Alarm, ArchiveEntry, ArchiveImportRow, ArchiveResponder, BlsExportRow } from '../shared/types';
import { randomHex } from './crypto';

const MERGE_WINDOW = 20 * 60_000;

export interface ArchiveRow {
  id: string;
  started_at: number;
  ended_at: number | null;
  title: string;
  description: string;
  alarm_text: string;
  address: string;
  municipality: string;
  units: string;
  groups_json: string;
  author: string;
  level: string;
  status: string;
  lat: number | null;
  lng: number | null;
  responders_json: string;
  alerted_count: number | null;
  note: string;
  bls_id: string | null;
  bls_hash: string | null;
  fwei_ref: string | null;
  manual: number;
  c_yes?: number | null;
  c_no?: number | null;
  c_other?: number | null;
  c_pending?: number | null;
}

const parseJson = <T>(v: string, fallback: T): T => {
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
};

export function toEntry(r: ArchiveRow): ArchiveEntry {
  const sources: ArchiveEntry['sources'] = [];
  if (r.bls_id) sources.push('blaulichtsms');
  if (r.fwei_ref) sources.push('einsatzinfo');
  if (r.manual) sources.push('manuell');
  return {
    id: r.id,
    startedAt: r.started_at,
    endedAt: r.ended_at,
    title: r.title,
    description: r.description,
    alarmText: r.alarm_text,
    address: r.address,
    municipality: r.municipality,
    units: r.units,
    groups: parseJson<string[]>(r.groups_json, []),
    author: r.author,
    level: r.level,
    status: r.status,
    lat: r.lat,
    lng: r.lng,
    responders: parseJson<ArchiveResponder[]>(r.responders_json, []),
    alertedCount: r.alerted_count,
    counts: r.c_yes === null || r.c_yes === undefined ? null
      : { yes: r.c_yes ?? 0, no: r.c_no ?? 0, other: r.c_other ?? 0, pending: r.c_pending ?? 0 },
    note: r.note,
    sources,
  };
}

/**
 * Stichwort aus dem BlaulichtSMS-Alarmtext der Leitstelle, z. B.
 * "Stiller Alarm für FF Sirnitz\nLAWZ Einsatzmeldung:\nT UNWETTER 1, Baum auf Fahrbahn\n\nL65 …" → "T UNWETTER 1, Baum auf Fahrbahn"
 */
export function titleFromText(text: string): string {
  // leere Zeilen erst nach dem Kopf überspringen: eine leere Stichwortzeile ergibt einen leeren Titel (nicht die Ortszeile)
  const lines = text.split(/\r?\n/).map(l => l.trim());
  const i = lines.findIndex(l => /einsatzmeldung:?$/i.test(l));
  if (i >= 0) return (lines[i + 1] ?? '').slice(0, 200);
  return (lines.find(Boolean) ?? '').slice(0, 200);
}

async function sha(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d).slice(0, 12), b => b.toString(16).padStart(2, '0')).join('');
}

// ---------- Abgleich mit vorhandenen Einträgen
// Cloudflare Gratis-Tarif: höchstens 50 Datenbank-Abfragen pro Aufruf. Deshalb: einmal alle Einträge im Zeitraum laden,
// im Speicher abgleichen und alle Änderungen in EINEM batch() schreiben (zählt als eine Abfrage).

interface IndexRow { id: string; started_at: number; bls_id: string | null; bls_hash: string | null; fwei_ref: string | null }

async function loadIndex(db: D1Database, times: number[]): Promise<IndexRow[]> {
  if (!times.length) return [];
  const min = Math.min(...times) - MERGE_WINDOW;
  const max = Math.max(...times) + MERGE_WINDOW;
  return (await db.prepare(`SELECT id, started_at, bls_id, bls_hash, fwei_ref FROM einsaetze WHERE started_at BETWEEN ? AND ?`)
    .bind(min, max).all<IndexRow>()).results;
}

/** Nächstgelegener Eintrag (≤ 20 Minuten), der die Bedingung erfüllt */
function nearest(rows: IndexRow[], t: number, ok: (r: IndexRow) => boolean): IndexRow | undefined {
  let best: IndexRow | undefined;
  for (const r of rows) {
    const d = Math.abs(r.started_at - t);
    if (d <= MERGE_WINDOW && ok(r) && (!best || d < Math.abs(best.started_at - t))) best = r;
  }
  return best;
}

/** BlaulichtSMS-Alarme ins Archiv übernehmen (neu anlegen, zusammenführen oder aktualisieren) */
export async function archiveAlarms(db: D1Database, alarms: Alarm[]): Promise<number> {
  const now = Date.now();
  const list = alarms.filter(a => a.id && Number.isFinite(a.date)).slice(0, 50);
  const index = await loadIndex(db, list.map(a => a.date));
  const stmts: D1PreparedStatement[] = [];
  for (const a of list) {
    const responders: ArchiveResponder[] = a.responders.map(r => ({
      name: r.name, participation: r.participation, message: r.message, functions: r.functions,
    }));
    const lat = a.location?.lat ?? null;
    const lng = a.location?.lng ?? null;
    const payload = JSON.stringify([a.text, a.endDate, a.groups, a.author, a.alertedCount, lat, lng, a.location?.address ?? '', responders]);
    const hash = await sha(payload);
    const existing = index.find(r => r.bls_id === a.id);
    if (existing?.bls_hash === hash) continue; // unverändert → nichts schreiben

    const fields = {
      alarm_text: a.text.slice(0, 5000),
      ended_at: a.endDate,
      groups_json: JSON.stringify(a.groups),
      author: a.author.slice(0, 200),
      responders_json: JSON.stringify(responders),
      alerted_count: a.alertedCount,
    };
    if (existing) {
      stmts.push(db.prepare(
        `UPDATE einsaetze SET alarm_text = ?, ended_at = ?, groups_json = ?, author = ?, responders_json = ?, alerted_count = ?,
           lat = COALESCE(lat, ?), lng = COALESCE(lng, ?), title = CASE WHEN title = '' THEN ? ELSE title END,
           address = CASE WHEN address = '' THEN ? ELSE address END, bls_hash = ?, updated_at = ?
         WHERE id = ?`,
      ).bind(fields.alarm_text, fields.ended_at, fields.groups_json, fields.author, fields.responders_json, fields.alerted_count,
        lat, lng, titleFromText(a.text), a.location?.address ?? '', hash, now, existing.id));
      continue;
    }
    // zu einem importierten Einsatz-Info-Eintrag derselben Zeit passend? → zusammenführen
    const match = nearest(index, a.date, r => !r.bls_id && !!r.fwei_ref);
    if (match) {
      match.bls_id = a.id;
      stmts.push(db.prepare(
        `UPDATE einsaetze SET bls_id = ?, bls_hash = ?, alarm_text = ?, ended_at = ?, groups_json = ?, author = ?, responders_json = ?,
           alerted_count = ?, lat = COALESCE(lat, ?), lng = COALESCE(lng, ?), updated_at = ? WHERE id = ?`,
      ).bind(a.id, hash, fields.alarm_text, fields.ended_at, fields.groups_json, fields.author, fields.responders_json,
        fields.alerted_count, lat, lng, now, match.id));
    } else {
      const id = randomHex(8);
      index.push({ id, started_at: a.date, bls_id: a.id, bls_hash: hash, fwei_ref: null });
      stmts.push(db.prepare(
        `INSERT OR IGNORE INTO einsaetze (id, started_at, ended_at, title, alarm_text, address, groups_json, author, lat, lng,
           responders_json, alerted_count, bls_id, bls_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(id, a.date, fields.ended_at, titleFromText(a.text), fields.alarm_text, (a.location?.address ?? '').slice(0, 300),
        fields.groups_json, fields.author, lat, lng, fields.responders_json, fields.alerted_count, a.id, hash, now, now));
    }
  }
  if (stmts.length) await db.batch(stmts);
  return stmts.length;
}

// ---------- Zeit (Einsatz Info liefert Ortszeit Österreich)

const viennaParts = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Vienna', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

function viennaOffset(utc: number): number {
  const p = Object.fromEntries(viennaParts.formatToParts(new Date(utc)).map(x => [x.type, x.value]));
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  return asUtc - Math.floor(utc / 1000) * 1000;
}

/** Ortszeit Österreich → Zeitstempel */
export function viennaToUtc(y: number, mo: number, d: number, h = 0, mi = 0, s = 0): number {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const first = guess - viennaOffset(guess);
  return guess - viennaOffset(first);
}

/** "26.11.2026 09:04:04", "26.11.2026 09:04", "2026-11-26 09:04:04" oder ISO mit Zeitzone → Zeitstempel */
export function parseFweiDate(v: string): number | null {
  const t = v.trim();
  let m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) return viennaToUtc(Number(m[3]), Number(m[2]), Number(m[1]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0));
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/);
  if (m) return viennaToUtc(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0));
  if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(t)) {
    const ms = Date.parse(t);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+\n/g, '\n').trim().slice(0, max) : '');
const coord = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null);

/** Kennung eines Einsatz-Info-Eintrags: alertId aus dem Link, sonst Prüfsumme aus Zeit + Ereignis + Ort */
async function fweiRef(row: ArchiveImportRow, startedAt: number): Promise<string> {
  const id = (row.link ?? '').match(/alertId=([\w-]{1,80})/)?.[1];
  return id ? `id:${id}` : `h:${await sha([startedAt, row.ereignis, row.strasse, row.hausnummer, row.gemeinde].join('|'))}`;
}

export interface ImportResult {
  created: number;
  merged: number;
  updated: number;
  skipped: number;
  /** früher übernommene BlaulichtSMS-Infos, die wieder entfernt wurden */
  removed?: number;
}

/** Zeilen aus der Einsatz-Info-Übersichtsliste übernehmen (eine Lese-Abfrage + ein batch) */
export async function importFwei(db: D1Database, rows: ArchiveImportRow[]): Promise<ImportResult> {
  const out: ImportResult = { created: 0, merged: 0, updated: 0, skipped: 0 };
  const now = Date.now();
  const parsed = rows.slice(0, 500).map(row => ({ row, startedAt: parseFweiDate(clip(row.datum, 40)), title: clip(row.ereignis, 200) }));
  const index = await loadIndex(db, parsed.flatMap(p => (p.startedAt ? [p.startedAt] : [])));
  const stmts: D1PreparedStatement[] = [];
  for (const { row, startedAt, title } of parsed) {
    if (!startedAt || !title) { out.skipped++; continue; }
    const ref = await fweiRef(row, startedAt);
    const address = [[clip(row.strasse, 150), clip(row.hausnummer, 20)].filter(Boolean).join(' '), clip(row.ortsinfo, 150)]
      .filter(Boolean).join(', ');
    const f = {
      title, description: clip(row.beschreibung, 2000), address: address.slice(0, 300), municipality: clip(row.gemeinde, 120),
      units: clip(row.dienststellen, 1000), level: clip(row.alarmstufe, 60), status: clip(row.status, 60),
      lat: coord(row.lat, 46, 49.1), lng: coord(row.lng, 9.4, 17.2),
    };
    const existing = index.find(r => r.fwei_ref === ref);
    if (existing) {
      stmts.push(db.prepare(
        `UPDATE einsaetze SET title = ?, description = ?, address = ?, municipality = ?, units = ?, level = ?, status = ?,
           lat = COALESCE(?, lat), lng = COALESCE(?, lng), updated_at = ? WHERE id = ?`,
      ).bind(f.title, f.description, f.address, f.municipality, f.units, f.level, f.status, f.lat, f.lng, now, existing.id));
      out.updated++;
      continue;
    }
    const match = nearest(index, startedAt, r => !r.fwei_ref && !!r.bls_id);
    if (match) {
      match.fwei_ref = ref;
      // Einsatz-Info hat das genauere Stichwort und den Ort; die BlaulichtSMS-Zeit (Alarmierung) bleibt
      stmts.push(db.prepare(
        `UPDATE einsaetze SET fwei_ref = ?, title = ?, description = ?, address = ?, municipality = ?, units = ?, level = ?, status = ?,
           lat = COALESCE(lat, ?), lng = COALESCE(lng, ?), updated_at = ? WHERE id = ?`,
      ).bind(ref, f.title, f.description, f.address, f.municipality, f.units, f.level, f.status, f.lat, f.lng, now, match.id));
      out.merged++;
      continue;
    }
    const id = randomHex(8);
    index.push({ id, started_at: startedAt, bls_id: null, bls_hash: null, fwei_ref: ref });
    stmts.push(db.prepare(
      `INSERT OR IGNORE INTO einsaetze (id, started_at, title, description, address, municipality, units, level, status, lat, lng, fwei_ref, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, startedAt, f.title, f.description, f.address, f.municipality, f.units, f.level, f.status, f.lat, f.lng, ref, now, now));
    out.created++;
  }
  if (stmts.length) await db.batch(stmts);
  return out;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 100000 ? Math.round(v) : null);

/**
 * BlaulichtSMS-Alarmexport (Excel aus „Auswertungen“) übernehmen. Die Kennung (id) ist dieselbe wie bei der
 * Live-Schnittstelle → schon erfasste Alarme werden ergänzt statt doppelt angelegt. Der Export enthält keine Namen,
 * nur Rückmelde-Zahlen; Telefonnummern werden nie übernommen.
 */
export async function importBls(db: D1Database, rows: BlsExportRow[]): Promise<ImportResult> {
  const out: ImportResult = { created: 0, merged: 0, updated: 0, skipped: 0, removed: 0 };
  const now = Date.now();
  const parsed = rows.slice(0, 500).map(row => ({ row, id: clip(row.id, 80), startedAt: parseFweiDate(clip(row.startDate, 40)) }));
  const index = await loadIndex(db, parsed.flatMap(p => (p.startedAt ? [p.startedAt] : [])));
  const stmts: D1PreparedStatement[] = [];
  // Infos gehören nie ins Archiv: früher (mit dem alten Häkchen) übernommene Infos wieder entfernen
  const infoIds = new Set(parsed.filter(p => p.id && clip(p.row.type, 20).toLowerCase() === 'info').map(p => p.id));
  for (const r of index.filter(x => x.bls_id && infoIds.has(x.bls_id) && !x.fwei_ref)) {
    stmts.push(
      db.prepare(`DELETE FROM einsatz_counts WHERE einsatz_id = ?`).bind(r.id),
      db.prepare(`DELETE FROM einsaetze WHERE id = ? AND manual = 0 AND fwei_ref IS NULL`).bind(r.id),
    );
    out.removed!++;
  }
  for (const { row, id, startedAt } of parsed) {
    const text = typeof row.alarmText === 'string' ? row.alarmText.trim().slice(0, 5000) : '';
    // nur Alarme – Infos gehören nicht ins Einsatzarchiv
    if (!id || !startedAt || !text || clip(row.type, 20).toLowerCase() !== 'alarm') { out.skipped++; continue; }
    const endedAt = parseFweiDate(clip(row.endDate, 40));
    const groups = clip(row.groups, 300).split(/\s+/).filter(Boolean);
    const lat = coord(row.lat, 46, 49.1);
    const lng = coord(row.lng, 9.4, 17.2);
    const alerted = num(row.userAlerted);
    const counts = [num(row.yes) ?? 0, num(row.no) ?? 0, num(row.other) ?? 0, num(row.pending) ?? 0];
    let target = index.find(r => r.bls_id === id)?.id;
    if (target) {
      // schon erfasst (live mit Namen oder früherer Import) → nur Lücken füllen
      stmts.push(db.prepare(
        `UPDATE einsaetze SET alarm_text = CASE WHEN alarm_text = '' THEN ? ELSE alarm_text END,
           ended_at = COALESCE(ended_at, ?), lat = COALESCE(lat, ?), lng = COALESCE(lng, ?),
           alerted_count = COALESCE(alerted_count, ?), updated_at = ? WHERE id = ?`,
      ).bind(text, endedAt, lat, lng, alerted, now, target));
      out.updated++;
    } else {
      const match = nearest(index, startedAt, r => !r.bls_id && !!r.fwei_ref);
      if (match) {
        target = match.id;
        match.bls_id = id;
        stmts.push(db.prepare(
          `UPDATE einsaetze SET bls_id = ?, alarm_text = ?, ended_at = ?, groups_json = ?, author = ?, alerted_count = ?,
             lat = COALESCE(lat, ?), lng = COALESCE(lng, ?), updated_at = ? WHERE id = ?`,
        ).bind(id, text, endedAt, JSON.stringify(groups), clip(row.authorName, 200), alerted, lat, lng, now, target));
        out.merged++;
      } else {
        target = randomHex(8);
        index.push({ id: target, started_at: startedAt, bls_id: id, bls_hash: null, fwei_ref: null });
        stmts.push(db.prepare(
          `INSERT INTO einsaetze (id, started_at, ended_at, title, alarm_text, groups_json, author, lat, lng, alerted_count, bls_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(target, startedAt, endedAt, titleFromText(text), text, JSON.stringify(groups), clip(row.authorName, 200), lat, lng, alerted, id, now, now));
        out.created++;
      }
    }
    stmts.push(db.prepare(
      `INSERT INTO einsatz_counts (einsatz_id, yes, no, other, pending) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (einsatz_id) DO UPDATE SET yes = excluded.yes, no = excluded.no, other = excluded.other, pending = excluded.pending`,
    ).bind(target, ...counts));
  }
  if (stmts.length) await db.batch(stmts);
  return out;
}
