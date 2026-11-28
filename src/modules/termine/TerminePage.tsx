import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Clock, MapPin, Navigation, Pencil, Plus, Trash2 } from 'lucide-react';
import { EVENT_CATEGORIES, type EventItem } from '../../../shared/types';
import { api, getCached } from '../../lib/api';
import { openNavigation, placeFromText } from '../../lib/geo';
import { useApiError, useAuth } from '../../auth';
import { Sheet } from '../../components/Sheet';
import { downloadIcs } from './ics';

const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
const fmtMonth = new Intl.DateTimeFormat('de-AT', { month: 'long', year: 'numeric' });
const fmtWeekday = new Intl.DateTimeFormat('de-AT', { weekday: 'short' });
const fmtDate = new Intl.DateTimeFormat('de-AT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtTime = new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit' });
const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

function timeText(e: EventItem): string {
  if (e.allDay) {
    return e.endsAt && !sameDay(e.startsAt, e.endsAt) ? `ganztägig bis ${fmtDate.format(e.endsAt)}` : 'ganztägig';
  }
  const start = fmtTime.format(e.startsAt);
  if (!e.endsAt) return `${start} Uhr`;
  return sameDay(e.startsAt, e.endsAt)
    ? `${start} – ${fmtTime.format(e.endsAt)} Uhr`
    : `${start} Uhr bis ${fmtDate.format(e.endsAt)}, ${fmtTime.format(e.endsAt)} Uhr`;
}

