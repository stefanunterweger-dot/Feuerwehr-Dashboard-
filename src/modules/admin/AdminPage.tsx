import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, ClipboardList, Link2, Printer, QrCode, Search, Share2, ShieldCheck, Smartphone, TriangleAlert, UserPlus } from 'lucide-react';
import QRCode from 'qrcode';
import {
  foldName, RANKS, type ImportResult, type ImportRow, type Member, type QuizCategory, type Role, type Settings,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { appUrl } from '../../lib/device';
import posterLogos from '../../assets/logos-poster.svg';
import { useApiError, useAuth } from '../../auth';
import { Sheet } from '../../components/Sheet';
import { PlateLinkCard, RescueAdminCard } from '../rettungskarten/RescueAdmin';

export function AdminPage() {
  const toError = useApiError();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [editing, setEditing] = useState<Member | null>(null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api.get<Member[]>('/members').then(setMembers).catch(err => setError(toError(err)));
  }, [toError]);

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

      <div className="row">
        <h3 className="grow" style={{ margin: 0 }}>Mitglieder ({active.length})</h3>
        <button className="btn small secondary" onClick={() => setImporting(true)}><ClipboardList /> Liste</button>
        <button className="btn small" onClick={() => setAdding(true)}><UserPlus /> Neu</button>
      </div>
      {members && <div className="small muted">{withDevice} von {active.length} haben ein Gerät registriert.</div>}
      {missingPass > 0 && (
        <div className="banner orange">
          <TriangleAlert size={16} style={{ verticalAlign: '-3px' }} /> Bei {missingPass === 1 ? '1 Mitglied' : `${missingPass} Mitgliedern`} fehlt
          die Feuerwehrpassnummer – ohne sie ist keine Registrierung möglich.
        </div>
      )}
      {active.length > 8 && (
        <div className="row">
          <Search size={18} className="muted" />
          <input className="input grow" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Mitglied suchen" aria-label="Mitglied suchen" />
        </div>
      )}
      <MemberList members={shown} onSelect={setEditing} />
      {inactive.length > 0 && (
        <>
          <h3 className="muted" style={{ margin: '8px 0 0' }}>Deaktiviert ({inactive.length})</h3>
          <MemberList members={inactive} onSelect={setEditing} />
        </>
      )}

      <div className="card stack">
        <h3><ShieldCheck /> Administratoren ({admins.length})</h3>
        <div className="chips">{admins.map(a => <span key={a.id} className="badge">{a.name}</span>)}</div>
        <p className="small muted" style={{ margin: 0 }}>
          Admins pflegen Mitglieder, Geräte, Termine und Einstellungen. Ein Mitglied antippen und die Rolle auf „Administrator“
          stellen, um weitere Admins festzulegen. Es empfiehlt sich, mindestens zwei Admins zu haben.
        </p>
      </div>

      <QrCard />
      <LiveCodeCard />
      <PlateLinkCard />
      <RescueAdminCard />

      {adding && <AddMemberSheet onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
      {importing && <ImportSheet onClose={() => setImporting(false)} onSaved={load} />}
      {editing && (
        <EditMemberSheet
          member={editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
    </div>
  );
}

function MemberList({ members, onSelect }: { members: Member[]; onSelect: (m: Member) => void }) {
  if (!members.length) return <div className="empty">Noch keine Mitglieder.</div>;
  return (
    <div className="list">
      {members.map(m => (
        <button key={m.id} className="list-item" onClick={() => onSelect(m)}>
          <span className="grow" style={{ flex: 1, minWidth: 0 }}>
            <div className="title">{m.name} {m.role === 'admin' && <span className="badge">Admin</span>}</div>
            <div className="sub">
              {[m.rank, m.device ? `${m.device.label}, zuletzt aktiv ${formatDateTime(m.device.lastSeen)}` : 'kein Gerät registriert'].filter(Boolean).join(' · ')}
            </div>
            {!m.passNumber && <div className="sub" style={{ color: 'var(--orange)', fontWeight: 600 }}>Feuerwehrpassnummer fehlt</div>}
          </span>
          {m.device ? <Smartphone className="chev" /> : null}
          <ChevronRight className="chev" />
        </button>
      ))}
    </div>
  );
}

/** Aushang für das Feuerwehrhaus: QR-Codes für die Web-App und die Android-App (kein Geheimnis – angemeldet wird mit Passnummer) */
function QrCard() {
  const [codes, setCodes] = useState<{ web: string; android: string } | null>(null);
  const [msg, setMsg] = useState('');
  const [printing, setPrinting] = useState(false);
  const web = appUrl();
  const android = `${location.origin}/app/android/`;

  useEffect(() => {
    const opts = { margin: 1, width: 640, errorCorrectionLevel: 'M' as const };
    Promise.all([QRCode.toDataURL(web, opts), QRCode.toDataURL(android, opts)])
      .then(([w, a]) => setCodes({ web: w, android: a }))
      .catch(() => setCodes(null));
  }, [web, android]);

  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done);
    const t = setTimeout(() => window.print(), 100);
    return () => { clearTimeout(t); window.removeEventListener('afterprint', done); };
  }, [printing]);

  const share = async () => {
    const text = `FF Sirnitz Einsatz-App\nWeb-App (iPhone und alle Geräte): ${web}\nAndroid-App: ${android}\nÖffnen, installieren und mit Vorname, Nachname und Feuerwehrpassnummer registrieren.`;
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
        Die QR-Codes öffnen die Web-App bzw. laden die Android-App. Registrieren kann sich nur, wer mit Vorname,
        Nachname und Feuerwehrpassnummer hier in der Mitgliederliste steht.
      </p>
      {codes && (
        <div className="qr-pair">
          <figure><img src={codes.web} alt="QR-Code Web-App" /><figcaption>Web-App<br /><span>iPhone & alle Geräte</span></figcaption></figure>
          <figure><img src={codes.android} alt="QR-Code Android-App" /><figcaption>Android-App<br /><span>Anleitung & Download</span></figcaption></figure>
        </div>
      )}
      <div className="btn-row">
        <button className="btn secondary" disabled={!codes} onClick={() => setPrinting(true)}><Printer /> Aushang drucken</button>
        <button className="btn secondary" onClick={() => void share()}><Share2 /> Links teilen</button>
      </div>
      {msg && <div className="msg ok">{msg}</div>}
      {printing && codes && createPortal(<Poster codes={codes} web={web} />, document.body)}
    </div>
  );
}

