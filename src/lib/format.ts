const dateTime = new Intl.DateTimeFormat('de-AT', { dateStyle: 'medium', timeStyle: 'short' });
const time = new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit' });

export const formatDateTime = (ms: number | null | undefined) => (ms ? dateTime.format(ms) : 'nie');

const MINUTE = 60_000;

/** Beginn des Kalendertags (Ortszeit) von `ms` */
export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Beginn des Vortags (Ortszeit; auch an Tagen mit Zeitumstellung richtig) */
function startOfYesterday(now: number): number {
  const d = new Date(startOfDay(now));
  d.setDate(d.getDate() - 1);
  return d.getTime();
}

/**
 * Zeitpunkt der letzten Nutzung, für Menschen lesbar:
 * „gerade eben“, „vor 7 Min.“, „heute, 14:05“, „gestern, 21:40“, sonst Datum mit Uhrzeit.
 */
export function formatLastSeen(ms: number | null | undefined, now: number = Date.now()): string {
  if (!ms) return 'nie';
  const diff = now - ms;
  if (diff < MINUTE) return 'gerade eben';
  if (diff < 60 * MINUTE) return `vor ${Math.floor(diff / MINUTE)} Min.`;
  if (ms >= startOfDay(now)) return `heute, ${time.format(ms)}`;
  if (ms >= startOfYesterday(now)) return `gestern, ${time.format(ms)}`;
  return dateTime.format(ms);
}
