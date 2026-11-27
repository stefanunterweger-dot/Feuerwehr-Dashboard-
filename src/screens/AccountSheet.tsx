import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { PIN_RULE } from '../../shared/types';
import { api } from '../lib/api';
import { useApiError, useAuth } from '../auth';
import { Sheet } from '../components/Sheet';

export function AccountSheet({ onClose }: { onClose: () => void }) {
  const { me, logout } = useAuth();
  const toError = useApiError();
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const changePin = async () => {
    if (!PIN_RULE.test(newPin)) return setMsg({ ok: false, text: 'Neue PIN: 4–6 Ziffern.' });
    try {
      await api.post('/me/pin', { oldPin, newPin });
      setOldPin('');
      setNewPin('');
      setMsg({ ok: true, text: 'PIN geändert.' });
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };

  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6);

  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <div>
          <h2>{me?.name}</h2>
          <div className="muted small">{me?.rank}{me?.role === 'admin' ? ' · Administrator' : ''}</div>
        </div>
        <div className="card" style={{ background: 'var(--bg)' }}>
          <h3>PIN ändern</h3>
          <div className="stack">
            <input className="input" type="password" inputMode="numeric" placeholder="Aktuelle PIN" value={oldPin} onChange={e => setOldPin(digits(e.target.value))} autoComplete="current-password" />
            <input className="input" type="password" inputMode="numeric" placeholder="Neue PIN (4–6 Ziffern)" value={newPin} onChange={e => setNewPin(digits(e.target.value))} autoComplete="new-password" />
            <button className="btn secondary" onClick={() => void changePin()}>PIN speichern</button>
            {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
          </div>
        </div>
        <button className="btn ghost" onClick={() => void logout()}><LogOut /> Abmelden</button>
      </div>
    </Sheet>
  );
}
