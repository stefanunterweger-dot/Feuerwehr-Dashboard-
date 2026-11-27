// Bedeutung der Gefahrnummer (obere Zahl der orangefarbenen Warntafel) nach ADR 5.3.2.3.
// Nur zur schnellen Orientierung – maßgeblich für das Vorgehen ist die ERICard.

const DIGIT: Record<string, string> = {
  '2': 'Entweichen von Gas durch Druck oder chemische Reaktion',
  '3': 'Entzündbarkeit von flüssigen Stoffen (Dämpfen) und Gasen oder selbsterhitzungsfähiger flüssiger Stoff',
  '4': 'Entzündbarkeit von festen Stoffen oder selbsterhitzungsfähiger fester Stoff',
  '5': 'Oxidierende (brandfördernde) Wirkung',
  '6': 'Giftigkeit oder Ansteckungsgefahr',
  '7': 'Radioaktivität',
  '8': 'Ätzwirkung',
  '9': 'Gefahr einer spontanen heftigen Reaktion',
};

// Kombinationen am Anfang, deren Bedeutung sich nicht aus den einzelnen Ziffern ergibt
const SPECIAL: Record<string, string> = {
  '22': 'Tiefgekühlt verflüssigtes Gas',
  '44': 'Entzündbarer fester Stoff, der sich bei erhöhter Temperatur in geschmolzenem Zustand befindet',
  '90': 'Umweltgefährdender Stoff; verschiedene gefährliche Stoffe',
  '99': 'Verschiedene gefährliche Stoffe in erwärmtem Zustand',
};

export function explainHin(hin: string): string[] {
  if (!hin) return [];
  const out: string[] = [];
  let code = hin.toUpperCase();
  if (code.startsWith('X')) {
    out.push('X – reagiert gefährlich mit Wasser: Wasser nur mit Zustimmung von Sachverständigen einsetzen');
    code = code.slice(1);
  }
  const special = Object.keys(SPECIAL).find(k => code.startsWith(k));
  if (special) {
    out.push(`${special} – ${SPECIAL[special]}`);
    code = code.slice(special.length);
  }

  // Ziffernfolgen zusammenfassen: "33" = verstärkte Gefahr der Ziffer 3
  const runs = code.match(/(\d)\1*/g) ?? [];
  const seen = new Set<string>();
  runs.forEach((run, i) => {
    const meaning = DIGIT[run[0]];
    if (!meaning || seen.has(run[0])) return; // 0 = keine Zusatzgefahr; Wiederholung (z. B. 606) nur einmal
    seen.add(run[0]);
    const main = i === 0 && !special ? ' (Hauptgefahr)' : '';
    out.push(run.length > 1 ? `${run} – verstärkt: ${meaning}${main}` : `${run} – ${meaning}${main}`);
  });
  return out;
}
