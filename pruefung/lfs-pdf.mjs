// LFS-Programm ohne App auslesen – zum Prüfen, wenn ein neues Jahres-PDF anders aussieht:
//   node pruefung/lfs-pdf.mjs <Lehrveranstaltungsprogramm.pdf> [<Voraussetzungen.pdf>]
// Gibt Jahr, Lehrgänge und alle Termine so aus, wie sie die App beim Hochladen erkennt (gleicher Code: src/modules/lehrgaenge/lfsParse.ts).
import { readFileSync } from 'node:fs';

const [progFile, reqFile] = process.argv.slice(2);
if (!progFile) {
  console.error('Aufruf: node pruefung/lfs-pdf.mjs <Programm.pdf> [<Voraussetzungen.pdf>]');
  process.exit(1);
}
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const { fixLig, rectsFromOps, parseRequirements, parseProgram, detectYear } = await import('../src/modules/lehrgaenge/lfsParse.ts');

async function read(file, withRects) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useWasm: false, enableXfa: false }).promise;
  const text = [];
  const rects = [];
  for (let p = 1; p <= Math.min(doc.numPages, 20); p++) {
    const page = await doc.getPage(p);
    const h = page.getViewport({ scale: 1 }).height;
    for (const it of (await page.getTextContent()).items) {
      if (!('str' in it) || !it.str.trim()) continue;
      const [a, b, , d, e, f] = it.transform;
      text.push({ str: fixLig(it.str), x: e, y: h - f, w: it.width, size: Math.hypot(a, b) || Math.abs(d), rot: Math.abs(b) > 0.01, font: it.fontName, page: p });
    }
    if (withRects) rectsFromOps(await page.getOperatorList(), pdfjs.OPS, h, p, rects);
  }
  return { text, rects };
}

const program = await read(progFile, true);
const courses = reqFile ? parseRequirements((await read(reqFile, false)).text) : [];
const year = detectYear(program.text) ?? new Date().getFullYear() + 1;
const dates = parseProgram(program, year, courses);
console.log(`Jahr ${year}: ${dates.length} Termine, ${courses.length} Lehrgänge mit Voraussetzungen\n`);
for (const c of courses) console.log(`[${c.category}] ${c.name} (${c.duration || '–'})`);
console.log('');
for (const d of dates) console.log(`${d.start} – ${d.end}  ${d.title}${d.course ? '' : '   (nicht in den Voraussetzungen)'}`);
