import { DRIVES, foldName, type Drive, type RescueMake, type RescueSheet } from '../../../shared/types';
import { api, getCached } from '../../lib/api';

// Eingebaute Liste der offiziellen Hersteller-Rettungskarten (public/data/rettungskarten.json, erzeugt mit
// scripts/build-rettungskarten.mjs) plus die von Admins ergänzten Fahrzeuge.
// Kompaktes Format je Karte: [Hersteller-ID, Modell, Variante, von, bis, Antriebe, Adresse]
type Row = [string, string, string, number | null, number | null, string, string];
interface IndexFile {
  version: string;
  makes: RescueMake[];
  sheets: Row[];
}

export interface RescueData {
  version: string;
  makes: RescueMake[];
  makeById: Map<string, RescueMake>;
  sheets: RescueSheet[];
}

let builtin: Promise<IndexFile> | null = null;

function loadBuiltin(): Promise<IndexFile> {
  builtin ??= fetch('/data/rettungskarten.json').then(r => {
    if (!r.ok) throw new Error('Fahrzeugliste nicht verfügbar');
    return r.json() as Promise<IndexFile>;
  }).catch(err => {
    builtin = null;
    throw err;
  });
  return builtin;
}

const toDrives = (s: string) => s.split('').filter((d): d is Drive => d in DRIVES);

/** Eingebaute Liste + ergänzte Fahrzeuge (ergänzte kommen offline aus dem zuletzt geladenen Stand) */
export async function loadRescueData(): Promise<RescueData> {
  const [file, custom] = await Promise.all([
    loadBuiltin(),
    getCached<RescueSheet[]>('/rk/custom').then(r => r.data).catch(() => [] as RescueSheet[]),
  ]);
  const makes = [...file.makes];
  const makeById = new Map(makes.map(m => [m.id, m]));
  const sheets: RescueSheet[] = file.sheets.map(([make, model, variant, from, to, drives, url], i) => ({
    id: `b${i}`, make, model, variant: variant || undefined, from, to, drives: toDrives(drives), url,
  }));
  // ergänzte Fahrzeuge: Hersteller über den Namen zuordnen, unbekannte Hersteller neu anlegen
  for (const c of custom) {
    const key = foldName(c.make);
    let m = makes.find(x => foldName(x.name) === key || x.aliases?.some(a => foldName(a) === key));
    if (!m) {
      m = { id: `x-${key.replace(/\s+/g, '-')}`, name: c.make };
      makes.push(m);
      makeById.set(m.id, m);
    }
    sheets.push({ ...c, make: m.id });
  }
  makes.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return { version: file.version, makes, makeById, sheets };
}

export const refreshCustom = () => api.get<RescueSheet[]>('/rk/custom');

export interface Filter {
  query: string;
  year: number | null;
  drives: Drive[];
  make: string | null;
}

/** Suche: alle Wörter müssen in Hersteller, Modell oder Variante vorkommen */
export function searchSheets(data: RescueData, f: Filter): RescueSheet[] {
  const words = foldName(f.query).split(' ').filter(Boolean);
  const out = data.sheets.filter(s => {
    if (f.make && s.make !== f.make) return false;
    if (f.year && ((s.from && f.year < s.from) || (s.to && f.year > s.to))) return false;
    if (f.drives.length && !s.drives.some(d => f.drives.includes(d))) return false;
    if (!words.length) return true;
    const m = data.makeById.get(s.make);
    const hay = foldName(`${m?.name ?? ''} ${(m?.aliases ?? []).join(' ')} ${s.model} ${s.variant ?? ''}`);
    return words.every(w => hay.includes(w));
  });
  return out.sort((a, b) =>
    (data.makeById.get(a.make)?.name ?? '').localeCompare(data.makeById.get(b.make)?.name ?? '', 'de')
    || a.model.localeCompare(b.model, 'de', { numeric: true })
    || (b.from ?? 0) - (a.from ?? 0));
}

export function yearsLabel(s: RescueSheet): string {
  if (s.from && s.to) return s.from === s.to ? `${s.from}` : `${s.from}–${s.to}`;
  if (s.from) return `ab ${s.from}`;
  if (s.to) return `bis ${s.to}`;
  return '';
}

export function sheetTitle(data: RescueData, s: RescueSheet): string {
  const make = data.makeById.get(s.make)?.name ?? s.make;
  return [make, s.model, s.variant].filter(Boolean).join(' ');
}
