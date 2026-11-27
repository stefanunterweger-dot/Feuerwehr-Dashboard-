import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, ExternalLink, Info, Search, X } from 'lucide-react';
import { Sheet } from '../../components/Sheet';
import { COMMON_UN, ericardUrl, gestisUrl, loadGefahrgut, search, type AdrItem, type GefahrgutData } from './data';
import { explainHin } from './hin';

const GAMS = [
  ['G', 'Gefahr erkennen'],
  ['A', 'Absperren'],
  ['M', 'Menschenrettung'],
  ['S', 'Spezialkräfte alarmieren'],
];

const MAX_RESULTS = 60;

export function GefahrstoffPage() {
  const [data, setData] = useState<GefahrgutData | null>(null);
  const [error, setError] = useState('');
  const [hin, setHin] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<AdrItem | null>(null);
  const [showTerms, setShowTerms] = useState(false);

  useEffect(() => {
    loadGefahrgut().then(setData).catch(err => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const results = useMemo(() => (data ? search(data.adr.items, query, hin) : []), [data, query, hin]);
  const common = useMemo(
    () => (data ? COMMON_UN.map(un => data.adr.items.find(i => i.un === un)).filter((i): i is AdrItem => !!i) : []),
    [data],
  );
  const searching = !!(query.trim() || hin.trim());
  const list = searching ? results : common;

  return (
    <div className="stack">
      <h2 className="page-title">Gefahrgut</h2>

      <div className="card red">
        <div className="display" style={{ fontSize: 24, marginBottom: 8 }}>GAMS-Regel</div>
        <div className="gams">
          {GAMS.map(([l, t]) => <div key={l}><b>{l}</b><span>{t}</span></div>)}
        </div>
      </div>

      <div className="card stack">
        <div className="small muted" style={{ fontWeight: 600 }}>Warntafel eingeben – oder Stoffname suchen</div>
        <div className="row" style={{ alignItems: 'stretch', gap: 12 }}>
          <div className="plate" aria-label="Warntafel">
            <input aria-label="Gefahrnummer (oben)" placeholder="33" inputMode="text" maxLength={4}
              value={hin} onChange={e => setHin(e.target.value.toUpperCase().replace(/[^0-9X]/g, ''))} />
            <input aria-label="UN-Nummer (unten)" placeholder="1203" inputMode="numeric" maxLength={4}
              value={/^\d*$/.test(query) ? query : ''} onChange={e => setQuery(e.target.value.replace(/\D/g, ''))} />
          </div>
          <div className="stack grow" style={{ gap: 8, justifyContent: 'center' }}>
            <div className="row">
              <Search size={18} className="muted" />
              <input className="input grow" type="search" placeholder="Name, z. B. Chlor" value={/^\d*$/.test(query) ? '' : query}
                onChange={e => setQuery(e.target.value)} />
            </div>
            {searching && (
              <button className="btn ghost small" onClick={() => { setQuery(''); setHin(''); }}><X /> Eingabe löschen</button>
            )}
          </div>
        </div>
      </div>

      {error && <div className="banner red">{error}</div>}
      {!data && !error && <div className="empty">Lade Gefahrgut-Daten …</div>}

      {data && (
        <>
          <h3 className="small muted" style={{ margin: 0 }}>
            {searching
              ? `${results.length} Treffer${results.length > MAX_RESULTS ? ` – die ersten ${MAX_RESULTS} werden angezeigt` : ''}`
              : 'Häufige Stoffe'}
          </h3>
          <div className="list">
            {list.slice(0, MAX_RESULTS).map((h, i) => (
              <button key={`${h.un}-${i}`} className="list-item" onClick={() => setSelected(h)}>
                <MiniPlate hin={h.hin} un={h.un} />
                <span className="grow" style={{ flex: 1, minWidth: 0 }}>
                  <div className="title">{h.name}</div>
                  <div className="sub">
                    {h.spec && `${h.spec} · `}Klasse {h.hazardClass}{h.eric ? ` · ERICard ${h.eric}` : ''}
                  </div>
                </span>
                <ChevronRight className="chev" />
              </button>
            ))}
            {searching && !results.length && <div className="empty">Keine Treffer – UN-Nummer und Gefahrnummer prüfen.</div>}
          </div>

          <SourceNote data={data} onTerms={() => setShowTerms(true)} />
        </>
      )}

      {selected && data && (
        <DetailSheet item={selected} data={data} onClose={() => setSelected(null)} onTerms={() => setShowTerms(true)} />
      )}
      {showTerms && data && <TermsSheet data={data} onClose={() => setShowTerms(false)} />}
    </div>
  );
}

function MiniPlate({ hin, un }: { hin: string; un: string }) {
  return (
    <span className="plate mini" aria-label={`Gefahrnummer ${hin || 'keine'}, UN ${un}`}>
      <span>{hin || '–'}</span>
      <span>{un}</span>
    </span>
  );
}

function DetailSheet({ item, data, onClose, onTerms }: { item: AdrItem; data: GefahrgutData; onClose: () => void; onTerms: () => void }) {
  const card = item.eric ? data.eric.cards[item.eric] : undefined;
  const hinInfo = explainHin(item.hin);
  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
          <MiniPlate hin={item.hin} un={item.un} />
          <div className="grow" style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ fontSize: 19 }}>{item.name}</h2>
            {item.spec && <div className="small muted">{item.spec}</div>}
          </div>
        </div>

        <div className="chips">
          <span className="badge grey">Klasse {item.hazardClass}</span>
          {item.labels.map(l => <span key={l} className="badge">Gefahrzettel {l}</span>)}
          {item.packingGroup && <span className="badge grey">Verpackungsgruppe {item.packingGroup}</span>}
        </div>

        {hinInfo.length > 0 && (
          <div className="explain">
            <b>Gefahrnummer {item.hin}</b>
            <ul className="tight">{hinInfo.map(t => <li key={t}>{t}</li>)}</ul>
          </div>
        )}

        {card ? (
          <div className="ericard">
            <div className="ericard-head">
              <span className="display">ERICard {item.eric}</span>
              <span>Unfall-Hilfeleistung</span>
            </div>
            <div className="ericard-title">{card.subtitle}</div>
            {card.sections.map((s, i) => (
              <section key={i} className={/^4[ .]|^4\.\d/.test(s.heading) ? 'action' : ''}>
                <h4>{s.heading}</h4>
                {s.items.length > 0 && <ul>{s.items.map((t, j) => <li key={j}>{t}</li>)}</ul>}
              </section>
            ))}
            <div className="small muted">
              ERICard {item.eric} © European Chemical Industry Council (Cefic) – vollständig und unverändert wiedergegeben.{' '}
              <button className="link" onClick={onTerms}>Leitlinien und Haftungsausschluss</button>
            </div>
          </div>
        ) : (
          <div className="banner orange">
            Für diesen Eintrag gibt es keine ERICard. Vorgehen nach GAMS, Fachberater bzw. Schadstoffzug anfordern.
          </div>
        )}

        <div className="btn-row">
          <a className="btn secondary" href={ericardUrl(item)} target="_blank" rel="noopener"><ExternalLink /> ERICards online</a>
          <a className="btn secondary" href={gestisUrl(item)} target="_blank" rel="noopener"><ExternalLink /> GESTIS</a>
        </div>
        <div className="small muted">
          Stoffdaten: {data.adr.source.name}, {data.adr.source.edition} ({data.adr.source.license}).
        </div>
        <button className="btn ghost" onClick={onClose}>Schließen</button>
      </div>
    </Sheet>
  );
}