/** Druckansicht A4: QR-Codes mit kurzer Anleitung */
function Poster({ codes, web }: { codes: { web: string; android: string }; web: string }) {
  return (
    <div className="print-poster">
      <img className="poster-logos" src={posterLogos} alt="" />
      <h1>FF Sirnitz – Einsatz-App</h1>
      <p className="lead">QR-Code mit der Handy-Kamera scannen</p>
      <div className="poster-qr">
        <figure>
          <img src={codes.web} alt="" />
          <figcaption><b>Web-App</b><br />iPhone & alle Geräte</figcaption>
        </figure>
        <figure>
          <img src={codes.android} alt="" />
          <figcaption><b>Android-App</b><br />herunterladen & installieren</figcaption>
        </figure>
      </div>
      <ol>
        <li><b>iPhone:</b> Web-App öffnen → <b>Teilen → Zum Home-Bildschirm</b> → App am Home-Bildschirm öffnen</li>
        <li><b>Android:</b> Android-App laden und installieren (einmalig „Installieren aus dieser Quelle“ erlauben) – oder die Web-App über Chrome-Menü → „App installieren“</li>
        <li>In der App <b>Vorname, Nachname und Feuerwehrpassnummer</b> eingeben – fertig. Das Handy bleibt angemeldet, ein Gerät pro Person.</li>
      </ol>
      <p className="code">{web.replace(/^https?:\/\//, '').replace(/\/$/, '')}</p>
      <p className="note">Probleme bei der Anmeldung? Bitte an einen Admin der App wenden.</p>
    </div>
  );
}

/** Feuerwehr Einsatz Info: Login-Code eintragen – gilt für alle im Live-Tab */
function LiveCodeCard() {
  const toError = useApiError();
  const [code, setCode] = useState('');
  const [current, setCurrent] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    api.get<Settings>('/settings').then(s => { setCode(s.liveCode); setCurrent(s.liveCode); }).catch(() => {});
  }, []);
  const save = async () => {
    try {
      const s = await api.put<Settings>('/settings', { liveCode: code.trim() });
      setCode(s.liveCode);
      setCurrent(s.liveCode);
      setMsg({ ok: true, text: 'Gespeichert – gilt ab sofort für alle.' });
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };
  return (
    <div className="card stack">
      <h3><Link2 /> Feuerwehr Einsatz Info</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Login-Code für die Einsatzkarte im Live-Tab. Gilt für alle Kameraden – niemand muss ihn selbst eingeben.
        Du kannst auch den ganzen Link einfügen (https://feuerwehr.einsatz.or.at/l/…).
      </p>
      <form className="stack" style={{ gap: 8 }} onSubmit={e => { e.preventDefault(); void save(); }}>
        <label className="small" htmlFor="live-code" style={{ fontWeight: 600 }}>Login-Code</label>
        <input id="live-code" className="input" value={code} onChange={e => { setCode(e.target.value); setMsg(null); }}
          autoCapitalize="off" autoComplete="off" spellCheck={false} placeholder="z. B. 7pb7Gr717m" />
        <button className="btn secondary" disabled={!code.trim() || code.trim() === current}>Speichern</button>
      </form>
      <div className="small muted">Groß-/Kleinschreibung beachten.</div>
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
    </div>
  );
}

function AddMemberSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const toError = useApiError();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [passNumber, setPassNumber] = useState('');
  const [rank, setRank] = useState<string>('Feuerwehrmann/-frau');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!firstName.trim() || !lastName.trim() || !passNumber.trim()) return setError('Vorname, Nachname und Feuerwehrpassnummer angeben.');
    setBusy(true);
    try {
      await api.post('/members', { firstName, lastName, passNumber, rank });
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
        <p className="small muted" style={{ margin: 0 }}>
          Danach öffnet das Mitglied die App und registriert sein Handy mit genau diesen drei Angaben.
          Admin wird jemand, indem du danach die Rolle „Administrator“ vergibst.
        </p>
        <div className="msg error">{error}</div>
        <button className="btn" disabled={busy}>Speichern</button>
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
      <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
        <div className="field grow">
          <label htmlFor="m-first">Vorname</label>
          <input id="m-first" className="input" value={p.firstName} onChange={e => p.setFirstName(e.target.value)} autoComplete="off" />
        </div>
        <div className="field grow">
          <label htmlFor="m-last">Nachname</label>
          <input id="m-last" className="input" value={p.lastName} onChange={e => p.setLastName(e.target.value)} autoComplete="off" />
        </div>
      </div>
      <div className="field">
        <label htmlFor="m-pass">Feuerwehrpassnummer</label>
        <input id="m-pass" className="input" value={p.passNumber} onChange={e => p.setPassNumber(e.target.value)}
          autoComplete="off" autoCapitalize="characters" spellCheck={false} />
        <span className="small muted">Bitte genau wie im Feuerwehrpass. Leerzeichen und Bindestriche sind egal.</span>
      </div>
    </>
  );
}

