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
  /** Stoffbezeichnung und Gefahrnummer im ERICards-Verzeichnis */
  ericName?: string;
  ericHin?: string;
  /** false = Karte gehört zu einer anderen (oft älteren) Einstufung als die Warntafel */
  ericExact?: boolean;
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
  eric: {
    source: Source;
    guidance: string;
    disclaimer: string;
    /** Karteninhalt je ERIC-Code */
    cards: Record<string, EriCard>;
    /** Abweichender Karteninhalt für einzelne Stoffe (Schlüssel: subkey) */
    overrides?: Record<string, EriCard>;
    /** Kopftabelle jeder Karte (Schlüssel: subkey): [Bezeichnung, Wert] */
    headers?: Record<string, [string, string][]>;
  };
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

/** ERICard für einen Eintrag: stoffspezifischer Inhalt vor dem allgemeinen Inhalt des ERIC-Codes */
export function cardFor(data: GefahrgutData, item: AdrItem): { card: EriCard; header: [string, string][] | null } | null {
  if (!item.eric) return null;
  const card = (item.subkey && data.eric.overrides?.[item.subkey]) || data.eric.cards[item.eric];
  if (!card) return null;
  return { card, header: (item.subkey && data.eric.headers?.[item.subkey]) || null };
}

/** GESTIS kennt keine Suche per Link – Startseite öffnen, Name steht in der App zum Abtippen */
export const GESTIS_URL = 'https://gestis.dguv.de/';

/** Für die Suche: Kleinschreibung, Umlaute und Akzente vereinheitlichen (ä = ae = a) */
export const fold = (t: string) =>
  t.toLowerCase()
    .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u');

export interface Query {
  /** untere Zahl der Warntafel (Anfang genügt) */
  un: string;
  /** obere Zahl der Warntafel (genau) */
  hin: string;
  /** Stoffname – Ziffern darin werden auch als UN- oder Gefahrnummer verstanden */
  name: string;
}

export function search(items: AdrItem[], q: Query): AdrItem[] {
  const un = q.un.trim();
  const hin = q.hin.trim().toUpperCase();
  const name = q.name.trim();
  if (!un && !hin && !name) return [];
  let list = items;
  if (hin) list = list.filter(i => i.hin.toUpperCase() === hin);
  if (un) list = list.filter(i => i.un.startsWith(un));
  if (!name) return list;

  const words = fold(name).split(/\s+/).filter(Boolean);
  const numeric = /^X?\d+$/i.test(name) ? name.toUpperCase() : '';
  const hits = list.filter(i => {
    if (numeric && (i.un.startsWith(numeric) || i.hin.toUpperCase() === numeric)) return true;
    const hay = fold(`${i.name} ${i.spec} ${i.nameEn}`);
    return words.every(w => hay.includes(w));
  });
  const first = words[0] ?? '';
  return hits.sort((a, b) => Number(!fold(a.name).startsWith(first)) - Number(!fold(b.name).startsWith(first)));
}

/** Häufige Stoffe im Straßenverkehr und Alltag – als Schnellauswahl */
export const COMMON_UN = ['1202', '1203', '1965', '1075', '1011', '1978', '1005', '1017', '1072', '1073', '1977', '1049', '1001', '1830', '1824', '2014', '3480', '3481', '1863', '2794'];
