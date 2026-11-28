// Bedeutung der Gefahrnummer (obere Zahl der orangefarbenen Warntafel) nach ADR 5.3.2.3.
// Wortlaut der Liste nach ADR 5.3.2.3.2 (Stand ADR 2025). Maßgeblich für das Vorgehen ist die ERICard.

const MEANINGS: Record<string, string> = {
  '20': 'erstickendes Gas oder Gas, das keine Nebengefahr aufweist',
  '22': 'tiefgekühlt verflüssigtes Gas, erstickend',
  '223': 'tiefgekühlt verflüssigtes Gas, entzündbar',
  '225': 'tiefgekühlt verflüssigtes Gas, oxidierend (brandfördernd)',
  '23': 'entzündbares Gas',
  '238': 'entzündbares Gas, ätzend',
  '239': 'entzündbares Gas, das spontan zu einer heftigen Reaktion führen kann',
  '25': 'oxidierendes (brandförderndes) Gas',
  '26': 'giftiges Gas',
  '263': 'giftiges Gas, entzündbar',
  '265': 'giftiges Gas, oxidierend (brandfördernd)',
  '268': 'giftiges Gas, ätzend',
  '28': 'ätzendes Gas',
  '30': 'entzündbarer flüssiger Stoff (Flammpunkt von 23 °C bis einschließlich 60 °C) oder entzündbarer flüssiger Stoff oder fester Stoff in geschmolzenem Zustand mit einem Flammpunkt über 60 °C, auf oder über seinen Flammpunkt erwärmt, oder selbsterhitzungsfähiger flüssiger Stoff',
  '323': 'entzündbarer flüssiger Stoff, der mit Wasser reagiert und entzündbare Gase bildet',
  'X323': 'entzündbarer flüssiger Stoff, der mit Wasser gefährlich reagiert und entzündbare Gase bildet',
  '33': 'leicht entzündbarer flüssiger Stoff (Flammpunkt unter 23 °C)',
  '333': 'pyrophorer (selbstentzündlicher) flüssiger Stoff',
  'X333': 'pyrophorer (selbstentzündlicher) flüssiger Stoff, der mit Wasser gefährlich reagiert',
  '336': 'leicht entzündbarer flüssiger Stoff, giftig',
  '338': 'leicht entzündbarer flüssiger Stoff, ätzend',
  'X338': 'leicht entzündbarer flüssiger Stoff, ätzend, der mit Wasser gefährlich reagiert',
  '339': 'leicht entzündbarer flüssiger Stoff, der spontan zu einer heftigen Reaktion führen kann',
  '36': 'entzündbarer flüssiger Stoff (Flammpunkt von 23 °C bis einschließlich 60 °C), schwach giftig, oder selbsterhitzungsfähiger flüssiger Stoff, giftig',
  '362': 'entzündbarer flüssiger Stoff, giftig, der mit Wasser reagiert und entzündbare Gase bildet',
  'X362': 'entzündbarer flüssiger Stoff, giftig, der mit Wasser gefährlich reagiert und entzündbare Gase bildet',
  '368': 'entzündbarer flüssiger Stoff, giftig, ätzend',
  '38': 'entzündbarer flüssiger Stoff (Flammpunkt von 23 °C bis einschließlich 60 °C), schwach ätzend, oder selbsterhitzungsfähiger flüssiger Stoff, ätzend',
  '382': 'entzündbarer flüssiger Stoff, ätzend, der mit Wasser reagiert und entzündbare Gase bildet',
  'X382': 'entzündbarer flüssiger Stoff, ätzend, der mit Wasser gefährlich reagiert und entzündbare Gase bildet',
  '39': 'entzündbarer flüssiger Stoff, der spontan zu einer heftigen Reaktion führen kann',
  '40': 'entzündbarer fester Stoff oder selbsterhitzungsfähiger Stoff oder selbstzersetzlicher Stoff oder polymerisierender Stoff',
  '423': 'fester Stoff, der mit Wasser reagiert und entzündbare Gase bildet, oder entzündbarer fester Stoff, der mit Wasser reagiert und entzündbare Gase bildet, oder selbsterhitzungsfähiger fester Stoff, der mit Wasser reagiert und entzündbare Gase bildet',
  'X423': 'fester Stoff, der mit Wasser gefährlich reagiert und entzündbare Gase bildet, oder entzündbarer fester Stoff, der mit Wasser gefährlich reagiert und entzündbare Gase bildet, oder selbsterhitzungsfähiger fester Stoff, der mit Wasser gefährlich reagiert und entzündbare Gase bildet',
  '43': 'selbstentzündlicher (pyrophorer) fester Stoff',
  'X432': 'selbstentzündlicher (pyrophorer) fester Stoff, der mit Wasser gefährlich reagiert und entzündbare Gase bildet',
  '44': 'entzündbarer fester Stoff, der sich bei erhöhter Temperatur in geschmolzenem Zustand befindet',
  '446': 'entzündbarer fester Stoff, giftig, der sich bei erhöhter Temperatur in geschmolzenem Zustand befindet',
  '46': 'entzündbarer oder selbsterhitzungsfähiger fester Stoff, giftig',
  '462': 'fester Stoff, giftig, der mit Wasser reagiert und entzündbare Gase bildet',
  '48': 'entzündbarer oder selbsterhitzungsfähiger fester Stoff, ätzend',
  '482': 'fester Stoff, ätzend, der mit Wasser reagiert und entzündbare Gase bildet',
  'X482': 'fester Stoff, der mit Wasser gefährlich reagiert und ätzende Gase bildet',
  '50': 'oxidierender (brandfördernder) Stoff',
  '539': 'entzündbares organisches Peroxid',
  '558': 'stark oxidierender (brandfördernder) Stoff, ätzend',
  '559': 'stark oxidierender (brandfördernder) Stoff, der spontan zu einer heftigen Reaktion führen kann',
  '56': 'oxidierender (brandfördernder) Stoff, giftig',
  '568': 'oxidierender (brandfördernder) Stoff, giftig, ätzend',
  '58': 'oxidierender (brandfördernder) Stoff, ätzend',
  '59': 'oxidierender (brandfördernder) Stoff, der spontan zu einer heftigen Reaktion führen kann',
  '60': 'giftiger oder schwach giftiger Stoff',
  '606': 'ansteckungsgefährlicher Stoff',
  '623': 'giftiger flüssiger Stoff, der mit Wasser reagiert und entzündbare Gase bildet',
  '63': 'giftiger Stoff, entzündbar (Flammpunkt von 23 °C bis einschließlich 60 °C)',
  '638': 'giftiger Stoff, entzündbar (Flammpunkt von 23 °C bis einschließlich 60 °C), ätzend',
  '639': 'giftiger Stoff, entzündbar (Flammpunkt nicht über 60 °C), der spontan zu einer heftigen Reaktion führen kann',
  '64': 'giftiger fester Stoff, entzündbar oder selbsterhitzungsfähig',
  '642': 'giftiger fester Stoff, der mit Wasser reagiert und entzündbare Gase bildet',
  '65': 'giftiger Stoff, oxidierend (brandfördernd)',
  '66': 'sehr giftiger Stoff',
  '663': 'sehr giftiger Stoff, entzündbar (Flammpunkt nicht über 60 °C)',
  '664': 'sehr giftiger fester Stoff, entzündbar oder selbsterhitzungsfähig',
  '665': 'sehr giftiger Stoff, oxidierend (brandfördernd)',
  '668': 'sehr giftiger Stoff, ätzend',
  'X668': 'sehr giftiger Stoff, ätzend, der mit Wasser gefährlich reagiert',
  '669': 'sehr giftiger Stoff, der spontan zu einer heftigen Reaktion führen kann',
  '68': 'giftiger Stoff, ätzend',
  '69': 'giftiger oder schwach giftiger Stoff, der spontan zu einer heftigen Reaktion führen kann',
  '70': 'radioaktiver Stoff',
  '768': 'radioaktiver Stoff, giftig, ätzend',
  '80': 'ätzender oder schwach ätzender Stoff',
  'X80': 'ätzender oder schwach ätzender Stoff, der mit Wasser gefährlich reagiert',
  '823': 'ätzender flüssiger Stoff, der mit Wasser reagiert und entzündbare Gase bildet',
  '83': 'ätzender oder schwach ätzender Stoff, entzündbar (Flammpunkt von 23 °C bis einschließlich 60 °C)',
  'X83': 'ätzender oder schwach ätzender Stoff, entzündbar (Flammpunkt von 23 °C bis einschließlich 60 °C), der mit Wasser gefährlich reagiert',
  '836': 'ätzender oder schwach ätzender Stoff, entzündbar (Flammpunkt von 23 °C bis einschließlich 60 °C) und giftig',
  '839': 'ätzender oder schwach ätzender Stoff, entzündbar (Flammpunkt von 23 °C bis einschließlich 60 °C), der spontan zu einer heftigen Reaktion führen kann',
  'X839': 'ätzender oder schwach ätzender Stoff, entzündbar (Flammpunkt von 23 °C bis einschließlich 60 °C), der spontan zu einer heftigen Reaktion führen kann und der mit Wasser gefährlich reagiert',
  '84': 'ätzender fester Stoff, entzündbar oder selbsterhitzungsfähig',
  '842': 'ätzender fester Stoff, der mit Wasser reagiert und entzündbare Gase bildet',
  '85': 'ätzender oder schwach ätzender Stoff, oxidierend (brandfördernd)',
  '856': 'ätzender oder schwach ätzender Stoff, oxidierend (brandfördernd) und giftig',
  '86': 'ätzender oder schwach ätzender Stoff, giftig',
  '88': 'stark ätzender Stoff',
  'X88': 'stark ätzender Stoff, der mit Wasser gefährlich reagiert',
  '883': 'stark ätzender Stoff, entzündbar (Flammpunkt von 23 °C bis einschließlich 60 °C)',
  '884': 'stark ätzender fester Stoff, entzündbar oder selbsterhitzungsfähig',
  '885': 'stark ätzender Stoff, oxidierend (brandfördernd)',
  '886': 'stark ätzender Stoff, giftig',
  'X886': 'stark ätzender Stoff, giftig, der mit Wasser gefährlich reagiert',
  '89': 'ätzender oder schwach ätzender Stoff, der spontan zu einer heftigen Reaktion führen kann',
  '90': 'umweltgefährdender Stoff; verschiedene gefährliche Stoffe',
  '99': 'verschiedene gefährliche Stoffe in erwärmtem Zustand',
};

