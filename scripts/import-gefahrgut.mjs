// Holt die Gefahrgut-Daten aus zwei Quellen und schreibt sie nach public/data/:
//
//  1. BAM – Datenbank GEFAHRGUT, ADR (UN-Nr., deutsche Benennung, Klasse, Gefahrnummer, Gefahrzettel …)
//     Lizenz: Datenlizenz Deutschland – Namensnennung – Version 2.0 (dl-de/by-2-0)
//  2. ERICards (Cefic) auf Deutsch – Einsatzhinweise für Feuerwehren.
//     Dürfen ohne weitere Genehmigung wiedergegeben werden, wenn sie vollständig und unverändert
//     bleiben, nicht verkauft werden und auf Leitlinien und Haftungsausschluss verwiesen wird.
//
// Aufruf (braucht Internet und das Programm "unzip"):  npm run data:gefahrgut
// Danach die geänderten Dateien unter public/data/ committen.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BAM_ZIP = 'https://tes.bam.de/fileadmin/TES/DE/Downloads/dgg-daten-adr-un.zip';
const ERIC = 'https://ericards.net/psp/';
const LANG_DE = 3;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- 1. BAM / ADR

async function loadBam() {
  const dir = mkdtempSync(join(tmpdir(), 'bam-'));
  const zip = join(dir, 'adr.zip');
  const res = await fetch(BAM_ZIP);
  if (!res.ok) throw new Error(`BAM-Download fehlgeschlagen: ${res.status}`);
  writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
  execFileSync('unzip', ['-q', '-o', zip, '-d', dir]);

  const find = d => readdirSync(d).flatMap(f => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? find(p) : /_csv\.txt$/i.test(f) ? [p] : [];
  });
  const [csv] = find(dir);
  if (!csv) throw new Error('ADR-CSV im ZIP nicht gefunden');
  const edition = (csv.match(/ADR(\d+)_csv/i) ?? [])[1];

  const lines = new TextDecoder('windows-1252').decode(readFileSync(csv)).split(/\r?\n/).filter(Boolean);
  const head = lines[0].split('\t');
  const col = name => {
    const i = head.indexOf(name);
    if (i < 0) throw new Error(`Spalte ${name} fehlt – Format der BAM-Daten geändert?`);
    return i;
  };
  const C = {
    un: col('S_UNNR'), pre: col('S_VORSILBE'), name: col('S_NAME'), spec: col('S_SPEZIFIKATION'),
    cls: col('S_KLASSE'), code: col('S_KLASSIFIZIERUNGSCODE'), pg: col('S_VP_GRUPPE'),
    k1: col('S_KENN1'), k2: col('S_KENN2'), k3: col('S_KENN3'), k4: col('S_KENN4'),
    hin: col('S_GEFAHRNR'), tunnel: col('S_TUNNEL_CODE'), nameEn: col('S_NAME_E'),
  };

  const items = [];
  const seen = new Set();
  for (const line of lines.slice(1)) {
    const c = line.split('\t').map(s => s.trim());
    // Vorsilben wie "n-" oder "1,1-" ohne Leerzeichen anhängen ("n-PROPANOL"), sonst mit Leerzeichen
    const pre = c[C.pre];
    const name = pre ? (/[-‑]$/.test(pre) ? pre + c[C.name] : `${pre} ${c[C.name]}`) : c[C.name];
    if (!c[C.un] || !name) continue; // reine Fremdsprachen-Zeilen ohne deutsche Benennung
    const item = {
      un: c[C.un],
      name,
      spec: c[C.spec],
      hazardClass: c[C.cls],
      classCode: c[C.code],
      packingGroup: c[C.pg],
      labels: [c[C.k1], c[C.k2], c[C.k3], c[C.k4]].filter(Boolean),
      hin: c[C.hin],
      tunnel: c[C.tunnel],
      nameEn: c[C.nameEn],
    };
    const key = JSON.stringify([item.un, item.name, item.spec, item.hin, item.packingGroup]);
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(item);
  }
  return { items, edition };
}

// ---------------------------------------------------------------- 2. ERICards

const ENTITIES = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", copy: '©', reg: '®', deg: '°', ndash: '–', mdash: '—',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', agrave: 'à',
  bull: '•', hellip: '…', laquo: '«', raquo: '»', sup2: '²', sup3: '³', micro: 'µ', plusmn: '±', times: '×',
};
const decode = s =>
  s.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z0-9]+);/gi, (m, n) => ENTITIES[n] ?? m);
