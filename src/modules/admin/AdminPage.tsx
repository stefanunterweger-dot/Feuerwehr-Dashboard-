import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Link2, Printer, QrCode, RefreshCw, Share2, ShieldCheck, Smartphone, UserPlus } from 'lucide-react';
import QRCode from 'qrcode';
import { formatCode, RANKS, type Member, type QuizCategory, type Role, type Settings } from '../../../shared/types';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { registrationUrl } from '../../lib/device';
import { useApiError, useAuth } from '../../auth';
import { Sheet } from '../../components/Sheet';

export function AdminPage() {
  const toError = useApiError();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [editing, setEditing] = useState<Member | null>(null);
  const [adding, setAdding] = useState(false);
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

  return (
    <div className="stack">
      <h2 className="page-title">Administration</h2>
      {error && <div className="banner red">{error}</div>}

      <QrCard />

      <div className="row">
        <h3 className="grow" style={{ margin: 0 }}>Mitglieder ({active.length})</h3>
        <button className="btn small" onClick={() => setAdding(true)}><UserPlus /> Neu</button>
      </div>
      {members && <div className="small muted">{withDevice} von {active.length} haben ein Gerät registriert.</div>}
      <MemberList members={active} onSelect={setEditing} />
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

      <LiveUrlCard />

      {adding && <AddMemberSheet onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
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
              {m.rank} · {m.device ? `${m.device.label}, zuletzt aktiv ${formatDateTime(m.device.lastSeen)}` : 'kein Gerät registriert'}
            </div>
          </span>
          {m.device ? <Smartphone className="chev" /> : null}
          <ChevronRight className="chev" />
        </button>
      ))}
    </div>
  );
}

/** QR-Code für das Feuerwehrhaus: anzeigen, drucken, teilen, neu erzeugen */
function QrCard() {
  const toError = useApiError();
  const [code, setCode] = useState('');
  const [image, setImage] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [printing, setPrinting] = useState(false);

  const show = useCallback(async (c: string) => {
    setCode(c);
    setImage(await QRCode.toDataURL(registrationUrl(c), { margin: 1, width: 640, errorCorrectionLevel: 'M' }));
  }, []);

  useEffect(() => {
    api.get<{ code: string }>('/admin/registration').then(r => show(r.code)).catch(err => setMsg({ ok: false, text: toError(err) }));
  }, [show, toError]);

  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done);
    const t = setTimeout(() => window.print(), 100);
    return () => { clearTimeout(t); window.removeEventListener('afterprint', done); };
  }, [printing]);

  const rotate = async () => {
    if (!confirm('Neuen QR-Code erzeugen? Der aushängende QR-Code funktioniert dann nicht mehr. Bereits registrierte Geräte bleiben angemeldet.')) return;
    try {
      const r = await api.post<{ code: string }>('/admin/registration/rotate');
      await show(r.code);
      setMsg({ ok: true, text: 'Neuer QR-Code erzeugt – bitte ausdrucken und den alten ersetzen.' });
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };

  const share = async () => {
    const text = `FF Sirnitz App – Gerät registrieren (nur für Kameraden!): ${registrationUrl(code)}`;
    try {
      if (navigator.share) await navigator.share({ title: 'FF Sirnitz App', text });
      else { await navigator.clipboard.writeText(text); setMsg({ ok: true, text: 'Link kopiert.' }); }
    } catch {
      /* Teilen abgebrochen */
    }
  };

  return (
    <div className="card stack">
      <h3><QrCode /> QR-Code Feuerwehrhaus</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Kameraden scannen diesen Code, wählen ihren Namen und sind registriert – ein Gerät pro Person.
      </p>
      {image ? (
        <div className="center stack" style={{ gap: 6 }}>
          <img src={image} alt="QR-Code zur Registrierung" style={{ width: 200, height: 200, alignSelf: 'center', borderRadius: 8, background: '#fff' }} />
          <div className="display" style={{ fontSize: 24, letterSpacing: '0.12em' }}>{formatCode(code)}</div>
        </div>
      ) : (
        !msg && <div className="empty">Lade …</div>
      )}
      <div className="btn-row">
        <button className="btn secondary" disabled={!image} onClick={() => setPrinting(true)}><Printer /> Drucken</button>
        <button className="btn secondary" disabled={!code} onClick={() => void share()}><Share2 /> Link teilen</button>
      </div>
      <button className="btn ghost" onClick={() => void rotate()}><RefreshCw /> Neuen QR-Code erzeugen</button>
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
      {printing && image && createPortal(<Poster image={image} code={code} />, document.body)}
    </div>
  );
}

