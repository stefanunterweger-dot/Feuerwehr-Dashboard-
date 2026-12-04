import { useMemo, useState } from 'react';
import { CircleHelp, MessageSquarePlus, Search } from 'lucide-react';
import { Sheet } from '../components/Sheet';
import { useAuth } from '../auth';
import { readOwnTabOrder, visibleTabs } from '../lib/tabs';
import { HELP, type HelpTopic } from './content';

const fold = (s: string) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[„“"]/g, '');

/** Hilfe für die Kameraden: was man wo und wie in der App machen kann – passend zum offenen Reiter zuerst */
export function HelpSheet({ tabId, onClose, onFeedback }: { tabId: string; onClose: () => void; onFeedback: () => void }) {
  const { me } = useAuth();
  const admin = me?.role === 'admin';
  const [q, setQ] = useState('');

  const topics = useMemo(() => {
    const tabs = visibleTabs(me, readOwnTabOrder()).map(t => t.id as string);
    const allowed = (t: HelpTopic) => (!t.adminOnly || admin) && (t.id === 'allgemein' || t.id === 'konto' || tabs.includes(t.id));
    const list = HELP.filter(allowed).map(t => ({ ...t, items: t.items.filter(i => !i.adminOnly || admin) })).filter(t => t.items.length);
    // Reihenfolge: offener Reiter, Allgemein, Mein Konto, dann die Reiter in ihrer Reihenfolge
    const rank = (id: string) => (id === tabId ? -3 : id === 'allgemein' ? -2 : id === 'konto' ? -1 : tabs.indexOf(id));
    return list.sort((a, b) => rank(a.id) - rank(b.id));
  }, [me, admin, tabId]);

  const words = fold(q).split(/\s+/).filter(Boolean);
  const shown = words.length
    ? topics.map(t => ({ ...t, items: t.items.filter(i => { const hay = fold(`${t.title} ${i.q} ${i.a}`); return words.every(w => hay.includes(w)); }) })).filter(t => t.items.length)
    : topics;

  return (
    <Sheet onClose={onClose}>
      <div className="stack help">
        <div className="sheet-head">
          <span className="avatar plain" aria-hidden="true"><CircleHelp size={24} /></span>
          <div className="grow">
            <div className="overline">Hilfe</div>
            <h2>Was kann ich wo machen?</h2>
          </div>
        </div>
        <label className="search">
          <Search aria-hidden="true" />
          <input className="input" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Suchen, z. B. Termin, Push, Kurs …" aria-label="Hilfe durchsuchen" />
        </label>
        {!shown.length && <div className="empty">Dazu gibt es noch keine Hilfe. Frag gern über „Feedback“ nach.</div>}
        {shown.map((t, i) => (
          <details key={t.id} className="help-topic" open={words.length > 0 || (i === 0 && t.id === tabId)}>
            <summary>{t.title}<span className="count">{t.items.length}</span></summary>
            <div className="help-items">
              {t.items.map(item => (
                <div key={item.q} className="help-item">
                  <div className="help-q">{item.q}</div>
                  <div className="help-a">{item.a}</div>
                </div>
              ))}
            </div>
          </details>
        ))}
        <div className="small muted">Noch eine Frage oder etwas funktioniert nicht? Über „Feedback“ an die Administratoren schreiben.</div>
        <div className="btn-row">
          <button className="btn secondary" onClick={onFeedback}><MessageSquarePlus /> Feedback</button>
          <button className="btn ghost" onClick={onClose}>Schließen</button>
        </div>
      </div>
    </Sheet>
  );
}
