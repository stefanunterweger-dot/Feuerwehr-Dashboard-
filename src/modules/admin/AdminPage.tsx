import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity, ChevronRight, ClipboardList, RefreshCw, LayoutGrid, Link2, Mail, Pencil, Plus, Printer, QrCode, Search, Share2, ShieldCheck, ShieldOff, Smartphone, Trash2, TriangleAlert, UserPlus, Users, X,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  foldName, normalizeTabOrder, RANKS, type Group, type TabId, type ImportResult, type ImportRow, type Member, type QuizCategory, type ResetRequest, type Role, type Settings,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { formatDateTime, formatLastSeen, startOfDay } from '../../lib/format';
import { appUrl } from '../../lib/device';
import posterLogos from '../../assets/logos-poster.svg';
import { useApiError, useAuth } from '../../auth';
import { Sheet } from '../../components/Sheet';
import { PlateLinkCard, RescueAdminCard } from '../rettungskarten/RescueAdmin';
import { TabOrderEditor } from '../../components/TabOrderEditor';
import { DesignCard } from './DesignCard';
import { DEFAULT_TAB_ORDER, readOwnTabOrder } from '../../lib/tabs';

export function AdminPage() {
  const toError = useApiError();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [groupList, setGroupList] = useState<Group[]>([]);
  const [editing, setEditing] = useState<Member | null>(null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api.get<Member[]>('/members').then(setMembers).catch(err => setError(toError(err)));
    api.get<{ groups: Group[] }>('/groups').then(r => setGroupList(r.groups)).catch(() => {});
  }, [toError]);
  /** nur die Mitgliederliste still nachladen (Aktivität); Fehler hier nicht anzeigen */
  const refreshMembers = useCallback(() => api.get<Member[]>('/members').then(setMembers).catch(() => {}), []);

  useEffect(() => {
    load();
    api.get<QuizCategory[]>('/quiz/categories').then(c => setCategories(c.map(x => x.name))).catch(() => {});
  }, [load]);

  const active = members?.filter(m => m.active) ?? [];
  const inactive = members?.filter(m => !m.active) ?? [];
  const admins = active.filter(m => m.role === 'admin');
  const withDevice = active.filter(m => m.device).length;
  const missingPass = active.filter(m => !m.passNumber).length;
  const q = foldName(query);
  const shown = q ? active.filter(m => foldName(`${m.name} ${m.rank}`).includes(q)) : active;

  return (
    <div className="stack">
      <h2 className="page-title">Administration</h2>
      {error && <div className="banner red">{error}</div>}

      <ResetRequestsCard onChanged={load} />
      {members && <ActivityCard members={active} withDevice={withDevice} onSelect={setEditing} onRefresh={refreshMembers} />}

      <div className="row">
        <h3 className="grow" style={{ margin: 0 }}>Mitglieder <span className="num">({active.length})</span></h3>
        <button className="btn small secondary" onClick={() => setImporting(true)}><ClipboardList /> Liste</button>
        <button className="btn small" onClick={() => setAdding(true)}><UserPlus /> Neu</button>
      </div>
      {members && (
        <div className="member-stats">
          <span><i className="dot device" aria-hidden="true" /><b className="num">{withDevice}</b> mit Gerät</span>
          <span><i className="dot" aria-hidden="true" /><b className="num">{active.length - withDevice}</b> ohne Gerät</span>
          {missingPass > 0 && <span><i className="dot warn" aria-hidden="true" /><b className="num">{missingPass}</b> ohne Passnummer</span>}
        </div>
      )}
      {missingPass > 0 && (
        <div className="banner orange">
          <TriangleAlert /> Bei {missingPass === 1 ? '1 Mitglied' : `${missingPass} Mitgliedern`} fehlt
          die Feuerwehrpassnummer – ohne sie ist keine Registrierung möglich.
        </div>
      )}
      {active.length > 8 && (
        <div className="search">
          <Search aria-hidden="true" />
          <input className="input" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Mitglied suchen" aria-label="Mitglied suchen" />
        </div>
      )}
      <MemberList members={shown} groups={groupList} onSelect={setEditing} empty={q ? 'Kein Mitglied gefunden.' : undefined} />
      {inactive.length > 0 && (
        <>
          <h3 className="section-head">Deaktiviert <span className="count">{inactive.length}</span></h3>
          <MemberList members={inactive} groups={groupList} onSelect={setEditing} />
        </>
      )}

      <AdminsCard admins={admins} candidates={active.filter(m => m.role !== 'admin')} onChanged={load} />

      <QrCard />
      <GroupsCard groups={groupList} members={active} onChanged={load} />
      <DesignCard />
      <TabOrderCard />
      <NotifyMailCard />
      <LiveCodeCard members={members ?? []} groups={groupList} />
      <PlateLinkCard />
      <RescueAdminCard />

      {adding && <AddMemberSheet groups={groupList} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
      {importing && <ImportSheet groups={groupList} onClose={() => setImporting(false)} onSaved={load} />}
      {editing && (
        <EditMemberSheet
          member={editing}
          categories={categories}
          groups={groupList}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
    </div>
  );
}

/** „Gerade aktiv“: App in den letzten 10 Minuten im Vordergrund („zuletzt aktiv“ wird höchstens alle 5 Minuten gespeichert) */
const ACTIVE_WINDOW = 10 * 60_000;
const WEEK = 7 * 86_400_000;
const isActiveNow = (lastSeen: number, now = Date.now()) => now - lastSeen <= ACTIVE_WINDOW;
const activityText = (lastSeen: number, now = Date.now()) =>
  (isActiveNow(lastSeen, now) ? 'gerade aktiv' : `zuletzt aktiv ${formatLastSeen(lastSeen, now)}`);
const lastSeenText = (lastSeen: number) => (isActiveNow(lastSeen) ? 'gerade aktiv' : formatLastSeen(lastSeen));
/** Letzte Nutzung eines Mitglieds (bleibt auch nach dem Entfernen des Geräts bekannt) */
const lastSeenOf = (m: Member) => m.lastSeen ?? m.device?.lastSeen ?? null;

type ActivityBucket = 'now' | 'today' | 'week' | 'older' | 'never';
const BUCKETS: { id: ActivityBucket; title: string }[] = [
  { id: 'now', title: 'Gerade aktiv' },
  { id: 'today', title: 'Heute' },
  { id: 'week', title: 'Letzte 7 Tage' },
  { id: 'older', title: 'Länger als 7 Tage nicht' },
  { id: 'never', title: 'Noch nie aktiv' },
];
/** Jedes Mitglied genau einer Gruppe zuordnen – die erste passende gilt (kurz nach Mitternacht also „Gerade aktiv“) */
function bucketOf(lastSeen: number | null, now: number): ActivityBucket {
  if (lastSeen == null) return 'never';
  if (isActiveNow(lastSeen, now)) return 'now';
  if (lastSeen >= startOfDay(now)) return 'today';
  return now - lastSeen <= WEEK ? 'week' : 'older';
}

/**
 * Wer nutzt die App gerade, wer war wann zuletzt aktiv? Angemeldet bleibt man auf einem registrierten Gerät dauerhaft –
 * aussagekräftig ist daher der Zeitpunkt der letzten Nutzung. Lädt die Liste jede Minute still nach, solange sichtbar.
 */
function ActivityCard({ members, withDevice, onSelect, onRefresh }: {
  members: Member[]; withDevice: number; onSelect: (m: Member) => void; onRefresh: () => Promise<unknown>;
}) {
  const { me } = useAuth();
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const tick = () => {
      setNow(Date.now());
      if (document.visibilityState === 'visible') void onRefresh();
    };
    const timer = setInterval(tick, 60_000);
    const onVisible = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [onRefresh]);

  const refresh = () => {
    setBusy(true);
    void onRefresh().finally(() => { setNow(Date.now()); setBusy(false); });
  };

  const sorted = [...members].sort((a, b) => (lastSeenOf(b) ?? 0) - (lastSeenOf(a) ?? 0));
  const groups = BUCKETS.map(g => ({ ...g, members: sorted.filter(m => bucketOf(lastSeenOf(m), now) === g.id) }));
  // Kacheln je für sich gezählt: „heute“ = seit Mitternacht, „7 Tage“ = in den letzten 7 × 24 Stunden
  const seen = sorted.map(lastSeenOf).filter((t): t is number => t != null);
  const today = startOfDay(now);
  const counts = {
    now: seen.filter(t => isActiveNow(t, now)).length,
    today: seen.filter(t => t >= today).length,
    week: seen.filter(t => now - t <= WEEK).length,
    older: seen.filter(t => now - t > WEEK).length,
  };

  const row = (m: Member) => {
    const t = lastSeenOf(m);
    const device = m.device ? (m.deviceCount > 1 ? `${m.deviceCount} Geräte, zuletzt ${m.device.label}` : m.device.label) : 'kein Gerät registriert';
    return (
      <button key={m.id} className="list-item" onClick={() => onSelect(m)}>
        <MemberAvatar m={m} />
        <span className="grow" style={{ flex: 1, minWidth: 0 }}>
          <div className="title">{m.name}{m.id === me?.id && <span className="muted"> (du)</span>}</div>
          <div className="sub">{[t != null ? formatLastSeen(t, now) : 'noch nie aktiv', device].filter(Boolean).join(' · ')}</div>
        </span>
        <ChevronRight className="chev" />
      </button>
    );
  };

  return (
    <div className="card stack">
      <div className="row">
        <h3 className="grow" style={{ margin: 0 }}><Activity /> Aktivität</h3>
        <button className="btn small ghost" onClick={refresh} disabled={busy} aria-label="Aktivität aktualisieren"><RefreshCw /> Aktualisieren</button>
      </div>
      <div className="stats activity-stats">
        <div className="stat live"><div className="v">{counts.now}</div><div className="l">gerade aktiv</div></div>
        <div className="stat"><div className="v">{counts.today}</div><div className="l">heute aktiv</div></div>
        <div className="stat"><div className="v">{counts.week}</div><div className="l">in den letzten 7 Tagen</div></div>
        <div className="stat"><div className="v">{counts.older}</div><div className="l">länger nicht aktiv</div></div>
      </div>
      {groups[0].members.length
        ? <div className="list">{groups[0].members.map(row)}</div>
        : <div className="small muted">Gerade nutzt niemand die App.</div>}
      <details className="activity-all">
        <summary>Alle Mitglieder nach letzter Nutzung</summary>
        {groups.slice(1).filter(g => g.members.length).map(g => (
          <div key={g.id}>
            <h4 className="section-head">{g.title} <span className="count">{g.members.length}</span></h4>
            <div className="list">{g.members.map(row)}</div>
          </div>
        ))}
      </details>
      <p className="small muted" style={{ margin: 0 }}>
        Auf einem registrierten Gerät bleibt man dauerhaft angemeldet – angemeldet {withDevice === 1 ? 'ist also 1 Mitglied' : `sind also ${withDevice} Mitglieder`}.
        Hier siehst du, wann jemand die App zuletzt benutzt hat. „Gerade aktiv“ heißt: App in den letzten 10 Minuten offen
        (im Vordergrund). Gespeichert wird nur der letzte Zeitpunkt (auf 5 Minuten genau), kein Verlauf – er bleibt auch
        erhalten, wenn ein Gerät entfernt wird.
      </p>
    </div>
  );
}

/** Initialen für den Avatar: „Max Mustermann“ → „MM“ */
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase() || '?';
}

