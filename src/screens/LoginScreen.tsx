import { useEffect, useState } from 'react';
import type { LoginMember } from '../../shared/types';
import { api, errorText } from '../lib/api';
import { useAuth } from '../auth';
import { PinPad } from '../components/PinPad';

const LAST_USER = 'ffs-last-user';

export function LoginScreen() {
  const { login, startError, refresh } = useAuth();
  const [members, setMembers] = useState<LoginMember[]>([]);
  const [memberId, setMemberId] = useState(() => localStorage.getItem(LAST_USER) ?? '');
  const [pin, setPin] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(startError ?? '');

  useEffect(() => {
    api.get<LoginMember[]>('/login-members')
      .then(setMembers)
      .catch(err => setError(errorText(err)));
  }, []);

  const submit = async () => {
    if (!memberId) return setError('Bitte zuerst deinen Namen auswählen.');
    setBusy(true);
    setError('');
    try {
      await login(memberId, pin, remember);
      localStorage.setItem(LAST_USER, memberId);
    } catch (err) {
      setError(errorText(err));
      setPin('');
      navigator.vibrate?.(80);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="logo">FF</div>
      <h1>FF Sirnitz</h1>
      <div className="sub">Einsatz-App · Anmeldung</div>
      <form className="login-card" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <div className="field">
          <label htmlFor="login-user">Name</label>
          <select id="login-user" className="input" value={memberId} onChange={e => { setMemberId(e.target.value); setError(''); }}>
            <option value="">– auswählen –</option>
            {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label>PIN</label>
          <PinPad value={pin} onChange={p => { setPin(p); setError(''); }} onSubmit={() => void submit()} disabled={busy} />
        </div>
        <label className="check">
          <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />
          Angemeldet bleiben (30 Tage)
        </label>
        <div className="msg error" role="alert">{error}</div>
        {startError && <button type="button" className="btn ghost small" onClick={() => void refresh()}>Erneut verbinden</button>}
      </form>
    </div>
  );
}