export function TerminePage() {
  const { me } = useAuth();
  const toError = useApiError();
  const isAdmin = me?.role === 'admin';
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [past, setPast] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<EventItem | null>(null);
  const [editing, setEditing] = useState<EventItem | 'new' | null>(null);

  const load = useCallback(() => {
    // fester Speicherschlüssel, damit der Offline-Stand auch am nächsten Tag noch da ist
    getCached<EventItem[]>(`/events?from=${startOfToday()}${past ? '&past=1' : ''}`, past ? 'events-past' : 'events')
      .then(r => { setEvents(r.data); setError(''); })
      .catch(err => setError(toError(err)));
  }, [past, toError]);

  useEffect(load, [load]);

  // Kommende Termine aufsteigend; vergangene darunter, neueste zuerst
  const { upcoming, earlier } = useMemo(() => {
    const today = startOfToday();
    const all = events ?? [];
    const group = (list: EventItem[]) => {
      const map = new Map<string, EventItem[]>();
      for (const e of list) map.set(fmtMonth.format(e.startsAt), [...(map.get(fmtMonth.format(e.startsAt)) ?? []), e]);
      return [...map];
    };
    return {
      upcoming: group(all.filter(e => (e.endsAt ?? e.startsAt) >= today)),
      earlier: group(all.filter(e => (e.endsAt ?? e.startsAt) < today).reverse()),
    };
  }, [events]);
  const groups = past ? [...upcoming, ...earlier.map(([m, l]) => [`Vergangen · ${m}`, l] as [string, EventItem[]])] : upcoming;

  return (
    <div className="stack">
      <div className="row">
        <h2 className="page-title grow" style={{ margin: 0 }}>Termine</h2>
        {isAdmin && <button className="btn small" onClick={() => setEditing('new')}><Plus /> Neu</button>}
      </div>
      <div className="chips">
        <button className="chip" aria-pressed={!past} onClick={() => setPast(false)}>Kommende</button>
        <button className="chip" aria-pressed={past} onClick={() => setPast(true)}>Mit vergangenen</button>
      </div>

      {error && <div className="banner red">{error}</div>}
      {events && !groups.length && (
        <div className="empty">Keine Termine eingetragen.{isAdmin ? ' Mit „Neu“ legst du den ersten an.' : ''}</div>
      )}

      {groups.map(([month, list]) => (
        <div key={month} className="stack" style={{ gap: 8 }}>
          <h3 className="small muted" style={{ margin: '4px 0 0', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{month}</h3>
          <div className="list">
            {list.map(e => {
              const isPast = (e.endsAt ?? e.startsAt) < startOfToday();
              return (
                <button key={e.id} className="list-item" style={isPast ? { opacity: 0.55 } : undefined} onClick={() => setSelected(e)}>
                  <span className="date-badge">
                    <span>{fmtWeekday.format(e.startsAt)}</span>
                    <b>{new Date(e.startsAt).getDate()}</b>
                  </span>
                  <span className="grow" style={{ flex: 1, minWidth: 0 }}>
                    <div className="title">{e.title}</div>
                    <div className="sub">{timeText(e)}{e.location ? ` · ${e.location}` : ''}</div>
                  </span>
                  <span className={`badge cat-${EVENT_CATEGORIES.indexOf(e.category as never)}`}>{e.category}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {selected && (
        <EventSheet
          event={selected}
          isAdmin={isAdmin}
          onClose={() => setSelected(null)}
          onEdit={() => { setEditing(selected); setSelected(null); }}
          onDeleted={() => { setSelected(null); load(); }}
        />
      )}
      {editing && (
        <EditSheet event={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      )}
    </div>
  );
}

function EventSheet({ event: e, isAdmin, onClose, onEdit, onDeleted }: {
  event: EventItem; isAdmin: boolean; onClose: () => void; onEdit: () => void; onDeleted: () => void;
}) {
  const toError = useApiError();
  const [error, setError] = useState('');
  const remove = async () => {
    if (!confirm(`Termin „${e.title}“ löschen?`)) return;
    try {
      await api.del(`/events/${e.id}`);
      onDeleted();
    } catch (err) {
      setError(toError(err));
    }
  };
  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <span className={`badge cat-${EVENT_CATEGORIES.indexOf(e.category as never)}`} style={{ alignSelf: 'flex-start' }}>{e.category}</span>
        <h2>{e.title}</h2>
        <div>
          <div className="kv"><span className="k"><Clock size={14} /> Wann</span><span className="v">{fmtDate.format(e.startsAt)}<br />{timeText(e)}</span></div>
          {e.location && <div className="kv"><span className="k"><MapPin size={14} /> Wo</span><span className="v">{e.location}</span></div>}
        </div>
        {e.description && <div className="explain prose">{e.description}</div>}
        <div className="btn-row">
          <button className="btn secondary" onClick={() => downloadIcs(e)}><CalendarPlus /> In Kalender</button>
          {e.location && <button className="btn secondary" onClick={() => openNavigation(placeFromText(e.location), false)}><Navigation /> Hinfahren</button>}
        </div>
        {isAdmin && (
          <div className="btn-row">
            <button className="btn ghost" onClick={onEdit}><Pencil /> Bearbeiten</button>
            <button className="btn ghost" style={{ color: 'var(--red-ink)' }} onClick={() => void remove()}><Trash2 /> Löschen</button>
          </div>
        )}
        <div className="msg error">{error}</div>
        <div className="small muted">Eingetragen von {e.createdBy}</div>
      </div>
    </Sheet>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const toDateInput = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const toTimeInput = (ms: number) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
/** Datum + Uhrzeit aus den Eingabefeldern als Ortszeit */
const combine = (date: string, time: string) => new Date(`${date}T${time || '00:00'}`).getTime();

function EditSheet({ event, onClose, onSaved }: { event: EventItem | null; onClose: () => void; onSaved: () => void }) {
  const toError = useApiError();
  const tomorrow = startOfToday() + 86400000 + 19 * 3600000; // Vorschlag: morgen 19:00
  const [title, setTitle] = useState(event?.title ?? '');
  const [category, setCategory] = useState(event?.category ?? 'Übung');
  const [allDay, setAllDay] = useState(event?.allDay ?? false);
  const [date, setDate] = useState(toDateInput(event?.startsAt ?? tomorrow));
  const [start, setStart] = useState(toTimeInput(event?.startsAt ?? tomorrow));
  const [endDate, setEndDate] = useState(event?.endsAt ? toDateInput(event.endsAt) : '');
  const [end, setEnd] = useState(event?.endsAt && !event.allDay ? toTimeInput(event.endsAt) : '');
  const [location, setLocation] = useState(event?.location ?? 'Gerätehaus');
  const [description, setDescription] = useState(event?.description ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!title.trim()) return setError('Bitte einen Titel eingeben.');
    if (!date) return setError('Bitte ein Datum wählen.');
    const startsAt = combine(date, allDay ? '00:00' : start);
    let endsAt: number | null = null;
    if (allDay) endsAt = endDate && endDate !== date ? combine(endDate, '00:00') : null;
    else if (end) endsAt = combine(endDate || date, end);
    else if (endDate) return setError('Bitte auch die Ende-Uhrzeit angeben (oder das Ende-Datum leeren).');
    if (endsAt !== null && endsAt < startsAt) return setError('Das Ende liegt vor dem Beginn.');
    setBusy(true);
    try {
      const payload = { title, category, allDay, startsAt, endsAt, location, description };
      if (event) await api.put(`/events/${event.id}`, payload);
      else await api.post('/events', payload);
      onSaved();
    } catch (err) {
      setError(toError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet onClose={onClose}>
      <form className="stack" onSubmit={e => { e.preventDefault(); void save(); }}>
        <h2>{event ? 'Termin bearbeiten' : 'Neuer Termin'}</h2>
        <div className="field"><label htmlFor="ev-title">Titel</label>
          <input id="ev-title" className="input" value={title} onChange={e => setTitle(e.target.value)} placeholder="z. B. Monatsübung Atemschutz" maxLength={120} />
        </div>
        <div className="field"><label htmlFor="ev-cat">Art</label>
          <select id="ev-cat" className="input" value={category} onChange={e => setCategory(e.target.value)}>
            {EVENT_CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
        </div>
        <label className="check"><input type="checkbox" checked={allDay} onChange={e => setAllDay(e.target.checked)} /> Ganztägig</label>
        <div className="row">
          <div className="field grow"><label htmlFor="ev-date">Datum</label>
            <input id="ev-date" className="input" type="date" value={date} onChange={e => setDate(e.target.value)} />
          </div>
          {!allDay && (
            <div className="field" style={{ width: 120 }}><label htmlFor="ev-start">Beginn</label>
              <input id="ev-start" className="input" type="time" value={start} onChange={e => setStart(e.target.value)} />
            </div>
          )}
        </div>
        <div className="row">
          <div className="field grow"><label htmlFor="ev-enddate">{allDay ? 'Bis (optional)' : 'Ende-Datum (optional)'}</label>
            <input id="ev-enddate" className="input" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
          </div>
          {!allDay && (
            <div className="field" style={{ width: 120 }}><label htmlFor="ev-end">Ende</label>
              <input id="ev-end" className="input" type="time" value={end} onChange={e => setEnd(e.target.value)} />
            </div>
          )}
        </div>
        <div className="field"><label htmlFor="ev-loc">Ort</label>
          <input id="ev-loc" className="input" value={location} onChange={e => setLocation(e.target.value)} maxLength={200} />
        </div>
        <div className="field"><label htmlFor="ev-desc">Beschreibung (optional)</label>
          <textarea id="ev-desc" className="input" rows={4} value={description} onChange={e => setDescription(e.target.value)} maxLength={2000}
            placeholder="z. B. Treffpunkt, Ausrüstung, Ansprechperson" />
        </div>
        <div className="msg error">{error}</div>
        <button className="btn" disabled={busy}>{busy ? 'Speichert …' : 'Speichern'}</button>
      </form>
    </Sheet>
  );
}