/** Avatar mit Status-Punkt: grün = Gerät registriert, orange = Passnummer fehlt, grau = kein Gerät */
function MemberAvatar({ m }: { m: Member }) {
  return <span className={`avatar${m.device ? ' device' : ''}${!m.passNumber ? ' warn' : ''}`} aria-hidden="true">{initials(m.name)}</span>;
}

function MemberList({ members, groups, onSelect, empty }: { members: Member[]; groups: Group[]; onSelect: (m: Member) => void; empty?: string }) {
  if (!members.length) return <div className="empty">{empty ?? 'Noch keine Mitglieder.'}</div>;
  return (
    <div className="list">
      {members.map(m => (
        <button key={m.id} className="list-item" onClick={() => onSelect(m)}>
          <MemberAvatar m={m} />
          <span className="grow" style={{ flex: 1, minWidth: 0 }}>
            <div className="title">{m.name} {m.role === 'admin' && <span className="badge">Admin</span>}</div>
            <div className="sub">
              {[m.rank, m.device
                ? `${m.deviceCount > 1 ? `${m.deviceCount} Geräte, zuletzt ${m.device.label}` : m.device.label}, ${activityText(lastSeenOf(m) ?? m.device.lastSeen)}`
                : `kein Gerät registriert${m.lastSeen ? `, ${activityText(m.lastSeen)}` : ''}`].filter(Boolean).join(' · ')}
            </div>
            {m.groups.length > 0 && <div className="sub" style={{ fontWeight: 600 }}>{m.groups.map(id => groups.find(g => g.id === id)?.name).filter(Boolean).join(', ')}</div>}
            {!m.passNumber && <div className="sub warn"><TriangleAlert aria-hidden="true" /> Feuerwehrpassnummer fehlt</div>}
          </span>
          <ChevronRight className="chev" />
        </button>
      ))}
    </div>
  );
}

