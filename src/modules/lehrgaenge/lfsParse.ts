import type { LfsCourse, LfsDateInput } from '../../../shared/types';

// Lehrveranstaltungsprogramm der Landesfeuerwehrschule Kärnten (zwei PDFs pro Jahr) auslesen – im Browser des Admins.
//  1. „Voraussetzungen Lehrveranstaltungsbesuch“: je Lehrgang Name, Dauer, Voraussetzungen, Bereich (Überschrift)
//  2. „Lehrveranstaltungsprogramm“ (Jahreskalender-Plakat): je Monat eine Zeile, Tage als Spalten, Kurse als Blöcke

export interface PdfText { str: string; x: number; y: number; w: number; size: number; rot: boolean; font: string; page: number }

/** Ligaturen, die das PDF als Steuerzeichen speichert (z. B. „Prü\u001fng“ = Prüfung) */
const LIG: Record<string, string> = { '\u001f': 'fu', '\u001d': 'fu', '\u001b': 'fw', '\u001c': 'fk', '\u001e': 'fi' };
export const fixLig = (s: string) => s.replace(/[\u001b-\u001f]/g, c => LIG[c] ?? '');

const MONTHS = ['jänner', 'januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const WEEKDAY = /^(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)$/i;

/** gefülltes Rechteck (Kursblock, Tageszelle) – y von oben; order = Zeichenreihenfolge (größer = weiter oben sichtbar) */
export interface PdfRect { x1: number; x2: number; y1: number; y2: number; fill: string; order: number; page: number }

export interface PdfContent { text: PdfText[]; rects: PdfRect[] }

type Matrix = [number, number, number, number, number, number];
const mul = (m: Matrix, n: number[]): Matrix => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

/** Gefüllte Rechtecke aus der Operatorliste von pdf.js (Pfade nur aus Linien; Kurven = Zierelemente, ignoriert) */
export function rectsFromOps(ops: { fnArray: number[]; argsArray: unknown[] }, OPS: Record<string, number>, height: number, page: number, out: PdfRect[]) {
  let ctm: Matrix = [1, 0, 0, 1, 0, 0];
  let fill = '#000000';
  const stack: [Matrix, string][] = [];
  const fills = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke]);
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const a = ops.argsArray[i] as unknown[];
    if (fn === OPS.save) stack.push([ctm, fill]);
    else if (fn === OPS.restore) [ctm, fill] = stack.pop() ?? [ctm, fill];
    else if (fn === OPS.transform) ctm = mul(ctm, a as number[]);
    else if (fn === OPS.setFillRGBColor) fill = String(a[0]);
    else if (fn === OPS.constructPath && fills.has(a[0] as number)) {
      const d = (a[1] as ArrayLike<number>[] | undefined)?.[0];
      if (!d) continue;
      let pts: [number, number][] = [];
      let lines = true;
      const P = (x: number, y: number): [number, number] => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]];
      const done = () => {
        if (pts.length >= 4 && lines) {
          const xs = pts.map(p => p[0]);
          const ys = pts.map(p => p[1]);
          out.push({ x1: Math.min(...xs), x2: Math.max(...xs), y1: height - Math.max(...ys), y2: height - Math.min(...ys), fill, order: out.length, page });
        }
        pts = [];
        lines = true;
      };
      // Pfaddaten (pdf.js ≥ 5): 0 moveTo x y · 1 lineTo x y · 2 curveTo 6 Werte · 3 quadraticCurveTo 4 Werte · 4 closePath
      for (let k = 0; k < d.length;) {
        const op = d[k];
        if (op === 0) { done(); pts.push(P(d[k + 1], d[k + 2])); k += 3; }
        else if (op === 1) { pts.push(P(d[k + 1], d[k + 2])); k += 3; }
        else if (op === 2) { lines = false; k += 7; }
        else if (op === 3) { lines = false; k += 5; }
        else if (op === 4) { done(); k += 1; }
        else break;
      }
      done();
    }
  }
}

