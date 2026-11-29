import { ArrowDown, ArrowUp } from 'lucide-react';
import type { TabId } from '../../shared/types';
import { BAR_SLOTS, TAB_META } from '../lib/tabs';

/**
 * Reihenfolge der Bereiche mit ↑/↓ ändern. Die ersten vier (sichtbaren) stehen in der Leiste unten,
 * der Rest unter „Mehr“. hidden: Bereiche, die hier nicht angezeigt werden (z. B. keine Berechtigung).
 */
export function TabOrderEditor({ value, onChange, hidden = [] }: { value: TabId[]; onChange: (v: TabId[]) => void; hidden?: TabId[] }) {
  const shown = value.filter(id => !hidden.includes(id));
  const move = (id: TabId, dir: -1 | 1) => {
    const i = shown.indexOf(id);
    const other = shown[i + dir];
    if (!other) return;
    const next = [...value];
    const a = next.indexOf(id);
    const b = next.indexOf(other);
    [next[a], next[b]] = [next[b], next[a]];
    onChange(next);
  };
  return (
    <div className="tab-order" role="list">
      {shown.map((id, i) => {
        const t = TAB_META[id];
        return (
          <div key={id} role="listitem">
            {i === BAR_SLOTS && <div className="tab-order-sep">ab hier unter „Mehr“</div>}
            <div className={`tab-order-item${i < BAR_SLOTS ? ' bar' : ''}`}>
              <t.icon size={20} />
              <span className="grow">{t.label}</span>
              <button type="button" className="icon-btn" aria-label={`${t.label} nach oben`} disabled={i === 0} onClick={() => move(id, -1)}><ArrowUp size={18} /></button>
              <button type="button" className="icon-btn" aria-label={`${t.label} nach unten`} disabled={i === shown.length - 1} onClick={() => move(id, 1)}><ArrowDown size={18} /></button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