/** Druckansicht A4: QR-Code mit kurzer Anleitung */
function Poster({ image, code }: { image: string; code: string }) {
  return (
    <div className="print-poster">
      <h1>FF Sirnitz – Einsatz-App</h1>
      <p className="lead">Handy registrieren: QR-Code mit der Kamera scannen</p>
      <img src={image} alt="" />
      <ol>
        <li>QR-Code scannen und den Link öffnen</li>
        <li>iPhone: zuerst <b>Teilen → Zum Home-Bildschirm</b>, dann die App öffnen und dort nochmal scannen</li>
        <li>Namen auswählen – fertig. Ein Gerät pro Person.</li>
      </ol>
      <p className="code">Code zum Abtippen: <b>{formatCode(code)}</b></p>
      <p className="note">Nur für Mitglieder der FF Sirnitz. Bitte nicht fotografieren und weitergeben.</p>
    </div>
  );
}

function LiveUrlCard() {
  const toError = useApiError();
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    api.get<Settings>('/settings').then(s => setUrl(s.liveUrl)).catch(() => {});
  }, []);
  const save = async () => {
    try {
      await api.put('/settings', { liveUrl: url });
      setMsg({ ok: true, text: 'Gespeichert.' });
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };
  return (
    <div className="card stack">
      <h3><Link2 /> Einsatzkarte (Live-Tab)</h3>
      <p className="small muted" style={{ margin: 0 }}>Link von feuerwehr.einsatz.or.at, der im Live-Tab angezeigt wird.</p>
      <input className="input small" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://feuerwehr.einsatz.or.at/l/…" />
      <button className="btn secondary" onClick={() => void save()}>Speichern</button>
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
    </div>
  );
}

function AddMemberSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const toError = useApiError();
  const [name, setName] = useState('');
  const [rank, setRank] = useState<string>('Feuerwehrmann/-frau');
  const [error, setError] = useState('');

  const save = async () => {
    if (!name.trim()) return setError('Name fehlt.');
    try {
      await api.post('/members', { name, rank });
      onSaved();
    } catch (err) {
      setError(toError(err));
    }
  };

  return (
    <Sheet onClose={onClose}>
      <form className="stack" onSubmit={e => { e.preventDefault(); void save(); }}>
        <h2>Neues Mitglied</h2>
        <div className="field"><label>Name</label><input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="Vorname Nachname" /></div>
        <div className="field">
          <label>Funktion</label>
          <select className="input" value={rank} onChange={e => setRank(e.target.value)}>{RANKS.map(r => <option key={r}>{r}</option>)}</select>
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          Danach scannt das Mitglied den QR-Code im Feuerwehrhaus und wählt seinen Namen – eine PIN gibt es nicht mehr.
          Soll es Admin werden: erst registrieren lassen, dann hier die Rolle „Administrator“ vergeben
          (Admin-Rechte gibt es aus Sicherheitsgründen nicht direkt per QR-Code).
        </p>
        <div className="msg error">{error}</div>
        <button className="btn">Speichern</button>
      </form>
    </Sheet>
  );
}

function EditMemberSheet({ member, categories, onClose, onSaved }: { member: Member; categories: string[]; onClose: () => void; onSaved: () => void }) {
  const toError = useApiError();
  const { me, refresh } = useAuth();
  const self = me?.id === member.id;
  const [name, setName] = useState(member.name);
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

  const save = () => void run(() => api.patch(`/members/${member.id}`, { name, rank, role, quizAccess: allQuiz ? null : quiz }));

  const removeDevice = () => {
    if (!confirm(`Gerät von ${member.name} entfernen? Das Gerät ist sofort abgemeldet; danach kann ${member.name} ein Gerät neu registrieren.`)) return;
    void run(() => api.del(`/members/${member.id}/device`));
  };

  const remove = () => {
    if (!confirm(`${member.name} endgültig löschen? Auch Gerät und Quiz-Ergebnisse werden gelöscht.`)) return;
    void run(() => api.del(`/members/${member.id}`));
  };

  const toggle = (c: string) => setQuiz(q => (q.includes(c) ? q.filter(x => x !== c) : [...q, c]));
  const ranks = RANKS.includes(rank as (typeof RANKS)[number]) ? RANKS : [rank, ...RANKS];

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
          ) : member.role === 'admin' ? (
            <div className="banner orange">
              Kein Gerät registriert. Admins können sich nicht per QR-Code registrieren: Rolle kurz auf „Mitglied“ stellen,
              {' '}{member.name} registrieren lassen, danach wieder „Administrator“ wählen.
            </div>
          ) : (
            <div className="small muted">Kein Gerät registriert. {member.name} kann den QR-Code im Feuerwehrhaus scannen.</div>
          )}
        </div>

        <div className="field"><label>Name</label><input className="input" value={name} onChange={e => setName(e.target.value)} /></div>
        <div className="field">
          <label>Funktion</label>
          <select className="input" value={rank} onChange={e => setRank(e.target.value)}>{ranks.map(r => <option key={r}>{r}</option>)}</select>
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
