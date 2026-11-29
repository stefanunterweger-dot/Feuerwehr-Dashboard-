import { EVENT_CATEGORIES, type EventImport, type Group } from '../../../shared/types';
import { parseCsv } from '../archiv/csv';

// Termine aus dem Übungsplan (PDF) erkennen und Termine aus einer CSV-Datei lesen.
// Beides läuft im Browser des Admins; der Server bekommt nur fertige Termine.

export interface Skipped { text: string; reason: string }
export interface PlanResult { events: EventImport[]; skipped: Skipped[] }

/** Textstück einer PDF-Seite (pdf.js), y von oben nach unten wachsend */
export interface TextItem { str: string; x: number; y: number; w: number; h: number; page: number }

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
const tokens = (s: string) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
const WEEKDAY = /^(mo|di|mi|do|fr|sa|so)(ntag|nstag|ttwoch|nnerstag|eitag|mstag|nnabend|nntag)?\.?$/i;
const DATE = /(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})(?!\d)/;
const TIME = /(?<![\d.])(\d{1,2})[:.](\d{2})(?![\d.])\s*(?:uhr|h)?/i;
const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s\-/(])([a-zäöü])/g, (_, a: string, b: string) => a + b.toUpperCase());

/** Gruppe zum Betreff des Übungsplans finden: alle Wörter des Gruppennamens kommen im Betreff vor ("1. Zug" ↔ "ZUG 1") */
export function matchGroups(label: string, groups: Group[]): string[] {
  const have = new Set(tokens(label));
  return groups.filter(g => {
    const need = tokens(g.name);
    return need.length > 0 && need.every(t => have.has(t));
  }).map(g => g.id);
}

function category(text: string, isSchool: boolean, isOther: boolean): string {
  const t = fold(text);
  if (isSchool || /schulung|ausbildung|lehrgang|kurs/.test(t)) return 'Ausbildung';
  if (!isOther) return 'Übung';
  if (/versammlung|sitzung|besprechung/.test(t)) return 'Sitzung';
  if (/prozession|erntedank|heldenehrung|kriegerdenkmal|begrabnis|beerdigung|florian|messe|umzug|ausruckung/.test(t)) return 'Ausrückung';
  if (/bewerb|leistungsabzeichen|wissenstest/.test(t)) return 'Bewerb';
  if (/ubung/.test(t)) return 'Übung';
  return 'Veranstaltung';
}

interface Cell { text: string; x: number; x2: number }
interface Line { page: number; y: number; h: number; cells: Cell[] }

/** Textstücke zu Zeilen und Zellen zusammenfassen */
function toLines(items: TextItem[]): Line[] {
  const sorted = items.filter(i => i.str.trim()).sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
  const lines: { page: number; y: number; h: number; items: TextItem[] }[] = [];
  for (const it of sorted) {
    const last = lines[lines.length - 1];
    if (last && last.page === it.page && Math.abs(last.y - it.y) <= Math.max(2, Math.min(last.h, it.h) * 0.45)) last.items.push(it);
    else lines.push({ page: it.page, y: it.y, h: it.h || 8, items: [it] });
  }
  return lines.map(l => {
    const its = l.items.sort((a, b) => a.x - b.x);
    const cells: Cell[] = [];
    for (const it of its) {
      const prev = cells[cells.length - 1];
      // Stücke ohne nennenswerte Lücke gehören zur selben Zelle
      if (prev && it.x - prev.x2 < Math.max(1.5, l.h * 0.35)) {
        prev.text += (it.x - prev.x2 > l.h * 0.12 ? ' ' : '') + it.str;
        prev.x2 = Math.max(prev.x2, it.x + it.w);
      } else cells.push({ text: it.str, x: it.x, x2: it.x + it.w });
    }
    for (const c of cells) c.text = c.text.replace(/\s+/g, ' ').trim();
    return { page: l.page, y: l.y, h: l.h, cells: cells.filter(c => c.text) };
  });
}

/**
 * Übungsplan-Tabelle auswerten: Zeilen mit Datum sind Termine; der Betreff steht links (oft eine verbundene Zelle über
 * mehrere Zeilen, z. B. „ZUG 1“), rechts davon Anmerkung und Übungsgestaltung. Unter „Sonstige Termine“ steht der Name
 * des Termins in der Anmerkung.
 */
