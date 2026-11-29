import { useId, type ReactNode } from 'react';

/**
 * ADR-Gefahrzettel als Raute (Inline-SVG, vereinfachte Zeichnung nach ADR 5.2.2.2.2).
 * Gezeichnet werden nur die Zettel, deren Symbol sich klein noch eindeutig darstellen lässt –
 * für alle anderen liefert die Komponente nichts (der Gefahrzettel steht weiterhin als Badge da).
 */

const RED = '#D8231B';
const GREEN = '#0A8A3A';
const BLUE = '#0B5DB5';
const YELLOW = '#FFD100';
const WHITE = '#FFFFFF';
const INK = '#111111';

const TOP = '1,50 50,1 99,50';
const BOTTOM = '1,50 50,99 99,50';

/** Flamme (Klassen 2.1, 3, 4.x, 5.2) */
const flame = (x = 29, y = 7, s = 1.75, color = INK) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"
      fill={color} stroke={color} strokeWidth={1.4} strokeLinejoin="round" />
  </g>
);

/** Flamme über einem Kreis (5.1, entzündend wirkend) */
const flameOverCircle = (
  <>
    {flame(34.4, 6.5, 1.3)}
    <circle cx={50} cy={39.5} r={6.5} fill="none" stroke={INK} strokeWidth={3.4} />
  </>
);

/** Gasflasche (2.2, nicht entzündbar, nicht giftig) */
const cylinder = (
  <>
    <rect x={43} y={18} width={14} height={29} rx={7} fill={INK} />
    <rect x={47.5} y={12} width={5} height={7} rx={1} fill={INK} />
    <rect x={44} y={10} width={12} height={3} rx={1} fill={INK} />
  </>
);

/** Totenkopf mit gekreuzten Knochen (2.3, 6.1) */
const skull = (
  <>
    <g stroke={INK} strokeWidth={3.4} strokeLinecap="round">
      <line x1={37} y1={34} x2={63} y2={45} />
      <line x1={63} y1={34} x2={37} y2={45} />
    </g>
    <g fill={INK}>
      <circle cx={36} cy={32.5} r={2.4} /><circle cx={38} cy={36} r={2.4} />
      <circle cx={64} cy={32.5} r={2.4} /><circle cx={62} cy={36} r={2.4} />
      <circle cx={36} cy={46.5} r={2.4} /><circle cx={38} cy={43} r={2.4} />
      <circle cx={64} cy={46.5} r={2.4} /><circle cx={62} cy={43} r={2.4} />
      <ellipse cx={50} cy={24} rx={9} ry={8.5} />
      <rect x={44.5} y={27} width={11} height={9} rx={2.5} />
    </g>
    <g fill={WHITE}>
      <circle cx={46.3} cy={24.5} r={2.6} />
      <circle cx={53.7} cy={24.5} r={2.6} />
      <path d="M50 28.2l-1.4 2.6h2.8z" />
    </g>
  </>
);

/** Ätzend (8): zwei Reagenzgläser tropfen auf eine Hand und ein Metallstück */
const corrosive = (
  <g fill={INK}>
    <rect x={30} y={14} width={6} height={15} rx={1.5} transform="rotate(-40 33 21.5)" />
    <rect x={64} y={14} width={6} height={15} rx={1.5} transform="rotate(40 67 21.5)" />
    <circle cx={39} cy={31} r={1.6} /><circle cx={39} cy={36} r={1.6} />
    <circle cx={61} cy={31} r={1.6} /><circle cx={61} cy={36} r={1.6} />
    <path d="M28 40h14v5h-9l-2-2-3 2z" />
    <path d="M56 45v-4.5c0-1 1-1.6 2-1.6h12c1 0 1.6 1 1 1.8l-1.2 1.6h-5l-1.5 2.7z" />
  </g>
);

/** Senkrechte Streifen in der oberen Hälfte bzw. der ganzen Raute (4.1, 9) */
const stripes = (color: string, count: number) => {
  const w = 98 / (count * 2 + 1);
  return Array.from({ length: count }, (_, i) => <rect key={i} x={1 + w * (2 * i + 1)} y={0} width={w} height={100} fill={color} />);
};

interface Spec {
  top: string;
  bottom: string;
  symbol: ReactNode;
  num: string;
  numColor?: string;
  /** Muster über die ganze Raute (4.1) bzw. nur die obere Hälfte (9) */
  pattern?: { el: ReactNode; half?: boolean };
  /** Randlinie unten (bei 8 weiß auf Schwarz) */
  lineBottom?: string;
  underline?: boolean;
}

const LABELS: Record<string, Spec> = {
  '2.1': { top: RED, bottom: RED, symbol: flame(), num: '2' },
  '2.2': { top: GREEN, bottom: GREEN, symbol: cylinder, num: '2' },
  '2.3': { top: WHITE, bottom: WHITE, symbol: skull, num: '2' },
  '3': { top: RED, bottom: RED, symbol: flame(), num: '3' },
  '4.1': { top: WHITE, bottom: WHITE, symbol: flame(), num: '4', pattern: { el: stripes(RED, 7) } },
  '4.2': { top: WHITE, bottom: RED, symbol: flame(), num: '4' },
  '4.3': { top: BLUE, bottom: BLUE, symbol: flame(), num: '4' },
  '5.1': { top: YELLOW, bottom: YELLOW, symbol: flameOverCircle, num: '5.1' },
  '5.2': { top: RED, bottom: YELLOW, symbol: flame(), num: '5.2' },
  '6.1': { top: WHITE, bottom: WHITE, symbol: skull, num: '6' },
  '8': { top: WHITE, bottom: INK, symbol: corrosive, num: '8', numColor: WHITE, lineBottom: WHITE },
  '9': { top: WHITE, bottom: WHITE, symbol: null, num: '9', pattern: { el: stripes(INK, 7), half: true }, underline: true },
};

export const hasAdrLabel = (code: string) => code in LABELS;

export function AdrLabel({ code }: { code: string }) {
  const id = useId().replace(/:/g, '');
  const s = LABELS[code];
  if (!s) return null;
  return (
    <svg className="adr-label" viewBox="0 0 100 100" role="img" aria-label={`Gefahrzettel ${code}`}>
      <defs>
        <clipPath id={`d${id}`}><polygon points="50,1 99,50 50,99 1,50" /></clipPath>
        <clipPath id={`t${id}`}><polygon points={TOP} /></clipPath>
      </defs>
      <polygon points={TOP} fill={s.top} />
      <polygon points={BOTTOM} fill={s.bottom} />
      {s.pattern && <g clipPath={`url(#${s.pattern.half ? 't' : 'd'}${id})`}>{s.pattern.el}</g>}
      <polyline points="6,50 50,6 94,50" fill="none" stroke={INK} strokeWidth={1.8} />
      <polyline points="6,50 50,94 94,50" fill="none" stroke={s.lineBottom ?? INK} strokeWidth={1.8} />
      {s.symbol}
      <text x={50} y={s.num.length > 1 ? 85 : 87} textAnchor="middle" fontFamily="Barlow, sans-serif" fontWeight={700}
        fontSize={s.num.length > 1 ? 15 : 20} fill={s.numColor ?? INK}>{s.num}</text>
      {s.underline && <line x1={44} y1={90} x2={56} y2={90} stroke={INK} strokeWidth={2} />}
      <polygon points="50,1 99,50 50,99 1,50" fill="none" stroke="rgba(0,0,0,.28)" strokeWidth={1} />
    </svg>
  );
}
