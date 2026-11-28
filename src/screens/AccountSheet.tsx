import { useState } from 'react';
import { LogOut, Smartphone } from 'lucide-react';
import { errorText } from '../lib/api';
import { deviceLabel } from '../lib/device';
import { useAuth } from '../auth';
import { Sheet } from '../components/Sheet';

export function AccountSheet({ onClose }: { onClose: () => void }) {
  const { me, logout } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const signOut = async () => {
    if (!confirm('Dieses Gerät wirklich abmelden? Danach musst du dich mit Vorname, Nachname und Feuerwehrpassnummer neu registrieren.')) return;
    setBusy(true);
    try {
      await logout();
    } catch (err) {
      setError('Abmelden nicht möglich: ' + errorText(err));
      setBusy(false);
    }
  };

  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <div>
          <h2>{me?.name}</h2>
          <div className="muted small">{[me?.rank, me?.role === 'admin' ? 'Administrator' : ''].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="explain">
          <Smartphone size={16} style={{ verticalAlign: '-3px' }} /> Dieses Gerät ({deviceLabel()}) ist für dich registriert und bleibt angemeldet.
          Neues Handy? Dort einfach mit Vorname, Nachname und Feuerwehrpassnummer registrieren – vorher hier abmelden oder einen Admin bitten,
          das alte Gerät zu entfernen.
        </div>
        <button className="btn ghost" onClick={() => void signOut()} disabled={busy}><LogOut /> Dieses Gerät abmelden</button>
        <div className="msg error">{error}</div>
      </div>
    </Sheet>
  );
}