export function eventsFromTextItems(items: TextItem[], year: number, groups: Group[]): PlanResult {
  const lines = toLines(items);
  const skipped: Skipped[] = [];
  // Spaltenköpfe „Anmerkung“ und „Übungsgestaltung“: eine Zelle gehört zur Spalte, deren Mitte näher liegt
  const center = (c: Cell) => (c.x + c.x2) / 2;
  let noteCol: number | null = null;
  let designCol: number | null = null;
  for (const l of lines) for (const c of l.cells) {
    if (noteCol === null && /^anmerkung/i.test(c.text)) noteCol = center(c);
    if (designCol === null && /gestaltung/i.test(c.text)) designCol = center(c);
  }
  const split = (right: Cell[]): { note: Cell[]; design: Cell[] } => {
    if (noteCol !== null && designCol !== null) {
      return {
        note: right.filter(c => Math.abs(center(c) - noteCol!) <= Math.abs(center(c) - designCol!)),
        design: right.filter(c => Math.abs(center(c) - noteCol!) > Math.abs(center(c) - designCol!)),
      };
    }
    return right.length > 1 ? { note: right.slice(0, 1), design: right.slice(1) } : { note: right, design: [] };
  };

  interface Row { line: Line; key: number; date: [number, number, number]; time: [number, number] | null; right: Cell[]; dateX: number }
  const rows: Row[] = [];
  for (const l of lines) {
    const di = l.cells.findIndex(c => DATE.test(c.text));
    if (di < 0) continue;
    const dc = l.cells[di];
    const m = dc.text.match(DATE)!;
    const y = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    // Zeit in derselben Zelle nach dem Datum oder in der nächsten Zelle
    const after = dc.text.slice((m.index ?? 0) + m[0].length);
    let time: [number, number] | null = null;
    let restStart = di + 1;
    const tm = after.match(TIME) ?? (l.cells[di + 1]?.text.match(new RegExp(`^${TIME.source}$`, 'i')) ?? null);
    if (tm) {
      time = [Number(tm[1]), Number(tm[2])];
      if (!after.match(TIME)) restStart = di + 2;
    }
    rows.push({ line: l, key: l.page * 100000 + l.y, date: [y, Number(m[2]), Number(m[1])], time, right: l.cells.slice(restStart), dateX: dc.x });
  }
  if (!rows.length) return { events: [], skipped };

  // linke Spalte (Betreff): alles links von Wochentag/Datum
  const weekdayX = Math.min(...lines.flatMap(l => l.cells.filter(c => WEEKDAY.test(c.text)).map(c => c.x)), Infinity);
  const leftLimit = Math.min(weekdayX, ...rows.map(r => r.dateX)) - 2;
  const pitch = (() => {
    const d = rows.slice(1).map((r, i) => r.key - rows[i].key).filter(x => x > 0 && x < 1000).sort((a, b) => a - b);
    return d.length ? d[Math.floor(d.length / 2)] : 20;
  })();
  const first = rows[0].key - pitch * 2;
  const last = rows[rows.length - 1].key + pitch * 2;
  // Betreff-Kandidaten: Zellen in der linken Spalte innerhalb der Tabelle (ohne Spaltenköpfe)
  const labels: { key: number; text: string }[] = [];
  for (const l of lines) {
    const key = l.page * 100000 + l.y;
    if (key < first || key > last) continue;
    for (const c of l.cells) {
      if (c.x2 > leftLimit + 2 || WEEKDAY.test(c.text) || DATE.test(c.text) || /^betreff$/i.test(c.text)) continue;
      labels.push({ key, text: c.text });
    }
  }
  // Blöcke: Zeilen mit kleinem Abstand gehören zusammen
  const blocks: Row[][] = [];
  for (const r of rows) {
    const b = blocks[blocks.length - 1];
    if (b && r.key - b[b.length - 1].key <= pitch * 1.6) b.push(r);
    else blocks.push([r]);
  }

  const events: EventImport[] = [];
  const seen = new Set<string>();
  for (const block of blocks) {
    const top = block[0].key - pitch * 0.95;
    const bottom = block[block.length - 1].key + pitch * 1.05;
    // Betreff des Blocks; mehrzeilige (z. B. „KRAFTFAHRER“ / „MASCHINISTEN“, auch auf Höhe der Datumszeilen) zusammenfassen
    const inBlock: { key: number; text: string; first: number; last: number }[] = [];
    for (const lb of labels.filter(g => g.key >= top && g.key <= bottom)) {
      const prev = inBlock[inBlock.length - 1];
      if (prev && lb.key - prev.last <= pitch * 1.15) { prev.text += ` ${lb.text}`; prev.last = lb.key; prev.key = (prev.first + lb.key) / 2; }
      else inBlock.push({ key: lb.key, text: lb.text, first: lb.key, last: lb.key });
    }
    for (const r of block) {
      const near = [...inBlock].sort((a, b) => Math.abs(a.key - r.key) - Math.abs(b.key - r.key))[0];
      const label = (near?.text ?? '').trim();
      const isOther = /sonstig|termine?$/i.test(fold(label)) || !label;
      const isSchool = /schulung/i.test(fold(label));
      const cols = split(r.right);
      const note = cols.note.map(c => c.text).join(' – ');
      const design = cols.design.map(c => c.text).join(' ');
      const all = r.right.map(c => c.text).join(' – ');
      const [y, mo, d] = r.date;
      const when = `${String(d).padStart(2, '0')}.${String(mo).padStart(2, '0')}.${y}${r.time ? ` ${r.time[0]}:${String(r.time[1]).padStart(2, '0')}` : ''}`;
      let title: string;
      if (isOther) title = all || label || 'Termin';
      else if (/gesamt/i.test(label)) title = `Gesamtübung${note ? ` – ${note}` : ''}`;
      else if (/schulung|ubung|sitzung|versammlung/i.test(fold(label))) title = `${titleCase(label)}${note ? ` – ${note}` : ''}`;
      else title = `Übung ${titleCase(label)}${note ? ` – ${note}` : ''}`;
      if (y !== year) {
        skipped.push({ text: `${title} (${when})`, reason: `Datum liegt nicht im Jahr ${year} – Tippfehler im Plan? Bitte selbst anlegen.` });
        continue;
      }
      const dt = new Date(y, mo - 1, d, r.time?.[0] ?? 0, r.time?.[1] ?? 0);
      if (dt.getMonth() !== mo - 1 || dt.getDate() !== d) { skipped.push({ text: `${title} (${when})`, reason: 'Ungültiges Datum' }); continue; }
      const startsAt = dt.getTime();
      const key = `${startsAt}|${title}`;
      if (seen.has(key)) continue;
      seen.add(key);
      events.push({
        title: title.slice(0, 120),
        category: category(`${label} ${all}`, isSchool, isOther),
        startsAt, endsAt: null, allDay: !r.time,
        location: '',
        description: [design && !isOther ? `Übungsgestaltung: ${design}` : '', isOther && design && design !== all ? design : '', `Aus dem Übungsplan ${year}`]
          .filter(Boolean).join('\n'),
        groups: isOther || /gesamt/i.test(label) ? [] : matchGroups(label, groups),
      });
    }
  }
  events.sort((a, b) => a.startsAt - b.startsAt);
  return { events, skipped };
}

