import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Link2, Share2, UserPlus } from 'lucide-react';
import { PIN_RULE, RANKS, type Member, type QuizCategory, type Role, type Settings } from '../../../shared/types';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useApiError, useAuth } from '../../auth';
import { Sheet } from '../../components/Sheet';

const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6);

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

  return (
    <div className="stack">
      <h2 className="page-title">Administration</h2>
      {error && <div className="banner red">{error}</div>}

      <div className="row">
        <h3 className="grow" style={{ margin: 0 }}>Mitglieder ({active.length})</h3>
        <button className="btn small" onClick={() => setAdding(true)}><UserPlus /> Neu</button>
      </div>
      <MemberList members={active} onSelect={setEditing} />
      {inactive.length > 0 && (
        <>
          <h3 className="muted" style={{ margin: '8px 0 0' }}>Deaktiviert ({inactive.length})</h3>
          <MemberList members={inactive} onSelect={setEditing} />
        </>
      )}

      <InviteCard />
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
            <div className="sub">{m.rank} · Login: {formatDateTime(m.lastLogin)} · {m.quizCount} Quiz</div>
          </span>
          <ChevronRight className="chev" />
        </button>
      ))}
    </div>
  );
}

function InviteCard() {
  const [msg, setMsg] = useState('');
  const url = location.origin;
  const text = `FF Sirnitz Einsatz-App: ${url}\nAm iPhone in Safari öffnen → Teilen → „Zum Home-Bildschirm“. Die PIN bekommst du persönlich vom Admin.`;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'FF Sirnitz App', text });
      else { await navigator.clipboard.writeText(text); setMsg('Text kopiert – z. B. in WhatsApp einfügen.'); }
    } catch {
      /* Teilen abgebrochen */
    }
  };
  return (
    <div className="card stack">
      <h3><Share2 /> Einladung</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Der Link enthält keine Zugangsdaten mehr. Die PIN gibst du jedem Kameraden persönlich.
      </p>
      <button className="btn secondary" onClick={() => void share()}>Einladung teilen</button>
      {msg && <div className="msg ok">{msg}</div>}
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
  const [role, setRole] = useState<Role>('member');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const save = async () => {
    if (!name.trim()) return setError('Name fehlt.');
    if (!PIN_RULE.test(pin)) return setError('PIN: 4–6 Ziffern.');
    try {
      await api.post('/members', { name, rank, role, pin });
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
        <div className="field">
          <label>Rolle</label>
          <select className="input" value={role} onChange={e => setRole(e.target.value as Role)}>
            <option value="member">Mitglied</option>
            <option value="admin">Administrator</option>
          </select>
        </div>
        <div className="field">
          <label>Start-PIN (4–6 Ziffern)</label>
          <input className="input" inputMode="numeric" value={pin} onChange={e => setPin(digits(e.target.value))} autoComplete="off" />
          <span className="small muted">Persönlich mitteilen. Das Mitglied kann sie danach selbst ändern.</span>
        </div>
        <div className="msg error">{error}</div>
        <button className="btn">Speichern</button>
      </form>
    </Sheet>
  );
}

function EditMemberSheet({ member, categories, onClose, onSaved }: { member: Member; categories: string[]; onClose: () => void; onSaved: () => void }) {
  const toError = useApiError();
  const { me } = useAuth();
  const self = me?.id === member.id;
  const [name, setName] = useState(member.name);
  const [rank, setRank] = useState(member.rank);
  const [role, setRole] = useState<Role>(member.role);
  const [allQuiz, setAllQuiz] = useState(member.quizAccess === null);
  const [quiz, setQuiz] = useState<string[]>(member.quizAccess ?? []);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const patch = async (changes: Record<string, unknown>) => {
    try {
      await api.patch(`/members/${member.id}`, changes);
      onSaved();
    } catch (err) {
      setError(toError(err));
    }
  };

  const save = () => {
    if (pin && !PIN_RULE.test(pin)) return setError('Neue PIN: 4–6 Ziffern.');
    void patch({ name, rank, role, quizAccess: allQuiz ? null : quiz, ...(pin ? { pin } : {}) });
  };

  const remove = async () => {
    if (!confirm(`${member.name} endgültig löschen? Auch die Quiz-Ergebnisse werden gelöscht.`)) return;
    try {
      await api.del(`/members/${member.id}`);
      onSaved();
    } catch (err) {
      setError(toError(err));
    }
  };

  const toggle = (c: string) => setQuiz(q => (q.includes(c) ? q.filter(x => x !== c) : [...q, c]));
  const ranks = RANKS.includes(rank as (typeof RANKS)[number]) ? RANKS : [rank, ...RANKS];

  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <h2>{member.name}</h2>
        <div className="small muted">
          Angelegt {formatDateTime(member.createdAt)} · {member.loginCount} Logins · zuletzt {formatDateTime(member.lastLogin)}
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
        <div className="field">
          <label>PIN zurücksetzen (optional)</label>
          <input className="input" inputMode="numeric" placeholder="Neue PIN – leer lassen = unverändert" value={pin} onChange={e => setPin(digits(e.target.value))} autoComplete="off" />
          <span className="small muted">Hebt auch eine Sperre nach Fehlversuchen auf.</span>
        </div>
        <div className="msg error">{error}</div>
        <button className="btn" onClick={save}>Speichern</button>
        {!self && (
          <div className="btn-row">
            <button className="btn ghost" onClick={() => void patch({ active: !member.active })}>{member.active ? 'Deaktivieren' : 'Wieder aktivieren'}</button>
            <button className="btn ghost" style={{ color: 'var(--red)' }} onClick={() => void remove()}>Löschen</button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