/** Text (und auf Wunsch gefüllte Rechtecke) einer PDF-Datei mit Positionen (y von oben) */
export async function readPdf(data: ArrayBuffer | Uint8Array, withRects = false): Promise<PdfContent> {
  const { openPdf, loadPdfjs } = await import('../../lib/pdfjs');
  const pdfjs = await loadPdfjs();
  const doc = await openPdf(data);
  const text: PdfText[] = [];
  const rects: PdfRect[] = [];
  try {
    for (let p = 1; p <= Math.min(doc.numPages, 20); p++) {
      const page = await doc.getPage(p);
      const h = page.getViewport({ scale: 1 }).height;
      const c = await page.getTextContent();
      for (const it of c.items) {
        if (!('str' in it) || !it.str.trim()) continue;
        const [a, b, , d, e, f] = it.transform as number[];
        text.push({ str: fixLig(it.str), x: e, y: h - f, w: it.width, size: Math.hypot(a, b) || Math.abs(d), rot: Math.abs(b) > 0.01, font: it.fontName, page: p });
      }
      if (withRects) rectsFromOps(await page.getOperatorList(), pdfjs.OPS as unknown as Record<string, number>, h, p, rects);
    }
  } finally {
    void doc.cleanup();
    void doc.loadingTask.destroy();
  }
  return { text, rects };
}

/** Jahr des Programms („LEHRVERANSTALTUNGSPROGRAMM 2027“) – größte Schrift zuerst */
export function detectYear(items: PdfText[]): number | null {
  for (const it of [...items].sort((a, b) => b.size - a.size)) {
    const m = it.str.match(/\b(20[2-9]\d)\b/);
    if (m) return Number(m[1]);
  }
  return null;
}

/** Zeilenumbruch mit Trennstrich zusammenfügen („Einsatzvor-“ + „bereitung“ → „Einsatzvorbereitung“) */
function joinLines(lines: string[]): string {
  let s = '';
  for (const raw of lines) {
    const l = raw.trim();
    if (!l) continue;
    if (!s) s = l;
    else if (/-$/.test(s) && /^(und|oder|bzw\.?)\b/.test(l)) s += ' ' + l; // „Bezirks- und Abschnitts…“
    else if (/[a-zäöüß]-$/.test(s) && /^[a-zäöüß]/.test(l)) s = s.slice(0, -1) + l; // „Einsatz-“ „training“
    else if (/\S-$/.test(s) && /^[A-ZÄÖÜ„]/.test(l)) s += l; // „TLF-“ „Maschinistenlehrgang“
    else s += ' ' + l;
  }
  return s.replace(/\s+/g, ' ').replace(/(\S) -(?=[A-ZÄÖÜ])/g, '$1-').replace(/(\S) \)/g, '$1)').trim();
}