/** Übungsplan-PDF lesen (alle Seiten) und Termine erkennen */
export async function readPlanPdf(data: ArrayBuffer | Uint8Array, year: number, groups: Group[]): Promise<PlanResult> {
  const { openPdf } = await import('../../lib/pdfjs');
  const doc = await openPdf(data);
  const items: TextItem[] = [];
  try {
    for (let p = 1; p <= Math.min(doc.numPages, 10); p++) {
      const page = await doc.getPage(p);
      const height = page.getViewport({ scale: 1 }).height;
      const content = await page.getTextContent();
      for (const it of content.items) {
        if (!('str' in it) || !it.str.trim()) continue;
        const [, , , d, e, f] = it.transform as number[];
        items.push({ str: it.str, x: e, y: height - f, w: it.width, h: Math.abs(d) || it.height || 8, page: p });
      }
    }
  } finally {
    void doc.cleanup();
    void doc.loadingTask.destroy();
  }
  return eventsFromTextItems(items, year, groups);
}

// ---------- CSV-Vorlage und Import

const CSV_HEAD = ['Datum', 'Beginn', 'Ende', 'Titel', 'Kategorie', 'Gruppen', 'Ort', 'Beschreibung'];

/** Vorlage für Excel (Strichpunkt, UTF-8 mit BOM, damit Umlaute stimmen) */
export function csvTemplate(year: number, groups: Group[]): string {
  const g = (i: number) => groups[i]?.name ?? '';
  const rows = [
    CSV_HEAD,
    [`21.03.${year}`, '18:00', '20:00', 'Beispiel: Übung 1. Zug – Technischer Einsatz', 'Übung', g(0), 'Feuerwehrhaus', 'Übungsgestaltung: …'],
    [`31.05.${year}`, '09:00', '', 'Beispiel: Gesamtübung – Brand Einsatz', 'Übung', '', 'Feuerwehrhaus', ''],
    [`23.08.${year}`, '', '', 'Beispiel: Tag der offenen Tür (ganztägig, ohne Uhrzeit)', 'Veranstaltung', '', '', ''],
    [`07.03.${year}`, '18:00', '', 'Beispiel: Atemschutzübung (mehrere Gruppen mit / trennen)', 'Übung', [g(2), g(4)].filter(Boolean).join('/'), '', ''],
  ];
  const esc = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return '﻿' + rows.map(r => r.map(esc).join(';')).join('\r\n') + '\r\n';
}