/** Aushang für das Feuerwehrhaus: QR-Code für die Web-App (kein Geheimnis – angemeldet wird mit Passnummer) */
function QrCard() {
  const [code, setCode] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [printing, setPrinting] = useState(false);
  const web = appUrl();

  useEffect(() => {
    QRCode.toDataURL(web, { margin: 1, width: 640, errorCorrectionLevel: 'M' }).then(setCode).catch(() => setCode(null));
  }, [web]);

  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done);
    const t = setTimeout(() => window.print(), 100);
    return () => { clearTimeout(t); window.removeEventListener('afterprint', done); };
  }, [printing]);

  const share = async () => {
    const text = `FF Sirnitz Einsatz-App: ${web}\nÖffnen, zum Home-Bildschirm hinzufügen und mit Vorname, Nachname und Feuerwehrpassnummer registrieren.`;
    try {
      if (navigator.share) await navigator.share({ title: 'FF Sirnitz App', text });
      else { await navigator.clipboard.writeText(text); setMsg('Text kopiert.'); }
    } catch {
      /* Teilen abgebrochen */
    }
  };

  return (
    <div className="card stack">
      <h3><QrCode /> Aushang Feuerwehrhaus</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Der QR-Code öffnet die App. Registrieren kann sich nur, wer mit Vorname, Nachname und Feuerwehrpassnummer
        hier in der Mitgliederliste steht.
      </p>
      {code && (
        <div className="qr-pair">
          <figure><img src={code} alt="QR-Code der App" /><figcaption>FF Sirnitz App<br /><span>iPhone, Android & PC</span></figcaption></figure>
        </div>
      )}
      <div className="btn-row">
        <button className="btn secondary" disabled={!code} onClick={() => setPrinting(true)}><Printer /> Drucken</button>
        <button className="btn secondary" onClick={() => void share()}><Share2 /> Link teilen</button>
      </div>
      {msg && <div className="msg ok">{msg}</div>}
      {printing && code && createPortal(<Poster code={code} web={web} />, document.body)}
    </div>
  );
}

