// Baut die Rettungskarten-Liste der App aus den Herstellerdateien in data/rettungskarten/*.json:
//   → public/data/rettungskarten.json (kompakt, wird von der App geladen und offline gespeichert)
//   → server/rk-hosts.ts (freigegebene Quellen für den Server-Abruf)
// Aufruf: npm run data:rettungskarten
//
// Jede Herstellerdatei: { make: { id, name, portal, aliases, coverage, notes, group? ('nfz' = Lkw und Busse) }, sheets: [{ model, variant, from, to, drives, url, lang, verified }] }
// Gespeichert werden nur Links auf die offiziellen Rettungskarten der Hersteller – keine Kopien der PDFs.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = 'data/rettungskarten';
const DRIVES = new Set(['V', 'H', 'P', 'E', 'G', 'W']);

const year = v => (Number.isInteger(v) && v >= 1950 && v <= 2100 ? v : null);
const text = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
function url(v) {
  try {
    const u = new URL(String(v).trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

const makes = [];
const sheets = [];
const seen = new Set();
const hosts = new Set();
const report = [];

for (const file of readdirSync(SRC).filter(f => f.endsWith('.json')).sort()) {
  const raw = JSON.parse(readFileSync(join(SRC, file), 'utf8'));
  const m = raw.make ?? {};
  const id = text(m.id, 30).toLowerCase();
  if (!/^[a-z0-9-]+$/.test(id) || !text(m.name, 60)) {
    console.warn(`übersprungen (Hersteller unvollständig): ${file}`);
    continue;
  }
  if (makes.some(x => x.id === id)) {
    console.warn(`übersprungen (Hersteller doppelt): ${file}`);
    continue;
  }
  const make = { id, name: text(m.name, 60) };
  const portal = url(m.portal);
  if (portal) make.portal = portal;
  const aliases = (Array.isArray(m.aliases) ? m.aliases : []).map(a => text(a, 40)).filter(Boolean);
  if (aliases.length) make.aliases = aliases;
  if (text(m.coverage, 400)) make.coverage = text(m.coverage, 400);
  if (m.group === 'nfz') make.group = 'nfz';
  makes.push(make);

  let count = 0;
  let skipped = 0;
  for (const s of Array.isArray(raw.sheets) ? raw.sheets : []) {
    const u = url(s.url);
    const model = text(s.model, 80);
    if (!u || !model || s.verified === false || seen.has(u)) {
      skipped++;
      continue;
    }
    seen.add(u);
    hosts.add(new URL(u).hostname.toLowerCase());
    const drives = [...new Set(String(s.drives ?? '').toUpperCase().split(''))].filter(d => DRIVES.has(d)).join('') || 'V';
    sheets.push([id, model, text(s.variant, 80), year(s.from), year(s.to), drives, u]);
    count++;
  }
  report.push(`${make.name.padEnd(22)} ${String(count).padStart(5)} Karten${skipped ? ` (${skipped} übersprungen)` : ''}`);
}

makes.sort((a, b) => a.name.localeCompare(b.name, 'de'));
const version = new Date().toISOString().slice(0, 10);
writeFileSync('public/data/rettungskarten.json', JSON.stringify({ version, makes, sheets }));
writeFileSync('server/rk-hosts.ts',
  '// Freigegebene Quellen für Rettungskarten (offizielle Hersteller-Seiten).\n'
  + '// Wird von scripts/build-rettungskarten.mjs aus data/rettungskarten/ erzeugt – nicht von Hand ändern.\n'
  + `export const RK_HOSTS: string[] = ${JSON.stringify([...hosts].sort(), null, 2)};\n`);

console.log(report.join('\n'));
console.log(`\n${makes.length} Hersteller, ${sheets.length} Rettungskarten, ${hosts.size} Quellen → public/data/rettungskarten.json`);
