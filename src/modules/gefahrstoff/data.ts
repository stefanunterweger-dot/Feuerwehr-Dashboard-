// Gefahrgut-Daten: liegen als Dateien in der App (public/data/) und funktionieren damit auch offline.
// Aktualisieren: npm run data:gefahrgut  (siehe scripts/import-gefahrgut.mjs)

export interface AdrItem {
  un: string;
  name: string;
  spec: string;
  hazardClass: string;
  classCode: string;
  packingGroup: string;
  labels: string[];
  /** Gefahrnummer (Kemler-Zahl), obere Hälfte der Warntafel */
  hin: string;
  tunnel: string;
  nameEn: string;
  /** ERICard-Code, z. B. "2-31" */
  eric?: string;
  /** Schlüssel für den Direktlink auf ericards.net */
  subkey?: string;
}

export interface Source {
  name: string;
  url: string;
  license?: string;
  licenseUrl?: string;
  edition?: string;
  changes?: string;
  terms?: string;
  retrieved: string;
}

export interface EriCard {
  subtitle: string;
  sections: { heading: string; items: string[] }[];
}

export interface GefahrgutData {
  adr: { source: Source; items: AdrItem[] };
  eric: { source: Source; guidance: string; disclaimer: string; cards: Record<string, EriCard> };
}

let loading: Promise<GefahrgutData> | null = null;

export function loadGefahrgut(): Promise<GefahrgutData> {
  loading ??= Promise.all([
    fetch('/data/gefahrgut.json').then(r => {
      if (!r.ok) throw new Error('Gefahrgut-Daten nicht verfügbar');
      return r.json();
    }),
    fetch('/data/ericards.json').then(r => {
      if (!r.ok) throw new Error('ERICards nicht verfügbar');
      return r.json();
    }),
  ])
    .then(([adr, eric]) => ({ adr, eric }))
    .catch(err => {
      loading = null;
      throw err;
    });
  return loading;
}

export const ericardUrl = (item: AdrItem) =>
  item.subkey ? `https://ericards.net/psp/ericards.psp_ericard?lang=3&subkey=${item.subkey}` : 'https://ericards.net';

export const gestisUrl = (item: AdrItem) =>
  `https://gestis.dguv.de/search?q=${encodeURIComponent(item.name.split(/[,(]/)[0].trim())}`;

/** Suche nach UN-Nummer, Gefahrnummer oder Name. Ziffern = UN-Nummer (Anfang) oder Gefahrnummer (genau). */
export function search(items: AdrItem[], query: string, hin = ''): AdrItem[] {
  const q = query.trim().toLowerCase();
  const h = hin.trim().toUpperCase();
  let list = items;
  if (h) list = list.filter(i => i.hin.toUpperCase() === h);
  if (!q) return h ? list : [];
  if (/^\d+$/.test(q)) {
    // Ziffern: zuerst als (Anfang der) UN-Nummer, sonst als Gefahrnummer
    const byUn = list.filter(i => i.un.startsWith(q));
    return byUn.length || h ? byUn : list.filter(i => i.hin === q);
  }
  const words = q.split(/\s+/);
  return list
    .filter(i => {
      const hay = `${i.name} ${i.spec} ${i.nameEn}`.toLowerCase();
      return words.every(w => hay.includes(w));
    })
    .sort((a, b) => Number(!a.name.toLowerCase().startsWith(words[0])) - Number(!b.name.toLowerCase().startsWith(words[0])));
}

/** Häufige Stoffe im Straßenverkehr und Alltag – als Schnellauswahl */
export const COMMON_UN = ['1202', '1203', '1965', '1075', '1011', '1978', '1005', '1017', '1072', '1073', '1977', '1049', '1001', '1830', '1824', '2014', '3480', '3481', '1863', '2794'];