function SourceNote({ data, onTerms }: { data: GefahrgutData; onTerms: () => void }) {
  const s = data.adr.source;
  return (
    <div className="small muted" style={{ lineHeight: 1.5 }}>
      <Info size={14} style={{ verticalAlign: '-2px' }} /> Stoffdaten: Quelle{' '}
      <a href={s.url} target="_blank" rel="noopener">{s.name}</a>, {s.edition}, Lizenz{' '}
      <a href={s.licenseUrl} target="_blank" rel="noopener">{s.license}</a>. {s.changes}. Stand {s.retrieved}.
      <br />
      Einsatzhinweise: ERICards, © Cefic (<a href={data.eric.source.url} target="_blank" rel="noopener">ericards.net</a>).{' '}
      <button className="link" onClick={onTerms}>Leitlinien und Haftungsausschluss</button>
    </div>
  );
}

function TermsSheet({ data, onClose }: { data: GefahrgutData; onClose: () => void }) {
  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <h2>ERICards – Leitlinien</h2>
        <div className="prose">{data.eric.guidance}</div>
        <h2>Haftungsausschluss</h2>
        <div className="prose">{data.eric.disclaimer}</div>
        <div className="small muted">{data.eric.source.terms}</div>
        <button className="btn ghost" onClick={onClose}>Schließen</button>
      </div>
    </Sheet>
  );
}
