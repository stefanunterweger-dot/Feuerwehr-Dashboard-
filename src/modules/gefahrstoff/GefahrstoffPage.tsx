import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Droplets, ExternalLink, Info, Search, TriangleAlert, X } from 'lucide-react';
import { Sheet } from '../../components/Sheet';
import { AdrLabel, hasAdrLabel } from './AdrLabel';
import { cardFor, COMMON_UN, ericardUrl, GESTIS_URL, loadGefahrgut, search, type AdrItem, type GefahrgutData } from './data';
import { explainHin } from './hin';

// \u00AD = weiches Trennzeichen: bricht in den schmalen Kacheln sauber um
const GAMS = [
  ['G', 'Gefahr erkennen'],
  ['A', 'Absperren'],
  ['M', 'Menschen\u00ADrettung'],
  ['S', 'Spezial\u00ADkräfte alarmieren'],
];

function Gams() {
  return (
    <div className="gams">
      {GAMS.map(([l, t]) => <div key={l}><b>{l}</b><span>{t}</span></div>)}
    </div>
  );
}

const MAX_RESULTS = 60;

export function GefahrstoffPage() {
  const [data, setData] = useState<GefahrgutData | null>(null);
  const [error, setError] = useState('');
  const [hin, setHin] = useState(() => hashParam('hin').toUpperCase().replace(/[^0-9X]/g, '').slice(0, 4));
  // Direktaufruf mit Warntafel, z. B. aus dem Alarmtext: #gefahrstoff?un=1203&hin=33
  const [un, setUn] = useState(() => hashParam('un').replace(/\D/g, '').slice(0, 4));
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<AdrItem | null>(null);
  const [showTerms, setShowTerms] = useState(false);

  useEffect(() => {
    loadGefahrgut().then(setData).catch(err => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const results = useMemo(() => (data ? search(data.adr.items, { un, hin, name }) : []), [data, un, hin, name]);
  const common = useMemo(
    () => (data ? COMMON_UN.map(n => data.adr.items.find(i => i.un === n)).filter((i): i is AdrItem => !!i) : []),
    [data],
  );
  const searching = !!(un.trim() || hin.trim() || name.trim());
  const list = searching ? results : common;

  const gamsCard = (
    <div className="card red gams-card">
      <h3>GAMS-Regel <span className="aside">Erstmaßnahmen</span></h3>
      <Gams />
    </div>
  );

  return (
    <div className="stack">
      <h2 className="page-title">Gefahrgut</h2>

      <div className="card stack gg-search">
        <h3><TriangleAlert /> Warntafel oder Stoffname</h3>
        <div className="gg-plate-row">
          <div className="plate" aria-label="Warntafel">
            <input aria-label="Gefahrnummer (oben)" placeholder="33" inputMode="text" maxLength={4} autoCapitalize="characters"
              value={hin} onChange={e => setHin(e.target.value.toUpperCase().replace(/[^0-9X]/g, ''))} />
            <input aria-label="UN-Nummer (unten)" placeholder="1203" inputMode="numeric" maxLength={4}
              value={un} onChange={e => setUn(e.target.value.replace(/\D/g, ''))} />
          </div>
          <div className="gg-plate-help" aria-hidden="true">
            <div><b>Gefahrnummer</b><span>obere Zahl</span></div>
            <div><b>UN-Nummer</b><span>untere Zahl</span></div>
          </div>
        </div>
        <div className="search">
          <Search aria-hidden="true" />
          <input className="input" type="search" placeholder="Stoffname, z. B. Chlor" value={name}
            onChange={e => setName(e.target.value)} aria-label="Stoffname" enterKeyHint="search" />
        </div>
        {searching && (
          <button className="btn ghost small gg-clear" onClick={() => { setUn(''); setHin(''); setName(''); }}><X /> Eingabe löschen</button>
        )}
      </div>

      {!searching && gamsCard}

      {error && <div className="banner red">{error} – bitte einmal mit Internet öffnen, danach geht es auch offline.</div>}
      {!data && !error && <div className="empty">Lade Gefahrgut-Daten …</div>}

      {data && (
        <>
          <h3 className="section-head">
            {searching ? 'Treffer' : 'Häufige Stoffe'}
            {searching && (
              <span className="count">
                {results.length > MAX_RESULTS ? `die ersten ${MAX_RESULTS} von ${results.length}` : results.length}
              </span>
            )}
          </h3>
          <div className="list">
            {list.slice(0, MAX_RESULTS).map((h, i) => (
              <button key={`${h.un}-${i}`} className="list-item" onClick={() => setSelected(h)}>
                <MiniPlate hin={h.hin} un={h.un} />
                <span className="grow" style={{ flex: 1, minWidth: 0 }}>
                  <div className="title">{h.name}</div>
                  <div className="sub">
                    {h.spec && `${h.spec} · `}Klasse&nbsp;{h.hazardClass}{h.eric ? ` · ERICard\u00a0${h.eric}` : ''}
                    {h.eric && h.ericExact === false ? ' ⚠' : ''}
                  </div>
                </span>
                <ChevronRight className="chev" />
              </button>
            ))}
            {searching && !results.length && <div className="empty">Keine Treffer – UN-Nummer und Gefahrnummer prüfen.</div>}
          </div>
        </>
      )}

      {searching && gamsCard}
      {data && <SourceNote data={data} onTerms={() => setShowTerms(true)} />}

      {selected && data && (
        <DetailSheet item={selected} data={data} onClose={() => setSelected(null)} onTerms={() => setShowTerms(true)} />
      )}
      {showTerms && data && <TermsSheet data={data} onClose={() => setShowTerms(false)} />}
    </div>
  );
}

const hashParam = (key: string) => new URLSearchParams(location.hash.split('?')[1] ?? '').get(key) ?? '';

function MiniPlate({ hin, un }: { hin: string; un: string }) {
  return (
    <span className="plate mini" aria-label={`Gefahrnummer ${hin || 'keine'}, UN ${un}`}>
      <span>{hin || '–'}</span>
      <span>{un}</span>
    </span>
  );
}

function DetailSheet({ item, data, onClose, onTerms }: { item: AdrItem; data: GefahrgutData; onClose: () => void; onTerms: () => void }) {
  const found = cardFor(data, item);
  const card = found?.card;
  const hinInfo = explainHin(item.hin);
  const drawn = item.labels.filter(hasAdrLabel);
  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        {/* Wie am Fahrzeug: Warntafel und Gefahrzettel nebeneinander, darunter der Name in voller Breite */}
        <div className="gg-sheet-head">
          <span className="plate mid" aria-label={`Warntafel: Gefahrnummer ${item.hin || 'keine'}, UN ${item.un}`}>
            <span>{item.hin || '–'}</span>
            <span>{item.un}</span>
          </span>
          {drawn.length > 0 && <div className="adr-labels">{drawn.map(l => <AdrLabel key={l} code={l} />)}</div>}
        </div>
        <div className="gg-sheet-name">
          <div className="overline">UN {item.un} · Klasse {item.hazardClass}</div>
          <h2>{item.name}</h2>
          {item.spec && <div className="small muted">{item.spec}</div>}
          {(item.eric || item.tunnel) && (
            <div className="small muted">
              {[item.eric && `ERICard\u00a0${item.eric}`, item.tunnel && `Tunnel\u00a0${item.tunnel}`].filter(Boolean).join(' · ')}
            </div>
          )}
        </div>

        <div className="chips">
          <span className="badge grey">Klasse {item.hazardClass}</span>
          {item.labels.length > 0 && <span className="badge">Gefahrzettel {item.labels.join(' + ')}</span>}
          {item.packingGroup && <span className="badge grey">Verpackungsgruppe {item.packingGroup}</span>}
        </div>

        {hinInfo && (
          <div className="explain">
            <b>Gefahrnummer {item.hin}:</b> {hinInfo.meaning}
            {hinInfo.derived && <div className="small muted">(aus den Ziffern abgeleitet)</div>}
          </div>
        )}
        {hinInfo?.waterWarning && (
          <div className="banner red"><Droplets /> {hinInfo.waterWarning}</div>
        )}

        <div className="stack" style={{ gap: 8 }}>
          <h3 className="section-head">Erstmaßnahmen nach GAMS</h3>
          <Gams />
        </div>

        {card && item.ericExact === false && (
          <div className="banner orange">
            <TriangleAlert /> Achtung: Diese ERICard gilt für die Einstufung mit
            Gefahrnummer <b>{item.ericHin || '–'}</b> ({item.ericName}). Die Warntafel nennt <b>{item.hin || '–'}</b> –
            es können zusätzliche Gefahren bestehen. Fachberater bzw. Schadstoffzug hinzuziehen.
          </div>
        )}

        {card ? (
          <div className="ericard">
            <div className="ericard-head">
              <span className="display">ERICard {item.eric}</span>
              <span>Unfall-Hilfeleistung</span>
            </div>
            {found?.header ? (
              <div className="ericard-header">
                {found.header.map(([label, value]) => (
                  <div key={label} className="kv"><span className="k">{label}</span><span className="v">{value || '–'}</span></div>
                ))}
              </div>
            ) : item.ericName && (
              <div className="small muted">
                ERICards-Eintrag: {item.ericName} · UN {item.un}{item.ericHin ? ` · Gefahrnummer ${item.ericHin}` : ''}
              </div>
            )}
            <div className="ericard-title">{card.subtitle}</div>
            {card.sections.map((s, i) => (
              <section key={i} className={/^4[ .]|^4\.\d/.test(s.heading) ? 'action' : ''}>
                <h4>{s.heading}</h4>
                {s.items.length > 0 && <ul>{s.items.map((t, j) => <li key={j}>{t}</li>)}</ul>}
              </section>
            ))}
            <div className="small muted">
              ERICard {item.eric} © European Chemical Industry Council (Cefic) – {found?.header ? 'vollständig (Kopf und Inhalt)' : 'Inhalt'} und
              unverändert wiedergegeben. Die Angaben ganz oben (Warntafel, Klasse, Gefahrzettel) stammen aus der BAM-Datenbank (ADR 2025).{' '}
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
          <a className="btn secondary" href={GESTIS_URL} target="_blank" rel="noopener"><ExternalLink /> GESTIS</a>
        </div>
        <div className="small muted">
          In GESTIS nach „{item.name.split(/[,(]/)[0].trim()}“ suchen. Stoffdaten: {data.adr.source.name}, {data.adr.source.edition} ({data.adr.source.license}).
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
      Bedeutung der Gefahrnummern nach ADR 5.3.2.3.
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
