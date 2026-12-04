import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, CalendarClock, Check, ChevronRight, Clock, Hand, Inbox, MapPin, Search, Send, Trash2, Undo2 } from 'lucide-react';
import { lfsRange, type LfsCourse, type LfsDate, type LfsProgram, type LfsRequest, type LfsRequestList, type LfsRequestResult, type LfsTeam } from '../../../shared/types';
import { api, errorText, getCached } from '../../lib/api';
import { enablePush, pushState, type PushState } from '../../lib/push';
import { formatDateTime } from '../../lib/format';
import { useApiError, useAuth } from '../../auth';
import { Sheet } from '../../components/Sheet';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import type { PageProps } from '../../App';

const LfsAdminCard = lazy(() => import('./LfsAdmin').then(m => ({ default: m.LfsAdminCard })));

// Ausbildung: Lehrgänge der Landesfeuerwehrschule Kärnten (Lehrveranstaltungsprogramm, jährlich als PDF vom Admin hochgeladen).
// Kameraden suchen Kurse und Termine und melden „Ich möchte teilnehmen“ → Push an die Gruppe „Ausbildung“.
// Wer in der Gruppe Ausbildung ist (oder Admin), bestätigt die Voranmeldung → Push zurück an den Kameraden.

const fmtWeekday = new Intl.DateTimeFormat('de-AT', { weekday: 'short' });
const fmtMonth = new Intl.DateTimeFormat('de-AT', { month: 'long', year: 'numeric' });
const fmtLong = new Intl.DateTimeFormat('de-AT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const day = (iso: string) => new Date(`${iso}T12:00:00`);
const todayIso = () => new Date().toLocaleDateString('sv-SE');

/** „ATEMSCHUTZAUSBILDUNG“ → „Atemschutz“, „PERSÖNLICHKEITSBILDUNG und ORGANISATION“ → „Persönlichkeitsbildung & Organisation“ */
export function categoryLabel(c: string): string {
  let t = c.replace(/[- ]?AUSBILDUNG$/i, '').trim();
  if (!t || /^grund$/i.test(t)) return 'Grundausbildung';
  // Fugen-s weg: „FÜHRUNGSAUSBILDUNG“ → „Führung“
  if (/[A-ZÄÖÜa-zäöü]AUSBILDUNG$/i.test(c) && /[^s]s$/i.test(t) && /ungs$|heits$|keits$/i.test(t)) t = t.slice(0, -1);
  if (/^technische$/i.test(t)) return 'Technik';
  return t.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()).replace(/ Und /g, ' & ');
}