/** Druckansicht A4: QR-Code mit kurzer Anleitung */
function Poster({ code, web }: { code: string; web: string }) {
  return (
    <div className="print-poster">
      <img className="poster-logos" src={posterLogos} alt="" />
      <h1>FF Sirnitz – Einsatz-App</h1>
      <p className="lead">QR-Code mit der Handy-Kamera scannen</p>
      <div className="poster-qr">
        <figure>
          <img src={code} alt="" />
          <figcaption><b>FF Sirnitz App</b><br />iPhone, Android & PC</figcaption>
        </figure>
      </div>
      <ol>
        <li><b>iPhone:</b> in Safari öffnen → <b>Teilen</b> (ggf. über <b>⋯</b>) → <b>Zum Home-Bildschirm</b> → „Als Web-App öffnen“ an → Hinzufügen → App am Home-Bildschirm öffnen</li>
        <li><b>Android:</b> in Chrome öffnen → auf <b>„App installieren“</b> tippen (oder Menü <b>⋮ → App installieren</b>)</li>
        <li>In der App <b>Vorname, Nachname und Feuerwehrpassnummer</b> eingeben – fertig. Das Handy bleibt angemeldet, ein Gerät pro Person.</li>
      </ol>
      <p className="code">{web.replace(/^https?:\/\//, '').replace(/\/$/, '')}</p>
      <p className="note">Probleme bei der Anmeldung? Bitte an einen Admin der App wenden.</p>
    </div>
  );
}

/** Feuerwehr Einsatz Info: Mannschafts- und Kommando-Login. Kommando = Admins + Gruppe „Kommandantschaft“ */
function LiveCodeCard({ members, groups }: { members: Member[]; groups: Group[] }) {
  const toError = useApiError();
  const [crew, setCrew] = useState('');
  const [command, setCommand] = useState('');
  const [saved, setSaved] = useState({ crew: '', command: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    api.get<Settings>('/settings').then(s => {
      const v = { crew: s.liveCode ?? '', command: s.liveCodeCommand ?? '' };
      setCrew(v.crew);
      setCommand(v.command);
      setSaved(v);
    }).catch(() => {});
  }, []);
  // wer bekommt den Kommando-Login? (gleiche Regel wie am Server)
  const kdoIds = groups.filter(g => g.name.trim().toLowerCase() === 'kommandantschaft').map(g => g.id);
  const kdoGroup = kdoIds.length > 0;
  const commandPeople = members.filter(m => m.active && (m.role === 'admin' || m.groups.some(id => kdoIds.includes(id))));
  const changed = crew.trim() !== saved.crew || command.trim() !== saved.command;
  const save = async () => {
    try {
      const s = await api.put<Settings>('/settings', { liveCode: crew.trim(), liveCodeCommand: command.trim() });
      const v = { crew: s.liveCode ?? '', command: s.liveCodeCommand ?? '' };
      setCrew(v.crew);
      setCommand(v.command);
      setSaved(v);
      setMsg({ ok: true, text: 'Gespeichert – gilt ab sofort.' });
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };
  return (
    <div className="card stack">
      <h3><Link2 /> Feuerwehr Einsatz Info</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Login-Codes für die Einsatzkarte im Live-Tab – niemand muss sie selbst eingeben. Den <b>Kommando-Login</b> bekommen
        automatisch alle Administratoren und die Gruppe „Kommandantschaft“, alle anderen den <b>Mannschafts-Login</b>.
        Statt des Codes geht auch der ganze Link (https://feuerwehr.einsatz.or.at/l/…).
      </p>
      <form className="stack" style={{ gap: 10 }} onSubmit={e => { e.preventDefault(); void save(); }}>
        <div className="field">
          <label htmlFor="live-code">Mannschafts-Login (Login-Code)</label>
          <input id="live-code" className="input" value={crew} onChange={e => { setCrew(e.target.value); setMsg(null); }}
            autoCapitalize="off" autoComplete="off" spellCheck={false} placeholder="Login-Code für alle Kameraden" />
        </div>
        <div className="field">
          <label htmlFor="live-code-kdo">Kommando-Login (Login-Code)</label>
          <input id="live-code-kdo" className="input" value={command} onChange={e => { setCommand(e.target.value); setMsg(null); }}
            autoCapitalize="off" autoComplete="off" spellCheck={false} placeholder="leer = alle mit Mannschafts-Login" />
          <span className="small muted">
            Groß-/Kleinschreibung beachten. Kommando-Login bekommen derzeit {commandPeople.length}{' '}
            {commandPeople.length === 1 ? 'Person' : 'Personen'}{commandPeople.length ? `: ${commandPeople.map(m => m.name).join(', ')}` : ''}.
            {!kdoGroup && ' Hinweis: Eine Gruppe „Kommandantschaft“ gibt es nicht – nur Admins bekommen den Kommando-Login.'}
          </span>
        </div>
        <button className="btn secondary" disabled={!crew.trim() || !changed}>Speichern</button>
      </form>
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
    </div>
  );
}

function AddMemberSheet({ groups, onClose, onSaved }: { groups: Group[]; onClose: () => void; onSaved: () => void }) {
  const toError = useApiError();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [passNumber, setPassNumber] = useState('');
  const [rank, setRank] = useState<string>('Feuerwehrmann/-frau');
  const [memberGroups, setMemberGroups] = useState<string[]>([]);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!firstName.trim() || !lastName.trim() || !passNumber.trim()) return setError('Vorname, Nachname und Feuerwehrpassnummer angeben.');
    setBusy(true);
    try {
      await api.post('/members', { firstName, lastName, passNumber, rank, groups: memberGroups, phone });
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
        <h2>Neues Mitglied</h2>
        <LoginFields firstName={firstName} lastName={lastName} passNumber={passNumber}
          setFirstName={setFirstName} setLastName={setLastName} setPassNumber={setPassNumber} />
        <div className="field">
          <label htmlFor="m-rank">Funktion</label>
          <select id="m-rank" className="input" value={rank} onChange={e => setRank(e.target.value)}>{RANKS.map(r => <option key={r}>{r}</option>)}</select>
        </div>
        <PhoneField value={phone} onChange={setPhone} />
        <GroupPicker groups={groups} value={memberGroups} onChange={setMemberGroups} />
        <p className="small muted" style={{ margin: 0 }}>
          Danach öffnet das Mitglied die App und registriert sein Handy mit genau diesen drei Angaben.
          Admin wird jemand, indem du danach die Rolle „Administrator“ vergibst.
        </p>
        <div className="msg error">{error}</div>
        <button className="btn" disabled={busy}>Speichern</button>
        <button type="button" className="btn ghost" onClick={onClose}>Schließen</button>
      </form>
    </Sheet>
  );
}

function LoginFields(p: {
  firstName: string; lastName: string; passNumber: string;
  setFirstName: (s: string) => void; setLastName: (s: string) => void; setPassNumber: (s: string) => void;
}) {
  return (
    <>
      <div className="field-row">
        <div className="field">
          <label htmlFor="m-first">Vorname</label>
          <input id="m-first" className="input" value={p.firstName} onChange={e => p.setFirstName(e.target.value)} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="m-last">Nachname</label>
          <input id="m-last" className="input" value={p.lastName} onChange={e => p.setLastName(e.target.value)} autoComplete="off" />
        </div>
      </div>
      <div className="field">
        <label htmlFor="m-pass">Feuerwehrpassnummer</label>
        <input id="m-pass" className="input num" value={p.passNumber} onChange={e => p.setPassNumber(e.target.value)}
          autoComplete="off" autoCapitalize="characters" spellCheck={false} />
        <span className="small muted">Bitte genau wie im Feuerwehrpass. Leerzeichen und Bindestriche sind egal.</span>
      </div>
    </>
  );
}

/** Mehrere Mitglieder auf einmal: Liste einfügen (z. B. aus Excel), Vorschau prüfen, anlegen */
function ImportSheet({ groups, onClose, onSaved }: { groups: Group[]; onClose: () => void; onSaved: () => void }) {
  const toError = useApiError();
  const [text, setText] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = parseList(text, groups);

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await api.post<ImportResult>('/members/import', { rows });
      setResult(r);
      setText('');
      onSaved();
    } catch (err) {
      setError(toError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <h2>Mitglieder aus Liste</h2>
        <p className="small muted" style={{ margin: 0 }}>
          Pro Zeile ein Mitglied: <b>Vorname; Nachname; Feuerwehrpassnummer</b> (optional <b>; Funktion; Zuteilung; Telefon</b>, Zuteilung z. B. „1. Zug / Atemschutz“).
          Spalten aus Excel kopieren geht auch. Schon vorhandene Passnummern werden übersprungen.
        </p>
        <textarea className="input" rows={7} value={text} onChange={e => { setText(e.target.value); setResult(null); }}
          placeholder={'Max; Muster; 123456\nAnna; Beispiel; 234567; Gruppenkommandant'} spellCheck={false}
          style={{ fontFamily: 'ui-monospace, monospace', fontSize: 13 }} />
        {rows.length > 0 && (
          <div className="list" style={{ boxShadow: 'none', border: '1px solid var(--line)', maxHeight: '30dvh', overflowY: 'auto' }}>
            {rows.map((r, i) => (
              <div key={i} className="list-item" style={{ cursor: 'default' }}>
                <span className="grow" style={{ flex: 1, minWidth: 0 }}>
                  <div className="title">{r.firstName} {r.lastName}</div>
                  <div className="sub">
                    Pass {r.passNumber || '–'}{r.rank ? ` · ${r.rank}` : ''}
                    {r.groups?.length ? ` · ${r.groups.map(id => groups.find(g => g.id === id)?.name).join(', ')}` : ''}
                  </div>
                </span>
              </div>
            ))}
          </div>
        )}
        {result && (
          <div className={`banner ${result.skipped.length ? 'orange' : 'green'}`}>
            {result.created} angelegt{result.updated ? `, bei ${result.updated} schon vorhandenen die Zuteilung ergänzt` : ''}{result.skipped.length ? `, ${result.skipped.length} übersprungen:` : '.'}
            {result.skipped.length > 0 && (
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {result.skipped.map(s => <li key={s.line}>Zeile {s.line} ({s.name}): {s.reason}</li>)}
              </ul>
            )}
          </div>
        )}
        <div className="msg error">{error}</div>
        <button className="btn" disabled={busy || !rows.length} onClick={() => void save()}>
          {busy ? 'Lege an …' : rows.length ? `${rows.length} Mitglied${rows.length === 1 ? '' : 'er'} anlegen` : 'Anlegen'}
        </button>
        <button type="button" className="btn ghost" onClick={onClose}>Schließen</button>
      </div>
    </Sheet>
  );
}

/** Zeilen "Vorname; Nachname; Passnummer[; Funktion[; Zuteilung]]" – getrennt mit Tab, Semikolon oder Komma.
 *  Zuteilung: Gruppennamen, getrennt mit Komma oder Schrägstrich, z. B. "1. Zug / Atemschutz" */
function parseList(text: string, groups: Group[] = []): ImportRow[] {
  return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).flatMap(line => {
    const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : line.includes(',') ? ',' : null;
    let parts = sep ? line.split(sep).map(x => x.trim()) : line.split(/\s+/);
    if (!sep) {
      // nur Leerzeichen: erstes Wort Vorname, letztes Passnummer, dazwischen Nachname
      if (parts.length < 3) return [{ firstName: parts[0] ?? '', lastName: '', passNumber: parts[1] ?? '' }];
      parts = [parts[0], parts.slice(1, -1).join(' '), parts[parts.length - 1]];
    }
    // Kopfzeile aus Excel überspringen
    if (/^vorname$/i.test(parts[0] ?? '')) return [];
    const [firstName = '', lastName = '', passNumber = '', rank = '', zuteilung = '', phone = ''] = parts;
    const ids = zuteilung.split(/[,/+]/).map(x => foldName(x)).filter(Boolean)
      .map(n => groups.find(g => foldName(g.name) === n)?.id).filter((x): x is string => !!x);
    return [{ firstName, lastName, passNumber, ...(rank ? { rank } : {}), ...(ids.length ? { groups: ids } : {}), ...(phone ? { phone } : {}) }];
  });
}

function EditMemberSheet({ member, categories, groups, onClose, onSaved }: {
  member: Member; categories: string[]; groups: Group[]; onClose: () => void; onSaved: () => void;
}) {
  const toError = useApiError();
  const { me, refresh } = useAuth();
  const self = me?.id === member.id;
  const [firstName, setFirstName] = useState(member.firstName);
  const [lastName, setLastName] = useState(member.lastName);
  const [passNumber, setPassNumber] = useState(member.passNumber ?? '');
  const [rank, setRank] = useState(member.rank);
  const [memberGroups, setMemberGroups] = useState<string[]>(member.groups);
  const [phone, setPhone] = useState(member.phone ? formatPhone(member.phone) : '');
  const [role, setRole] = useState<Role>(member.role);
  const [allQuiz, setAllQuiz] = useState(member.quizAccess === null);
  const [quiz, setQuiz] = useState<string[]>(member.quizAccess ?? []);
  const [error, setError] = useState('');

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
      if (self) await refresh(); // eigener Name/Rang in der Kopfzeile aktualisieren
      onSaved();
    } catch (err) {
      setError(toError(err));
    }
  };

  const loginChanged = firstName !== member.firstName || lastName !== member.lastName || passNumber !== (member.passNumber ?? '');
  const save = () => void run(() => api.patch(`/members/${member.id}`, {
    ...(loginChanged ? { firstName, lastName, passNumber } : {}),
    rank, role, quizAccess: allQuiz ? null : quiz, groups: memberGroups,
    ...(phone !== (member.phone ? formatPhone(member.phone) : '') ? { phone } : {}),
  }));

  const removeDevice = () => {
    const what = member.deviceCount > 1 ? `Alle ${member.deviceCount} Geräte` : 'Gerät';
    if (!confirm(`${what} von ${member.name} entfernen? Sofort abgemeldet; danach kann ${member.name} ein Gerät neu registrieren.`)) return;
    void run(() => api.del(`/members/${member.id}/device`));
  };

  const remove = () => {
    if (!confirm(`${member.name} endgültig löschen? Auch Gerät und Quiz-Ergebnisse werden gelöscht.`)) return;
    void run(() => api.del(`/members/${member.id}`));
  };

  const toggle = (c: string) => setQuiz(q => (q.includes(c) ? q.filter(x => x !== c) : [...q, c]));
  const ranks = !rank || RANKS.includes(rank as (typeof RANKS)[number]) ? RANKS : [rank, ...RANKS];

  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <div className="sheet-head">
          <MemberAvatar m={member} />
          <div className="grow">
            <h2>{member.name}</h2>
            <div className="small muted">Angelegt {formatDateTime(member.createdAt)} · {member.quizCount} Quiz-Durchgänge</div>
          </div>
        </div>

        <div className="card inset stack">
          <h3><Smartphone /> {member.deviceCount > 1 ? `Geräte (${member.deviceCount})` : 'Gerät'}</h3>
          {member.device ? (
            <>
              <div className="kv"><span className="k">{member.deviceCount > 1 ? 'Zuletzt benutzt' : 'Gerät'}</span><span className="v">{member.device.label}</span></div>
              <div className="kv"><span className="k">Registriert</span><span className="v">{formatDateTime(member.device.createdAt)}</span></div>
              <div className="kv"><span className="k">Zuletzt aktiv</span><span className="v">{lastSeenText(lastSeenOf(member) ?? member.device.lastSeen)}</span></div>
              {self
                ? <div className="small muted">Deine eigenen Geräte verwaltest du unter „Mein Konto“.</div>
                : <button className="btn danger" onClick={removeDevice}><Trash2 /> {member.deviceCount > 1 ? 'Alle Geräte entfernen' : 'Gerät entfernen'}</button>}
            </>
          ) : (
            <>
              {member.lastSeen && <div className="kv"><span className="k">Zuletzt aktiv</span><span className="v">{lastSeenText(member.lastSeen)}</span></div>}
              <div className="small muted">
                Kein Gerät registriert. {member.name} öffnet die App und meldet sich mit Vorname, Nachname und Feuerwehrpassnummer an.
              </div>
            </>
          )}
        </div>

        {!member.passNumber && <div className="banner orange"><TriangleAlert /> Feuerwehrpassnummer fehlt – bitte eintragen, sonst ist keine Registrierung möglich.</div>}
        <LoginFields firstName={firstName} lastName={lastName} passNumber={passNumber}
          setFirstName={setFirstName} setLastName={setLastName} setPassNumber={setPassNumber} />
        <div className="field">
          <label>Funktion</label>
          <select className="input" value={rank} onChange={e => setRank(e.target.value)}>
            <option value="">– keine Angabe –</option>
            {ranks.map(r => <option key={r}>{r}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Rolle</label>
          <select className="input" value={role} disabled={self} onChange={e => setRole(e.target.value as Role)}>
            <option value="member">Mitglied</option>
            <option value="admin">Administrator</option>
          </select>
          {self && <span className="small muted">Die eigene Admin-Rolle kann nur ein anderer Admin ändern.</span>}
        </div>
        <PhoneField value={phone} onChange={setPhone} />
        <GroupPicker groups={groups} value={memberGroups} onChange={setMemberGroups} />
        <div className="field">
          <label>Ausbildung – freigegebene Kategorien</label>
          <label className="check"><input type="checkbox" checked={allQuiz} onChange={e => setAllQuiz(e.target.checked)} /> Alle Kategorien</label>
          {!allQuiz && (
            <div className="chips">
              {categories.map(c => (
                <button key={c} type="button" className="chip" aria-pressed={quiz.includes(c)} onClick={() => toggle(c)}>{c}</button>
              ))}
            </div>
          )}
        </div>
        <div className="msg error">{error}</div>
        <button className="btn" onClick={save}>Speichern</button>
        {!self && (
          <div className="btn-row">
            <button className="btn ghost" onClick={() => void run(() => api.patch(`/members/${member.id}`, { active: !member.active }))}>
              {member.active ? 'Deaktivieren' : 'Wieder aktivieren'}
            </button>
            <button className="btn danger" onClick={remove}><Trash2 /> Löschen</button>
          </div>
        )}
        <button type="button" className="btn ghost" onClick={onClose}>Schließen</button>
      </div>
    </Sheet>
  );
}

/** Zuteilung eines Mitglieds (mehrere möglich) */
function GroupPicker({ groups, value, onChange }: { groups: Group[]; value: string[]; onChange: (v: string[]) => void }) {
  if (!groups.length) return null;
  return (
    <div className="field">
      <label>Zuteilung (für Benachrichtigungen)</label>
      <div className="chips">
        {groups.map(g => (
          <button key={g.id} type="button" className="chip" aria-pressed={value.includes(g.id)}
            onClick={() => onChange(value.includes(g.id) ? value.filter(x => x !== g.id) : [...value, g.id])}>{g.name}</button>
        ))}
      </div>
    </div>
  );
}

/** Gruppen (Züge, Atemschutz, Maschinisten …) und Vorlaufzeit der Termin-Erinnerung */
/** Administratoren festlegen: hinzufügen und entfernen (die eigene Rolle kann nur ein anderer Admin ändern) */
function AdminsCard({ admins, candidates, onChanged }: { admins: Member[]; candidates: Member[]; onChanged: () => void }) {
  const toError = useApiError();
  const { me } = useAuth();
  const [pick, setPick] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const setRole = async (m: Member, role: Role) => {
    try {
      await api.patch(`/members/${m.id}`, { role });
      setMsg({ ok: true, text: role === 'admin' ? `${m.name} ist jetzt Administrator.` : `${m.name} ist kein Administrator mehr.` });
      setPick('');
      onChanged();
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };
  const add = () => {
    const m = candidates.find(x => x.id === pick);
    if (m && confirm(`${m.name} zum Administrator machen? Admins dürfen Mitglieder, Geräte, Termine und alle Einstellungen ändern.`)) void setRole(m, 'admin');
  };
  const remove = (m: Member) => {
    const devices = m.deviceCount > 1 ? ` Von den ${m.deviceCount} Geräten bleibt nur das zuletzt benutzte angemeldet.` : '';
    if (confirm(`${m.name} die Admin-Rechte entziehen?${devices}`)) void setRole(m, 'member');
  };
  return (
    <div className="card stack">
      <h3><ShieldCheck /> Administratoren ({admins.length})</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Admins pflegen Mitglieder, Geräte, Termine und Einstellungen und bekommen den Kommando-Login. Es empfiehlt sich,
        mindestens zwei Admins zu haben. Die eigene Admin-Rolle kann nur ein anderer Admin entziehen.
      </p>
      <div className="list">
        {admins.map(a => (
          <div key={a.id} className="list-item" style={{ cursor: 'default' }}>
            <MemberAvatar m={a} />
            <span className="grow" style={{ flex: 1, minWidth: 0 }}>
              <div className="title">{a.name}{a.id === me?.id && <span className="badge">Du</span>}</div>
              <div className="sub">{[a.rank, a.deviceCount ? `${a.deviceCount} ${a.deviceCount === 1 ? 'Gerät' : 'Geräte'}` : 'kein Gerät'].filter(Boolean).join(' · ')}</div>
            </span>
            {a.id !== me?.id && (
              <button className="icon-btn danger" aria-label={`${a.name} die Admin-Rechte entziehen`} onClick={() => remove(a)}><ShieldOff size={18} /></button>
            )}
          </div>
        ))}
      </div>
      <div className="field">
        <label htmlFor="admin-add">Administrator hinzufügen</label>
        <div className="row">
          <select id="admin-add" className="input small grow" value={pick} onChange={e => setPick(e.target.value)}>
            <option value="">– Mitglied wählen –</option>
            {candidates.map(m => <option key={m.id} value={m.id}>{m.name}{m.rank ? ` (${m.rank})` : ''}</option>)}
          </select>
          <button className="btn small secondary" disabled={!pick} onClick={add}><Plus size={16} /> Hinzufügen</button>
        </div>
      </div>
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
    </div>
  );
}

/** Aufgeklappte Gruppe: Mitglieder als Namen mit ×, Auswahlfeld zum Hinzufügen; jede Änderung wird sofort gespeichert */
function GroupInline({ group, members, meId, onChanged, onMany }: {
  group: Group; members: Member[]; meId?: string; onChanged: () => void; onMany: () => void;
}) {
  const toError = useApiError();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const byName = (a: Member, b: Member) => a.lastName.localeCompare(b.lastName, 'de') || a.firstName.localeCompare(b.firstName, 'de');
  const inGroup = members.filter(m => m.groups.includes(group.id)).sort(byName);
  const others = members.filter(m => !m.groups.includes(group.id)).sort(byName);
  const change = async (m: Member, add: boolean) => {
    setBusy(m.id);
    setError('');
    try {
      if (add) await api.post(`/admin/groups/${group.id}/members/${m.id}`);
      else await api.del(`/admin/groups/${group.id}/members/${m.id}`);
      onChanged();
    } catch (err) {
      setError(toError(err));
    } finally {
      setBusy(null);
    }
  };
  const togglePublic = async (on: boolean) => {
    setError('');
    try {
      await api.put(`/admin/groups/${group.id}/public`, { public: on });
      onChanged();
    } catch (err) {
      setError(toError(err));
    }
  };
  return (
    <div className="group-inline stack">
      <label className="check small">
        <input type="checkbox" checked={!!group.public} onChange={e => void togglePublic(e.target.checked)} />
        Termine dieser Gruppe sehen alle – und alle bekommen die Benachrichtigungen dazu
      </label>
      <select className="input small" value="" aria-label={`Person zu ${group.name} hinzufügen`} disabled={!!busy || !others.length}
        onChange={e => { const m = others.find(x => x.id === e.target.value); if (m) void change(m, true); }}>
        <option value="">{others.length ? '+ Person hinzufügen …' : 'Alle Mitglieder sind zugeteilt'}</option>
        {others.map(m => <option key={m.id} value={m.id}>{m.lastName} {m.firstName}{m.id === meId ? ' (du)' : ''}</option>)}
      </select>
      {inGroup.length ? (
        <div className="member-chips">
          {inGroup.map(m => (
            <span key={m.id} className={`member-chip${busy === m.id ? ' busy' : ''}`}>
              {m.lastName} {m.firstName}{m.id === meId ? ' (du)' : ''}
              <button type="button" aria-label={`${m.name} aus ${group.name} entfernen`} disabled={!!busy} onClick={() => void change(m, false)}><X size={14} /></button>
            </span>
          ))}
        </div>
      ) : <div className="small muted">Noch niemand zugeteilt.</div>}
      {error && <div className="msg error">{error}</div>}
      <button type="button" className="link small" onClick={onMany}>Mehrere auf einmal an- oder abwählen</button>
    </div>
  );
}

/** Gruppe antippen → Mitglieder auswählen (auch sich selbst) */
function GroupMembersSheet({ group, members, onClose, onSaved }: { group: Group; members: Member[]; onClose: () => void; onSaved: () => void }) {
  const toError = useApiError();
  const { me } = useAuth();
  const [chosen, setChosen] = useState<string[]>(() => members.filter(m => m.groups.includes(group.id)).map(m => m.id));
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const q = foldName(query);
  // „Du“ zuerst, dann zugeteilte, dann alphabetisch
  const sorted = [...members].sort((a, b) =>
    Number(b.id === me?.id) - Number(a.id === me?.id) || a.name.localeCompare(b.name, 'de'));
  const shown = q ? sorted.filter(m => foldName(`${m.name} ${m.rank}`).includes(q)) : sorted;
  const toggle = (id: string) => setChosen(c => (c.includes(id) ? c.filter(x => x !== id) : [...c, id]));
  const save = async () => {
    try {
      await api.put(`/admin/groups/${group.id}/members`, { memberIds: chosen });
      onSaved();
    } catch (err) {
      setError(toError(err));
    }
  };
  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <h2>{group.name}</h2>
        <div className="small muted">{chosen.length} {chosen.length === 1 ? 'Mitglied' : 'Mitglieder'} ausgewählt. Antippen zum Zuteilen oder Entfernen.</div>
        {members.length > 8 && (
          <div className="search">
            <Search aria-hidden="true" />
            <input className="input" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Mitglied suchen" aria-label="Mitglied suchen" />
          </div>
        )}
        <div className="list group-members">
          {shown.map(m => (
            <label key={m.id} className="list-item check-item">
              <input type="checkbox" checked={chosen.includes(m.id)} onChange={() => toggle(m.id)} />
              <span className="grow" style={{ flex: 1, minWidth: 0 }}>
                <div className="title">{m.name}{m.id === me?.id && <span className="badge">Du</span>}</div>
                {m.rank && <div className="sub">{m.rank}</div>}
              </span>
            </label>
          ))}
        </div>
        <div className="msg error">{error}</div>
        <button className="btn" onClick={() => void save()}>Speichern</button>
        <button className="btn ghost" onClick={onClose}>Abbrechen</button>
      </div>
    </Sheet>
  );
}

/** Reihenfolge der Reiter für alle festlegen */
function TabOrderCard() {
  const toError = useApiError();
  const { me, refresh } = useAuth();
  const [order, setOrder] = useState<TabId[]>(() => (me?.tabOrder ? normalizeTabOrder(me.tabOrder) : DEFAULT_TAB_ORDER));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const save = async (next: TabId[] | null) => {
    try {
      await api.put('/admin/tab-order', { order: next ?? [] });
      if (!next) setOrder(DEFAULT_TAB_ORDER);
      await refresh();
      setMsg({ ok: true, text: next ? 'Gespeichert – gilt für alle (nach dem nächsten Öffnen der App).' : 'Standard-Reihenfolge wiederhergestellt.' });
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };
  return (
    <div className="card stack">
      <h3><LayoutGrid /> Reihenfolge der Reiter</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Die ersten vier stehen in der Leiste unten, der Rest unter „Mehr“. Gilt für alle Geräte. Reiter, die jemand nicht
        sehen darf (Administration, Einsatzarchiv), werden übersprungen – dann rückt der nächste nach. Jeder kann unter
        „Mein Konto“ zusätzlich eine eigene Reihenfolge für sein Handy wählen.
      </p>
      <TabOrderEditor value={order} onChange={setOrder} />
      {readOwnTabOrder() && <div className="small muted">Hinweis: Auf diesem Gerät ist eine eigene Reihenfolge eingestellt (Mein Konto) – sie gilt hier statt dieser.</div>}
      <div className="btn-row">
        <button className="btn small" onClick={() => void save(order)}>Für alle speichern</button>
        <button className="btn small ghost" onClick={() => void save(null)}>Standard</button>
      </div>
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
    </div>
  );
}

function GroupsCard({ groups, members, onChanged }: { groups: Group[]; members: Member[]; onChanged: () => void }) {
  const toError = useApiError();
  const [name, setName] = useState('');
  const [days, setDays] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState<Group | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const { me } = useAuth();

  useEffect(() => {
    api.get<{ remindDays: number }>('/push/status').then(r => setDays(r.remindDays)).catch(() => {});
  }, []);

  const act = async (action: () => Promise<unknown>, ok?: string) => {
    try {
      await action();
      setMsg(ok ? { ok: true, text: ok } : null);
      onChanged();
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };
  const add = () => void act(() => api.post('/admin/groups', { name }), 'Gruppe angelegt.').then(() => setName(''));
  const rename = (g: Group) => {
    const n = prompt('Neuer Name der Gruppe', g.name);
    if (n && n.trim() && n !== g.name) void act(() => api.put(`/admin/groups/${g.id}`, { name: n }));
  };
  const remove = (g: Group) => {
    if (confirm(`Gruppe „${g.name}“ löschen? Die Zuteilungen der Mitglieder und Termine zu dieser Gruppe werden entfernt.`)) {
      void act(() => api.del(`/admin/groups/${g.id}`));
    }
  };
  const saveDays = () => days && void act(() => api.put('/admin/push-settings', { remindDays: days }), 'Gespeichert.');

  return (
    <div className="card stack">
      <h3><Users /> Gruppen und Benachrichtigungen</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Gruppe antippen: Personen mit dem Auswahlfeld hinzufügen oder mit × entfernen – auch dich selbst. Bei Terminen bestimmt „Für wen?“, wer die
        Benachrichtigung bekommt (z. B. Atemschutzübung nur an „Atemschutz“, Gesamtübung an alle). Neue Gruppen z. B. „Jugend“ oder „Einsatzleitung“.
      </p>
      <div className="list">
        {groups.map(g => (
          <div key={g.id} className="group-block">
            <div className="list-item" style={{ cursor: 'default' }}>
              <button className="grow plain-btn" style={{ flex: 1 }} aria-expanded={expanded === g.id}
                onClick={() => setExpanded(x => (x === g.id ? null : g.id))} aria-label={`${g.name}: Mitglieder anzeigen und zuteilen`}>
                <div className="title">{g.name}{me && members.some(m => m.id === me.id && m.groups.includes(g.id)) && <span className="badge">Du</span>}</div>
                <div className="sub num">{members.filter(m => m.groups.includes(g.id)).length} Mitglieder · {expanded === g.id ? 'zuklappen' : 'antippen zum Zuteilen'}</div>
              </button>
              <button className="icon-btn" aria-label={`${g.name} umbenennen`} onClick={() => rename(g)}><Pencil size={18} /></button>
              <button className="icon-btn danger" aria-label={`${g.name} löschen`} onClick={() => remove(g)}><Trash2 size={18} /></button>
            </div>
            {expanded === g.id && <GroupInline group={g} members={members} meId={me?.id} onChanged={onChanged} onMany={() => setOpen(g)} />}
          </div>
        ))}
      </div>
      <form className="row" onSubmit={e => { e.preventDefault(); if (name.trim()) add(); }}>
        <input className="input small grow" value={name} onChange={e => setName(e.target.value)} placeholder="Neue Gruppe" aria-label="Neue Gruppe" />
        <button className="btn small secondary" disabled={!name.trim()}><Plus size={16} /> Anlegen</button>
      </form>
      <div className="field" style={{ marginTop: 4 }}>
        <label htmlFor="remind-days">Termin-Erinnerung (Tage vorher)</label>
        <div className="row">
          <input id="remind-days" className="input small num" style={{ width: 88 }} type="number" min={1} max={30}
            value={days ?? ''} onChange={e => setDays(Number(e.target.value) || null)} />
          <button className="btn small secondary" disabled={!days} onClick={saveDays}>Speichern</button>
        </div>
      </div>
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
      {open && <GroupMembersSheet group={open} members={members} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); onChanged(); }} />}
    </div>
  );
}