/** Mehrere Mitglieder auf einmal: Liste einfügen (z. B. aus Excel), Vorschau prüfen, anlegen */
function ImportSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const toError = useApiError();
  const [text, setText] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = parseList(text);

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
          Pro Zeile ein Mitglied: <b>Vorname; Nachname; Feuerwehrpassnummer</b> (optional <b>; Funktion</b>).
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
                  <div className="sub">Pass {r.passNumber || '–'}{r.rank ? ` · ${r.rank}` : ''}</div>
                </span>
              </div>
            ))}
          </div>
        )}
        {result && (
          <div className={`banner ${result.skipped.length ? 'orange' : 'green'}`}>
            {result.created} angelegt{result.skipped.length ? `, ${result.skipped.length} übersprungen:` : '.'}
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
      </div>
    </Sheet>
  );
}

/** Zeilen "Vorname; Nachname; Passnummer[; Funktion]" – getrennt mit Tab, Semikolon oder Komma */
function parseList(text: string): ImportRow[] {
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
    const [firstName = '', lastName = '', passNumber = '', rank = ''] = parts;
    return [{ firstName, lastName, passNumber, ...(rank ? { rank } : {}) }];
  });
}

function EditMemberSheet({ member, categories, onClose, onSaved }: { member: Member; categories: string[]; onClose: () => void; onSaved: () => void }) {
  const toError = useApiError();
  const { me, refresh } = useAuth();
  const self = me?.id === member.id;
  const [firstName, setFirstName] = useState(member.firstName);
  const [lastName, setLastName] = useState(member.lastName);
  const [passNumber, setPassNumber] = useState(member.passNumber ?? '');
  const [rank, setRank] = useState(member.rank);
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
    rank, role, quizAccess: allQuiz ? null : quiz,
  }));

  const removeDevice = () => {
    if (!confirm(`Gerät von ${member.name} entfernen? Das Gerät ist sofort abgemeldet; danach kann ${member.name} ein Gerät neu registrieren.`)) return;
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
        <h2>{member.name}</h2>
        <div className="small muted">Angelegt {formatDateTime(member.createdAt)} · {member.quizCount} Quiz-Durchgänge</div>

        <div className="card stack" style={{ background: 'var(--bg)' }}>
          <h3><Smartphone /> Gerät</h3>
          {member.device ? (
            <>
              <div className="kv"><span className="k">Gerät</span><span className="v">{member.device.label}</span></div>
              <div className="kv"><span className="k">Registriert</span><span className="v">{formatDateTime(member.device.createdAt)}</span></div>
              <div className="kv"><span className="k">Zuletzt aktiv</span><span className="v">{formatDateTime(member.device.lastSeen)}</span></div>
              {self
                ? <div className="small muted">Dein eigenes Gerät meldest du unter „Mein Konto“ ab.</div>
                : <button className="btn ghost" style={{ color: 'var(--red-ink)' }} onClick={removeDevice}>Gerät entfernen</button>}
            </>
          ) : (
            <div className="small muted">
              Kein Gerät registriert. {member.name} öffnet die App und meldet sich mit Vorname, Nachname und Feuerwehrpassnummer an.
            </div>
          )}
        </div>

        {!member.passNumber && <div className="banner orange">Feuerwehrpassnummer fehlt – bitte eintragen, sonst ist keine Registrierung möglich.</div>}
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
            <button className="btn ghost" style={{ color: 'var(--red-ink)' }} onClick={remove}>Löschen</button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
