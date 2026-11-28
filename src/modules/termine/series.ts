// Serientermine: aus einem ersten Termin alle Wiederholungen bis zu einem Enddatum berechnen.
// Gerechnet wird mit Kalenderdaten in Ortszeit – so bleibt die Uhrzeit auch über die Zeitumstellung gleich.

export type Repeat = 'none' | 'weekly' | 'biweekly' | 'monthly-date' | 'monthly-weekday' | 'yearly';

export const MAX_SERIES = 120;

const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const ORDINALS = ['1.', '2.', '3.', '4.', 'letzten'];

/** Welcher Wochentag im Monat (1–4, 5 = letzter) */
function weekdayIndex(d: Date): number {
  const nth = Math.ceil(d.getDate() / 7);
  const nextWeek = new Date(d);
  nextWeek.setDate(d.getDate() + 7);
  return nextWeek.getMonth() !== d.getMonth() && nth >= 4 ? 5 : nth;
}

export function repeatLabel(repeat: Repeat, first: Date): string {
  switch (repeat) {
    case 'weekly': return `jeden ${WEEKDAYS[first.getDay()]}`;
    case 'biweekly': return `jeden 2. ${WEEKDAYS[first.getDay()]}`;
    case 'monthly-date': return `monatlich am ${first.getDate()}.`;
    case 'monthly-weekday': return `monatlich am ${ORDINALS[weekdayIndex(first) - 1]} ${WEEKDAYS[first.getDay()]}`;
    case 'yearly': return 'jährlich';
    default: return 'nicht wiederholen';
  }
}

/** n-ter (oder letzter) Wochentag eines Monats, gleiche Uhrzeit wie template */
function nthWeekday(year: number, month: number, weekday: number, nth: number, template: Date): Date | null {
  const d = new Date(template);
  if (nth === 5) {
    d.setFullYear(year, month + 1, 0); // letzter Tag des Monats
    while (d.getDay() !== weekday) d.setDate(d.getDate() - 1);
    return d;
  }
  d.setFullYear(year, month, 1);
  while (d.getDay() !== weekday) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + (nth - 1) * 7);
  return d.getMonth() === month ? d : null;
}

/** Alle Beginnzeitpunkte (ms) der Serie, inklusive des ersten, bis einschließlich "until" (Datum) */
export function seriesStarts(first: Date, repeat: Repeat, until: Date): number[] {
  const end = new Date(until);
  end.setHours(23, 59, 59, 999);
  if (repeat === 'none') return [first.getTime()];
  const out: number[] = [];
  const nth = weekdayIndex(first);
  for (let i = 0; out.length < MAX_SERIES && i < 600; i++) {
    let d: Date | null = new Date(first);
    if (repeat === 'weekly') d.setDate(first.getDate() + 7 * i);
    else if (repeat === 'biweekly') d.setDate(first.getDate() + 14 * i);
    else if (repeat === 'monthly-date') {
      d.setDate(1);
      d.setMonth(first.getMonth() + i);
      const month = d.getMonth();
      d.setDate(first.getDate());
      if (d.getMonth() !== month) d = null; // z. B. 31. in kürzeren Monaten auslassen
    } else if (repeat === 'monthly-weekday') {
      const m = new Date(first);
      m.setDate(1);
      m.setMonth(first.getMonth() + i);
      d = nthWeekday(m.getFullYear(), m.getMonth(), first.getDay(), nth, first);
    } else if (repeat === 'yearly') {
      d.setFullYear(first.getFullYear() + i);
      if (d.getMonth() !== first.getMonth()) d = null; // 29. Februar
    }
    if (!d) continue;
    if (d.getTime() > end.getTime()) break;
    if (d.getTime() >= first.getTime()) out.push(d.getTime());
  }
  return out;
}