const DIGIT: Record<string, string> = {
  '2': 'Entweichen von Gas durch Druck oder durch chemische Reaktion',
  '3': 'Entzündbarkeit von flüssigen Stoffen (Dämpfen) und Gasen oder selbsterhitzungsfähiger flüssiger Stoff',
  '4': 'Entzündbarkeit von festen Stoffen oder selbsterhitzungsfähiger fester Stoff',
  '5': 'oxidierende (brandfördernde) Wirkung',
  '6': 'Giftigkeit oder Ansteckungsgefahr',
  '7': 'Radioaktivität',
  '8': 'Ätzwirkung',
  '9': 'Gefahr einer spontanen heftigen Reaktion',
};

export interface HinExplanation {
  /** Amtliche Bedeutung laut ADR-Liste (oder aus den Ziffern zusammengesetzt) */
  meaning: string;
  /** true = aus Einzelziffern abgeleitet, weil die Nummer nicht in der Liste steht */
  derived: boolean;
  /** Reagiert gefährlich mit Wasser (X) bzw. bildet mit Wasser entzündbare Gase */
  waterWarning: string | null;
}

export function explainHin(hin: string): HinExplanation | null {
  const code = hin.trim().toUpperCase().replace(/\s+/g, '');
  if (!code) return null;

  // Klasse 1 (explosive Stoffe): Unterklasse + Verträglichkeitsgruppe, z. B. 1.5D
  const explosive = code.match(/^1\.(\d)([A-Z])$/);
  if (explosive) {
    return { meaning: `explosiver Stoff/Gegenstand der Unterklasse 1.${explosive[1]}, Verträglichkeitsgruppe ${explosive[2]}`, derived: false, waterWarning: null };
  }

  const official = MEANINGS[code];
  let waterWarning: string | null = null;
  if (code.startsWith('X')) waterWarning = 'X = reagiert gefährlich mit Wasser: Wasser nur mit Zustimmung von Sachverständigen einsetzen.';
  else if (official?.includes('mit Wasser reagiert')) waterWarning = 'Reagiert mit Wasser und bildet dabei entzündbare Gase.';

  if (official) return { meaning: official, derived: false, waterWarning };

  // Unbekannte Kombination: aus den Ziffern ableiten (erste Ziffer = Hauptgefahr, Verdopplung = Verstärkung)
  const digits = code.replace(/^X/, '');
  const parts: string[] = [];
  (digits.match(/(\d)\1*/g) ?? []).forEach((run, i) => {
    const m = DIGIT[run[0]];
    if (m) parts.push(`${run.length > 1 ? 'verstärkt: ' : ''}${m}${i === 0 ? ' (Hauptgefahr)' : ''}`);
  });
  return parts.length ? { meaning: parts.join('; '), derived: true, waterWarning } : null;
}