/** 436641234567 → +43 664 1234567 (nur Anzeige) */
function formatPhone(p: string): string {
  return p.startsWith('43') ? `+43 ${p.slice(2, 5)} ${p.slice(5)}` : `+${p}`;
}

function PhoneField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="field">
      <label htmlFor="m-phone">Telefonnummer (optional)</label>
      <input id="m-phone" className="input" type="tel" inputMode="tel" value={value} onChange={e => onChange(e.target.value)}
        placeholder="z. B. 0664 1234567" autoComplete="off" />
      <span className="small muted">Damit kann das Mitglied „Zurücksetzung beantragen“ (neues Handy, Daten vergessen).</span>
    </div>
  );
}

/** Offene Anfragen auf Zurücksetzung (Name + Telefonnummer haben gepasst) */
function ResetRequestsCard({ onChanged }: { onChanged: () => void }) {
  const toError = useApiError();
  const [list, setList] = useState<ResetRequest[]>([]);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    api.get<ResetRequest[]>('/admin/reset-requests').then(setList).catch(() => {});
  }, []);
  useEffect(load, [load]);

  const done = async (r: ResetRequest, removeDevice: boolean) => {
    if (removeDevice && !confirm(`Altes Gerät von ${r.name} entfernen? Danach kann sich ${r.name} mit Vorname, Nachname und Feuerwehrpassnummer neu registrieren.`)) return;
    try {
      await api.post(`/admin/reset-requests/${r.id}/done`, { removeDevice });
      load();
      onChanged();
    } catch (err) {
      setError(toError(err));
    }
  };

  const open = list.filter(r => r.status === 'open');
  if (!open.length) return null;
  return (
    <div className="card stack attention">
      <h3><TriangleAlert /> Offene Anfragen auf Zurücksetzung ({open.length})</h3>
      {open.map(r => (
        <div key={r.id} className="stack request" style={{ gap: 6 }}>
          <div className="subhead">{r.name}</div>
          <div className="small muted">
            {formatDateTime(r.createdAt)} · Anfrage von: {r.deviceLabel || 'unbekannt'} · registriert: {r.currentDevice ?? 'kein Gerät'}
          </div>
          {r.message && <div className="small">„{r.message}“</div>}
          <div className="small muted">Die Angaben stimmen mit den hinterlegten Daten überein. Tipp: kurz zurückrufen und nachfragen.</div>
          <div className="stack" style={{ gap: 8 }}>
            {r.currentDevice
              ? <button className="btn" onClick={() => void done(r, true)}><Trash2 /> Altes Gerät entfernen & erledigt</button>
              : <button className="btn" onClick={() => void done(r, false)}>Erledigt</button>}
            {r.currentDevice && <button className="btn ghost" onClick={() => void done(r, false)}>Nur erledigt</button>}
          </div>
        </div>
      ))}
      {error && <div className="msg error">{error}</div>}
    </div>
  );
}

