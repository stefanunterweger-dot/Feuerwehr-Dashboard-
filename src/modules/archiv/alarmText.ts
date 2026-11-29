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
/** Freitext-Alarm „T1 Ölspur Weppernigweg 6“: nur die Straße am Ende (samt Hausnummer) ist der Ort */
const STREET = /(?:^|\s)((?:St\.\s*)?(?:\S{3,}(?:weg|stra(?:ß|ss)e|gasse|platz|allee|siedlung)|[A-ZÄÖÜ]\S+\s+(?:Weg|Stra(?:ß|ss)e|Gasse|Platz|Allee|Siedlung))(?:\s+\d+[a-zA-Z]?)?)$/;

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
  // „Stiller Alarm für …“, „Sirenenalarm für …“, „Probealarm für …“
  // eine Zeile mit Einsatzart-Kürzel (z. B. „B2 Brandmeldealarm für …“) ist nie die Alarmart-Zeile
  const kind = LEVEL.test(lines[i] ?? '') ? null : lines[i]?.match(/^(.*?alarm)\s+für\b/i);
  if (kind) { out.kind = kind[1].trim(); i++; }
  skipEmpty();
  const head = lines[i]?.match(/einsatzmeldung:?\s*(.*)$/i);
  let keywordLine = '';
  if (head) {
    out.recognized = true;
    i++;
    if (head[1]) keywordLine = head[1];
    else if (lines[i]) { keywordLine = lines[i]; i++; } // Stichwort steht direkt unter dem Kopf
    else {
      // leere Stichwortzeile: nur ein echtes Kürzel (B/T/S) ist Stichwort, sonst beginnt der Ort
      skipEmpty();
      if (LEVEL.test(lines[i] ?? '')) { keywordLine = lines[i]; i++; }
    }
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
    if (section === 'place') {
      if (/^lawz$/i.test(l)) continue; // Platzhalter der Leitstelle statt Ort
      out.place.push(l.replace(/\s+km$/i, '')); // „L65 Hochrindl Straße km“ ohne Wert
    }
    else if (section === 'units') units.push(l);
    else extra.push(l);
  }
  // ohne Straße schreibt die LAWZ den Ortsteil in die Straßenzeile und danach „Ortsteil - Gemeinde“ (auch „X - X“)
  const n = out.place.length - 1;
  const og = out.place[n]?.match(/^(.+?) - (.+)$/);
  if (og) {
    if (og[1] === og[2]) out.place[n] = og[1];
    if (n > 0 && out.place[n - 1] === og[1]) out.place.splice(n - 1, 1);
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
  /** Einsatzort laut Alarmtext (genauer), sonst gespeicherte Adresse */
  place: string;
  /** gespeicherte Adresse (BlaulichtSMS/Einsatz Info), falls sie vom Ort im Alarmtext abweicht */
  placeAlt: string;
  extra: string;
  units: string;
}

/** Titel, wie ihn der Server früher bzw. heute aus dem Alarmtext bildet – solche Titel sind nicht „von Hand“ */
function autoTitles(text: string): string[] {
  const all = text.split(/\r?\n/).map(l => l.trim());
  const filled = all.filter(Boolean);
  const out = [filled[0] ?? ''];
  const i = filled.findIndex(l => /einsatzmeldung:?$/i.test(l));
  if (i >= 0) out.push(filled[i + 1] ?? '');
  const j = all.findIndex(l => /einsatzmeldung:?$/i.test(l));
  if (j >= 0) out.push(all[j + 1] ?? '');
  return out.map(t => t.slice(0, 200));
}

/** Das Wesentliche eines Archiv-Eintrags: Alarmtext (BlaulichtSMS) ergänzt um Einsatz-Info-Daten */
export function essentials(e: ArchiveEntry): Essentials {
  const a = e.alarmText ? parseAlarmText(e.alarmText) : null;
  const lawz = !!a?.recognized;
  // Titel von Einsatz Info oder von Hand geändert → hat Vorrang; automatisch aus dem Alarmtext gebildet → Alarmtext auswerten
  const handTitle = !!e.title && !(e.alarmText && autoTitles(e.alarmText).includes(e.title.trim()));
  const fromTitle = splitLevel(handTitle || !lawz ? e.title || '' : '');
  const level = fromTitle.level || (lawz ? a!.level : '');
  const category = fromTitle.category || (lawz ? a!.category : '');
  let keyword = fromTitle.keyword || (lawz ? a!.keyword : '');
  const stored = [e.address, e.municipality].filter(Boolean).join(', ');
  let parsedPlace = lawz ? a!.place.join(', ') : '';
  // Freitext-Alarm „T1 Weppernigweg 6“ (ohne LAWZ-Aufbau): der Rest nach dem Kürzel ist die Adresse
  const street = !parsedPlace && category && keyword && !/einsatzmeldung/i.test(e.alarmText) ? keyword.match(STREET) : null;
  if (street) {
    parsedPlace = street[1];
    keyword = keyword.slice(0, street.index).trim();
  }
  const place = parsedPlace || stored;
  // Leitstelle ohne Stichwort: ehrlich so benennen (der Ort steht darunter)
  const headline = keyword || category || (handTitle ? e.title : '') || (lawz ? 'Alarm ohne Stichwort' : e.title || 'Einsatz');
  return {
    level, category: keyword ? category : '',
    headline,
    kind: a?.kind ?? '',
    place,
    placeAlt: stored && stored !== place ? stored : '',
    extra: lawz ? a!.extra : '',
    units: e.units || (lawz ? a!.units : ''),
  };
}
