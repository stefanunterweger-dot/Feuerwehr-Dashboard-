import { useState } from 'react';
import { PIN_RULE, RANKS } from '../../shared/types';
import { api, errorText } from '../lib/api';
import { useAuth } from '../auth';

/** Einmalige Ersteinrichtung: legt den ersten Admin an */
export function SetupScreen() {
  const { refresh } = useAuth();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [rank, setRank] = useState<string>(RANKS[0]);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!PIN_RULE.test(pin)) return setError('Die PIN muss 4–6 Ziffern haben (empfohlen: 6).');
    if (pin !== pin2) return setError('Die beiden PINs stimmen nicht überein.');
    setBusy(true);
    setError('');
    try {
      await api.post('/setup', { code, name, rank, pin });
      await refresh();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="logo">FF</div>
      <h1>Einrichtung</h1>
      <div className="sub">Ersten Administrator anlegen</div>
      <form className="login-card" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <p className="small muted" style={{ margin: 0 }}>
          Den Einrichtungscode hast du in Cloudflare als <b>SETUP_CODE</b> hinterlegt (siehe Anleitung).
          Diese Seite erscheint nur, solange es noch keine Mitglieder gibt.
        </p>
        <div className="field">
          <label htmlFor="s-code">Einrichtungscode</label>
          <input id="s-code" className="input" value={code} onChange={e => setCode(e.target.value)} autoComplete="off" required />
        </div>
        <div className="field">
          <label htmlFor="s-name">Dein Name</label>
          <input id="s-name" className="input" value={name} onChange={e => setName(e.target.value)} placeholder="Vorname Nachname" required />
        </div>
        <div className="field">
          <label htmlFor="s-rank">Funktion</label>
          <select id="s-rank" className="input" value={rank} onChange={e => setRank(e.target.value)}>
            {RANKS.map(r => <option key={r}>{r}</option>)}
          </select>
        </div>
        <div className="row">
          <div className="field grow">
            <label htmlFor="s-pin">PIN (4–6 Ziffern)</label>
            <input id="s-pin" className="input" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} autoComplete="new-password" />
          </div>
          <div className="field grow">
            <label htmlFor="s-pin2">PIN wiederholen</label>
            <input id="s-pin2" className="input" type="password" inputMode="numeric" maxLength={6} value={pin2} onChange={e => setPin2(e.target.value.replace(/\D/g, ''))} autoComplete="new-password" />
          </div>
        </div>
        <div className="msg error" role="alert">{error}</div>
        <button className="btn" disabled={busy}>{busy ? 'Wird eingerichtet …' : 'Einrichtung abschließen'}</button>
      </form>
    </div>
  );
}