export function downloadText(text: string, name: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function parseDate(v: string): [number, number, number] | null {
  let m = v.trim().match(/^(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})$/);
  if (m) return [Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]), Number(m[2]), Number(m[1])];
  m = v.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return null;
}

function parseTime(v: string): [number, number] | null | 'bad' {
  const t = v.trim().toLowerCase().replace(/\s*uhr$/, '').replace(/h$/, '');
  if (!t) return null;
  const m = t.match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?$/);
  if (!m || Number(m[1]) > 23 || Number(m[2] ?? 0) > 59) return 'bad';
  return [Number(m[1]), Number(m[2] ?? 0)];
}

/** CSV-Datei mit Terminen lesen (Spalten wie in der Vorlage; Reihenfolge egal, Beispielzeilen werden ignoriert) */
export function parseTermineCsv(text: string, groups: Group[]): PlanResult & { examples: number; warnings: string[] } {
  const [head, ...data] = parseCsv(text);
  if (!head) return { events: [], skipped: [], examples: 0, warnings: [] };
  const names = head.map(h => fold(h).replace(/[^a-z]/g, ''));
  const col = (...n: string[]) => names.findIndex(h => n.includes(h));
  const idx = {
    date: col('datum', 'tag'), start: col('beginn', 'von', 'uhrzeit', 'zeit', 'start'), end: col('ende', 'bis'),
    title: col('titel', 'betreff', 'bezeichnung', 'termin'), cat: col('kategorie', 'art'),
    groups: col('gruppen', 'gruppe', 'furwen', 'zielgruppe', 'zuteilung'), place: col('ort'), desc: col('beschreibung', 'notiz', 'anmerkung'),
  };
  if (idx.date < 0 || idx.title < 0) throw new Error('Die Datei passt nicht zur Vorlage (Spalten „Datum“ und „Titel“ fehlen). Bitte die Vorlage verwenden.');
  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
  const events: EventImport[] = [];
  const skipped: Skipped[] = [];
  const warnings: string[] = [];
  let examples = 0;
  data.forEach((r, i) => {
    const line = i + 2;
    const title = get(r, idx.title);
    const dateText = get(r, idx.date);
    if (!title && !dateText) return;
    if (/^beispiel/i.test(title)) { examples++; return; }
    const date = parseDate(dateText);
    if (!title) return skipped.push({ text: `Zeile ${line}`, reason: 'Titel fehlt' });
    if (!date) return skipped.push({ text: `Zeile ${line}: ${title}`, reason: `Datum „${dateText}“ nicht lesbar (z. B. 21.03.2026)` });
    const start = parseTime(get(r, idx.start));
    const end = parseTime(get(r, idx.end));
    if (start === 'bad' || end === 'bad') return skipped.push({ text: `Zeile ${line}: ${title}`, reason: 'Uhrzeit nicht lesbar (z. B. 18:00)' });
    const [y, mo, d] = date;
    const dt = new Date(y, mo - 1, d, start?.[0] ?? 0, start?.[1] ?? 0);
    if (dt.getMonth() !== mo - 1 || dt.getDate() !== d) return skipped.push({ text: `Zeile ${line}: ${title}`, reason: 'Ungültiges Datum' });
    let endsAt: number | null = null;
    if (end && start) {
      endsAt = new Date(y, mo - 1, d, end[0], end[1]).getTime();
      if (endsAt < dt.getTime()) endsAt += 24 * 3600_000; // über Mitternacht
    }
    const catText = get(r, idx.cat);
    const cat = EVENT_CATEGORIES.find(c => fold(c) === fold(catText)) ?? (catText ? 'Sonstiges' : category(title, false, true));
    const groupNames = get(r, idx.groups).split(/[/,|]+/).map(x => x.trim()).filter(Boolean);
    const ids: string[] = [];
    for (const n of groupNames) {
      if (/^(alle|gesamt)$/i.test(n)) continue;
      const g = groups.find(x => fold(x.name) === fold(n) || x.id === n) ?? groups.find(x => matchGroups(n, [x]).length > 0);
      if (g) ids.push(g.id);
      else warnings.push(`Zeile ${line} (${title}): Gruppe „${n}“ gibt es nicht – der Termin gilt für die übrigen Gruppen bzw. für alle.`);
    }
    events.push({
      title: title.slice(0, 120), category: cat, startsAt: dt.getTime(), endsAt, allDay: !start,
      location: get(r, idx.place).slice(0, 200), description: get(r, idx.desc).slice(0, 2000), groups: [...new Set(ids)],
    });
  });
  return { events, skipped, examples, warnings };
}
