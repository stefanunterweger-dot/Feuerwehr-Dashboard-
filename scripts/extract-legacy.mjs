// Einmalige Übernahme der Daten aus der alten App (legacy/) nach data/*.json.
// Parst die JS-Objektliterale, ohne den alten Code auszuführen.
import { readFileSync, writeFileSync } from 'node:fs';

function parseLiteral(src) {
  let i = 0;
  const skip = () => { while (i < src.length && /\s/.test(src[i])) i++; };
  const str = () => {
    const q = src[i++]; let out = '';
    while (src[i] !== q) {
      if (src[i] === '\\') { const n = src[i + 1]; out += n === 'n' ? '\n' : n === 't' ? '\t' : n; i += 2; }
      else out += src[i++];
    }
    i++; return out;
  };
  const ident = () => { const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i)); i += m[0].length; return m[0]; };
  const value = () => {
    skip();
    const ch = src[i];
    if (ch === '{') {
      i++; const obj = {};
      for (;;) {
        skip(); if (src[i] === ',') { i++; continue; }
        if (src[i] === '}') { i++; return obj; }
        const key = (src[i] === '"' || src[i] === "'") ? str() : ident();
        skip(); if (src[i++] !== ':') throw new Error('":" erwartet bei ' + i);
        obj[key] = value();
      }
    }
    if (ch === '[') {
      i++; const arr = [];
      for (;;) {
        skip(); if (src[i] === ',') { i++; continue; }
        if (src[i] === ']') { i++; return arr; }
        arr.push(value());
      }
    }
    if (ch === '"' || ch === "'") return str();
    const m = /^-?\d+(\.\d+)?/.exec(src.slice(i));
    if (m) { i += m[0].length; return Number(m[0]); }
    const id = ident();
    if (id === 'true') return true; if (id === 'false') return false; if (id === 'null') return null;
    throw new Error('Unerwartet: ' + id);
  };
  return value();
}

function extract(file, marker) {
  const src = readFileSync(file, 'utf8');
  const start = src.indexOf(marker);
  if (start < 0) throw new Error(marker + ' nicht gefunden');
  return parseLiteral(src.slice(start + marker.length));
}

const CATEGORY_NAMES = { ErsteHilfe: 'Erste Hilfe', VorbBrandschutz: 'Vorbeugender Brandschutz' };

const quizRaw = extract('legacy/quiz_data.js', 'const QUIZ_DATA =');
const quiz = Object.entries(quizRaw).map(([cat, qs]) => ({
  category: CATEGORY_NAMES[cat] ?? cat,
  questions: qs.map(q => ({ question: q.q, answers: q.a, correct: q.c, explanation: q.e ?? '' })),
}));

const hazRaw = extract('legacy/index.html', 'const HAZMAT =');
const hazmat = hazRaw.map(h => ({
  un: h.un, name: h.name, hazardClass: h.cls, hazardNumber: h.code ?? '',
  risk: h.risk, firstActions: h.first, ppe: h.ppe, evacuation: h.evac,
}));

writeFileSync('data/quiz.json', JSON.stringify(quiz, null, 2) + '\n');
writeFileSync('data/gefahrstoffe.json', JSON.stringify(hazmat, null, 2) + '\n');
console.log(`Quiz: ${quiz.length} Kategorien, ${quiz.reduce((n, c) => n + c.questions.length, 0)} Fragen`);
console.log(`Gefahrstoffe: ${hazmat.length}`);
