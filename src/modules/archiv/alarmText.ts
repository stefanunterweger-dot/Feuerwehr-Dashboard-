import type { ArchiveEntry } from '../../../shared/types';

// Das Wesentliche aus dem Alarmtext der Leitstelle (LAWZ Kärnten), z. B.
//   Stiller Alarm für FF Sirnitz
//   LAWZ Einsatzmeldung:
//   T UNWETTER 1, Baum auf Fahrbahn
//   L65 Hochrindl Straße km 0
//   Albeck
//   Alarmiert:
//   FF Sirnitz
//   Zusatzinfo: Höhe Fischteiche
//   26.11.2026 09:04:04
// Passt der Text nicht zu diesem Aufbau, bleibt der Originaltext maßgeblich (recognized = false).

export interface AlarmFacts {
  /** z. B. „Sirenenalarm“, „Stiller Alarm“ */
  kind: string;
  /** Einsatzart-Kürzel am Anfang des Stichworts, z. B. „T2“, „B4“, „T“ */
  level: string;
  /** Einsatzart ausgeschrieben: Brandeinsatz, Technischer Einsatz, Schadstoffeinsatz */
  category: string;
  /** Stichwort ohne Kürzel, z. B. „UNWETTER 1, Baum auf Fahrbahn“ (kann leer sein) */
  keyword: string;
  /** Einsatzort-Zeilen, z. B. ["L65 Hochrindl Straße km 0", "Albeck"] */
  place: string[];
  /** Zusatzinfo der Leitstelle */
  extra: string;
  /** alarmierte Einheiten laut Alarmtext */
  units: string;
  recognized: boolean;
}

const CATEGORY: Record<string, string> = { B: 'Brandeinsatz', T: 'Technischer Einsatz', S: 'Schadstoffeinsatz' };
const LEVEL = /^([BTS])(\d)?(?=\s|,|$)[\s,]*(.*)$/;
const DATE_LINE = /^\d{1,2}\.\d{1,2}\.\d{4}\s+\d{1,2}:\d{2}(:\d{2})?$/;

/** Kürzel am Anfang eines Stichworts („T2“, „B4 Wohnhausbrand“, „T UNWETTER 1“) */
export function splitLevel(s: string): { level: string; category: string; keyword: string } {
  const m = s.trim().match(LEVEL);
  if (!m) return { level: '', category: '', keyword: s.trim() };
  return { level: m[1] + (m[2] ?? ''), category: CATEGORY[m[1]], keyword: m[3].trim() };
}

export function parseAlarmText(text: string): AlarmFacts {
  const out: AlarmFacts = { kind: '', level: '', category: '', keyword: '', place: [], extra: '', units: '', recognized: false };
  const lines = text.split(/\r?\n/).map(l => l.trim());
  let i = 0;
  const skipEmpty = () => { while (i < lines.length && !lines[i]) i++; };
  skipEmpty();
  const kind = lines[i]?.match(/^(.*\balarm)\s+für\b/i);
  if (kind) { out.kind = kind[1].trim(); i++; }
  skipEmpty();
  const head = lines[i]?.match(/einsatzmeldung:?\s*(.*)$/i);
  let keywordLine = '';
  if (head) {
    out.recognized = true;
    i++;
    if (head[1]) keywordLine = head[1];
    else { skipEmpty(); keywordLine = lines[i] ?? ''; i++; }
  } else if (LEVEL.test(lines[i] ?? '')) {
    out.recognized = true;
    keywordLine = lines[i];
    i++;
  } else {
    return out;
  }
  Object.assign(out, splitLevel(keywordLine));
  // Ort bis „Alarmiert:“, „Zusatzinfo:“ oder Datumszeile
  let section: 'place' | 'units' | 'extra' = 'place';
  const units: string[] = [];
  const extra: string[] = [];
  for (; i < lines.length; i++) {
    const l = lines[i];
    if (!l || DATE_LINE.test(l)) continue;
    const alarmed = l.match(/^alarmiert:?\s*(.*)$/i);
    if (alarmed) { section = 'units'; if (alarmed[1]) units.push(alarmed[1]); continue; }
    const info = l.match(/^zusatzinfo(?:rmation)?:?\s*(.*)$/i);
    if (info) { section = 'extra'; if (info[1]) extra.push(info[1]); continue; }
    if (section === 'place') out.place.push(l);
    else if (section === 'units') units.push(l);
    else extra.push(l);
  }
  out.units = units.join(', ');
  out.extra = extra.join(' ');
  return out;
}

export interface Essentials {
  level: string;
  category: string;
  /** Überschrift: Stichwort, sonst Einsatzart, sonst gespeicherter Titel */
  headline: string;
  kind: string;
  place: string;
  extra: string;
  units: string;
}

/** Das Wesentliche eines Archiv-Eintrags: Alarmtext (BlaulichtSMS) ergänzt um Einsatz-Info-Daten */
export function essentials(e: ArchiveEntry): Essentials {
  const a = e.alarmText ? parseAlarmText(e.alarmText) : null;
  const fromTitle = splitLevel(e.title || '');
  const level = (a?.recognized && a.level) || fromTitle.level;
  const category = (a?.recognized && a.category) || fromTitle.category;
  // gespeicherter Titel (Stichwort aus Einsatz Info oder vom Admin) vor dem Stichwort aus dem Alarmtext
  const keyword = fromTitle.keyword || (a?.recognized ? a.keyword : '');
  const headline = keyword || category || e.title || 'Einsatz';
  const stored = [e.address, e.municipality].filter(Boolean).join(', ');
  const parsedPlace = a?.recognized ? a.place.join(', ') : '';
  return {
    level, category: keyword ? category : '',
    headline,
    kind: a?.kind ?? '',
    place: stored || parsedPlace,
    extra: a?.recognized ? a.extra : '',
    units: e.units || (a?.recognized ? a.units : ''),
  };
}