/** Vergleichsschlüssel für Kursnamen: Kleinbuchstaben, Anführungszeichen/Bindestriche weg */
export const courseKey = (s: string) => s.toLowerCase()
  .replace(/[„“"'‚‘’»«]/g, '').replace(/[–—-]/g, ' ').replace(/\s*\((?:\d+(?:,\d+)?\s*tag(?:e)?)\)/g, '')
  .replace(/\s+/g, ' ').trim();

// ---------- 1. Voraussetzungen

function isHeading(s: string): boolean {
  const letters = s.replace(/[^A-Za-zÄÖÜäöüß]/g, '');
  return letters.length >= 6 && letters.replace(/[^A-ZÄÖÜ]/g, '').length / letters.length > 0.75;
}

const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
/** offenes Anführungszeichen oder offene Klammer */
const unbalanced = (s: string) => count(s, /„/g) > count(s, /[“”]/g) || count(s, /\(/g) > count(s, /\)/g);
/** fehlende schließende Zeichen ergänzen („Lehrgang „Theorie Lenken 5,5 t“) */
function balance(s: string): string {
  let out = s.trim();
  if (count(out, /„/g) > count(out, /[“”]/g)) out += '“';
  if (count(out, /\(/g) > count(out, /\)/g)) out += ')';
  return out;
}

/** Kopf- und Fußzeilen der Seiten (Adresse, Kontakt, Logo-Text), nicht Teil der Voraussetzungen */
const PAGE_FURNITURE = /^(landesfeuerwehrschule\s+kärnten|voraussetzungen\s+(für\s+den\s+)?lehrveranstaltungsbesuch|lehrveranstaltungsbesuch|\d{4}\s+klagenfurt|roseneggerstraße|tel(efon)?\b|fax\b|e-?mail\b|www\.|https?:\/\/|standardlogo)/i;

export function parseRequirements(items: PdfText[]): LfsCourse[] {
  // Fettschrift = Schrift der Überschriften in Großbuchstaben
  const heads = items.filter(i => !i.rot && isHeading(i.str));
  const bold = heads.length ? heads[0].font : '';
  const pages = [...new Set(items.map(i => i.page))].sort((a, b) => a - b);
  const courses: LfsCourse[] = [];
  let category = '';
  let cur: LfsCourse | null = null;
  let req: string[] = [];
  const flush = () => {
    if (cur) {
      cur.requirements = joinLines(req);
      courses.push(cur);
    }
    cur = null;
    req = [];
  };
  for (const p of pages) {
    const onPage = items.filter(i => i.page === p && !i.rot && i.str.trim() !== 'NEU');
    const mid = Math.max(...onPage.map(i => i.x + i.w)) / 2;
    for (const side of [0, 1]) {
      const col = onPage.filter(i => (side === 0 ? i.x < mid - 5 : i.x >= mid - 5));
      // Zeilen
      const lines: { y: number; items: PdfText[] }[] = [];
      for (const it of [...col].sort((a, b) => a.y - b.y || a.x - b.x)) {
        const l = lines.find(x => Math.abs(x.y - it.y) < 2);
        if (l) l.items.push(it); else lines.push({ y: it.y, items: [it] });
      }
      for (const l of lines) {
        l.items.sort((a, b) => a.x - b.x);
        const text = l.items.map(i => i.str).join(' ').replace(/\s+/g, ' ').trim();
        // Kopf/Fußzeilen der Seite überspringen
        if (l.items.some(i => i.size >= 15) || PAGE_FURNITURE.test(text) || /^\+?[\d\s/()-]{7,}$/.test(text)) continue;
        const firstBold = l.items[0].font === bold;
        if (firstBold && isHeading(text)) { flush(); category = text.replace(/\s+und\s+/i, ' und ').trim(); continue; }
        // fett gedruckte Anmerkung innerhalb der Voraussetzungen („… ist mit-“ / „zubringen)“)
        if (firstBold && cur && /^[a-zäöüß(]/.test(l.items[0].str.trim())) { req.push(text); continue; }
        if (firstBold) {
          const boldPart = l.items.filter(i => i.font === bold).map(i => i.str).join(' ').trim();
          const rest = l.items.filter(i => i.font !== bold).map(i => i.str).join(' ').trim();
          // Name über zwei Zeilen (z. B. „Workshop für Bezirks- und“ / „Abschnittsjugendbeauftragte (1 Tag)“, „Lehrgang „Grundlagen“ / „Öffentlichkeitsarbeit“ (1 Tag)“)
          if (cur && !req.length && !cur.duration && (/-$|\sund$/.test(cur.name) || unbalanced(cur.name))) {
            cur.name = joinLines([cur.name, boldPart]);
          } else {
            if (/^für alle/i.test(boldPart) && !rest) { continue; } // Zwischenzeile „Für alle Feuerwehren“
            flush();
            cur = { name: boldPart, category, duration: '', days: null, note: '', requirements: '' };
          }
          const all = [boldPart, rest].join(' ');
          const d = all.match(/\((\d+(?:,\d+)?)\s*(Tag|Tage)\)/i);
          if (d && cur) {
            cur.duration = `${d[1]} ${d[2]}`;
            cur.days = Math.ceil(Number(d[1].replace(',', '.')));
            const after = all.slice((d.index ?? 0) + d[0].length).replace(/^\s*[–-]\s*/, '').trim();
            if (after) cur.note = after;
          }
          cur.name = cur.name.replace(/\s*\((\d+(?:,\d+)?)\s*(Tag|Tage)\)\s*$/i, '').trim();
          continue;
        }
        if (cur) req.push(text);
      }
    }
  }
  flush();
  for (const c of courses) c.name = balance(c.name);
  return courses.filter(c => c.name.length > 2);
}

// ---------- 2. Programm-Kalender

/** Bereich aus dem Kursnamen schätzen, falls er nicht im Voraussetzungen-PDF steht */
export function guessCategory(name: string): string {
  const n = name.toLowerCase();
  if (/atemschutz|\bats\b|gasmess|vollschutz/.test(n)) return 'ATEMSCHUTZAUSBILDUNG';
  if (/maschinist|lenken|\bkfla\b/.test(n)) return 'MASCHINISTENAUSBILDUNG';
  if (/tauch|schiff|\babc\b|wasserdienst/.test(n)) return 'WASSERDIENSTAUSBILDUNG';
  if (/hochwasser|bodenbrand|\bf-kat\b|katastroph/.test(n)) return 'KATASTROPHENSCHUTZ-AUSBILDUNG';
  if (/jugend|\bfj\b/.test(n)) return 'FEUERWEHRJUGEND-AUSBILDUNG';
  if (/führ|kommandant|stab|einsatzleiter|einsatzvorbereitung|mentales|beauftragt/.test(n)) return 'FÜHRUNGSAUSBILDUNG';
  if (/grundausbildung/.test(n)) return 'GRUNDAUSBILDUNG';
  if (/technische|heben|seilwinde|motorsäge|türöffnung|großtier|ölwehr|menschenrettung|funk|geräte|technolog|tunnel/.test(n)) return 'TECHNISCHE AUSBILDUNG';
  return 'SONSTIGE AUSBILDUNG';
}

/** Abkürzungen im Kalender ↔ Namen in den Voraussetzungen */
const ALIAS: [RegExp, string][] = [
  [/\bel\b/g, 'einsatzleiter'], [/\böa\b/g, 'öffentlichkeitsarbeit'], [/\bfj\b/g, 'feuerwehrjugend'],
  [/\bmras\b/g, 'menschenrettung und absturzsicherung'], [/\bfsan\b/g, 'feuerwehrsanitäter'], [/kommandatenseminar/g, 'kommandantenseminar'],
  [/taucherlehrgang/g, 'tauchlehrgang'], [/\bats\b/g, 'atemschutz'],
];
const STOP = new Set(['im', 'in', 'für', 'und', 'der', 'die', 'das', 'bei', 'von', 'mit', 'am', 'zum', 'zur', 'nur']);
const words = (s: string) => ALIAS.reduce((t, [re, to]) => t.replace(re, to), courseKey(s)).replace(/[^a-z0-9äöüß ]/g, ' ').split(/\s+/).filter(w => w.length > 1 && !STOP.has(w));

/** passender Lehrgang aus den Voraussetzungen: gleicher Name, sonst größte Wortübereinstimmung */
export function matchCourse(title: string, catalog: LfsCourse[]): LfsCourse | null {
  const k = courseKey(title);
  const exact = catalog.find(c => courseKey(c.name) === k);
  if (exact) return exact;
  const tw = new Set(words(title));
  let best: LfsCourse | null = null;
  let bestScore = 0;
  for (const c of catalog) {
    const cw = new Set(words(c.name));
    if (!cw.size || !tw.size) continue;
    let common = 0;
    for (const w of tw) if (cw.has(w)) common++;
    // zusammengesetzte Wörter: „feuerwehrjugendweiterbildung“ ↔ „feuerwehrjugend weiterbildung“
    const glued = [...tw].join('') === [...cw].join('') ? 1 : 0;
    // Zusatz im Kalender („… (nur ÖBB-Projekte)“) oder in den Voraussetzungen („… (verschiedene Module)“)
    const contained = Math.min(tw.size, cw.size) >= 2 && common === Math.min(tw.size, cw.size) ? 0.8 + common / 100 : 0;
    const score = Math.max(glued, contained, common / Math.max(tw.size, cw.size));
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return bestScore >= 0.6 ? best : null;
}

interface Col { day: number; x1: number; x2: number }

const inside = (r: PdfRect, x: number, y: number) => x >= r.x1 - 0.5 && x <= r.x2 + 0.5 && y >= r.y1 - 0.5 && y <= r.y2 + 0.5;

export function parseProgram(content: PdfContent, year: number, catalog: LfsCourse[]): LfsDateInput[] {
  const flat = content.text.filter(i => i.page === 1);
  // Kursblöcke und Tageszellen (ohne Seitenhintergrund und Monatsbänder)
  const cells = content.rects.filter(r => r.page === 1 && r.x2 - r.x1 > 8 && r.x2 - r.x1 < 500 && r.y2 - r.y1 > 5 && r.y2 - r.y1 < 140);
  /** sichtbares (zuletzt gezeichnetes) Rechteck an einem Punkt */
  const topAt = (x: number, y: number) => {
    let best: PdfRect | null = null;
    for (const r of cells) if (inside(r, x, y) && (!best || r.order > best.order)) best = r;
    return best;
  };
  const horiz = flat.filter(i => !i.rot);
  // Kopfzeilen der Monate: viele Wochentage auf gleicher Höhe
  const rowsY: number[] = [];
  for (const i of horiz) if (WEEKDAY.test(i.str.trim()) && !rowsY.some(y => Math.abs(y - i.y) < 2)) rowsY.push(i.y);
  const headerYs = rowsY.filter(y => horiz.filter(i => Math.abs(i.y - y) < 2 && WEEKDAY.test(i.str.trim())).length >= 8).sort((a, b) => a - b);
  const out: LfsDateInput[] = [];

  headerYs.slice(0, 12).forEach((hy, mi) => {
    const nextY = headerYs[mi + 1] ?? hy + 140;
    const month = mi + 1;
    // Spalten: Tagesnummern (waagrecht in der Kopfzeile, senkrecht bei Sonn- und Feiertagen) → Zelle darunter/darum
    const dayItems = flat.filter(i => /^\d{1,2}$/.test(i.str.trim()) && i.size < 12 &&
      ((!i.rot && Math.abs(i.y - hy) < 2) || (i.rot && i.y > hy - 2 && i.y < nextY - 8)));
    const byDay = new Map<number, PdfText>();
    for (const i of dayItems) {
      const d = Number(i.str.trim());
      if (d >= 1 && d <= 31 && !byDay.has(d)) byDay.set(d, i);
    }
    const labels = [...byDay.entries()].sort((a, b) => a[0] - b[0]);
    if (labels.length < 25) return;
    const cols: Col[] = labels.map(([day, it], k) => {
      const probes: [number, number][] = it.rot ? [[it.x - it.size / 2, it.y - 6], [it.x + it.size / 2, it.y - 6]] : [[it.x + 1, it.y - 2]];
      let cell: PdfRect | null = null;
      for (const [px, py] of probes) for (const r of cells) {
        const w = r.x2 - r.x1;
        if (w >= 20 && w <= 70 && inside(r, px, py) && (!cell || w < cell.x2 - cell.x1)) cell = r;
      }
      if (cell) return { day, x1: cell.x1, x2: cell.x2 };
      const nx = labels[k + 1]?.[1].x ?? it.x + 36;
      return { day, x1: it.x - 2, x2: nx - 2 };
    });
    // Kurstexte im Monatsband (ohne Kopfzeile, Wochennummern, Feiertage) – je Text das sichtbare Rechteck darunter
    const texts = horiz.filter(i => i.y > hy + 4 && i.y < nextY - 8 && i.size < 12 && !WEEKDAY.test(i.str.trim()) && !/^\d{1,2}$/.test(i.str.trim()));
    // ein Textstück kann über zwei Kursblöcke laufen („„Technische Rettung (VU)“ Ausbildungs-“) → an der Blockgrenze teilen
    const pieces: PdfText[] = [];
    const split = (it: PdfText, depth: number) => {
      const py = it.y - it.size * 0.35;
      const left = topAt(it.x + 1.5, py);
      const right = topAt(it.x + it.w - 1.5, py);
      const len = it.str.length;
      if (depth < 4 && left && right && left !== right && left.x2 < it.x + it.w - 1.5 && len > 2) {
        // Leerzeichen, das der Blockgrenze am nächsten liegt (Zeichenbreite gleichmäßig angenommen)
        let cut = -1;
        let bestD = Infinity;
        for (let k = 1; k < len - 1; k++) {
          if (it.str[k] !== ' ') continue;
          const d = Math.abs(it.x + (it.w * (k + 1)) / len - left.x2);
          if (d < bestD) { bestD = d; cut = k; }
        }
        if (cut > 0 && bestD < 12) {
          const w1 = (it.w * cut) / len;
          const x2 = it.x + (it.w * (cut + 1)) / len;
          pieces.push({ ...it, str: it.str.slice(0, cut), w: w1 });
          split({ ...it, str: it.str.slice(cut + 1), x: x2, w: it.x + it.w - x2 }, depth + 1);
          return;
        }
      }
      pieces.push(it);
    };
    for (const it of texts) split(it, 0);
    const withRect = pieces.map(it => ({ it, rect: topAt(it.x + it.w / 2, it.y - it.size * 0.35) }));
    // Zeilen: gleiche Höhe, gleiches Rechteck, direkt nebeneinander
    type Line = { y: number; x1: number; x2: number; s: string; rect: PdfRect | null };
    const lines: Line[] = [];
    for (const { it, rect } of withRect.sort((a, b) => a.it.y - b.it.y || a.it.x - b.it.x)) {
      const l = lines.find(x => x.rect === rect && Math.abs(x.y - it.y) < 1.5 && it.x - x.x2 < 4 && it.x - x.x2 > -2);
      if (l) { l.s += (it.x - l.x2 > 1 ? ' ' : '') + it.str; l.x2 = Math.max(l.x2, it.x + it.w); }
      else lines.push({ y: it.y, x1: it.x, x2: it.x + it.w, s: it.str, rect });
    }
    // Blöcke: alle Zeilen im selben Rechteck; ohne Rechteck nach Nähe
    const blocks: { lines: Line[]; x1: number; x2: number; y2: number; rect: PdfRect | null }[] = [];
    for (const l of lines) {
      const cx = (l.x1 + l.x2) / 2;
      const b = l.rect
        ? blocks.find(bl => bl.rect === l.rect)
        : blocks.find(bl => !bl.rect && l.y - bl.y2 > 0.5 && l.y - bl.y2 < 9.6 && cx > bl.x1 - 6 && cx < bl.x2 + 6);
      if (b) { b.lines.push(l); b.x1 = Math.min(b.x1, l.x1); b.x2 = Math.max(b.x2, l.x2); b.y2 = l.y; }
      else blocks.push({ lines: [l], x1: l.x1, x2: l.x2, y2: l.y, rect: l.rect });
    }
    for (const b of blocks) {
      const title = joinLines(b.lines.sort((p, q) => p.y - q.y || p.x1 - q.x1).map(l => l.s))
        .replace(/\s+([“”])/g, '$1').replace(/([„])\s+/g, '$1');
      if (title.length < 3 || MONTHS.includes(title.toLowerCase())) continue;
      const course = matchCourse(title, catalog);
      let span: Col[];
      if (b.rect) {
        // Tage = Spalten, deren Mitte im Kursblock liegt
        span = cols.filter(c => (c.x1 + c.x2) / 2 > b.rect!.x1 && (c.x1 + c.x2) / 2 < b.rect!.x2);
      } else span = [];
      if (!span.length) {
        // kein Rechteck: Dauer laut Voraussetzungen, Tage rund um die Textmitte
        const n = Math.min(Math.max(course?.days ?? 1, 1), 7);
        const center = (b.x1 + b.x2) / 2;
        let bestK = 0;
        let bestD = Infinity;
        for (let k = 0; k + n <= cols.length; k++) {
          const d = Math.abs((cols[k].x1 + cols[k + n - 1].x2) / 2 - center);
          if (d < bestD) { bestD = d; bestK = k; }
        }
        span = cols.slice(bestK, bestK + n);
      }
      const first = span[0];
      const last = span[span.length - 1];
      const iso = (d: number) => `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      out.push({
        title, course: course?.name ?? null, category: course?.category || guessCategory(title),
        start: iso(first.day), end: iso(last.day), days: last.day - first.day + 1,
      });
    }
  });
  return mergeAcrossMonths(out.sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title)), catalog);
}

const nextDay = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** Kurs über das Monatsende (Plakat: Teil am 30./31. und Teil ab dem 1.) wieder zu einem Termin zusammenfügen –
 *  nur wenn beide Teile zusammen die Dauer laut Voraussetzungen ergeben (eintägige Module an zwei Tagen bleiben getrennt);
 *  Veranstaltungen ohne Eintrag in den Voraussetzungen, wenn der erste Teil bis zum Monatsletzten geht */
export function mergeAcrossMonths(dates: LfsDateInput[], catalog: LfsCourse[]): LfsDateInput[] {
  const out = [...dates];
  for (let i = 0; i < out.length; i++) {
    const a = out[i];
    const full = catalog.find(c => c.name === a.course)?.days ?? 0;
    if (full && a.days >= full) continue;
    // ohne Dauer laut Voraussetzungen (Sonderveranstaltung oder ohne Voraussetzungen-PDF): nur zusammenfügen, wenn der erste
    // Teil am Monatsletzten endet und ein Teil mehrtägig ist – zwei eintägige Module am 30.9. und 1.10. bleiben getrennt
    if (!full && !nextDay(a.end).endsWith('-01')) continue;
    const j = out.findIndex(b => b !== a && b.title === a.title && b.start === nextDay(a.end) && b.start.slice(5, 7) !== a.end.slice(5, 7)
      && (full ? a.days + b.days <= full : a.days + b.days >= 3));
    if (j < 0) continue;
    const b = out[j];
    out[i] = { ...a, end: b.end, days: a.days + b.days };
    out.splice(j, 1);
    if (j < i) i--;
  }
  return out;
}
