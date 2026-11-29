import { useEffect, useState } from 'react';
import { CarFront, KeyRound, LinkIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import { DRIVES, HAZARD_DRIVES, type Drive, type Group, type RescuePack, type RescueSheet } from '../../../shared/types';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useApiError } from '../../auth';
import { Sheet } from '../../components/Sheet';
import { loadRescueData } from './data';

/** Admin: Teilungs-Link der Kennzeichenabfrage (feuerwehrapp.at) hinterlegen */
export function PlateLinkCard() {
  const toError = useApiError();
  const [url, setUrl] = useState('');
  const [owner, setOwner] = useState('');
  const [groups, setGroups] = useState<string[]>([]);
  const [allGroups, setAllGroups] = useState<Group[]>([]);
  const [saved, setSaved] = useState(false);
  const [log, setLog] = useState<{ name: string; at: number }[]>([]);
  const [showLog, setShowLog] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = () => api.get<{ url: string; owner: string; groups: string[]; log: { name: string; at: number }[] }>('/admin/plate')
    .then(r => { setUrl(r.url); setOwner(r.owner); setGroups(r.groups); setSaved(!!r.url); setLog(r.log); })
    .catch(() => {});
  useEffect(() => {
    void load();
    api.get<{ groups: Group[] }>('/groups').then(r => setAllGroups(r.groups)).catch(() => {});
  }, []);

  const save = async () => {
    try {
      await api.put('/admin/plate', { url: url.trim(), owner, groups });
      setMsg({ ok: true, text: 'Gespeichert – alle Kameraden können jetzt im Reiter „Rettungskarten“ abfragen.' });
      void load();
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };
  const remove = async () => {
    if (!confirm('Link für die Kennzeichenabfrage entfernen? Danach ist die Abfrage in der App nicht mehr möglich.')) return;
    await api.del('/admin/plate').catch(() => {});
    setUrl('');
    setOwner('');
    setSaved(false);
    setMsg({ ok: true, text: 'Entfernt. Tipp: den Link auch bei feuerwehrapp.at unter „Token verwalten“ deaktivieren.' });
  };

  return (
    <div className="card stack">
      <h3><KeyRound /> Kennzeichenabfrage (feuerwehrapp.at)</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Bei feuerwehrapp.at angemeldet unter „Token verwalten“ einen Teilungs-Link erstellen und hier einfügen.
        Alle angemeldeten Kameraden können dann im Reiter „Rettungskarten“ Kennzeichen abfragen. Die Abfragen laufen bei
        feuerwehrapp.at im Namen dessen, der den Link erstellt hat – die App merkt sich zusätzlich, wer den Link geöffnet hat.
      </p>
      <form className="stack" style={{ gap: 8 }} onSubmit={e => { e.preventDefault(); void save(); }}>
        <label className="small" htmlFor="plate-url" style={{ fontWeight: 600 }}>Teilungs-Link</label>
        <input id="plate-url" className="input small" type="url" value={url} onChange={e => { setUrl(e.target.value); setMsg(null); }}
          placeholder="https://www.feuerwehrapp.at/…" autoComplete="off" autoCapitalize="off" spellCheck={false} />
        <label className="small" htmlFor="plate-owner" style={{ fontWeight: 600 }}>Erstellt von (wird beim Abfragen angezeigt)</label>
        <input id="plate-owner" className="input small" value={owner} onChange={e => setOwner(e.target.value)} placeholder="z. B. Kommandant Max Muster" />
        <label className="small" style={{ fontWeight: 600 }}>Wer darf abfragen?</label>
        <div className="chips">
          <button type="button" className="chip" aria-pressed={!groups.length} onClick={() => setGroups([])}>Alle</button>
          {allGroups.map(g => (
            <button key={g.id} type="button" className="chip" aria-pressed={groups.includes(g.id)}
              onClick={() => setGroups(l => (l.includes(g.id) ? l.filter(x => x !== g.id) : [...l, g.id]))}>{g.name}</button>
          ))}
        </div>
        <span className="small muted">Admins dürfen immer. Tipp: z. B. eine Gruppe „Einsatzleitung“ anlegen und nur diese freigeben.</span>
        <div className="btn-row">
          <button className="btn secondary" disabled={!url.trim()}>Speichern</button>
          {saved && <button type="button" className="btn ghost" style={{ color: 'var(--red-ink)' }} onClick={() => void remove()}>Entfernen</button>}
        </div>
      </form>
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
      {saved && (
        <button type="button" className="link small" style={{ alignSelf: 'flex-start' }} onClick={() => setShowLog(s => !s)}>
          {showLog ? 'Protokoll ausblenden' : `Wer hat abgefragt? (${log.length})`}
        </button>
      )}
      {showLog && (
        <div className="list" style={{ boxShadow: 'none', border: '1px solid var(--line)', maxHeight: 260, overflowY: 'auto' }}>
          {log.map((l, i) => (
            <div key={i} className="list-item" style={{ cursor: 'default' }}>
              <span className="grow" style={{ flex: 1 }}>{l.name}</span>
              <span className="small muted">{formatDateTime(l.at)}</span>
            </div>
          ))}
          {!log.length && <div className="empty">Noch keine Abfragen.</div>}
        </div>
      )}
    </div>
  );
}

/** Admin: Offline-Freigabe, Feuerwehr-Paket, ergänzte Fahrzeuge, Link-Prüfung */
export function RescueAdminCard() {
  const toError = useApiError();
  const [pack, setPack] = useState<RescuePack | null>(null);
  const [custom, setCustom] = useState<RescueSheet[]>([]);
  const [makes, setMakes] = useState<{ id: string; name: string }[]>([]);
  const [editing, setEditing] = useState<Partial<RescueSheet> | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [check, setCheck] = useState<{ done: number; total: number; broken: { url: string; reason: string; title: string }[] } | null>(null);
  const [checking, setChecking] = useState<AbortController | null>(null);

  const loadCustom = () => api.get<RescueSheet[]>('/rk/custom').then(setCustom).catch(() => {});
  useEffect(() => {
    api.get<RescuePack>('/rk/pack').then(setPack).catch(() => {});
    void loadCustom();
    loadRescueData().then(d => setMakes(d.makes.filter(m => !m.id.startsWith('x-')))).catch(() => {});
  }, []);

  const savePack = async (next: RescuePack) => {
    setPack(next);
    try {
      setPack(await api.put<RescuePack>('/admin/rk-pack', next));
      setMsg({ ok: true, text: 'Gespeichert.' });
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };

  const toggleInApp = () => {
    if (!pack) return;
    if (!pack.inApp && !confirm(
      'Rettungskarten über unseren Server in der App anzeigen?\n\nAchtung: Einige Hersteller verbieten das ausdrücklich ohne schriftliche '
      + 'Genehmigung (z. B. Audi: „Übermittlung … Weitergabe … untersagt“, Mercedes: „nicht auf anderen Web-Sites verwenden“). '
      + 'Ausgeschaltet öffnet die App die Rettungskarte im Original beim Hersteller (auch als PDF am Handy). '
      + 'Nur einschalten, wenn Genehmigungen vorliegen oder die Feuerwehr das verantworten möchte (siehe docs/RETTUNGSKARTEN.md).',
    )) return;
    void savePack({ ...pack, inApp: !pack.inApp, offline: pack.inApp ? false : pack.offline });
  };

  const toggleOffline = () => {
    if (!pack) return;
    if (!pack.offline && !confirm(
      'Offline-Speicherung erlauben?\n\nDie Rettungskarten gehören den Herstellern. Gespeicherte Kopien auf den Handys sind rechtlich '
      + 'nicht eindeutig geklärt (siehe docs/RETTUNGSKARTEN.md – Anfrage an Euro NCAP / LFV empfohlen). Nur einschalten, '
      + 'wenn die Feuerwehr das verantworten möchte.',
    )) return;
    void savePack({ ...pack, offline: !pack.offline });
  };

  const runCheck = async () => {
    const data = await loadRescueData();
    const items = data.sheets.map(s => ({ url: s.url, title: [data.makeById.get(s.make)?.name, s.model, s.variant].filter(Boolean).join(' ') }));
    const ctrl = new AbortController();
    setChecking(ctrl);
    const state = { done: 0, total: items.length, broken: [] as { url: string; reason: string; title: string }[] };
    setCheck({ ...state });
    for (let i = 0; i < items.length && !ctrl.signal.aborted; i += 40) {
      const batch = items.slice(i, i + 40);
      try {
        const res = await api.post<{ url: string; ok: boolean; reason: string }[]>('/rk/check', { urls: batch.map(b => b.url) });
        res.forEach((r, j) => { if (!r.ok) state.broken.push({ url: r.url, reason: r.reason, title: batch[j]?.title ?? r.url }); });
      } catch (err) {
        setMsg({ ok: false, text: toError(err) });
        break;
      }
      state.done = Math.min(items.length, i + 40);
      setCheck({ ...state, broken: [...state.broken] });
    }
    setChecking(null);
  };

  if (!pack) return null;
  return (
    <div className="card stack">
      <h3><CarFront /> Rettungskarten</h3>

      <label className="check">
        <input type="checkbox" checked={pack.inApp} onChange={toggleInApp} /> In der App anzeigen (über unseren Server)
      </label>
      <p className="small muted" style={{ margin: 0 }}>
        Ausgeschaltet (empfohlen, bis Genehmigungen vorliegen): Die App öffnet die Rettungskarte im Original beim Hersteller.
      </p>
      <label className="check" style={!pack.inApp ? { opacity: 0.5 } : undefined}>
        <input type="checkbox" checked={pack.offline} disabled={!pack.inApp} onChange={toggleOffline} /> Offline-Speicherung am Handy erlauben
      </label>
      <p className="small muted" style={{ margin: 0 }}>
        Nur zusammen mit der Anzeige in der App. Eingeschaltet können Kameraden Karten merken und Pakete laden;
        beim Ausschalten werden gespeicherte Karten auf den Geräten wieder entfernt.
      </p>

      {pack.offline && (
        <div className="stack" style={{ gap: 8 }}>
          <div style={{ fontWeight: 600 }}>Feuerwehr-Paket (für alle zum Offline-Laden)</div>
          <div className="chips">
            {(Object.keys(DRIVES) as Drive[]).map(d => (
              <button key={d} className="chip" aria-pressed={pack.drives.includes(d)}
                onClick={() => void savePack({ ...pack, drives: pack.drives.includes(d) ? pack.drives.filter(x => x !== d) : [...pack.drives, d] })}>
                {DRIVES[d]}
              </button>
            ))}
          </div>
          <div className="row">
            <label className="small" htmlFor="pack-from">ab Baujahr</label>
            <input id="pack-from" className="input small" style={{ width: 100 }} inputMode="numeric" maxLength={4}
              defaultValue={pack.from ?? ''} onBlur={e => void savePack({ ...pack, from: Number(e.target.value) || null })} />
          </div>
          <select className="input small" value="" aria-label="Hersteller zum Paket hinzufügen"
            onChange={e => e.target.value && void savePack({ ...pack, makes: [...new Set([...pack.makes, e.target.value])] })}>
            <option value="">{pack.makes.length ? 'Weiteren Hersteller hinzufügen …' : 'Nur bestimmte Hersteller? (sonst alle)'}</option>
            {makes.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          {pack.makes.length > 0 && (
            <div className="chips">
              {pack.makes.map(id => (
                <button key={id} className="chip" aria-pressed onClick={() => void savePack({ ...pack, makes: pack.makes.filter(x => x !== id) })}>
                  {makes.find(m => m.id === id)?.name ?? id} ✕
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="row" style={{ marginTop: 6 }}>
        <div className="grow" style={{ fontWeight: 600 }}>Ergänzte Fahrzeuge ({custom.length})</div>
        <button className="btn small" onClick={() => setEditing({ drives: [] })}><Plus /> Ergänzen</button>
      </div>
      {custom.length > 0 && (
        <div className="list" style={{ boxShadow: 'none', border: '1px solid var(--line)' }}>
          {custom.map(c => (
            <button key={c.id} className="list-item" onClick={() => setEditing(c)}>
              <span className="grow" style={{ flex: 1, minWidth: 0 }}>
                <div className="title">{c.make} {c.model} {c.variant}</div>
                <div className="sub">{[c.from && `ab ${c.from}`, c.to && `bis ${c.to}`, ...c.drives.filter(d => d !== 'V').map(d => DRIVES[d])].filter(Boolean).join(' · ')}</div>
              </span>
              <Pencil size={16} className="chev" />
            </button>
          ))}
        </div>
      )}

      <div className="row" style={{ marginTop: 6 }}>
        <div className="grow">
          <div style={{ fontWeight: 600 }}>Links prüfen</div>
          <div className="small muted">Prüft, ob alle Rettungskarten noch erreichbar sind (dauert einige Minuten).</div>
        </div>
        {checking
          ? <button className="btn small ghost" onClick={() => checking.abort()}>Stopp</button>
          : <button className="btn small secondary" onClick={() => void runCheck()}><LinkIcon size={16} /> Prüfen</button>}
      </div>
      {check && (
        <div className="stack" style={{ gap: 6 }}>
          <div className="progress"><div style={{ width: `${(check.done / Math.max(1, check.total)) * 100}%` }} /></div>
          <div className="small">{check.done} / {check.total} geprüft · {check.broken.length} nicht erreichbar</div>
          {check.broken.length > 0 && (
            <div className="list" style={{ boxShadow: 'none', border: '1px solid var(--line)', maxHeight: 240, overflowY: 'auto' }}>
              {check.broken.map(b => (
                <div key={b.url} className="list-item" style={{ cursor: 'default' }}>
                  <span className="grow" style={{ flex: 1, minWidth: 0 }}>
                    <div className="title">{b.title}</div>
                    <div className="sub">{b.reason}</div>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}

      {editing && <CustomSheet value={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void loadCustom(); }} />}
    </div>
  );
}

function CustomSheet({ value, onClose, onSaved }: { value: Partial<RescueSheet>; onClose: () => void; onSaved: () => void }) {
  const toError = useApiError();
  const [v, setV] = useState<Partial<RescueSheet>>(value);
  const [error, setError] = useState('');
  const set = (patch: Partial<RescueSheet>) => setV(x => ({ ...x, ...patch }));

  const save = async () => {
    try {
      if (value.id) await api.put(`/rk/custom/${value.id}`, v);
      else await api.post('/rk/custom', v);
      onSaved();
    } catch (err) {
      setError(toError(err));
    }
  };
  const remove = async () => {
    if (!value.id || !confirm('Dieses ergänzte Fahrzeug löschen?')) return;
    await api.del(`/rk/custom/${value.id}`).catch(() => {});
    onSaved();
  };
  const drives = v.drives ?? [];

  return (
    <Sheet onClose={onClose}>
      <form className="stack" onSubmit={e => { e.preventDefault(); void save(); }}>
        <h2>{value.id ? 'Fahrzeug bearbeiten' : 'Fahrzeug ergänzen'}</h2>
        <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
          <div className="field grow"><label htmlFor="c-make">Hersteller</label><input id="c-make" className="input" value={v.make ?? ''} onChange={e => set({ make: e.target.value })} /></div>
          <div className="field grow"><label htmlFor="c-model">Modell</label><input id="c-model" className="input" value={v.model ?? ''} onChange={e => set({ model: e.target.value })} /></div>
        </div>
        <div className="field"><label htmlFor="c-variant">Variante / Generation (optional)</label><input id="c-variant" className="input" value={v.variant ?? ''} onChange={e => set({ variant: e.target.value })} /></div>
        <div className="row" style={{ gap: 8 }}>
          <div className="field grow"><label htmlFor="c-from">Baujahr von</label><input id="c-from" className="input" inputMode="numeric" maxLength={4} value={v.from ?? ''} onChange={e => set({ from: Number(e.target.value) || null })} /></div>
          <div className="field grow"><label htmlFor="c-to">bis</label><input id="c-to" className="input" inputMode="numeric" maxLength={4} value={v.to ?? ''} onChange={e => set({ to: Number(e.target.value) || null })} /></div>
        </div>
        <div className="field">
          <label>Antrieb</label>
          <div className="chips">
            {[...HAZARD_DRIVES, 'V' as Drive].map(d => (
              <button key={d} type="button" className="chip" aria-pressed={drives.includes(d)}
                onClick={() => set({ drives: drives.includes(d) ? drives.filter(x => x !== d) : [...drives, d] })}>{DRIVES[d]}</button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="c-url">Adresse der Rettungskarte (PDF beim Hersteller)</label>
          <input id="c-url" className="input" type="url" value={v.url ?? ''} onChange={e => set({ url: e.target.value })} placeholder="https://…pdf" autoCapitalize="off" spellCheck={false} />
        </div>
        <div className="field"><label htmlFor="c-note">Notiz (optional)</label><input id="c-note" className="input" value={v.note ?? ''} onChange={e => set({ note: e.target.value })} /></div>
        <div className="msg error">{error}</div>
        <button className="btn">Speichern</button>
        {value.id && <button type="button" className="btn ghost" style={{ color: 'var(--red-ink)' }} onClick={() => void remove()}><Trash2 /> Löschen</button>}
      </form>
    </Sheet>
  );
}
