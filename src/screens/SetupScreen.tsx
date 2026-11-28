import { useState } from 'react';
import { RANKS, type Me } from '../../shared/types';
import { api, errorText } from '../lib/api';
import { deviceLabel } from '../lib/device';
import { useAuth } from '../auth';
import { LoginLogos } from '../components/LoginLogos';

/** Einmalige Ersteinrichtung: legt den ersten Admin an und registriert dieses Gerät */
export function SetupScreen() {
  const { signedIn } = useAuth();
  const [code, setCode] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [passNumber, setPassNumber] = useState('');
  const [rank, setRank] = useState<string>(RANKS[0]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!firstName.trim() || !lastName.trim() || !passNumber.trim()) {
      return setError('Bitte Vorname, Nachname und Feuerwehrpassnummer eingeben.');
    }
    setBusy(true);
    setError('');
    try {
      signedIn(await api.post<Me>('/setup', { code, firstName, lastName, passNumber, rank, deviceLabel: deviceLabel() }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <LoginLogos />
      <h1>Einrichtung</h1>
      <div className="sub">Ersten Administrator anlegen</div>
      <form className="login-card" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <p className="small muted" style={{ margin: 0 }}>
          Den Einrichtungscode hast du in Cloudflare als <b>SETUP_CODE</b> hinterlegt (steht in KeePass).
          Dieses Gerät wird dabei gleich für dich registriert. Die Seite erscheint nur, solange es noch keine Mitglieder gibt.
        </p>
        <div className="field">
          <label htmlFor="s-code">Einrichtungscode</label>
          <input id="s-code" className="input" value={code} onChange={e => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
        </div>
        <div className="field">
          <label htmlFor="s-first">Vorname</label>
          <input id="s-first" className="input" value={firstName} onChange={e => setFirstName(e.target.value)} autoComplete="given-name" required />
        </div>
        <div className="field">
          <label htmlFor="s-last">Nachname</label>
          <input id="s-last" className="input" value={lastName} onChange={e => setLastName(e.target.value)} autoComplete="family-name" required />
        </div>
        <div className="field">
          <label htmlFor="s-pass">Feuerwehrpassnummer</label>
          <input id="s-pass" className="input" value={passNumber} onChange={e => setPassNumber(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
          <div className="small muted">Damit kannst du dich später auch auf einem neuen Handy registrieren.</div>
        </div>
        <div className="field">
          <label htmlFor="s-rank">Funktion</label>
          <select id="s-rank" className="input" value={rank} onChange={e => setRank(e.target.value)}>
            {RANKS.map(r => <option key={r}>{r}</option>)}
          </select>
        </div>
        <div className="msg error" role="alert">{error}</div>
        <button className="btn" disabled={busy}>{busy ? 'Wird eingerichtet …' : 'Einrichtung abschließen'}</button>
      </form>
    </div>
  );
}