const text = s => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

async function ericFetch(path, body) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(ERIC + path, body
        ? { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body }
        : undefined);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      await sleep(250); // Server schonen
      return html;
    } catch (err) {
      if (attempt === 3) throw err;
      await sleep(2000 * attempt);
    }
  }
}

/** Trefferliste einer Suche: [{subkey, name, un, hin, eric, preferred}] */
function parseResults(html) {
  const out = [];
  const re = /href="ericards\.psp_ericard\?lang=\d+&subkey=(\d+)"[^>]*>([\s\S]*?)<\/a>([\s\S]*?)(?=href="ericards\.psp_ericard|<\/table>)/g;
  for (const m of html.matchAll(re)) {
    const t = text(m[2] + ' ' + m[3]);
    const info = t.match(/UN Nummer:\s*(\d{4}),\s*HIN:\s*([0-9X]*)\s*,\s*ERIC:\s*([0-9]+-[0-9]+)(\s*\*)?/);
    if (!info) continue;
    out.push({ subkey: m[1], name: t.slice(0, t.indexOf('UN Nummer')).trim(), un: info[1], hin: info[2], eric: info[3], preferred: !!info[4] });
  }
  return out;
}

/** Kopftabelle der Karte (vor "Unfall-Hilfeleistung"): [[Bezeichnung, Wert], …] – unverändert übernommen */
function parseHeader(html) {
  const head = html.slice(0, html.indexOf('Unfall-Hilfeleistung'));
  return [...head.matchAll(/<tr>\s*<td>([\s\S]*?)<\/td>\s*<td>[\s\S]*?<\/td>\s*<td>([\s\S]*?)<\/td>\s*<\/tr>/g)]
    .map(m => [text(m[1]), text(m[2])])
    .filter(([label]) => label);
}

/** Karteninhalt ab "Unfall-Hilfeleistung": Untertitel + Abschnitte mit Punkten – unverändert übernommen */
function parseCard(html) {
  const start = html.indexOf('Unfall-Hilfeleistung');
  if (start < 0) throw new Error('Kartenformat unbekannt');
  const body = html.slice(start, html.indexOf('</td></tr>', start));
  const subtitle = text((body.match(/<div[^>]*>([\s\S]*?)<\/div>/) ?? [])[1] ?? '');
  const sections = [];
  const re = /<b><u>([\s\S]*?)<\/u><\/b>|<li>([\s\S]*?)<\/ul>/g;
  for (const m of body.matchAll(re)) {
    if (m[1] !== undefined) sections.push({ heading: text(m[1]), items: [] });
    else if (sections.length) sections.at(-1).items.push(text(m[2]));
  }
  return { subtitle, sections };
}

async function loadEricards(bamItems) {
  const found = new Map(); // subkey → Eintrag
  const prefixes = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ0123456789(-'];
  for (const p of prefixes) {
    const html = await ericFetch('ericards.psp_search_result', `p_lang=${LANG_DE}&lang=${LANG_DE}&substance=${encodeURIComponent(p)}&unnumber=`);
    for (const r of parseResults(html)) found.set(r.subkey, r);
    process.stdout.write(`\rERICards-Suche ${p}: ${found.size} Stoffe   `);
  }
  // UN-Nummern aus dem ADR, die über die Namenssuche nicht gefunden wurden, einzeln nachschlagen
  const known = new Set([...found.values()].map(r => r.un));
  const missing = [...new Set(bamItems.map(i => i.un))].filter(un => !known.has(un));
  let n = 0;
  for (const un of missing) {
    const html = await ericFetch('ericards.psp_search_result', `p_lang=${LANG_DE}&lang=${LANG_DE}&substance=&unnumber=${un}`);
    for (const r of parseResults(html)) found.set(r.subkey, r);
    process.stdout.write(`\rERICards einzeln nachschlagen: ${++n}/${missing.length}   `);
  }
  console.log();

  // Jede Karte einzeln laden: Kopf (Stoff, UN, Gefahrnummer, Gefahrzettel, Klasse, Klassifizierungscode,
  // Verpackungsgruppe, ERI-Card) ist je Stoff verschieden und wird unverändert übernommen. Der Karteninhalt
  // ist normalerweise je ERIC-Code gleich – weicht er für einen Stoff ab, wird er für diesen Stoff gespeichert.
  const cards = {};
  const overrides = {};
  const headers = {};
  const subs = [...found.values()].sort((a, b) => a.subkey.localeCompare(b.subkey));
  n = 0;
  for (const sub of subs) {
    const html = await ericFetch(`ericards.psp_ericard?lang=${LANG_DE}&subkey=${sub.subkey}`);
    headers[sub.subkey] = parseHeader(html);
    const card = parseCard(html);
    if (!cards[sub.eric]) cards[sub.eric] = card;
    else if (JSON.stringify(cards[sub.eric]) !== JSON.stringify(card)) overrides[sub.subkey] = card;
    process.stdout.write(`\rERICards laden: ${++n}/${subs.length}   `);
  }
  console.log();
  console.log(`Karten mit stoffspezifischem Inhalt: ${Object.keys(overrides).length}`);

  const pageText = async path => {
    const html = await ericFetch(path);
    const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, '');
    return body
      .replace(/<br\s*\/?>|<\/p>|<\/li>|<\/tr>|<\/h\d>/gi, '\n')
      .split('\n').map(text).filter(Boolean).join('\n');
  };
  const guidance = await pageText(`ericards.psp_guidance?p_lang=${LANG_DE}`);
  const disclaimer = await pageText(`ericards.psp_disclaimer?p_lang=${LANG_DE}`);

  return { substances: [...found.values()], cards, overrides, headers, guidance, disclaimer };
}

/** ERIC-Code und Karten-Schlüssel für eine ADR-Zeile: gleiche UN-Nr., bevorzugt gleiche Gefahrnummer */
function matchEric(item, substances) {
  const sameUn = substances.filter(s => s.un === item.un);
  if (!sameUn.length) return null;
  const exact = sameUn.find(s => s.hin === item.hin);
  const pick = exact ?? sameUn.find(s => s.preferred) ?? sameUn[0];
  // ericExact=false: Karte gehört zu einer anderen (oft älteren) Einstufung – die App weist darauf hin
  return { eric: pick.eric, subkey: pick.subkey, ericName: pick.name, ericHin: pick.hin, ericExact: !!exact };
}

// ---------------------------------------------------------------- Ausgabe

const today = new Date().toISOString().slice(0, 10);
const bam = await loadBam();
console.log(`BAM ADR ${bam.edition}: ${bam.items.length} Einträge`);
const eric = await loadEricards(bam.items);
console.log(`ERICards: ${eric.substances.length} Stoffe, ${Object.keys(eric.cards).length} Karten`);

const items = bam.items.map(i => ({ ...i, ...(matchEric(i, eric.substances) ?? {}) }));
const withCard = items.filter(i => i.eric).length;
console.log(`Zuordnung: ${withCard} von ${items.length} ADR-Einträgen haben eine ERICard`);
console.log(`davon mit abweichender Gefahrnummer: ${items.filter(i => i.eric && !i.ericExact).length}`);

writeFileSync('public/data/gefahrgut.json', JSON.stringify({
  source: {
    name: 'Bundesanstalt für Materialforschung und -prüfung (BAM) – Datenbank GEFAHRGUT',
    url: 'https://tes.bam.de/en/dangerous-goods-database',
    license: 'Datenlizenz Deutschland – Namensnennung – Version 2.0',
    licenseUrl: 'https://www.govdata.de/dl-de/by-2-0',
    edition: `ADR ${bam.edition ? '20' + bam.edition : ''}`.trim(),
    changes: 'Geändert: Auszug der für die Feuerwehr relevanten Spalten, ergänzt um die Zuordnung zur ERICard',
    retrieved: today,
  },
  items,
}) + '\n');

writeFileSync('public/data/ericards.json', JSON.stringify({
  source: {
    name: 'ERICards – Emergency Response Intervention Cards, © European Chemical Industry Council (Cefic)',
    url: 'https://ericards.net',
    terms: 'Wiedergabe ohne weitere Genehmigung erlaubt, wenn die Karten vollständig und unverändert wiedergegeben, nicht verkauft und auf Leitlinien und Haftungsausschluss verwiesen wird.',
    retrieved: today,
  },
  guidance: eric.guidance,
  disclaimer: eric.disclaimer,
  cards: eric.cards,
  overrides: eric.overrides,
  headers: eric.headers,
}) + '\n');

console.log('Fertig: public/data/gefahrgut.json, public/data/ericards.json');
