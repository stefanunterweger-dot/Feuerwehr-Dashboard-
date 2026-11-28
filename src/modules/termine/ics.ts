import type { EventItem } from '../../../shared/types';

// Kalenderdatei (.ics) für einen Termin – öffnet am Handy den eigenen Kalender zum Übernehmen.

const pad = (n: number) => String(n).padStart(2, '0');
const utc = (ms: number) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
};
const localDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
};
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

function vevent(e: EventItem): string[] {
  const lines = ['BEGIN:VEVENT', `UID:${e.id}@ff-sirnitz-app`, `DTSTAMP:${utc(Date.now())}`];
  if (e.allDay) {
    // Ende ist bei ganztägig exklusiv: Folgetag über das Kalenderdatum (nicht +24 h – Zeitumstellung!)
    const end = new Date(e.endsAt ?? e.startsAt);
    end.setDate(end.getDate() + 1);
    lines.push(`DTSTART;VALUE=DATE:${localDate(e.startsAt)}`, `DTEND;VALUE=DATE:${localDate(end.getTime())}`);
  } else {
    lines.push(`DTSTART:${utc(e.startsAt)}`, `DTEND:${utc(e.endsAt ?? e.startsAt + 2 * 3600000)}`);
  }
  lines.push(`SUMMARY:${esc(`FF Sirnitz: ${e.title}`)}`);
  if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
  if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
  lines.push('END:VEVENT');
  return lines;
}

/** Kalenderdatei mit einem oder mehreren Terminen */
export function toIcs(events: EventItem[]): string {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FF Sirnitz//Einsatz-App//DE', 'X-WR-CALNAME:FF Sirnitz',
    ...events.flatMap(vevent), 'END:VCALENDAR'].join('\r\n');
}

export function downloadIcs(events: EventItem[], name: string) {
  const blob = new Blob([toIcs(events)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[^\wäöüÄÖÜß -]/g, '').trim() || 'termine'}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
