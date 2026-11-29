import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Archive, FileUp, MapPin, Navigation, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { foldName, type ArchiveEntry, type ArchiveImportRow, type ArchiveList, type ArchiveResponder } from '../../../shared/types';
import { api, errorText } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { geocode, HQ, openNavigation } from '../../lib/geo';
import { useApiError, useAuth } from '../../auth';
import { Sheet } from '../../components/Sheet';
import type { PageProps } from '../../App';
import { geocodeQueries, parseFweiCsv } from './csv';
import type { BlsExportRow } from '../../../shared/types';

// Einsatzarchiv: alle Einsätze mit Alarmmeldung, Karte und Rückmeldungen (BlaulichtSMS) sowie den Daten aus
// Feuerwehr Einsatz Info (Import der Übersichtsliste). Sichtbar fürs Kommando (oder für alle, wenn freigegeben).

const pin = (cls: string, text: string) =>
  L.divIcon({ className: '', html: `<div class="map-pin ${cls}">${text}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });

const SOURCE_LABEL: Record<ArchiveEntry['sources'][number], string> = {
  blaulichtsms: 'BlaulichtSMS', einsatzinfo: 'Einsatz Info', manuell: 'manuell',
};

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export function ArchivPage(_props: PageProps) {
  const { me } = useAuth();
  const admin = me?.role === 'admin';
  const toError = useApiError();
  const [year, setYear] = useState<number | null>(null);
  const [data, setData] = useState<ArchiveList | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<ArchiveEntry | 'new' | null>(null);

  const load = useCallback((y: number | null) => {
    api.get<ArchiveList>(`/einsaetze${y ? `?year=${y}` : ''}`)
      .then(r => { setData(r); setError(''); })
      .catch(err => setError(toError(err)));
  }, [toError]);
  useEffect(() => load(year), [load, year]);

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

  return (
    <div className="stack">
      <div className="page-head">
        <h2 className="page-title">Einsatzarchiv</h2>
        {admin && <button className="btn small" onClick={() => setEditing('new')}><Plus /> Neu</button>}
      </div>

      <div className="card stack" style={{ gap: 10 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select className="input small" style={{ width: 120 }} aria-label="Jahr" value={data?.year ?? ''}
            onChange={e => { setYear(Number(e.target.value)); setSelected(null); }}>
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

      {data && !data.entries.length && !error && (
        <div className="empty">
          Noch keine Einsätze im Archiv. Neue BlaulichtSMS-Alarme werden automatisch gespeichert
          {admin ? '; ältere Einsätze unten über „Einsatz Info importieren“ übernehmen.' : '.'}
        </div>
      )}

      {data && data.entries.length > 0 && (
        <div className="archiv-grid">
          <div className="archiv-list">
            {entries.map(e => (
              <ArchivItem key={e.id} e={e} open={selected === e.id} admin={admin}
                onToggle={() => setSelected(s => (s === e.id ? null : e.id))}
                onEdit={() => setEditing(e)}
                onDelete={async () => {
                  if (!confirm(`Einsatz „${e.title}“ vom ${formatDateTime(e.startedAt)} aus dem Archiv löschen?`)) return;
                  await api.del(`/admin/einsaetze/${e.id}`).catch(err => alert(errorText(err)));
                  reload();
                }} />
            ))}
            {!entries.length && <div className="empty">Kein Einsatz gefunden.</div>}
          </div>
          <div className="archiv-map card flush">
            <ArchivMap entries={entries} selected={selected} onSelect={setSelected} />
          </div>
        </div>
      )}

      {admin && data && <ArchivAdmin visibility={data.visibility ?? 'command'} onChanged={reload} />}

      <p className="small muted" style={{ margin: 0 }}>
        Das Archiv enthält Namen aus den Rückmeldungen und ist deshalb nur für das Kommando sichtbar, außer ein Admin gibt es frei.
      </p>

      {editing && <EditSheet entry={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

function ArchivItem({ e, open, admin, onToggle, onEdit, onDelete }: {
  e: ArchiveEntry; open: boolean; admin: boolean; onToggle: () => void; onEdit: () => void; onDelete: () => void;
}) {
  const named = e.responders.length > 0;
  const yes = named ? e.responders.filter(r => r.participation === 'yes').length : e.counts?.yes ?? 0;
  const outOf = e.alertedCount ?? (named ? e.responders.length : e.counts ? e.counts.yes + e.counts.no + e.counts.other + e.counts.pending : 0);
  const place = [e.address, e.municipality].filter(Boolean).join(', ');
  return (
    <div className={`archiv-item${open ? ' open' : ''}`}>
      <button className="archiv-head" onClick={onToggle} aria-expanded={open}>
        <div className="title">{e.title || 'Einsatz'}</div>
        {e.description && !open && <div className="sub">{e.description.split('\n')[0]}</div>}
        {place && <div className="sub">{place}</div>}
        <div className="sub num">
          {formatDateTime(e.startedAt)}
          {(named || e.counts) && <> · <b className="zusage">Zusagen {yes} / {outOf}</b></>}
        </div>
        {e.units && !open && <div className="sub">Alarmiert: {e.units}</div>}
      </button>
      {open && (
        <div className="archiv-detail stack" style={{ gap: 10 }}>
          {e.alarmText && (
            <div>
              <div className="field-label">{e.author || 'Alarmmeldung'} · {formatDateTime(e.startedAt)}</div>
              <pre className="alarm-text">{e.alarmText}</pre>
            </div>
          )}
          {e.description && <div><div className="field-label">Beschreibung</div><div className="pre-line">{e.description}</div></div>}
          {place && <div><div className="field-label">Einsatzort</div>{place}</div>}
          {e.units && <div><div className="field-label">Alarmierte Einheiten</div>{e.units}</div>}
          {e.groups.length > 0 && <div><div className="field-label">Alarmierte Gruppen</div>{e.groups.join(', ')}</div>}
          {(e.level || e.status) && <div className="small muted">{[e.level && `Alarmstufe ${e.level}`, e.status && `Status ${e.status}`].filter(Boolean).join(' · ')}</div>}
          {e.note && <div><div className="field-label">Notiz</div><div className="pre-line">{e.note}</div></div>}
          {named && <Responders list={e.responders} alerted={e.alertedCount} />}
          {!named && e.counts && (
            <div className="zusagen-head">
              <span>Zusagen <b className="num">{e.counts.yes} / {outOf}</b></span>
              <span className="small">{e.counts.no} abgesagt{e.counts.other ? ` · ${e.counts.other} sonstige` : ''} · {e.counts.pending} ohne Rückmeldung · keine Namen im Export</span>
            </div>
          )}
          <div className="small muted">Quelle: {e.sources.map(s => SOURCE_LABEL[s]).join(' + ')}</div>
          <div className="btn-row">
            {e.lat !== null && e.lng !== null && (
              <button className="btn secondary small" onClick={() => openNavigation({ lat: e.lat!, lng: e.lng!, label: e.title })}><Navigation /> Navigation</button>
            )}
            {admin && <button className="btn secondary small" onClick={onEdit}><Pencil /> Bearbeiten</button>}
            {admin && <button className="btn ghost small danger" onClick={onDelete}><Trash2 /> Löschen</button>}
          </div>
        </div>
      )}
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
      <div className="responder-grid">
        {shown.map((r, i) => (
          <div key={`${r.name}-${i}`} className={`responder ${r.participation}`}>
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

/** Karte: alle Einsätze der Auswahl; der gewählte ist hervorgehoben (Straßenkarte oder Luftbild) */
function ArchivMap({ entries, selected, onSelect }: { entries: ArchiveEntry[]; selected: string | null; onSelect: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const markers = useRef(new Map<string, L.Marker>());

  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current).setView([HQ.lat, HQ.lng], 12);
    const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap', maxZoom: 19 }).addTo(m);
    const photo = L.tileLayer('https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg', {
      attribution: 'Datenquelle: basemap.at', maxZoom: 19,
    });
    L.control.layers({ Karte: street, Luftbild: photo }, {}, { position: 'topright' }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    markers.current.clear();
    const pts: L.LatLngExpression[] = [];
    for (const e of entries) {
      if (e.lat === null || e.lng === null) continue;
      const mk = L.marker([e.lat, e.lng], { icon: pin(e.id === selected ? 'target' : 'archiv', '!'), zIndexOffset: e.id === selected ? 1000 : 0 })
        .addTo(g)
        .on('click', () => onSelect(e.id));
      mk.bindTooltip(e.title.slice(0, 60));
      markers.current.set(e.id, mk);
      pts.push([e.lat, e.lng]);
    }
    const sel = selected ? entries.find(e => e.id === selected) : null;
    if (sel && sel.lat !== null && sel.lng !== null) m.setView([sel.lat, sel.lng], Math.max(m.getZoom(), 15));
    else if (pts.length > 1) m.fitBounds(L.latLngBounds(pts), { padding: [30, 30], maxZoom: 14 });
    else if (pts.length === 1) m.setView(pts[0], 14);
    setTimeout(() => m.invalidateSize(), 50);
  }, [entries, selected, onSelect]);

  const sel = selected ? entries.find(e => e.id === selected) : null;
  return (
    <>
      <div ref={el} className="archiv-mapbox" />
      {sel && (sel.lat === null || sel.lng === null) && (
        <div className="small muted" style={{ padding: '6px 10px' }}><MapPin size={14} /> Für diesen Einsatz ist kein Ort auf der Karte gespeichert.</div>
      )}
    </>
  );
}

/** Admin: Eintrag anlegen/bearbeiten */
function EditSheet({ entry, onClose, onSaved }: { entry: ArchiveEntry | null; onClose: () => void; onSaved: () => void }) {
  const toError = useApiError();
  const fmt = (ms: number) => new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(ms).replace(',', '');
  const [startedAt, setStartedAt] = useState(entry ? fmt(entry.startedAt) : fmt(Date.now()));
  const [title, setTitle] = useState(entry?.title ?? '');
  const [description, setDescription] = useState(entry?.description ?? '');
  const [address, setAddress] = useState(entry?.address ?? '');
  const [municipality, setMunicipality] = useState(entry?.municipality ?? '');
  const [units, setUnits] = useState(entry?.units ?? '');
  const [note, setNote] = useState(entry?.note ?? '');
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(entry && entry.lat !== null && entry.lng !== null ? { lat: entry.lat, lng: entry.lng } : null);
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
      if (entry) await api.put(`/admin/einsaetze/${entry.id}`, payload);
      else await api.post('/admin/einsaetze', payload);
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
        <h2>{entry ? 'Einsatz bearbeiten' : 'Einsatz eintragen'}</h2>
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
  const [withInfo, setWithInfo] = useState(false);
  const blsShown = bls?.filter(r => withInfo || r.type !== 'info') ?? [];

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
      const total = { created: 0, merged: 0, updated: 0, skipped: 0 };
      for (let i = 0; i < blsShown.length; i += 100) {
        setProgress(`Speichern ${Math.min(i + 100, blsShown.length)} / ${blsShown.length} …`);
        const r = await api.post<typeof total>('/admin/einsaetze/import-bls', { rows: blsShown.slice(i, i + 100) });
        for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += r[k];
      }
      setMsg({ ok: true, text: `Fertig: ${total.created} neu, ${total.merged} mit Einsatz-Info-Einsätzen zusammengeführt, ${total.updated} schon vorhanden (ergänzt)${total.skipped ? `, ${total.skipped} übersprungen` : ''}.` });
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
          <option value="command">Nur Kommando (Administratoren und Kommandantschaft)</option>
          <option value="all">Alle Kameraden</option>
        </select>
      </div>
      <div className="field-label"><FileUp size={16} /> BlaulichtSMS-Export importieren (Excel)</div>
      <p className="small muted" style={{ margin: 0 }}>
        Im BlaulichtSMS-Portal (Webbrowser, nicht die App): <b>Auswertungen → Alarme</b>, Zeitraum wählen (bis 12 Monate zurück),
        <b> „Exportieren“</b>. Die .xlsx-Datei hier auswählen. Übernommen werden Alarmtext, Zeit, Ort und die Zahl der Zu- und
        Absagen (der Export enthält keine Namen; Telefonnummern werden nicht übernommen). Schon erfasste Alarme werden
        nicht doppelt angelegt.
      </p>
      <input className="input small" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={e => void pickBls(e.target.files?.[0])} aria-label="Excel-Datei wählen" />
      {bls && (
        <>
          <div className="small">
            {bls.length} Einträge in der Datei: {bls.filter(r => r.type !== 'info').length} Alarme, {bls.filter(r => r.type === 'info').length} Infos.
          </div>
          <label className="check"><input type="checkbox" checked={withInfo} onChange={e => setWithInfo(e.target.checked)} /> Auch Infos übernehmen (z. B. Übungs- oder Terminhinweise)</label>
          <button className="btn secondary" disabled={!!progress || !blsShown.length} onClick={() => void runBls()}>
            {progress || `${blsShown.length} übernehmen`}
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
