import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, BellOff, CalendarPlus, ChevronLeft, ChevronRight, Clock, Copy, MapPin, Navigation, Pencil, Plus, Printer, Trash2, Users } from 'lucide-react';
import { EVENT_CATEGORIES, type EventItem, type Group } from '../../../shared/types';
import { pushState, enablePush, type PushState } from '../../lib/push';
import { api, getCached } from '../../lib/api';
import { openNavigation, placeFromText } from '../../lib/geo';
import { useApiError, useAuth } from '../../auth';
import { Sheet } from '../../components/Sheet';
import { downloadIcs } from './ics';
import { MAX_SERIES, repeatLabel, seriesStarts, type Repeat } from './series';
import { CsvImportCard } from './ImportTools';

const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
const yearStart = (y: number) => new Date(y, 0, 1).getTime();
const fmtMonth = new Intl.DateTimeFormat('de-AT', { month: 'long', year: 'numeric' });
const fmtWeekday = new Intl.DateTimeFormat('de-AT', { weekday: 'short' });
const fmtDate = new Intl.DateTimeFormat('de-AT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtShort = new Intl.DateTimeFormat('de-AT', { weekday: 'short', day: '2-digit', month: '2-digit' });
const fmtTime = new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit' });
const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();
const catClass = (c: string) => `badge cat-${EVENT_CATEGORIES.indexOf(c as never)}`;
const dayStart = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** Abstand zum Termin in Tagen als kurzer Hinweis ("heute", "morgen", "in 5 Tagen") */
function soonText(e: EventItem, today: number): string {
  const days = Math.round((dayStart(e.startsAt) - today) / 86400000);
  if (days < 0) return 'läuft';
  if (days === 0) return 'heute';
  if (days === 1) return 'morgen';
  return days <= 60 ? `in ${days} Tagen` : '';
}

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

type View = { mode: 'upcoming' } | { mode: 'year'; year: number };
type GroupInfo = { groups: Group[]; mine: string[] };

/** Für wen ist der Termin? Leer = alle */
function audience(e: EventItem, info: GroupInfo | null): string {
  if (!e.groups?.length) return '';
  // in der Reihenfolge der Gruppenliste (1. Zug, 2. Zug, …), nicht in Speicher-Reihenfolge
  return (info?.groups ?? []).filter(g => e.groups!.includes(g.id)).map(g => g.name).join(', ');
}
/** Vorlage für das Formular: bestehender Termin (bearbeiten) oder Vorschlag (neu/duplizieren) */
type Editing = { event: EventItem; isNew: boolean } | 'new';

export function TerminePage() {
  const { me } = useAuth();
  const toError = useApiError();
  const isAdmin = me?.role === 'admin';
  const [view, setView] = useState<View>({ mode: 'upcoming' });
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<EventItem | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [printing, setPrinting] = useState(false);
  const [groupInfo, setGroupInfo] = useState<GroupInfo | null>(null);
  const [onlyMine, setOnlyMine] = useState(() => {
    try { return localStorage.getItem('ffs-termine-mine') === '1'; } catch { return false; }
  });
  const [push, setPush] = useState<PushState | null>(null);
  // Rückmeldung nach „Push sofort versenden“
  const [notice, setNotice] = useState('');

  useEffect(() => {
    getCached<GroupInfo>('/groups', 'groups').then(r => setGroupInfo(r.data)).catch(() => {});
    pushState().then(setPush).catch(() => {});
  }, []);
  const toggleMine = () => setOnlyMine(v => {
    try { localStorage.setItem('ffs-termine-mine', v ? '0' : '1'); } catch { /* egal */ }
    return !v;
  });

  const load = useCallback(() => {
    // feste Speicherschlüssel, damit der Offline-Stand erhalten bleibt
    const req = view.mode === 'upcoming'
      ? getCached<EventItem[]>(`/events?from=${startOfToday()}`, 'events')
      : getCached<EventItem[]>(`/events?from=${yearStart(view.year)}&to=${yearStart(view.year + 1)}`, `events-${view.year}`);
    req.then(r => { setEvents(r.data); setError(''); }).catch(err => setError(toError(err)));
  }, [view, toError]);

  useEffect(load, [load]);

  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done);
    const t = setTimeout(() => window.print(), 100);
    return () => { clearTimeout(t); window.removeEventListener('afterprint', done); };
  }, [printing]);

  const visible = useMemo(() => {
    if (!onlyMine || !groupInfo) return events ?? [];
    return (events ?? []).filter(e => !e.groups?.length || e.groups.some(g => groupInfo.mine.includes(g)));
  }, [events, onlyMine, groupInfo]);

  const groups = useMemo(() => {
    const map = new Map<string, EventItem[]>();
    for (const e of visible) {
      const key = fmtMonth.format(e.startsAt);
      map.set(key, [...(map.get(key) ?? []), e]);
    }
    return [...map];
  }, [visible]);

  const year = view.mode === 'year' ? view.year : new Date().getFullYear();
  const today = startOfToday();
  // nächster anstehender Termin bekommt den Hinweis "in X Tagen"
  const nextId = visible.find(e => (e.endsAt ?? e.startsAt) >= today)?.id;
  const myGroups = groupInfo ? groupInfo.groups.filter(g => groupInfo.mine.includes(g.id)).map(g => g.name).join(', ') : '';

  return (
    <div className="stack">
      <div className="page-head">
        <h2 className="page-title">Termine</h2>
        {isAdmin && <button className="btn small" onClick={() => setEditing('new')}><Plus /> Neu</button>}
      </div>
      {notice && <div className={`banner ${notice.includes('niemand') ? 'orange' : 'green'}`} role="status" onClick={() => setNotice('')}>{notice}</div>}
      <div className="segmented" role="group" aria-label="Ansicht">
        <button aria-pressed={view.mode === 'upcoming'} onClick={() => setView({ mode: 'upcoming' })}>Kommende</button>
        <button aria-pressed={view.mode === 'year'} onClick={() => setView({ mode: 'year', year })}>Jahresplan</button>
        <button aria-pressed={false} onClick={() => { location.hash = 'uebungsplan'; }}>Übungsplan</button>
      </div>
      {/* Kameraden bekommen ohnehin nur Termine für alle und für ihre Gruppen – der Schalter ist nur für Admins sinnvoll */}
      {isAdmin && groupInfo && groupInfo.mine.length > 0 && (
        <label className="toggle-row">
          <Users aria-hidden="true" />
          <span className="grow">
            <b>Nur meine Gruppen</b>
            <small>{myGroups || 'Termine für alle bleiben sichtbar'}</small>
          </span>
          <input type="checkbox" role="switch" className="switch" checked={onlyMine} onChange={toggleMine} />
        </label>
      )}

      {push === 'off' && (
        <div className="banner orange stack" style={{ gap: 8 }}>
          <div><Bell size={15} style={{ verticalAlign: '-2px' }} /> Erinnerungen an Termine aufs Handy bekommen?</div>
          <button className="btn small" onClick={() => void enablePush().then(setPush).catch(() => {})}>Benachrichtigungen einschalten</button>
        </div>
      )}

      {view.mode === 'year' && (
        <div className="card stack" style={{ gap: 10 }}>
          <div className="row">
            <button className="btn ghost small" aria-label="Vorheriges Jahr" onClick={() => setView({ mode: 'year', year: view.year - 1 })}><ChevronLeft /></button>
            <div className="grow center display" style={{ fontSize: 28 }}>{view.year}</div>
            <button className="btn ghost small" aria-label="Nächstes Jahr" onClick={() => setView({ mode: 'year', year: view.year + 1 })}><ChevronRight /></button>
          </div>
          <div className="small muted center">{events ? `${events.length} Termine` : 'Lade …'}</div>
          <div className="btn-row">
            <button className="btn secondary" disabled={!events?.length} onClick={() => setPrinting(true)}><Printer /> Drucken</button>
            <button className="btn secondary" disabled={!events?.length} title="Alle Termine des Jahres in den Kalender übernehmen" onClick={() => events && downloadIcs(events, `FF Sirnitz Termine ${view.year}`)}>
              {/* kurz, damit es bei 360 px einzeilig bleibt */}
              <CalendarPlus /> In Kalender
            </button>
          </div>
        </div>
      )}

      {error && <div className="banner red">{error}</div>}
      {events && !groups.length && (
        <div className="empty">
          {view.mode === 'year' ? `Für ${view.year} sind noch keine Termine eingetragen.` : 'Keine kommenden Termine.'}
          {isAdmin ? ' Mit „Neu“ legst du Termine an – auch als Serie (z. B. jeden 1. Freitag).' : ''}
        </div>
      )}

      {groups.map(([month, list]) => (
        <div key={month} className="stack" style={{ gap: 8 }}>
          <h3 className="section-head">{month} <span className="count">{list.length} {list.length === 1 ? 'Termin' : 'Termine'}</span></h3>
          <div className="list">
            {list.map(e => {
              const isPast = (e.endsAt ?? e.startsAt) < today;
              const who = audience(e, groupInfo);
              const soon = e.id === nextId ? soonText(e, today) : '';
              return (
                <button key={e.id} className={`list-item${isPast ? ' past' : ''}`} onClick={() => setSelected(e)}>
                  <span className="date-badge">
                    <span>{fmtWeekday.format(e.startsAt).replace('.', '')}</span>
                    <b>{new Date(e.startsAt).getDate()}</b>
                  </span>
                  <span className="grow" style={{ flex: 1, minWidth: 0 }}>
                    <div className="title">{e.title}</div>
                    <div className="sub num">{timeText(e)}{e.location ? ` · ${e.location}` : ''}</div>
                    <div className="meta">
                      <span className={catClass(e.category)}>{e.category}</span>
                      {soon && <span className="soon">{soon}</span>}
                      {who && <span className="group-chip" title={who}><Users aria-hidden="true" /><span>{who}</span></span>}
                      {e.silent && <span className="group-chip" title="Nur im Kalender – niemand wird benachrichtigt"><BellOff aria-hidden="true" /><span>ohne Erinnerung</span></span>}
                    </div>
                  </span>
                  <ChevronRight className="chev" />
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {isAdmin && <CsvImportCard year={year} groups={groupInfo?.groups ?? []} onDone={load} />}

      {selected && (
        <EventSheet
          event={selected}
          who={audience(selected, groupInfo)}
          isAdmin={isAdmin}
          onClose={() => setSelected(null)}
          onEdit={() => { setEditing({ event: selected, isNew: false }); setSelected(null); }}
          onDuplicate={() => { setEditing({ event: selected, isNew: true }); setSelected(null); }}
          onDeleted={() => { setSelected(null); load(); }}
        />
      )}
      {editing && (
        <EditSheet editing={editing} groups={groupInfo?.groups ?? []} onClose={() => setEditing(null)} onSaved={msg => { setEditing(null); setNotice(msg ?? ''); load(); }} />
      )}
      {printing && events && view.mode === 'year' && createPortal(<PrintPlan year={view.year} events={events} />, document.body)}
    </div>
  );
}

function EventSheet({ event: e, who, isAdmin, onClose, onEdit, onDuplicate, onDeleted }: {
  event: EventItem; who: string; isAdmin: boolean; onClose: () => void; onEdit: () => void; onDuplicate: () => void; onDeleted: () => void;
}) {
  const toError = useApiError();
  const [error, setError] = useState('');
  const remove = async () => {
    if (!confirm(`Termin „${e.title}“ am ${fmtShort.format(e.startsAt)} löschen?`)) return;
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
        <div className="stack" style={{ gap: 6 }}>
          <span className={catClass(e.category)} style={{ alignSelf: 'flex-start' }}>{e.category}</span>
          <h2>{e.title}</h2>
        </div>
        <div>
          <div className="kv"><span className="k"><Clock size={14} /> Wann</span><span className="v">{fmtDate.format(e.startsAt)}<br />{timeText(e)}</span></div>
          {e.location && <div className="kv"><span className="k"><MapPin size={14} /> Wo</span><span className="v">{e.location}</span></div>}
          <div className="kv"><span className="k"><Users size={14} /> Für</span><span className="v">{who || 'Alle (Gesamtmannschaft)'}</span></div>
          {e.silent && <div className="kv"><span className="k"><BellOff size={14} /> Erinnerung</span><span className="v">keine – nur zur Info eingetragen</span></div>}
        </div>
        {e.description && <div className="explain prose">{e.description}</div>}
        <div className="btn-row">
          <button className="btn secondary" onClick={() => downloadIcs([e], e.title)}><CalendarPlus /> In Kalender</button>
          {e.location && <button className="btn secondary" onClick={() => openNavigation(placeFromText(e.location), false)}><Navigation /> Hinfahren</button>}
        </div>
        {isAdmin && (
          <>
            <div className="btn-row">
              <button className="btn ghost" onClick={onEdit}><Pencil /> Bearbeiten</button>
              <button className="btn ghost" onClick={onDuplicate}><Copy /> Duplizieren</button>
            </div>
            <button className="btn danger" onClick={() => void remove()}><Trash2 /> Löschen</button>
          </>
        )}
        <div className="msg error">{error}</div>
        <div className="small muted">Eingetragen von {e.createdBy}</div>
        <button type="button" className="btn ghost" onClick={onClose}>Schließen</button>
      </div>
    </Sheet>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const toDateInput = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const toTimeInput = (ms: number) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
/** Datum + Uhrzeit aus den Eingabefeldern als Ortszeit */
const combine = (date: string, time: string) => new Date(`${date}T${time || '00:00'}`).getTime();

const REPEATS: Repeat[] = ['none', 'weekly', 'biweekly', 'monthly-weekday', 'monthly-date', 'yearly'];

function EditSheet({ editing, groups, onClose, onSaved }: { editing: Editing; groups: Group[]; onClose: () => void; onSaved: (notice?: string) => void }) {
  const toError = useApiError();
  const tpl = editing === 'new' ? null : editing.event;
  const editId = editing !== 'new' && !editing.isNew ? editing.event.id : null; // null = neu anlegen
  const tomorrow = startOfToday() + 86400000 + 19 * 3600000; // Vorschlag: morgen 19:00
  const [title, setTitle] = useState(tpl?.title ?? '');
  const [category, setCategory] = useState(tpl?.category ?? 'Übung');
  const [allDay, setAllDay] = useState(tpl?.allDay ?? false);
  const [date, setDate] = useState(toDateInput(tpl?.startsAt ?? tomorrow));
  const [start, setStart] = useState(toTimeInput(tpl?.startsAt ?? tomorrow));
  const [endDate, setEndDate] = useState(tpl?.endsAt && !sameDay(tpl.startsAt, tpl.endsAt) ? toDateInput(tpl.endsAt) : '');
  const [end, setEnd] = useState(tpl?.endsAt && !tpl.allDay ? toTimeInput(tpl.endsAt) : '');
  const [location, setLocation] = useState(tpl?.location ?? 'Feuerwehrhaus');
  const [description, setDescription] = useState(tpl?.description ?? '');
  const [repeat, setRepeat] = useState<Repeat>('none');
  const [audienceIds, setAudienceIds] = useState<string[]>(tpl?.groups ?? []);
  // keine Gruppe gewählt (auch „Alle“ nicht) = nur im Kalender: alle sehen den Termin, niemand wird benachrichtigt
  const [silent, setSilent] = useState(!!tpl?.silent && !tpl.groups?.length);
  const [notifyNow, setNotifyNow] = useState(false);
  const [remindDays, setRemindDays] = useState(4);
  useEffect(() => {
    api.get<{ remindDays: number }>('/push/status').then(r => setRemindDays(r.remindDays)).catch(() => {});
  }, []);
  const toggleAudience = (id: string) => {
    const next = audienceIds.includes(id) ? audienceIds.filter(x => x !== id) : [...audienceIds, id];
    setAudienceIds(next);
    setSilent(!next.length); // letzte Gruppe abgewählt → keine Gruppe
  };
  const allSelected = !silent && !audienceIds.length;
  // „Alle“ antippen: an ↔ aus (aus = keine Gruppe, nur im Kalender)
  const toggleAll = () => { setAudienceIds([]); setSilent(allSelected); };
  // "Bis" folgt automatisch dem Jahresende des ersten Termins, bis man es selbst ändert
  const [untilInput, setUntilInput] = useState<string | null>(null);
  const until = untilInput ?? (date ? `${date.slice(0, 4)}-12-31` : '');
  const setUntil = (v: string) => setUntilInput(v);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const firstStart = date ? combine(date, allDay ? '00:00' : start) : NaN;
  const starts = useMemo(
    () => (repeat === 'none' || !Number.isFinite(firstStart) || !until ? [] : seriesStarts(new Date(firstStart), repeat, new Date(`${until}T00:00`))),
    [repeat, firstStart, until],
  );

  const save = async () => {
    if (!title.trim()) return setError('Bitte einen Titel eingeben.');
    if (!date) return setError('Bitte ein Datum wählen.');
    const startsAt = firstStart;
    let endsAt: number | null = null;
    if (allDay) endsAt = endDate && endDate !== date ? combine(endDate, '00:00') : null;
    else if (end) endsAt = combine(endDate || date, end);
    else if (endDate) return setError('Bitte auch die Ende-Uhrzeit angeben (oder das Ende-Datum leeren).');
    if (endsAt !== null && endsAt < startsAt) return setError('Das Ende liegt vor dem Beginn.');
    if (repeat !== 'none' && starts.length < 1) return setError('Das Wiederholungs-Ende liegt vor dem ersten Termin.');
    if (repeat !== 'none' && starts.length > 1 && !confirm(`${starts.length} Termine anlegen (${repeatLabel(repeat, new Date(startsAt))})?`)) return;
    setBusy(true);
    try {
      const payload = { title, category, allDay, startsAt, endsAt, location, description, groups: silent ? [] : audienceIds, silent, notifyNow: notifyNow && !silent };
      const r = editId ? await api.put<{ notified?: number }>(`/events/${editId}`, payload)
        : repeat !== 'none' ? await api.post<{ notified?: number }>('/events/series', { ...payload, starts })
          : await api.post<{ notified?: number }>('/events', payload);
      const n = r?.notified ?? 0;
      onSaved(!notifyNow || silent ? undefined
        : n > 0 ? `Gespeichert – Benachrichtigung an ${n} ${n === 1 ? 'Gerät' : 'Geräte'} gesendet.`
          : 'Gespeichert – aber noch niemand aus dieser Zielgruppe hat Benachrichtigungen eingeschaltet (bzw. der Termin liegt in der Vergangenheit).');
    } catch (err) {
      setError(toError(err));
    } finally {
      setBusy(false);
    }
  };

  const heading = editId ? 'Termin bearbeiten' : editing !== 'new' ? 'Termin duplizieren' : 'Neuer Termin';

  return (
    <Sheet onClose={onClose}>
      <form className="stack" onSubmit={e => { e.preventDefault(); void save(); }}>
        <h2>{heading}</h2>
        <div className="field"><label htmlFor="ev-title">Titel</label>
          <input id="ev-title" className="input" value={title} onChange={e => setTitle(e.target.value)} placeholder="z. B. Monatsübung Atemschutz" maxLength={120} />
        </div>
        <div className="field"><label htmlFor="ev-cat">Art</label>
          <select id="ev-cat" className="input" value={category} onChange={e => setCategory(e.target.value)}>
            {EVENT_CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
        </div>
        <label className="check"><input type="checkbox" checked={allDay} onChange={e => setAllDay(e.target.checked)} /> Ganztägig</label>
        <div className="date-time-row">
          <div className="field"><label htmlFor="ev-date">{repeat === 'none' ? 'Datum' : 'Erster Termin'}</label>
            <input id="ev-date" className="input" type="date" value={date} onChange={e => setDate(e.target.value)} />
          </div>
          {!allDay && (
            <div className="field"><label htmlFor="ev-start">Beginn</label>
              <input id="ev-start" className="input" type="time" value={start} onChange={e => setStart(e.target.value)} />
            </div>
          )}
        </div>
        <div className="date-time-row">
          <div className="field"><label htmlFor="ev-enddate">{allDay ? 'Bis (optional)' : 'Ende-Datum (optional)'}</label>
            <input id="ev-enddate" className="input" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
          </div>
          {!allDay && (
            <div className="field"><label htmlFor="ev-end">Ende</label>
              <input id="ev-end" className="input" type="time" value={end} onChange={e => setEnd(e.target.value)} />
            </div>
          )}
        </div>

        {!editId && (
          <div className="card inset stack" style={{ gap: 8 }}>
            <div className="field"><label htmlFor="ev-repeat">Wiederholen</label>
              <select id="ev-repeat" className="input" value={repeat} onChange={e => setRepeat(e.target.value as Repeat)}>
                {REPEATS.map(r => (
                  <option key={r} value={r}>{Number.isFinite(firstStart) ? repeatLabel(r, new Date(firstStart)) : r}</option>
                ))}
              </select>
            </div>
            {repeat !== 'none' && (
              <>
                <div className="field"><label htmlFor="ev-until">Bis einschließlich</label>
                  <input id="ev-until" className="input" type="date" value={until} onChange={e => setUntil(e.target.value)} />
                </div>
                <div className="small">
                  <b>{starts.length} Termine</b>{starts.length >= MAX_SERIES ? ` (Höchstzahl ${MAX_SERIES} erreicht)` : ''}
                  {starts.length > 0 && <>: {starts.slice(0, 4).map(s => fmtShort.format(s)).join(', ')}{starts.length > 4 ? ' …' : ''}</>}
                </div>
              </>
            )}
          </div>
        )}

        <div className="field">
          <label>Für wen?</label>
          <div className="chips">
            <button type="button" className="chip" aria-pressed={allSelected} onClick={toggleAll}>Alle</button>
            {groups.map(g => (
              <button key={g.id} type="button" className="chip" aria-pressed={audienceIds.includes(g.id)} onClick={() => toggleAudience(g.id)}>{g.name}</button>
            ))}
          </div>
          {silent ? (
            <span className="small silent-hint" role="status">
              <BellOff aria-hidden="true" />
              <span><b>Keine Gruppe gewählt – nur im Kalender.</b> Alle sehen den Termin, aber niemand bekommt eine
                Benachrichtigung (keine Erinnerung, kein Push).</span>
            </span>
          ) : (
            <span className="small muted">
              {!audienceIds.length
                ? 'Alle sehen den Termin und bekommen die Benachrichtigungen. Nochmals auf „Alle“ tippen = keine Gruppe (nur im Kalender, ohne Benachrichtigung).'
                : audienceIds.some(id => groups.find(g => g.id === id)?.public)
                  ? 'Alle sehen den Termin und bekommen die Benachrichtigungen (diese Gruppe ist für alle sichtbar).'
                  : 'Nur diese Gruppen sehen den Termin und bekommen die Benachrichtigungen (dazu alle Administratoren).'}
            </span>
          )}
        </div>

        <div className="field"><label htmlFor="ev-loc">Ort</label>
          <input id="ev-loc" className="input" value={location} onChange={e => setLocation(e.target.value)} maxLength={200} />
        </div>
        <div className="field"><label htmlFor="ev-desc">Beschreibung (optional)</label>
          <textarea id="ev-desc" className="input" rows={4} value={description} onChange={e => setDescription(e.target.value)} maxLength={2000}
            placeholder="z. B. Treffpunkt, Ausrüstung, Ansprechperson" />
        </div>
        {!silent && <div className="card inset stack" style={{ gap: 6 }}>
          <label className="check"><input type="checkbox" checked={notifyNow} onChange={e => setNotifyNow(e.target.checked)} />
            <span><b>Push sofort versenden</b>{editId ? ' (Änderung mitteilen)' : ''}</span></label>
          <span className="small muted">
            Automatisch erinnert die App {remindDays} {remindDays === 1 ? 'Tag' : 'Tage'} vor dem Termin.
            Liegt der Termin näher, gibt es nur die sofortige Benachrichtigung (falls angehakt).
          </span>
        </div>}
        <div className="msg error">{error}</div>
        <button className="btn" disabled={busy}>
          {busy ? 'Speichert …' : repeat !== 'none' && !editId ? `${starts.length} Termine speichern` : 'Speichern'}
        </button>
        <button type="button" className="btn ghost" onClick={onClose}>Schließen</button>
      </form>
    </Sheet>
  );
}

/** Druckansicht: Jahresplan als Tabelle */
function PrintPlan({ year, events }: { year: number; events: EventItem[] }) {
  return (
    <div className="print-plan">
      <h1>FF Sirnitz – Termine {year}</h1>
      <table>
        <thead><tr><th>Datum</th><th>Zeit</th><th>Termin</th><th>Art</th><th>Ort</th></tr></thead>
        <tbody>
          {events.map(e => (
            <tr key={e.id}>
              <td>{fmtShort.format(e.startsAt)}{new Date(e.startsAt).getFullYear() !== year ? ` ${new Date(e.startsAt).getFullYear()}` : ''}</td>
              <td>
                {e.allDay ? 'ganztägig' : `${fmtTime.format(e.startsAt)}${e.endsAt && sameDay(e.startsAt, e.endsAt) ? `–${fmtTime.format(e.endsAt)}` : ''}`}
                {e.endsAt && !sameDay(e.startsAt, e.endsAt) ? ` bis ${fmtShort.format(e.endsAt)}` : ''}
              </td>
              <td>{e.title}</td>
              <td>{e.category}</td>
              <td>{e.location}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note">Stand: {new Intl.DateTimeFormat('de-AT', { dateStyle: 'medium' }).format(Date.now())} – aktuelle Termine in der FF-Sirnitz-App</p>
    </div>
  );
}
