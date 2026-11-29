import { unzipSync, strFromU8 } from 'fflate';
import type { BlsExportRow } from '../../../shared/types';

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

/** Spaltenbuchstaben → Index (A → 0, AA → 26) */
function colIndex(ref: string): number {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Erstes Tabellenblatt einer .xlsx-Datei als Textzeilen lesen (nur Werte, keine Formeln/Formate) */
export function readXlsx(data: Uint8Array): string[][] {
  const files = unzipSync(data, { filter: f => f.name === 'xl/sharedStrings.xml' || f.name === 'xl/workbook.xml' || f.name.startsWith('xl/worksheets/sheet') || f.name === 'xl/_rels/workbook.xml.rels' });
  const xml = (name: string) => (files[name] ? new DOMParser().parseFromString(strFromU8(files[name]), 'application/xml') : null);
  const shared = [...(xml('xl/sharedStrings.xml')?.getElementsByTagNameNS(NS, 'si') ?? [])]
    .map(si => [...si.getElementsByTagNameNS(NS, 't')].map(t => t.textContent ?? '').join(''));
  const sheetName = Object.keys(files).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
  const sheet = sheetName ? xml(sheetName) : null;
  if (!sheet) throw new Error('Die Datei enthält kein Tabellenblatt.');
  const rows: string[][] = [];
  for (const row of sheet.getElementsByTagNameNS(NS, 'row')) {
    const out: string[] = [];
    for (const cell of row.getElementsByTagNameNS(NS, 'c')) {
      const i = colIndex(cell.getAttribute('r') ?? '');
      const t = cell.getAttribute('t');
      const v = cell.getElementsByTagNameNS(NS, 'v')[0]?.textContent ?? '';
      const text = t === 's' ? shared[Number(v)] ?? ''
        : t === 'inlineStr' ? [...cell.getElementsByTagNameNS(NS, 't')].map(x => x.textContent ?? '').join('')
        : v;
      if (i >= 0) out[i] = text;
    }
    rows.push(Array.from(out, x => x ?? ''));
  }
  return rows;
}

const n = (v: string) => {
  const x = Number(String(v).replace(',', '.'));
  return v.trim() !== '' && Number.isFinite(x) ? x : null;
};

/**
 * BlaulichtSMS-Alarmexport (Portal → Auswertungen → Alarme → Exportieren). Telefonnummern (authorMsisdn,
 * additionalMsisdns) werden absichtlich nicht gelesen.
 */
export function parseBlsExport(data: Uint8Array): BlsExportRow[] {
  const [head, ...rows] = readXlsx(data);
  if (!head) return [];
  const col = (name: string) => head.findIndex(h => h.trim().toLowerCase() === name.toLowerCase());
  const idx = {
    id: col('id'), start: col('startDate'), end: col('endDate'), author: col('authorName'), groups: col('groups'),
    alerted: col('userAlerted'), yes: col('participantsYes'), no: col('participantsNo'), other: col('participantsOtherResponse'),
    pending: col('participantsPending'), text: col('alarmText'), type: col('type'), lat: col('getLat'), lng: col('getLon'),
  };
  if (idx.id < 0 || idx.start < 0 || idx.text < 0 || idx.type < 0) {
    throw new Error('Das ist kein Alarm-Export von BlaulichtSMS (Spalten „id“, „startDate“, „alarmText“ und „type“ nötig).');
  }
  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
  return rows.map(r => {
    const lat = n(get(r, idx.lat));
    const lng = n(get(r, idx.lng));
    const hasPos = lat !== null && lng !== null && !(lat === 0 && lng === 0);
    return {
      id: get(r, idx.id), startDate: get(r, idx.start), endDate: get(r, idx.end), authorName: get(r, idx.author),
      groups: get(r, idx.groups), userAlerted: n(get(r, idx.alerted)), yes: n(get(r, idx.yes)), no: n(get(r, idx.no)),
      other: n(get(r, idx.other)), pending: n(get(r, idx.pending)), alarmText: (r[idx.text] ?? '').trim(),
      type: get(r, idx.type).toLowerCase(), lat: hasPos ? lat : null, lng: hasPos ? lng : null,
    };
  }).filter(r => r.id && r.startDate && r.alarmText);
}
