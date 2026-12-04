import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Archive, ChevronLeft, ChevronRight, FileUp, MapPin, Pencil, Search, Trash2, Users } from 'lucide-react';
import { foldName, type ArchiveEntry, type ArchiveImportRow, type ArchiveList, type ArchiveResponder, type BlsExportRow } from '../../../shared/types';
import { api, errorText } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { geocode } from '../../lib/geo';
import { useApiError, useAuth } from '../../auth';
import { Sheet } from '../../components/Sheet';
import type { PageProps } from '../../App';
import { geocodeQueries, parseFweiCsv } from './csv';
import { essentials } from './alarmText';

// Einsatzarchiv: Übersicht = Liste der Einsätze. Ein Einsatz antippen → eigene Ansicht:
// oben das Wesentliche (Stichwort, Zeit, Ort, Zusatzinfo), dann die Karte (ohne Navigation), dann alarmierte Gruppen und
// Rückmeldungen, darunter alles Weitere (Original-Alarmtext, Einsatz-Info-Daten, Notiz, Quelle).
// Sichtbar fürs Kommando (oder für alle, wenn freigegeben).

const pin = (cls: string, text: string) =>
  L.divIcon({ className: '', html: `<div class="map-pin ${cls}">${text}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });

const SOURCE_LABEL: Record<ArchiveEntry['sources'][number], string> = {
  blaulichtsms: 'BlaulichtSMS', einsatzinfo: 'Einsatz Info', manuell: 'manuell',
};

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Einsatz in der Adresse: #archiv?e=<id> – so führt „Zurück“ (Handy-Geste, Browser) wieder zur Liste */
const hashParam = (k: string) => new URLSearchParams(location.hash.split('?')[1] ?? '').get(k);
const idFromHash = () => hashParam('e');
/** Jahr steht mit in der Adresse (#archiv?j=2025&e=…), damit ein Einsatz aus einem Vorjahr nach Neuladen wieder erscheint */
const yearFromHash = () => Number(hashParam('j')) || null;
const detailHash = (id: string, year?: number) => `archiv?${year ? `j=${year}&` : ''}e=${encodeURIComponent(id)}`;
/** Die App scrollt im Element <main>, nicht im Fenster */
const scroller = () => document.querySelector('main');

/** Zusagen: Namen (live erfasst) oder nur Zahlen (BlaulichtSMS-Export) */
function zusagen(e: ArchiveEntry): { yes: number; outOf: number } | null {
  if (e.responders.length) {
    return { yes: e.responders.filter(r => r.participation === 'yes').length, outOf: e.alertedCount ?? e.responders.length };
  }
  if (e.counts) {
    const outOf = e.alertedCount ?? e.counts.yes + e.counts.no + e.counts.other + e.counts.pending;
    // „0 von 0“: über BlaulichtSMS wurde niemand alarmiert (z. B. nur Leitstellen-Gruppe) → nichts anzeigen
    return outOf > 0 || e.counts.yes > 0 ? { yes: e.counts.yes, outOf } : null;
  }
  return null;
}

export function ArchivPage(_props: PageProps) {
  const { me } = useAuth();
  const admin = me?.role === 'admin';
  const toError = useApiError();
  const [year, setYear] = useState<number | null>(yearFromHash);
  const [data, setData] = useState<ArchiveList | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(idFromHash);
  const [lastViewed, setLastViewed] = useState<string | null>(null);
  const [editing, setEditing] = useState<ArchiveEntry | null>(null);
  const listScroll = useRef(0);
  const openedHere = useRef(false);

  const load = useCallback((y: number | null) => {
    api.get<ArchiveList>(`/einsaetze${y ? `?year=${y}` : ''}`)
      .then(r => {
        // gewähltes Jahr leer geworden (letzter Einsatz gelöscht/verschoben) → neuestes Jahr laden
        if (y && r.years.length && !r.years.some(x => x.year === y)) { setYear(null); return; }
        setData(r);
        setError('');
      })
      .catch(err => setError(toError(err)));
  }, [toError]);
  useEffect(() => load(year), [load, year]);

  // Adresse ↔ Auswahl (Zurück-Geste am Handy schließt die Einsatz-Ansicht)
  useEffect(() => {
    const onHash = () => {
      setEditing(null); // Zurück-Geste schließt auch ein offenes Bearbeiten-Fenster
      if (!location.hash.startsWith('#archiv')) return setSelected(null);
      const y = yearFromHash();
      if (y) setYear(y);
      setSelected(idFromHash());
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Einsatz-Ansicht immer oben öffnen; zurück in der Liste dort weitermachen, wo man war (Fokus auf dem Eintrag)
  useLayoutEffect(() => {
    const m = scroller();
    if (selected) {
      setLastViewed(selected);
      if (m) m.scrollTop = 0;
    } else if (m) {
      m.scrollTop = listScroll.current;
      const last = m.querySelector<HTMLElement>('.archiv-item.last');
      last?.scrollIntoView({ block: 'nearest' });
      last?.focus({ preventScroll: true });
    }
  }, [selected]);

  const open = (id: string) => {
    listScroll.current = scroller()?.scrollTop ?? 0;
    openedHere.current = true;
    location.hash = detailHash(id, data?.year);
  };
  const back = () => {
    if (openedHere.current) { openedHere.current = false; history.back(); }
    else { history.replaceState(null, '', '#archiv'); setSelected(null); } // kein neuer Verlaufseintrag
  };
  /** zum vorherigen/nächsten Einsatz blättern, ohne die Zurück-Geschichte zu verlängern */
  const show = (id: string) => {
    history.replaceState(null, '', `#${detailHash(id, data?.year)}`);
    setSelected(id);
  };

  const entries = useMemo(() => {
    const words = foldName(query).split(' ').filter(Boolean);
    if (!data) return [];
    if (!words.length) return data.entries;
    return data.entries.filter(e => {
      const hay = foldName([e.title, e.description, e.alarmText, e.address, e.municipality, e.units, e.note, e.groups.join(' ')].join(' '));
      return words.every(w => hay.includes(w));
    });
  }, [data, query]);

  const reload = () => load(year);
  const current = selected ? data?.entries.find(e => e.id === selected) ?? null : null;

  const remove = async (e: ArchiveEntry) => {
    if (!confirm(`Einsatz „${essentials(e).headline}“ vom ${formatDateTime(e.startedAt)} aus dem Archiv löschen?`)) return;
    try {
      await api.del(`/admin/einsaetze/${e.id}`);
      back();
      reload();
    } catch (err) {
      alert(errorText(err));
    }
  };

  if (current) {
    const i = entries.findIndex(e => e.id === current.id);
    return (
      <>
        <ArchivDetail e={current} admin={admin} onBack={back}
          newer={i > 0 ? () => show(entries[i - 1].id) : undefined}
          older={i >= 0 && i < entries.length - 1 ? () => show(entries[i + 1].id) : undefined}
          onEdit={() => setEditing(current)} onDelete={() => void remove(current)} />
        {editing && <EditSheet entry={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      </>
    );
  }

  return (
    <div className="stack">
      <div className="page-head">
        <h2 className="page-title">Einsatzarchiv</h2>
      </div>

      <div className="card stack" style={{ gap: 10 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select className="input small" style={{ width: 120 }} aria-label="Jahr" value={data?.year ?? ''}
            onChange={e => setYear(Number(e.target.value))}>
            {(data?.years.length ? data.years : [{ year: data?.year ?? new Date().getFullYear(), count: 0 }]).map(y => (
              <option key={y.year} value={y.year}>{y.year} ({y.count})</option>
            ))}
          </select>
          <div className="search grow" style={{ minWidth: 200 }}>
            <Search aria-hidden="true" />
            <input className="input" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Stichwort, Ort, Name …" aria-label="Einsätze durchsuchen" />
          </div>
        </div>
        <div className="small muted">
          {data ? `${entries.length} ${entries.length === 1 ? 'Einsatz' : 'Einsätze'} ${query ? 'gefunden' : `im Jahr ${data.year}`}` : 'Lädt …'}
          {' · '}BlaulichtSMS-Alarme kommen automatisch dazu, inklusive Rückmeldungen.
        </div>
      </div>

      {error && <div className="banner red">{error}</div>}
      {selected && data && !current && <div className="banner orange">Dieser Einsatz ist nicht (mehr) im gewählten Jahr.</div>}

      {data && !data.entries.length && !error && (
        <div className="empty">
          Noch keine Einsätze im Archiv. Neue BlaulichtSMS-Alarme werden automatisch gespeichert
          {admin ? '; ältere Einsätze unten über „Einsatzarchiv verwalten“ übernehmen.' : '.'}
        </div>
      )}

      {data && data.entries.length > 0 && (
        <div className="archiv-list">
          {entries.map(e => <ArchivItem key={e.id} e={e} last={lastViewed === e.id} onOpen={() => open(e.id)} />)}
          {!entries.length && <div className="empty">Kein Einsatz gefunden.</div>}
        </div>
      )}

      {admin && data && <ArchivAdmin visibility={data.visibility ?? 'command'} onChanged={reload} />}

      <p className="small muted" style={{ margin: 0 }}>
        Das Archiv enthält Namen aus den Rückmeldungen und ist deshalb nur für das Kommando sichtbar, außer ein Admin gibt es frei.
      </p>

      {editing && <EditSheet entry={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

/** Kürzel der Einsatzart (z. B. T2, B4) als Plakette; Farbe nach Brand/Technik/Schadstoff */
function LevelBadge({ level }: { level: string }) {
  if (!level) return null;
  return <span className={`level-badge lv-${level[0].toLowerCase()}`}>{level}</span>;
}

/** Eintrag in der Übersicht: Stichwort, Zeit und Zusagen – mehr nicht */
function ArchivItem({ e, last, onOpen }: { e: ArchiveEntry; last: boolean; onOpen: () => void }) {
  const ess = essentials(e);
  const z = zusagen(e);
  return (
    <button className={`archiv-item${last ? ' last' : ''}`} onClick={onOpen}>
      <span className="grow" style={{ flex: 1, minWidth: 0 }}>
        <span className="title"><LevelBadge level={ess.level} />{ess.headline}</span>
        <span className="sub num">
          {formatDateTime(e.startedAt)}
          {z && <> · <b className="zusage">Zusagen {z.yes} / {z.outOf}</b></>}
        </span>
      </span>
      <ChevronRight className="chev" aria-hidden="true" />
    </button>
  );
}

/** Einsatz-Ansicht: das Wesentliche → Karte → Gruppen und Rückmeldungen → alles Weitere */
function ArchivDetail({ e, admin, onBack, newer, older, onEdit, onDelete }: {
  e: ArchiveEntry; admin: boolean; onBack: () => void; newer?: () => void; older?: () => void; onEdit: () => void; onDelete: () => void;
}) {
  const ess = essentials(e);
  const z = zusagen(e);
  const hasPos = e.lat !== null && e.lng !== null;
  const title = useRef<HTMLHeadingElement>(null);
  // Screenreader/Tastatur: beim Öffnen mit dem Wesentlichen beginnen (ohne einem gedrückten Knopf den Fokus zu nehmen)
  useEffect(() => {
    const a = document.activeElement as HTMLButtonElement | null;
    if (!a || a === document.body || a.disabled) title.current?.focus({ preventScroll: true });
  }, [e.id]);
  const named = e.responders.length > 0;
  const fwei = e.sources.includes('einsatzinfo');
  return (
    <div className="stack archiv-detail-view">
      <div className="row archiv-nav">
        <button className="btn ghost small" onClick={onBack}><ChevronLeft /> Alle Einsätze</button>
        <span className="grow" />
        <button className="icon-btn" aria-label="Neuerer Einsatz" disabled={!newer} onClick={newer}><ChevronLeft /></button>
        <button className="icon-btn" aria-label="Älterer Einsatz" disabled={!older} onClick={older}><ChevronRight /></button>
      </div>

      {/* 1. Das Wesentliche */}
      <section className="card stack ess-card" aria-label="Einsatz">
        <div className="ess-meta">
          <LevelBadge level={ess.level} />
          {ess.category && <span>{ess.category}</span>}
          {ess.kind && <span className={/sirene/i.test(ess.kind) ? 'ess-kind siren' : 'ess-kind'}>{ess.kind}</span>}
        </div>
        <h2 className="ess-title" ref={title} tabIndex={-1}>{ess.headline}</h2>
        <dl className="ess-facts">
          <dt>Zeit</dt><dd className="num">{formatDateTime(e.startedAt)}</dd>
          {ess.place && <><dt>Einsatzort</dt><dd>{ess.place}{ess.placeAlt && <div className="small muted">Adresse: {ess.placeAlt}</div>}</dd></>}
          {ess.extra && <><dt>Zusatzinfo</dt><dd>{ess.extra}</dd></>}
          {z && <><dt>Zusagen</dt><dd><b className="zusage num">{z.yes} von {z.outOf}</b></dd></>}
        </dl>
      </section>

      {/* 2. Karte (zum Nachsehen, keine Navigation – das Archiv ist kein Einsatz mehr) */}
      <section className="card flush archiv-map-card" aria-label="Karte">
        {hasPos ? <DetailMap key={e.id} lat={e.lat!} lng={e.lng!} title={ess.headline} /> : (
          <div className="archiv-nomap"><MapPin aria-hidden="true" /> Für diesen Einsatz ist kein Ort auf der Karte gespeichert.{admin ? ' Mit „Bearbeiten“ lässt er sich suchen.' : ''}</div>
        )}
      </section>

      {/* 3. Alarmierte Gruppen und Rückmeldungen */}
      {(e.groups.length > 0 || ess.units || named || (e.counts && z)) && (
        <section className="card stack" aria-label="Alarmierung und Rückmeldungen">
          {e.groups.length > 0 && (
            <div>
              <div className="field-label"><Users size={15} /> Alarmierte Gruppen</div>
              <div className="chips static">{e.groups.map(g => <span key={g} className="chip">{g}</span>)}</div>
            </div>
          )}
          {ess.units && <div><div className="field-label">Alarmierte Einheiten</div>{ess.units}</div>}
          {named && <Responders list={e.responders} alerted={e.alertedCount} />}
          {!named && e.counts && z && (
            <div className="zusagen-head">
              <span>Zusagen <b className="num">{e.counts.yes} / {z?.outOf ?? 0}</b></span>
              <span className="small">{e.counts.no} abgesagt{e.counts.other ? ` · ${e.counts.other} sonstige` : ''} · {e.counts.pending} ohne Rückmeldung · keine Namen im Export</span>
            </div>
          )}
        </section>
      )}

      {/* 4. Alles Weitere */}
      <section className="card stack" aria-label="Weitere Angaben">
        <h3>Weitere Angaben</h3>
        {fwei && e.description && <div><div className="field-label">Beschreibung (Einsatz Info)</div><div className="pre-line">{e.description}</div></div>}
        {!fwei && e.description && <div><div className="field-label">Beschreibung</div><div className="pre-line">{e.description}</div></div>}
        {(e.level || e.status) && <div className="small">{[e.level && `Alarmstufe ${e.level}`, e.status && `Status ${e.status}`].filter(Boolean).join(' · ')}</div>}
        {e.note && <div><div className="field-label">Notiz</div><div className="pre-line">{e.note}</div></div>}
        {e.alarmText && (
          <details className="alarm-original">
            <summary>Original-Alarmtext{e.author ? ` (${e.author})` : ''}</summary>
            <pre className="alarm-text">{e.alarmText}</pre>
          </details>
        )}
        <div className="small muted">Quelle: {e.sources.map(s => SOURCE_LABEL[s]).join(' + ')}</div>
        {admin && (
          <div className="btn-row">
            <button className="btn secondary small" onClick={onEdit}><Pencil /> Bearbeiten</button>
            <button className="btn ghost small danger" onClick={onDelete}><Trash2 /> Löschen</button>
          </div>
        )}
      </section>
      {/* unten nochmal: zurück zur Übersicht, ohne nach oben scrollen zu müssen */}
      <button className="btn ghost" onClick={onBack}>Schließen</button>
    </div>
  );
}

/** Rückmeldungen wie am Einsatzmonitor: zugesagt (grün), abgesagt (rot), keine Rückmeldung (grau) */
function Responders({ list, alerted }: { list: ArchiveResponder[]; alerted: number | null }) {
  const [all, setAll] = useState(false);
  const order = { yes: 0, no: 1, pending: 2 } as const;
  const sorted = [...list].sort((a, b) => order[a.participation] - order[b.participation] || a.name.localeCompare(b.name, 'de'));
  const yes = list.filter(r => r.participation === 'yes').length;
  const no = list.filter(r => r.participation === 'no').length;
  const pending = list.length - yes - no;
  const shown = all ? sorted : sorted.filter(r => r.participation !== 'pending');
  // Funktionen der Zusagen zählen (z. B. 2× AS, 1× MA)
  const fn = new Map<string, number>();
  for (const r of list) if (r.participation === 'yes') for (const f of r.functions) if (f.short) fn.set(f.short, (fn.get(f.short) ?? 0) + 1);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="zusagen-head">
        <span>Zusagen <b className="num">{yes} / {alerted ?? list.length}</b></span>
        <span className="small">{no} abgesagt · {pending} ohne Rückmeldung</span>
      </div>
      {fn.size > 0 && <div className="small">{[...fn].map(([k, n]) => `${n}× ${k}`).join(', ')}</div>}
      <div className="ar-responder-grid">
        {shown.map((r, i) => (
          <div key={`${r.name}-${i}`} className={`ar-responder ${r.participation}`}>
            <div>{r.name}</div>
            {(r.functions.length > 0 || r.message) && (
              <div className="small muted">{[r.functions.map(f => f.short).filter(Boolean).join(' '), r.message].filter(Boolean).join(' · ')}</div>
            )}
          </div>
        ))}
      </div>
      {pending > 0 && (
        <button className="link small" onClick={() => setAll(a => !a)}>
          {all ? 'Nur Rückmeldungen zeigen' : `Auch ${pending} ohne Rückmeldung zeigen`}
        </button>
      )}
    </div>
  );
}

/** Karte eines Einsatzes (Straßenkarte oder Luftbild) – fest auf den Einsatzort: nicht verschiebbar (Wischen scrollt die
 *  Seite statt die Karte wegzuschieben), Zoomen mit + / − oder zwei Fingern immer um den Einsatzort */
function DetailMap({ lat, lng, title }: { lat: number; lng: number; title: string }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, {
      dragging: false, touchZoom: 'center', doubleClickZoom: 'center', scrollWheelZoom: false, boxZoom: false, keyboard: false,
    }).setView([lat, lng], 15);
    const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap', maxZoom: 19 }).addTo(m);
    const photo = L.tileLayer('https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg', {
      attribution: 'Datenquelle: basemap.at', maxZoom: 19,
    });
    L.control.layers({ Karte: street, Luftbild: photo }, {}, { position: 'topright' }).addTo(m);
    L.marker([lat, lng], { icon: pin('target', '!') }).addTo(m).bindTooltip(title.slice(0, 60));
    // Einsatzort bleibt in der Mitte: auch wenn der Kasten seine Größe erst nach dem Aufbau bekommt (am iPhone sonst
    // Markierung am Rand) und falls die Karte doch irgendwie verschoben wird
    const recenter = () => {
      const off = m.latLngToContainerPoint([lat, lng]).distanceTo(m.getSize().divideBy(2));
      if (off > 2) m.setView([lat, lng], m.getZoom(), { animate: false });
    };
    const ro = new ResizeObserver(() => { m.invalidateSize({ pan: false }); recenter(); });
    ro.observe(el.current);
    m.on('moveend', recenter);
    const t = setTimeout(() => { m.invalidateSize({ pan: false }); recenter(); }, 50);
    return () => { clearTimeout(t); ro.disconnect(); m.remove(); };
  }, [lat, lng, title]);
  return <div ref={el} className="archiv-mapbox" />;
}

/** Admin: Eintrag bearbeiten. Neue Einträge kommen nur aus BlaulichtSMS bzw. den Importen – von Hand anlegen geht bewusst nicht. */
function EditSheet({ entry, onClose, onSaved }: { entry: ArchiveEntry; onClose: () => void; onSaved: () => void }) {
  const toError = useApiError();
  const fmt = (ms: number) => new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(ms).replace(',', '');
  const [startedAt, setStartedAt] = useState(fmt(entry.startedAt));
  const [title, setTitle] = useState(entry.title);
  const [description, setDescription] = useState(entry.description);
  const [address, setAddress] = useState(entry.address);
  const [municipality, setMunicipality] = useState(entry.municipality);
  const [units, setUnits] = useState(entry.units);
  const [note, setNote] = useState(entry.note);
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(entry.lat !== null && entry.lng !== null ? { lat: entry.lat, lng: entry.lng } : null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const locate = async () => {
    setMsg('Suche Ort …');
    for (const q of geocodeQueries({ address, municipality })) {
      try {
        const p = await geocode(q);
        if (p) { setPos({ lat: p.lat, lng: p.lng }); setMsg(`Ort gefunden: ${p.label}`); return; }
      } catch { /* weiter */ }
      await sleep(1100);
    }
    setMsg('Ort nicht gefunden – Adresse oder Gemeinde genauer angeben.');
  };

  const save = async () => {
    setBusy(true);
    setMsg('');
    try {
      const payload = { startedAt, title, description, address, municipality, units, note, lat: pos?.lat ?? null, lng: pos?.lng ?? null };
      await api.put(`/admin/einsaetze/${entry.id}`, payload);
      onSaved();
    } catch (err) {
      setMsg(toError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet onClose={onClose}>
      <form className="stack" onSubmit={e => { e.preventDefault(); void save(); }}>
        <h2>Einsatz bearbeiten</h2>
        <div className="field"><label htmlFor="ar-date">Datum und Uhrzeit</label>
          <input id="ar-date" className="input" value={startedAt} onChange={e => setStartedAt(e.target.value)} placeholder="26.11.2026 09:04" />
        </div>
        <div className="field"><label htmlFor="ar-title">Stichwort</label>
          <input id="ar-title" className="input" value={title} onChange={e => setTitle(e.target.value)} placeholder="z. B. T UNWETTER 1, Baum auf Fahrbahn" maxLength={200} />
        </div>
        <div className="field"><label htmlFor="ar-desc">Beschreibung</label>
          <textarea id="ar-desc" className="input" rows={3} value={description} onChange={e => setDescription(e.target.value)} maxLength={2000} />
        </div>
        <div className="field-row">
          <div className="field"><label htmlFor="ar-addr">Adresse / Ortsinfo</label>
            <input id="ar-addr" className="input" value={address} onChange={e => setAddress(e.target.value)} maxLength={300} />
          </div>
          <div className="field"><label htmlFor="ar-mun">Gemeinde</label>
            <input id="ar-mun" className="input" value={municipality} onChange={e => setMunicipality(e.target.value)} maxLength={120} />
          </div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn secondary small" onClick={() => void locate()}><MapPin /> Ort auf der Karte suchen</button>
          {pos && <span className="small muted num">{pos.lat.toFixed(5)}, {pos.lng.toFixed(5)}</span>}
          {pos && <button type="button" className="link small" onClick={() => setPos(null)}>Ort entfernen</button>}
        </div>
        <div className="field"><label htmlFor="ar-units">Alarmierte Einheiten</label>
          <input id="ar-units" className="input" value={units} onChange={e => setUnits(e.target.value)} placeholder="z. B. FF Sirnitz" maxLength={1000} />
        </div>
        <div className="field"><label htmlFor="ar-note">Notiz (z. B. eingesetzte Fahrzeuge, Übung, Fehlalarm)</label>
          <textarea id="ar-note" className="input" rows={2} value={note} onChange={e => setNote(e.target.value)} maxLength={2000} />
        </div>
        {msg && <div className="msg">{msg}</div>}
        <button className="btn" disabled={busy || !title.trim()}>Speichern</button>
        <button type="button" className="btn ghost" onClick={onClose}>Abbrechen</button>
      </form>
    </Sheet>
  );
}

/** Admin: Import aus Feuerwehr Einsatz Info, Sichtbarkeit */
function ArchivAdmin({ visibility, onChanged }: { visibility: 'command' | 'all'; onChanged: () => void }) {
  const toError = useApiError();
  const [rows, setRows] = useState<ArchiveImportRow[] | null>(null);
  const [withMap, setWithMap] = useState(true);
  const [progress, setProgress] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [vis, setVis] = useState(visibility);
  useEffect(() => setVis(visibility), [visibility]);
  const [bls, setBls] = useState<BlsExportRow[] | null>(null);
  // nur Alarme – Infos (z. B. Übungs- oder Terminhinweise) werden nie übernommen
  const blsShown = bls?.filter(r => r.type === 'alarm') ?? [];

  const pickBls = async (file: File | undefined) => {
    setMsg(null);
    setBls(null);
    if (!file) return;
    try {
      const { parseBlsExport } = await import('./xlsx');
      const parsed = parseBlsExport(new Uint8Array(await file.arrayBuffer()));
      if (!parsed.length) throw new Error('In der Datei sind keine Alarme.');
      setBls(parsed);
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error && /zip|invalid/i.test(err.message) ? 'Die Datei ist keine Excel-Datei (.xlsx).' : errorText(err) });
    }
  };

  const runBls = async () => {
    if (!blsShown.length) return;
    setProgress('Speichern …');
    try {
      const total = { created: 0, merged: 0, updated: 0, skipped: 0, removed: 0 };
      // Infos werden mitgeschickt, damit der Server früher versehentlich übernommene Infos wieder entfernt (übernommen werden sie nie)
      const rows = [...blsShown, ...(bls ?? []).filter(r => r.type !== 'alarm').map(r => ({ ...r, alarmText: '' }))];
      for (let i = 0; i < rows.length; i += 100) {
        setProgress(`Speichern ${Math.min(i + 100, rows.length)} / ${rows.length} …`);
        const r = await api.post<typeof total>('/admin/einsaetze/import-bls', { rows: rows.slice(i, i + 100) });
        for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += r[k] ?? 0;
      }
      setMsg({ ok: true, text: `Fertig: ${total.created} neu, ${total.merged} mit Einsatz-Info-Einsätzen zusammengeführt, ${total.updated} schon vorhanden (ergänzt)${total.removed ? `, ${total.removed} früher übernommene Infos entfernt` : ''}.` });
      setBls(null);
      onChanged();
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    } finally {
      setProgress('');
    }
  };

  const pick = async (file: File | undefined) => {
    setMsg(null);
    setRows(null);
    if (!file) return;
    try {
      const parsed = parseFweiCsv(await file.text());
      if (!parsed.length) throw new Error('In der Datei sind keine Einsätze.');
      setRows(parsed);
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) });
    }
  };

  const run = async () => {
    if (!rows) return;
    const list = rows.map(r => ({ ...r }));
    if (withMap) {
      // Adresssuche bei OpenStreetMap: höchstens 1 Anfrage pro Sekunde (Nutzungsregeln)
      const cache = new Map<string, { lat: number; lng: number } | null>();
      for (let i = 0; i < list.length; i++) {
        setProgress(`Orte suchen ${i + 1} / ${list.length} …`);
        for (const q of geocodeQueries(list[i])) {
          if (!cache.has(q)) {
            try {
              const p = await geocode(q);
              cache.set(q, p ? { lat: p.lat, lng: p.lng } : null);
            } catch {
              cache.set(q, null);
            }
            await sleep(1100);
          }
          const hit = cache.get(q);
          if (hit) { list[i].lat = hit.lat; list[i].lng = hit.lng; break; }
        }
      }
    }
    setProgress('Speichern …');
    try {
      const total = { created: 0, merged: 0, updated: 0, skipped: 0 };
      for (let i = 0; i < list.length; i += 100) {
        const r = await api.post<typeof total>('/admin/einsaetze/import', { rows: list.slice(i, i + 100) });
        for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += r[k];
      }
      setMsg({ ok: true, text: `Fertig: ${total.created} neu, ${total.merged} mit BlaulichtSMS-Alarmen zusammengeführt, ${total.updated} aktualisiert${total.skipped ? `, ${total.skipped} übersprungen` : ''}.` });
      setRows(null);
      onChanged();
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    } finally {
      setProgress('');
    }
  };

  const saveVis = async (v: 'command' | 'all') => {
    setVis(v);
    await api.put('/admin/einsaetze-sichtbarkeit', { visibility: v }).catch(err => setMsg({ ok: false, text: toError(err) }));
  };

  return (
    <div className="card stack" style={{ gap: 10 }}>
      <h3><Archive /> Einsatzarchiv verwalten</h3>
      <div className="field">
        <label htmlFor="ar-vis">Wer darf das Archiv sehen?</label>
        <select id="ar-vis" className="input small" value={vis} onChange={e => void saveVis(e.target.value as 'command' | 'all')}>
          <option value="command">Nur Kommando</option>
          <option value="all">Alle Kameraden</option>
        </select>
        <span className="small muted">Kommando = Administratoren und Mitglieder der Gruppe „Kommandantschaft“.</span>
      </div>
      <div className="field-label"><FileUp size={16} /> BlaulichtSMS-Export importieren (Excel)</div>
      <p className="small muted" style={{ margin: 0 }}>
        Im BlaulichtSMS-Portal (Webbrowser, nicht die App): <b>Auswertungen → Alarme</b>, Zeitraum wählen (bis 12 Monate zurück),
        <b> „Exportieren“</b>. Die .xlsx-Datei hier auswählen. Übernommen werden Alarmtext, Zeit, Ort und die Zahl der Zu- und
        Absagen (der Export enthält keine Namen; Telefonnummern werden nicht übernommen). Übernommen werden nur Alarme,
        keine Infos. Schon erfasste Alarme werden nicht doppelt angelegt.
      </p>
      <input className="input small" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={e => void pickBls(e.target.files?.[0])} aria-label="Excel-Datei wählen" />
      {bls && (
        <>
          <div className="small">
            {bls.length} Einträge in der Datei: <b>{blsShown.length} Alarme</b> werden übernommen
            {bls.length > blsShown.length ? `, ${bls.length - blsShown.length} Infos nicht (Infos kommen nie ins Archiv)` : ''}.
          </div>
          <button className="btn secondary" disabled={!!progress || !blsShown.length} onClick={() => void runBls()}>
            {progress || `${blsShown.length} Alarme übernehmen`}
          </button>
        </>
      )}
      <div className="field-label"><FileUp size={16} /> Einsatz Info importieren</div>
      <p className="small muted" style={{ margin: 0 }}>
        In Feuerwehr Einsatz Info mit dem Kommando-Login: <b>Einsätze → Übersichtsliste → „Als CSV herunterladen“</b>
        (reicht etwa 3 Monate zurück; vorher ggf. nach „FF Sirnitz“ filtern). Die Datei hier auswählen – gleiche Einsätze
        werden mit den BlaulichtSMS-Alarmen zusammengeführt, mehrfaches Importieren ist kein Problem.
      </p>
      <input className="input small" type="file" accept=".csv,text/csv" onChange={e => void pick(e.target.files?.[0])} aria-label="CSV-Datei wählen" />
      {rows && (
        <>
          <div className="small">{rows.length} Einsätze in der Datei, z. B. „{rows[0].ereignis}“ vom {rows[0].datum}.</div>
          <label className="check"><input type="checkbox" checked={withMap} onChange={e => setWithMap(e.target.checked)} /> Orte für die Karte suchen (ca. 1 Sekunde pro Einsatz)</label>
          <button className="btn secondary" disabled={!!progress} onClick={() => void run()}>{progress || 'Importieren'}</button>
        </>
      )}
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
    </div>
  );
}