/** E-Mail-Adresse der Admins für Benachrichtigungen (z. B. Zurücksetzung beantragt) */
function NotifyMailCard() {
  const toError = useApiError();
  const [email, setEmail] = useState('');
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    api.get<{ email: string; mailConfigured: boolean }>('/admin/notify-settings')
      .then(r => { setEmail(r.email); setConfigured(r.mailConfigured); }).catch(() => {});
  }, []);
  const save = async () => {
    try {
      const r = await api.put<{ email: string }>('/admin/notify-settings', { email });
      setEmail(r.email);
      setMsg({ ok: true, text: 'Gespeichert.' });
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };
  const test = async () => {
    try {
      await api.post('/admin/notify-settings/test');
      setMsg({ ok: true, text: 'Probe-E-Mail verschickt.' });
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };
  return (
    <div className="card stack">
      <h3><Mail /> E-Mail an die Admins</h3>
      <p className="small muted" style={{ margin: 0 }}>
        An diese Adresse(n) geht z. B. „Zurücksetzung beantragt“. Mehrere Adressen mit Komma trennen.
        {configured === false && ' Noch nicht aktiv: dafür in Cloudflare das Secret RESEND_API_KEY hinterlegen (Anleitung: docs/BENACHRICHTIGUNGEN.md). Bis dahin informiert die App die Admins per Push und hier in der Liste.'}
      </p>
      <form className="stack" style={{ gap: 8 }} onSubmit={e => { e.preventDefault(); void save(); }}>
        <input className="input small" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="admin@beispiel.at" aria-label="Admin-E-Mail-Adresse" />
        <div className="btn-row">
          <button className="btn secondary">Speichern</button>
          <button type="button" className="btn ghost" disabled={!configured || !email} onClick={() => void test()}>Probe-E-Mail</button>
        </div>
      </form>
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
    </div>
  );
}