/** Namen vergleichen ohne Unterschiede bei Bindestrich/Gedankenstrich, Anführungszeichen und Leerzeichen */
const sameName = (s: string) => s.toLowerCase().replace(/[„“"‚‘’]/g, '').replace(/[–—-]/g, '-').replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ').trim();

const fold = (s: string) => s.toLowerCase().replace(/[„“"‚‘’]/g, '').replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '');

function whenText(d: LfsDate): string {
  const a = day(d.start);
  const b = day(d.end);
  const wd = (x: Date) => fmtWeekday.format(x).replace('.', '');
  return d.start === d.end ? `${wd(a)} ${lfsRange(d.start, d.end)}` : `${wd(a)}–${wd(b)} ${lfsRange(d.start, d.end)}`;
}

const daysText = (d: LfsDate, course: LfsCourse | null) => course?.duration || `${d.days} ${d.days === 1 ? 'Tag' : 'Tage'}`;

export function LehrgaengePage(_props: PageProps) {
  const { me } = useAuth();
  const toError = useApiError();
  const admin = me?.role === 'admin';
  const [program, setProgram] = useState<LfsProgram | null>(null);
  const [requests, setRequests] = useState<LfsRequestList | null>(null);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [month, setMonth] = useState('');
  const [showPast, setShowPast] = useState(false);
  const [selected, setSelected] = useState<LfsDate | null>(null);

  const load = useCallback(() => {
    getCached<LfsProgram>('/lfs', 'lfs')
      .then(r => { setProgram(r.data); setOffline(r.offline); setError(''); })
      .catch(err => setError(toError(err)));
    api.get<LfsRequestList>('/lfs/requests').then(setRequests).catch(() => {});
  }, [toError]);
  useEffect(load, [load]);

  const today = todayIso();
  const courseOf = useCallback((d: LfsDate): LfsCourse | null => {
    if (!program || !d.course) return null;
    return program.catalogs[d.start.slice(0, 4)]?.find(c => c.name === d.course) ?? null;
  }, [program]);

  const categories = useMemo(() => [...new Set((program?.dates ?? []).map(d => d.category).filter(Boolean))].sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b), 'de')), [program]);
  const catClass = useCallback((c: string) => `badge cat-${Math.max(0, categories.indexOf(c)) % 7}`, [categories]);
  const myByDate = useMemo(() => new Map((requests?.mine ?? []).map(r => [r.dateId, r])), [requests]);

  const filtered = useMemo(() => {
    if (!program) return [];
    const words = fold(q).split(/\s+/).filter(Boolean);
    return program.dates.filter(d => {
      if (!showPast && !month && d.end < today) return false;
      if (cat && d.category !== cat) return false;
      if (month && d.start.slice(0, 7) !== month && d.end.slice(0, 7) !== month) return false;
      if (!words.length) return true;
      const c = courseOf(d);
      const hay = fold(`${d.title} ${d.course ?? ''} ${categoryLabel(d.category)} ${c?.requirements ?? ''} ${c?.note ?? ''}`);
      return words.every(w => hay.includes(w));
    });
  }, [program, q, cat, month, showPast, today, courseOf]);

  const months = useMemo(() => [...new Set((program?.dates ?? []).map(d => d.start.slice(0, 7)))].sort(), [program]);
  const grouped = useMemo(() => {
    const out = new Map<string, LfsDate[]>();
    for (const d of filtered) {
      const k = d.start.slice(0, 7);
      out.set(k, [...(out.get(k) ?? []), d]);
    }
    return [...out.entries()];
  }, [filtered]);

  const years = program?.years ?? [];
  const shownYears = [...new Set((program?.dates ?? []).map(d => d.start.slice(0, 4)))].join(' und ');
  const openInbox = requests?.inbox?.filter(r => r.status === 'open').length ?? 0;

  return (
    <div className="stack">
      <h2 className="page-title">Ausbildung</h2>
      <p className="small muted" style={{ margin: '-6px 0 0' }}>
        Lehrgänge der Landesfeuerwehrschule Kärnten{shownYears ? ` ${shownYears}` : ''}. Kurs antippen → Voraussetzungen und „Ich möchte teilnehmen“.
      </p>

      {offline && <div className="banner orange">Keine Verbindung – gespeicherter Stand.</div>}
      {program?.team && <TeamHint team={program.team} />}
      {admin && years.filter(y => !y.courses && Number(y.year) >= new Date().getFullYear()).map(y => (
        <div key={y.year} className="banner orange small">
          Das Programm {y.year} wurde ohne das Voraussetzungen-PDF gespeichert – deshalb fehlen Voraussetzungen und Bereiche.
          Bitte unten bei „LFS-Programm hochladen“ beide PDFs nochmal auswählen und speichern (Anmeldewünsche bleiben erhalten).
        </div>
      ))}
      {error && <div className="banner red">{error}</div>}

      {!!requests?.inbox?.length && (
        <InboxCard list={requests.inbox} open={openInbox} onChanged={load} onOpen={id => { const d = program?.dates.find(x => x.id === id); if (d) setSelected(d); }} />
      )}

      {!!requests?.mine.length && (
        <div className="card stack" style={{ gap: 8 }}>
          <h3><Hand /> Meine Anmeldewünsche</h3>
          <div className="list">
            {requests.mine.map(r => {
              const d = program?.dates.find(x => x.id === r.dateId);
              return (
                <button key={r.id} className={`list-item${r.end < today ? ' past' : ''}`} disabled={!d} onClick={() => d && setSelected(d)}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <div className="title">{r.title}</div>
                    <div className="sub num">{lfsRange(r.start, r.end)}</div>
                    <div className="meta"><StatusBadge r={r} /></div>
                  </span>
                  {d && <ChevronRight className="chev" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {program && !program.dates.length && (
        <div className="empty">
          Noch kein Lehrgangsprogramm hochgeladen.{admin ? ' Unten bei „LFS-Programm hochladen“ die beiden PDFs der Landesfeuerwehrschule auswählen.' : ' Die Administratoren laden es jährlich hoch.'}
        </div>
      )}

      {!!program?.dates.length && (
        <div className="card stack" style={{ gap: 10 }}>
          <label className="search">
            <Search aria-hidden="true" />
            <input className="input" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Kurs suchen, z. B. Atemschutz, Führen I, Funk …" aria-label="Kurs suchen" />
          </label>
          <div className="field-row" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select className="input" style={{ flex: '1 1 150px' }} value={cat} onChange={e => setCat(e.target.value)} aria-label="Bereich">
              <option value="">Alle Bereiche</option>
              {categories.map(c => <option key={c} value={c}>{categoryLabel(c)}</option>)}
            </select>
            <select className="input" style={{ flex: '1 1 150px' }} value={month} onChange={e => setMonth(e.target.value)} aria-label="Monat">
              <option value="">Alle Monate</option>
              {months.map(m => <option key={m} value={m}>{fmtMonth.format(day(`${m}-01`))}</option>)}
            </select>
          </div>
          <label className="check">
            <input type="checkbox" checked={showPast} onChange={e => setShowPast(e.target.checked)} /> Vergangene Termine zeigen
          </label>
          <div className="small muted">{filtered.length} {filtered.length === 1 ? 'Termin' : 'Termine'}</div>
        </div>
      )}

      {!!program?.dates.length && !filtered.length && (
        <div className="empty">Kein Termin gefunden{q ? ` für „${q}“` : ''}.{!showPast && !month ? ' Vergangene Termine sind ausgeblendet.' : ''}</div>
      )}

      {grouped.map(([m, list]) => (
        <div key={m} className="stack" style={{ gap: 8 }}>
          <h3 className="section-head">{fmtMonth.format(day(`${m}-01`))} <span className="count">{list.length}</span></h3>
          <div className="list">
            {list.map(d => {
              const mine = myByDate.get(d.id);
              return (
                <button key={d.id} className={`list-item${d.end < today ? ' past' : ''}`} onClick={() => setSelected(d)}>
                  <span className="date-badge">
                    <span>{fmtWeekday.format(day(d.start)).replace('.', '')}</span>
                    <b>{Number(d.start.slice(8))}</b>
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <div className="title">{d.title}</div>
                    <div className="sub num">{whenText(d)} · {daysText(d, courseOf(d))}</div>
                    <div className="meta">
                      <span className={catClass(d.category)}>{categoryLabel(d.category)}</span>
                      {mine && <StatusBadge r={mine} />}
                    </div>
                  </span>
                  <ChevronRight className="chev" />
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {admin && (
        <ErrorBoundary>
          <Suspense fallback={<div className="card small muted">Lädt …</div>}>
            <LfsAdminCard years={years} onSaved={load} />
          </Suspense>
        </ErrorBoundary>
      )}

      {selected && program && (
        <DateSheet
          date={selected}
          course={courseOf(selected)}
          catClass={catClass(selected.category)}
          others={program.dates.filter(x => x.id !== selected.id && x.end >= today && (selected.course ? x.course === selected.course : x.title === selected.title))}
          mine={myByDate.get(selected.id) ?? null}
          past={selected.end < today}
          onPick={setSelected}
          onClose={() => setSelected(null)}
          onChanged={load}
        />
      )}
    </div>
  );
}

const devicesText = (n: number) => `${n} ${n === 1 ? 'Gerät' : 'Geräte'}`;

/** Rückmeldung nach „Ich möchte teilnehmen“: wer wurde benachrichtigt – und warum der Absender selbst keinen Push bekommt */
export function requestResultText(r: LfsRequestResult): string {
  const later = r.ownDevices
    ? ' Du bekommst eine Nachricht, sobald du vorangemeldet bist.'
    : ' Sobald du vorangemeldet bist, steht es hier – als Push-Nachricht nur, wenn du Benachrichtigungen einschaltest (siehe unten).';
  if (r.devices && !r.fallback) return `Gesendet – die Gruppe Ausbildung wurde benachrichtigt (${devicesText(r.devices)}).${later}`;
  if (r.devices) {
    const why = r.groupMembers
      ? `${r.self ? 'sonst niemand' : 'niemand'} aus der Gruppe Ausbildung Benachrichtigungen eingeschaltet hat`
      : r.inGroup ? 'außer dir niemand in der Gruppe Ausbildung ist' : 'der Gruppe Ausbildung noch niemand zugeteilt ist';
    return `Gesendet – an die ${r.self ? 'anderen ' : ''}Administratoren (${devicesText(r.devices)}), weil ${why}.${later}`;
  }
  if (r.inGroup) {
    return `Gespeichert. Du bist selbst in der Gruppe Ausbildung – ${r.groupMembers
      ? 'die anderen dort haben gerade keine Benachrichtigungen eingeschaltet'
      : 'über deinen eigenen Wunsch geht deshalb keine Push-Nachricht hinaus'}. Der Wunsch steht oben bei „Anmeldewünsche“. `
      + (r.ownDevices
        ? 'Nach „Anmeldung bestätigen“ bekommst du „Kurs wurde vorangemeldet“ aufs Handy.'
        : 'Achtung: Für dein Konto sind keine Benachrichtigungen eingeschaltet – auch „Kurs wurde vorangemeldet“ käme deshalb nicht als Push (siehe unten).');
  }
  if (r.self) {
    const nobody = r.groupMembers ? '' : ' (der Gruppe Ausbildung ist noch niemand zugeteilt)';
    return 'Gespeichert. Über deinen eigenen Wunsch bekommst du selbst keine Push-Nachricht – sie geht nur an die anderen in der Gruppe Ausbildung '
      + `bzw. an die anderen Administratoren, und von denen ist gerade niemand mit Benachrichtigungen erreichbar${nobody}. `
      + (r.ownDevices
        ? 'Zum Ausprobieren: oben bei „Anmeldewünsche“ auf „Anmeldung bestätigen“ tippen – dann kommt „Kurs wurde vorangemeldet“ auf dein Handy.'
        : 'Achtung: Für dein Konto sind keine Benachrichtigungen eingeschaltet – auch „Kurs wurde vorangemeldet“ käme deshalb nicht als Push (siehe unten).');
  }
  return `Gespeichert. Gerade ist niemand aus der Gruppe Ausbildung und kein Administrator per Push erreichbar – dein Wunsch steht aber im Reiter Ausbildung bei den Anmeldewünschen.${later}`;
}

/** Hinweis für Admins, wenn Anmeldewünsche niemanden aus der Gruppe Ausbildung per Push erreichen */
function TeamHint({ team }: { team: LfsTeam }) {
  if (team.members && team.withPush) return null;
  return (
    <div className="banner orange small">
      {team.members
        ? 'Aus der Gruppe Ausbildung hat noch niemand Benachrichtigungen eingeschaltet.'
        : 'Der Gruppe Ausbildung ist noch niemand zugeteilt.'}
      {' '}
      {team.adminsWithPush
        ? `Anmeldewünsche gehen deshalb als Push an die Administratoren (${team.adminsWithPush} mit Benachrichtigungen) – nie an den, der den Wunsch abgibt.`
        : 'Auch kein Administrator hat Benachrichtigungen eingeschaltet – Anmeldewünsche stehen dann nur hier im Reiter.'}
      {!team.members && ' Zuteilen: Admin-Bereich → Gruppen → Ausbildung.'}
    </div>
  );
}

function StatusBadge({ r }: { r: LfsRequest }) {
  return r.status === 'confirmed'
    ? <span className="badge" style={{ background: 'var(--success-tint)', color: 'var(--success-ink)' }}><Check /> Vorangemeldet</span>
    : <span className="badge grey"><CalendarClock /> Angefragt</span>;
}

function DateSheet({ date: d, course, catClass, others, mine, past, onPick, onClose, onChanged }: {
  date: LfsDate; course: LfsCourse | null; catClass: string; others: LfsDate[]; mine: LfsRequest | null; past: boolean;
  onPick: (d: LfsDate) => void; onClose: () => void; onChanged: () => void;
}) {
  const toError = useApiError();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  /** nur gesetzt, wenn für das Konto keine Benachrichtigungen eingeschaltet sind */
  const [push, setPush] = useState<PushState | null>(null);
  useEffect(() => { setNote(''); setMsg(null); setPush(null); }, [d.id]);

  const send = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.post<LfsRequestResult>('/lfs/requests', { dateId: d.id, note });
      setMsg({ ok: true, text: requestResultText(r) });
      if (!r.ownDevices) {
        // Server kennt kein Abo dieses Kontos. Meint das Gerät, es sei eingeschaltet, Abo neu anmelden (ohne Rückfrage, Erlaubnis besteht schon)
        let state = await pushState().catch(() => 'unsupported' as PushState);
        if (state === 'on') state = await enablePush().catch(() => 'off' as PushState);
        setPush(state);
      }
      onChanged();
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    } finally {
      setBusy(false);
    }
  };
  const withdraw = async () => {
    if (!mine || !confirm('Anmeldewunsch zurückziehen?')) return;
    try {
      await api.del(`/lfs/requests/${mine.id}`);
      onChanged();
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };

  const where = course?.note && /bezirk|außen/i.test(course.note) ? course.note : 'Landesfeuerwehrschule Kärnten, Klagenfurt';
  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <div className="stack" style={{ gap: 6 }}>
          <span className={catClass} style={{ alignSelf: 'flex-start' }}>{categoryLabel(d.category)}</span>
          <h2>{d.title}</h2>
          {course && sameName(course.name) !== sameName(d.title) && <div className="small muted">{course.name}</div>}
        </div>
        <div>
          <div className="kv"><span className="k"><Clock size={14} /> Wann</span><span className="v num">{d.start === d.end ? fmtLong.format(day(d.start)) : `${fmtLong.format(day(d.start))} –`}{d.start !== d.end && <><br />{fmtLong.format(day(d.end))}</>}</span></div>
          <div className="kv"><span className="k"><CalendarClock size={14} /> Dauer</span><span className="v">{daysText(d, course)}</span></div>
          <div className="kv"><span className="k"><MapPin size={14} /> Wo</span><span className="v">{where}</span></div>
        </div>
        <div className="stack" style={{ gap: 4 }}>
          <div className="overline">Voraussetzungen</div>
          <div className="explain">{course?.requirements || 'Für diesen Termin stehen keine Voraussetzungen im Programm der Landesfeuerwehrschule (Sonderveranstaltung). Frag bei Bedarf die Gruppe Ausbildung.'}</div>
        </div>

        {!!others.length && (
          <div className="stack" style={{ gap: 6 }}>
            <div className="overline">Weitere Termine</div>
            <div className="chips">
              {others.slice(0, 12).map(o => <button key={o.id} type="button" className="chip num" onClick={() => onPick(o)}>{lfsRange(o.start, o.end)}</button>)}
            </div>
          </div>
        )}

        {mine ? (
          <div className={`banner ${mine.status === 'confirmed' ? 'green' : 'blue'}`}>
            {mine.status === 'confirmed'
              ? <>Vorangemeldet{mine.confirmedBy ? ` von ${mine.confirmedBy}` : ''}{mine.confirmedAt ? ` am ${formatDateTime(mine.confirmedAt)}` : ''}.</>
              : <>Dein Anmeldewunsch ist abgegeben ({formatDateTime(mine.createdAt)}). Die Gruppe Ausbildung meldet dich bei der Landesfeuerwehrschule an und bestätigt hier.</>}
          </div>
        ) : past ? (
          <div className="banner">Dieser Termin ist vorbei.</div>
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            <div className="field">
              <label htmlFor="lfs-note">Anmerkung (optional)</label>
              <textarea id="lfs-note" className="input" rows={2} maxLength={500} value={note} onChange={e => setNote(e.target.value)} placeholder="z. B. Voraussetzung erfüllt seit …, Urlaub ist eingetragen" />
            </div>
            <button className="btn" disabled={busy} onClick={() => void send()}><Send /> {busy ? 'Wird gesendet …' : 'Ich möchte teilnehmen'}</button>
            <button type="button" className="btn ghost" onClick={onClose}>Schließen</button>
            <span className="small muted">Die Gruppe Ausbildung bekommt eine Push-Nachricht und kümmert sich um die Anmeldung.</span>
          </div>
        )}
        {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
        {push === 'off' && (
          <button className="btn secondary" onClick={() => void enablePush().then(setPush).catch(() => {})}><Bell /> Benachrichtigungen einschalten</button>
        )}
        {push === 'on' && <div className="msg ok">Benachrichtigungen sind eingeschaltet – die Bestätigung kommt jetzt auch als Push.</div>}
        {push === 'ios-install' && <div className="banner orange small">Am iPhone kommen Push-Nachrichten nur in der App vom Home-Bildschirm an: in Safari Teilen → „Zum Home-Bildschirm“, die App von dort öffnen und Benachrichtigungen einschalten.</div>}
        {push === 'unsupported' && <div className="banner orange small">Dieses Gerät bzw. dieser Browser kann keine Push-Nachrichten empfangen – am Handy die App vom Home-Bildschirm verwenden.</div>}
        {push === 'denied' && <div className="banner orange small">Benachrichtigungen sind für diese App in den Einstellungen des Handys blockiert – dort erlauben, dann unter „Mein Konto“ einschalten.</div>}
        {/* „Schließen“ steht beim Formular direkt unter „Ich möchte teilnehmen“; sonst hier unten */}
        {(mine || past) && (
          <div className="btn-row">
            {mine?.status === 'open' && <button className="btn secondary" onClick={() => void withdraw()}><Undo2 /> Zurückziehen</button>}
            <button className="btn ghost" onClick={onClose}>Schließen</button>
          </div>
        )}
      </div>
    </Sheet>
  );
}

function InboxCard({ list, open, onChanged, onOpen }: { list: LfsRequest[]; open: number; onChanged: () => void; onOpen: (dateId: string) => void }) {
  const toError = useApiError();
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const confirmed = list.filter(r => r.status === 'confirmed');

  const confirmOne = async (r: LfsRequest) => {
    setBusy(r.id);
    setMsg(null);
    try {
      const res = await api.post<{ devices: number }>(`/lfs/requests/${r.id}/confirm`, {});
      const who = r.mine ? 'du bekommst' : `${r.memberName} bekommt`;
      setMsg({
        ok: true,
        text: res.devices
          ? `Bestätigt – ${who} jetzt die Nachricht „Kurs wurde vorangemeldet“ (${devicesText(res.devices)}).`
          : `Bestätigt – ${r.mine ? 'du hast' : `${r.memberName} hat`} keine Benachrichtigungen eingeschaltet; die Bestätigung steht im Reiter Ausbildung.`,
      });
      onChanged();
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    } finally {
      setBusy('');
    }
  };
  const remove = async (r: LfsRequest) => {
    if (!confirm(`Anmeldewunsch von ${r.memberName} („${r.title}“) entfernen?`)) return;
    try {
      await api.del(`/lfs/requests/${r.id}`);
      onChanged();
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) });
    }
  };

  const row = (r: LfsRequest) => (
    <div key={r.id} className="card inset stack" style={{ gap: 6 }}>
      <div className="fb-meta">
        <span className="fb-author">{r.memberName}</span>
        <span className="num">{formatDateTime(r.createdAt)}</span>
      </div>
      <button type="button" className="plain-btn" style={{ textAlign: 'left' }} onClick={() => onOpen(r.dateId)}>
        <b>{r.title}</b>
        <div className="num muted small">{lfsRange(r.start, r.end)}</div>
      </button>
      {r.note && <div className="pre-line small">{r.note}</div>}
      {r.status === 'confirmed' && <div className="small muted">Vorangemeldet von {r.confirmedBy}{r.confirmedAt ? ` am ${formatDateTime(r.confirmedAt)}` : ''}</div>}
      <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        {r.status === 'open' && (
          <button className="btn small" disabled={busy === r.id} onClick={() => void confirmOne(r)}><Check /> {busy === r.id ? '…' : 'Anmeldung bestätigen'}</button>
        )}
        <button className="icon-btn danger" aria-label="Anmeldewunsch entfernen" onClick={() => void remove(r)}><Trash2 size={18} /></button>
      </div>
    </div>
  );

  return (
    <div className={`card stack${open ? ' attention' : ''}`} style={{ gap: 8 }}>
      <h3><Inbox /> Anmeldewünsche <span className="aside">{open} offen</span></h3>
      <p className="small muted" style={{ margin: 0 }}>
        Für die Gruppe Ausbildung und Admins. Nach der Anmeldung bei der Landesfeuerwehrschule „Anmeldung bestätigen“ tippen –
        der Kamerad bekommt dann die Nachricht „Kurs wurde vorangemeldet“.
      </p>
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
      {!open && <div className="small muted">Keine offenen Anmeldewünsche.</div>}
      {list.filter(r => r.status === 'open').map(row)}
      {!!confirmed.length && (
        <details className="disclosure">
          <summary>Bestätigt ({confirmed.length})</summary>
          <div className="stack" style={{ gap: 8, marginTop: 8 }}>{confirmed.map(row)}</div>
        </details>
      )}
    </div>
  );
}

