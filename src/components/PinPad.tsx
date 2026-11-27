import { Delete } from 'lucide-react';

interface Props {
  value: string;
  onChange: (pin: string) => void;
  max?: number;
  /** Wird mit "OK" ausgelöst */
  onSubmit?: () => void;
  disabled?: boolean;
}

/** Ziffernblock für die PIN-Eingabe (4–6 Stellen) */
export function PinPad({ value, onChange, max = 6, onSubmit, disabled }: Props) {
  const press = (d: string) => value.length < max && onChange(value + d);
  return (
    <>
      <div className="pin-dots" aria-label={`${value.length} Ziffern eingegeben`}>
        {Array.from({ length: Math.max(4, Math.min(max, value.length + 1)) }, (_, i) => (
          <span key={i} className={i < value.length ? 'on' : ''} />
        ))}
      </div>
      <div className="keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
          <button key={d} type="button" disabled={disabled} onClick={() => press(d)}>{d}</button>
        ))}
        <button type="button" className="action" disabled={disabled} aria-label="Löschen" onClick={() => onChange(value.slice(0, -1))}>
          <Delete size={22} />
        </button>
        <button type="button" disabled={disabled} onClick={() => press('0')}>0</button>
        <button type="button" className="action" disabled={disabled || value.length < 4} onClick={onSubmit}>OK</button>
      </div>
    </>
  );
}
