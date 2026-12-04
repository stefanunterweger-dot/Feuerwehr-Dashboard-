import { useCallback, useEffect, useState } from 'react';
import { Bell, Check, MessageSquarePlus, RotateCcw, Send, Trash2 } from 'lucide-react';
import { FEEDBACK_KINDS, type FeedbackItem, type FeedbackList } from '../../../shared/types';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { enablePush, pushState, type PushState } from '../../lib/push';
import { TAB_META } from '../../lib/tabs';
import { useApiError, useAuth } from '../../auth';
import type { PageProps } from '../../App';

// Feedback: Kameraden melden Probleme oder Änderungswünsche; die Administratoren bekommen eine Push-Benachrichtigung
// und sehen hier den Eingang. Antworten der Admins sieht der Absender bei „Meine Meldungen“.

const AREAS = Object.values(TAB_META).filter(t => t.id !== 'feedback' && t.id !== 'admin').map(t => t.label);

export function FeedbackPage({ closePage }: PageProps) {
  const { me } = useAuth();
  const admin = me?.role === 'admin';
  const toError = useApiError();
  const [list, setList] = useState<FeedbackList | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api.get<FeedbackList>('/feedback').then(r => { setList(r); setError(''); }).catch(err => setError(toError(err)));
  }, [toError]);
  useEffect(load, [load]);

  const open = list?.inbox?.filter(i => i.status === 'open').length ?? 0;
  return (
    <div className="stack">
      <h2 className="page-title">Feedback</h2>
      {error && <div className="banner red">{error}</div>}
      {!admin && <NewFeedback onSent={load} onClose={closePage} />}
      {admin && <AdminPushHint />}
      {admin && list?.inbox && (
        <>
          <h3 className="section-head">Eingang <span className="count">{open ? `${open} offen` : 'alles erledigt'}</span></h3>
          {list.inbox.length ? (
            <div className="stack" style={{ gap: 8 }}>
              {list.inbox.map(i => <InboxItem key={i.id} item={i} onChanged={load} />)}
            </div>
          ) : <div className="empty">Noch keine Meldungen.</div>}
        </>
      )}
      {/* Admins: zuerst der Eingang (dorthin führt die Push-Benachrichtigung), dann das Formular; eigene Meldungen stehen im Eingang („du“) */}
      {admin && <NewFeedback onSent={load} onClose={closePage} />}
      {list && !list.inbox && list.mine.length > 0 && (
        <>
          <h3 className="section-head">Meine Meldungen <span className="count">{list.mine.length}</span></h3>
          <div className="stack" style={{ gap: 8 }}>
            {list.mine.map(i => <FeedbackCard key={i.id} item={i} />)}
          </div>
        </>
      )}
    </div>
  );
}

function NewFeedback({ onSent, onClose }: { onSent: () => void; onClose: () => void }) {
  const toError = useApiError();
  const [kind, setKind] = useState<string>(FEEDBACK_KINDS[0]);
  const [area, setArea] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const send = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.post('/feedback', { kind, area, text });
      setText('');
      setArea('');
      setMsg({ ok: true, text: 'Danke! Deine Meldung ist bei den Administratoren angekommen.' });
      onSent();
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card stack" onSubmit={e => { e.preventDefault(); if (text.trim().length >= 3) void send(); }}>
      <h3><MessageSquarePlus /> Problem melden oder Wunsch einbringen</h3>
      <div className="chips" role="radiogroup" aria-label="Art der Meldung">
        {FEEDBACK_KINDS.map(k => (
          <button key={k} type="button" className="chip" role="radio" aria-checked={kind === k} aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>
        ))}
      </div>
      <div className="field">
        <label htmlFor="fb-area">Bereich (optional)</label>
        <select id="fb-area" className="input" value={area} onChange={e => setArea(e.target.value)}>
          <option value="">– allgemein / ganze App –</option>
          {AREAS.map(a => <option key={a}>{a}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="fb-text">{kind === 'Problem' ? 'Was funktioniert nicht?' : kind === 'Änderungswunsch' ? 'Was soll sich ändern?' : 'Deine Nachricht'}</label>
        <textarea id="fb-text" className="input" rows={5} maxLength={2000} value={text} onChange={e => setText(e.target.value)}
          placeholder={kind === 'Problem' ? 'z. B. Beim Öffnen der Rettungskarte kommt eine Fehlermeldung (Handy: iPhone)' : 'z. B. Im Termin-Reiter wäre ein Filter für Übungen praktisch'} />
        <span className="small muted">Geht als Push-Benachrichtigung an die Administratoren. Bitte keine Passwörter oder Einsatzdetails hineinschreiben.</span>
      </div>
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
      <button className="btn" disabled={busy || text.trim().length < 3}><Send /> {busy ? 'Wird gesendet …' : 'Absenden'}</button>
      <button type="button" className="btn ghost" onClick={onClose}>Schließen</button>
    </form>
  );
}

/** Admins: ohne eingeschaltete Benachrichtigungen kommt keine Push-Meldung an */
function AdminPushHint() {
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => { pushState().then(setState).catch(() => {}); }, []);
  if (state !== 'off' && state !== 'denied' && state !== 'ios-install') return null;
  return (
    <div className="banner orange stack" style={{ gap: 8 }}>
      <div><Bell size={15} style={{ verticalAlign: '-2px' }} /> Neue Meldungen kommen als Push – auf diesem Gerät sind Benachrichtigungen aber nicht eingeschaltet.</div>
      {state === 'off' && <button className="btn small" onClick={() => void enablePush().then(setState).catch(() => {})}>Benachrichtigungen einschalten</button>}
      {state === 'ios-install' && <div className="small">Am iPhone zuerst die App zum Home-Bildschirm hinzufügen und von dort öffnen.</div>}
      {state === 'denied' && <div className="small">Benachrichtigungen sind in den Einstellungen des Handys/Browsers für diese App gesperrt.</div>}
    </div>
  );
}

