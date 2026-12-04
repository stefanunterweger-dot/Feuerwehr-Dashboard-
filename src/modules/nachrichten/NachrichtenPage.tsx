import { useCallback, useEffect, useState } from 'react';
import { Megaphone, Send, Trash2, Users } from 'lucide-react';
import type { BroadcastInfo, Group } from '../../../shared/types';
import { api, getCached } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useApiError, useAuth } from '../../auth';
import type { PageProps } from '../../App';

// Nachrichten an alle (oder an Gruppen) per Push – nur für Administratoren (Reiter und Server prüfen das).
// Die Kameraden sehen die Nachricht zusätzlich ein paar Tage oben im Live-Reiter.

const MAX = 500;

export function NachrichtenPage({ closePage }: PageProps) {
  const { me } = useAuth();
  const toError = useApiError();
  const [info, setInfo] = useState<BroadcastInfo | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [target, setTarget] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(() => {
    api.get<BroadcastInfo>('/admin/nachrichten').then(setInfo).catch(err => setMsg({ ok: false, text: toError(err) }));
  }, [toError]);
  useEffect(() => {
    load();
    getCached<{ groups: Group[] }>('/groups', 'groups').then(r => setGroups(r.data.groups)).catch(() => {});
  }, [load]);

  if (me?.role !== 'admin') return <div className="empty">Nachrichten senden dürfen nur Administratoren.</div>;

  const toggle = (id: string) => setTarget(t => (t.includes(id) ? t.filter(x => x !== id) : [...t, id]));
  const groupName = (id: string) => groups.find(g => g.id === id)?.name ?? id;
  const audience = target.length ? target.map(groupName).join(', ') : 'alle';
  // Grobe Vorschau: wie viele haben Benachrichtigungen eingeschaltet (bei mehreren Gruppen können Personen doppelt zählen)
  const reach = !info ? null : target.length ? Math.min(info.pushMembers, target.reduce((n, id) => n + (info.pushByGroup[id] ?? 0), 0)) : info.pushMembers;

  const send = async () => {
    const t = text.trim();
    if (t.length < 2) return;
    if (!confirm(`Nachricht jetzt per Push an ${audience} senden?\n\n${title.trim() ? `${title.trim()}\n` : ''}${t}`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.post<{ devices: number }>('/admin/nachrichten', { title, body: t, groups: target });
      setMsg({ ok: true, text: r.devices ? `Gesendet – an ${r.devices} ${r.devices === 1 ? 'Gerät' : 'Geräte'}.` : 'Gespeichert – aber niemand der Empfänger hat Benachrichtigungen eingeschaltet. Die Nachricht steht im Live-Reiter.' });
      setText('');
      setTitle('');
      load();
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (!confirm('Diese Nachricht aus dem Protokoll und aus dem Live-Reiter entfernen? (Bereits zugestellte Push-Nachrichten bleiben auf den Handys.)')) return;
    await api.del(`/admin/nachrichten/${id}`).catch(err => setMsg({ ok: false, text: toError(err) }));
    load();
  };

  return (
    <div className="stack">
      <h2 className="page-title">Nachrichten</h2>
      <form className="card stack" onSubmit={e => { e.preventDefault(); void send(); }}>
        <h3><Megaphone /> Nachricht per Push senden</h3>
        <div className="field">
          <label>Empfänger</label>
          <div className="chips" role="group" aria-label="Empfänger">
            <button type="button" className="chip" aria-pressed={!target.length} onClick={() => setTarget([])}><Users /> Alle</button>
            {groups.map(g => (
              <button key={g.id} type="button" className="chip" aria-pressed={target.includes(g.id)} onClick={() => toggle(g.id)}>{g.name}</button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="msg-title">Überschrift (optional)</label>
          <input id="msg-title" className="input" maxLength={80} value={title} onChange={e => setTitle(e.target.value)} placeholder="Mitteilung FF Sirnitz" />
        </div>
        <div className="field">
          <label htmlFor="msg-text">Nachricht</label>
          <textarea id="msg-text" className="input" rows={4} maxLength={MAX} value={text} onChange={e => setText(e.target.value)}
            placeholder="z. B. Morgen 18:00 Fahrzeugpflege im Feuerwehrhaus – bitte zahlreich erscheinen." />
          <span className="small muted num">{text.length} / {MAX} Zeichen{reach !== null ? ` · erreicht etwa ${reach} ${reach === 1 ? 'Person' : 'Personen'} mit eingeschalteten Benachrichtigungen` : ''}</span>
        </div>
        {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
        <button className="btn" disabled={busy || text.trim().length < 2}><Send /> {busy ? 'Wird gesendet …' : `An ${audience} senden`}</button>
        <button type="button" className="btn ghost" onClick={closePage}>Schließen</button>
        <p className="small muted" style={{ margin: 0 }}>
          Nur Administratoren sehen diesen Reiter. Die Nachricht kommt als Push auf alle Handys der Empfänger, die Benachrichtigungen
          eingeschaltet haben{info ? ` (derzeit ${info.pushMembers} von ${info.members} Mitgliedern)` : ''}, und steht 7 Tage lang oben im Live-Reiter.
          Für Alarmierungen weiterhin BlaulichtSMS verwenden.
        </p>
      </form>

      <h3 className="section-head">Gesendet <span className="count">{info?.log.length ?? 0}</span></h3>
      {info && !info.log.length && <div className="empty">Noch keine Nachrichten gesendet.</div>}
      <div className="stack" style={{ gap: 8 }}>
        {info?.log.map(m => (
          <div key={m.id} className="card stack" style={{ gap: 6 }}>
            <div className="fb-meta">
              <span className="num">{formatDateTime(m.sentAt)}</span>
              <span>{m.sentBy}</span>
              <span>an {m.groups.length ? m.groups.map(groupName).join(', ') : 'alle'}</span>
              <span className="num">{m.devices} {m.devices === 1 ? 'Gerät' : 'Geräte'}</span>
            </div>
            <div className="fb-author">{m.title}</div>
            <div className="pre-line">{m.body}</div>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="icon-btn danger" aria-label="Nachricht entfernen" onClick={() => void remove(m.id)}><Trash2 size={18} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
