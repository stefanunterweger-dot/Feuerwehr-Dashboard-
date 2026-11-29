import { useEffect, useState } from 'react';
import { Bell, BellOff, LogOut, Smartphone } from 'lucide-react';
import { disablePush, enablePush, pushState, testPush, type PushState } from '../lib/push';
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
        <PushCard />
        <button className="btn ghost" onClick={() => void signOut()} disabled={busy}><LogOut /> Dieses Gerät abmelden</button>
        <div className="msg error">{error}</div>
      </div>
    </Sheet>
  );
}

const PUSH_TEXT: Record<PushState, string> = {
  on: 'Eingeschaltet – du bekommst Termin-Erinnerungen und Termin-Infos für deine Gruppen.',
  off: 'Ausgeschaltet.',
  denied: 'Im Handy blockiert. Bitte in den Einstellungen des Handys Benachrichtigungen für die App erlauben.',
  'ios-install': 'Am iPhone gehen Benachrichtigungen nur in der App am Home-Bildschirm (Teilen → Zum Home-Bildschirm, ab iOS 16.4).',
  'native-app': 'In der Android-App kommen Benachrichtigungen mit einem späteren Update – bis dahin die Web-App verwenden.',
  unsupported: 'Dieses Gerät oder dieser Browser unterstützt keine Benachrichtigungen.',
};

/** Benachrichtigungen ein-/ausschalten, Probe senden */
function PushCard() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    pushState().then(setState).catch(() => setState('unsupported'));
  }, []);

  const run = async (action: () => Promise<PushState | unknown>, ok?: string) => {
    setBusy(true);
    setMsg('');
    try {
      const r = await action();
      if (typeof r === 'string') setState(r as PushState);
      if (ok) setMsg(ok);
    } catch (err) {
      setMsg(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (!state) return null;
  return (
    <div className="card stack" style={{ gap: 8 }}>
      <h3>{state === 'on' ? <Bell /> : <BellOff />} Benachrichtigungen</h3>
      <div className="small muted">{PUSH_TEXT[state]}</div>
      {state === 'off' && <button className="btn" disabled={busy} onClick={() => void run(enablePush)}><Bell /> Einschalten</button>}
      {state === 'on' && (
        <div className="btn-row">
          <button className="btn secondary small" disabled={busy} onClick={() => void run(testPush, 'Probe gesendet – kommt in wenigen Sekunden.')}>Probe senden</button>
          <button className="btn ghost small" disabled={busy} onClick={() => void run(disablePush)}>Ausschalten</button>
        </div>
      )}
      {msg && <div className="small">{msg}</div>}
    </div>
  );
}