function Meta({ item }: { item: FeedbackItem }) {
  return (
    <div className="fb-meta">
      <span className={`badge ${item.kind === 'Problem' ? 'fb-problem' : item.kind === 'Änderungswunsch' ? 'fb-wish' : 'fb-other'}`}>{item.kind}</span>
      {item.area && <span>{item.area}</span>}
      <span className="num">{formatDateTime(item.createdAt)}</span>
      <span className={`fb-status ${item.status}`}>{item.status === 'done' ? 'erledigt' : 'offen'}</span>
    </div>
  );
}

/** Eigene Meldung mit Status und Antwort */
function FeedbackCard({ item }: { item: FeedbackItem }) {
  return (
    <div className={`card stack fb-card ${item.status}`} style={{ gap: 6 }}>
      <Meta item={item} />
      <div className="pre-line">{item.text}</div>
      {item.reply && <div className="fb-reply"><b>Antwort{item.doneBy ? ` von ${item.doneBy}` : ''}:</b> <span className="pre-line">{item.reply}</span></div>}
    </div>
  );
}

/** Admin: Meldung erledigen, Antwort hinterlegen, löschen */
function InboxItem({ item, onChanged }: { item: FeedbackItem; onChanged: () => void }) {
  const toError = useApiError();
  const [reply, setReply] = useState(item.reply);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const act = async (fn: () => Promise<unknown>) => {
    setError('');
    try {
      await fn();
      setEditing(false);
      onChanged();
    } catch (err) {
      setError(toError(err));
    }
  };
  return (
    <div className={`card stack fb-card ${item.status}`} style={{ gap: 6 }}>
      <Meta item={item} />
      <div className="fb-author">{item.author}{item.mine ? ' (du)' : ''}</div>
      <div className="pre-line">{item.text}</div>
      {item.reply && !editing && <div className="fb-reply"><b>Antwort{item.doneBy ? ` von ${item.doneBy}` : ''}:</b> <span className="pre-line">{item.reply}</span></div>}
      {editing && (
        <div className="field">
          <label htmlFor={`fb-r-${item.id}`}>Antwort (sieht der Absender bei „Meine Meldungen“)</label>
          <textarea id={`fb-r-${item.id}`} className="input" rows={3} maxLength={1000} value={reply} onChange={e => setReply(e.target.value)} />
        </div>
      )}
      {error && <div className="msg error">{error}</div>}
      <div className="btn-row fb-actions">
        {editing ? (
          <>
            <button className="btn small" onClick={() => void act(() => api.put(`/admin/feedback/${item.id}`, { status: 'done', reply }))}><Check /> Speichern und erledigt</button>
            <button className="btn ghost small" onClick={() => { setEditing(false); setReply(item.reply); }}>Abbrechen</button>
          </>
        ) : (
          <>
            {item.status === 'open'
              ? <button className="btn small secondary" onClick={() => void act(() => api.put(`/admin/feedback/${item.id}`, { status: 'done' }))}><Check /> Erledigt</button>
              : <button className="btn small ghost" onClick={() => void act(() => api.put(`/admin/feedback/${item.id}`, { status: 'open' }))}><RotateCcw /> Wieder offen</button>}
            <button className="btn small ghost" onClick={() => setEditing(true)}>{item.reply ? 'Antwort ändern' : 'Antworten'}</button>
            <button className="icon-btn danger" aria-label="Meldung löschen" onClick={() => {
              if (confirm('Diese Meldung endgültig löschen?')) void act(() => api.del(`/admin/feedback/${item.id}`));
            }}><Trash2 size={18} /></button>
          </>
        )}
      </div>
    </div>
  );
}
