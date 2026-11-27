import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, ExternalLink, Search } from 'lucide-react';
import type { Hazmat } from '../../../shared/types';
import { getCached } from '../../lib/api';
import { useApiError } from '../../auth';
import { Sheet } from '../../components/Sheet';

const GAMS = [
  ['G', 'Gefahr erkennen'],
  ['A', 'Absperren'],
  ['M', 'Menschenrettung'],
  ['S', 'Spezialkräfte alarmieren'],
];

export function GefahrstoffPage() {
  const toError = useApiError();
  const [items, setItems] = useState<Hazmat[]>([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Hazmat | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getCached<Hazmat[]>('/hazmat').then(r => setItems(r.data)).catch(err => setError(toError(err)));
  }, [toError]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(h => h.un.includes(q) || h.name.toLowerCase().includes(q) || h.hazardNumber === q || h.hazardClass === q);
  }, [items, query]);

  return (
    <div className="stack">
      <h2 className="page-title">Gefahrstoffe</h2>

      <div className="card red">
        <div className="display" style={{ fontSize: 24, marginBottom: 8 }}>GAMS-Regel</div>
        <div className="gams">
          {GAMS.map(([l, t]) => <div key={l}><b>{l}</b><span>{t}</span></div>)}
        </div>
      </div>

      <div className="row">
        <Search size={18} className="muted" />
        <input className="input grow" type="search" placeholder="UN-Nummer, Stoffname oder Gefahrnummer …" value={query} onChange={e => setQuery(e.target.value)} />
      </div>

      {error && <div className="banner red">{error}</div>}
      <div className="list">
        {filtered.map(h => (
          <button key={h.un} className="list-item" onClick={() => setSelected(h)}>
            <span className="un-badge">UN {h.un}</span>
            <span className="grow" style={{ flex: 1, minWidth: 0 }}>
              <div className="title">{h.name}</div>
              <div className="sub">Klasse {h.hazardClass}{h.hazardNumber ? ` · Gefahrnummer ${h.hazardNumber}` : ''}</div>
            </span>
            <ChevronRight className="chev" />
          </button>
        ))}
        {!filtered.length && !error && <div className="empty">Keine Treffer</div>}
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Kurzinfos zur Orientierung. Verbindlich sind ERI-Card, Sicherheitsdatenblatt und die Einsatzleitung.
      </p>

      {selected && <HazmatSheet h={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function HazmatSheet({ h, onClose }: { h: Hazmat; onClose: () => void }) {
  const gestis = `https://gestis.dguv.de/search?q=${encodeURIComponent(h.name.split(/[/,]/)[0].trim())}`;
  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <div className="row">
          <span className="un-badge">UN {h.un}</span>
          {h.hazardNumber && <span className="badge">Gefahrnummer {h.hazardNumber}</span>}
          <span className="badge grey">Klasse {h.hazardClass}</span>
        </div>
        <h2>{h.name}</h2>
        <div className="banner red">{h.risk}</div>
        <div>
          <div className="kv"><span className="k">Erstmaßnahmen</span><span className="v">{h.firstActions}</span></div>
          <div className="kv"><span className="k">Schutzausrüstung</span><span className="v">{h.ppe}</span></div>
          <div className="kv"><span className="k">Absperrbereich</span><span className="v">{h.evacuation}</span></div>
        </div>
        <a className="btn" href={gestis} target="_blank" rel="noopener"><ExternalLink /> GESTIS-Stoffdatenbank</a>
        <button className="btn ghost" onClick={onClose}>Schließen</button>
      </div>
    </Sheet>
  );
}
