import type { ArchiveImportRow } from '../../../shared/types';

/** CSV nach RFC 4180 lesen (Anführungszeichen, Zeilenumbrüche in Feldern); Trennzeichen , oder ; wird erkannt */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      if (row.some(f => f.trim())) rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  row.push(field);
  if (row.some(f => f.trim())) rows.push(row);
  return rows;
}

const fold = (s: string) => s.toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z]/g, '');

/** Übersichtsliste von Feuerwehr Einsatz Info („Als CSV herunterladen“) → Zeilen fürs Archiv */
export function parseFweiCsv(text: string): ArchiveImportRow[] {
  const [head, ...data] = parseCsv(text);
  if (!head) return [];
  const col = (...names: string[]) => head.findIndex(h => names.includes(fold(h)));
  const idx = {
    datum: col('datum'), ereignis: col('ereignis'), beschreibung: col('beschreibung'), strasse: col('strasse'),
    hausnummer: col('hausnummer', 'hausnr'), ortsinfo: col('ortsinfo'), gemeinde: col('gemeinde'),
    dienststellen: col('dienststellen', 'alarmiert'), alarmstufe: col('alarmstufe'), status: col('status'), link: col('link'),
  };
  if (idx.datum < 0 || idx.ereignis < 0) throw new Error('Das ist keine Übersichtsliste von Einsatz Info (Spalten „Datum“ und „Ereignis“ fehlen).');
  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
  return data.map(r => ({
    datum: get(r, idx.datum), ereignis: get(r, idx.ereignis), beschreibung: get(r, idx.beschreibung), strasse: get(r, idx.strasse),
    hausnummer: get(r, idx.hausnummer), ortsinfo: get(r, idx.ortsinfo), gemeinde: get(r, idx.gemeinde),
    dienststellen: get(r, idx.dienststellen), alarmstufe: get(r, idx.alarmstufe), status: get(r, idx.status), link: get(r, idx.link),
  })).filter(r => r.datum && r.ereignis);
}

/** Suchtexte für die Adresssuche (genauester zuerst); „km 34,6“ bei Straßenkilometern weglassen */
export function geocodeQueries(r: { strasse?: string; hausnummer?: string; ortsinfo?: string; gemeinde?: string; address?: string; municipality?: string }): string[] {
  const street = (r.strasse ?? '').replace(/\s*km\s*[\d.,]+.*$/i, '').trim();
  const town = (r.gemeinde ?? r.municipality ?? '').trim();
  const q: string[] = [];
  if (street) q.push([[street, r.hausnummer].filter(Boolean).join(' '), town].filter(Boolean).join(', '));
  if (r.address) q.push([r.address.replace(/\s*km\s*[\d.,]+/i, ''), town].filter(Boolean).join(', '));
  if (r.ortsinfo) q.push([r.ortsinfo, town].filter(Boolean).join(', '));
  if (town) q.push(`${town}, Kärnten`);
  return [...new Set(q.map(x => x.trim()).filter(Boolean))];
}
