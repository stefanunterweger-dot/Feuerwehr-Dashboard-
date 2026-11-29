import { useEffect, useState } from 'react';
import { Megaphone, X } from 'lucide-react';
import type { Broadcast } from '../../../shared/types';
import { getCached } from '../../lib/api';
import { formatDateTime } from '../../lib/format';

// Nachrichten der Administratoren (Push) zum Nachlesen – 7 Tage lang oben im Live-Reiter; wegtippen gilt für dieses Gerät.

const KEY = 'ffs-msg-dismissed';
const readDismissed = (): string[] => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; }
};

export function Mitteilungen() {
  const [list, setList] = useState<Broadcast[]>([]);
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);

  useEffect(() => {
    getCached<Broadcast[]>('/mitteilungen', 'mitteilungen').then(r => setList(r.data)).catch(() => {});
  }, []);

  const hide = (id: string) => {
    const next = [...dismissed.filter(x => list.some(m => m.id === x)), id]; // alte Einträge aufräumen
    setDismissed(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* egal */ }
  };

  const shown = list.filter(m => !dismissed.includes(m.id));
  if (!shown.length) return null;
  return (
    <div className="stack" style={{ gap: 8 }}>
      {shown.map(m => (
        <div key={m.id} className="banner blue msg-banner" role="status">
          <div className="msg-banner-head">
            <Megaphone aria-hidden="true" />
            <b className="grow">{m.title}</b>
            <button className="icon-btn" aria-label="Nachricht ausblenden" onClick={() => hide(m.id)}><X size={18} /></button>
          </div>
          <div className="pre-line">{m.body}</div>
          <div className="small">{m.sentBy} · {formatDateTime(m.sentAt)}</div>
        </div>
      ))}
    </div>
  );
}
