import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, KeyRound, Share, SquarePlus } from 'lucide-react';
import type { Me, RegisterMember } from '../../shared/types';
import { api, ApiError, errorText } from '../lib/api';
import { deviceLabel, isIos, isStandalone } from '../lib/device';
import { useAuth } from '../auth';
import { LoginLogos } from '../components/LoginLogos';

type Mode = 'register' | 'emergency';

/**
 * Gerät registrieren: einmal Vorname, Nachname und Feuerwehrpassnummer eingeben – stimmen die Angaben mit
 * den von den Admins gepflegten Daten überein, bleibt dieses Handy angemeldet.
 * Notfall-Zugang: mit dem Einrichtungscode (SETUP_CODE aus KeePass) als Admin registrieren.
 */
export function RegisterScreen() {
  const { startError, refresh } = useAuth();
  const [mode, setMode] = useState<Mode>('register');
  const [error, setError] = useState(startError ?? '');
  useEffect(() => setError(startError ?? ''), [startError]);
  // iPhone: Die App vom Home-Bildschirm hat einen eigenen Speicher – deshalb erst installieren, dann registrieren
  const [needsInstall, setNeedsInstall] = useState(() => isIos() && !isStandalone());

  const switchMode = (m: Mode) => {
    setMode(m);
    setError('');
  };

  return (
    <div className="login">
      <LoginLogos />
      <h1>FF Sirnitz</h1>
      <div className="sub">{mode === 'register' ? 'Gerät registrieren' : 'Notfall-Zugang für Admins'}</div>

      <div className="login-card">
        {needsInstall ? (
          <InstallHint onContinue={() => setNeedsInstall(false)} />
        ) : mode === 'register' ? (
          <RegisterForm setError={setError} />
        ) : (
          <EmergencyFlow setError={setError} />
        )}

        <div className="msg error" role="alert">{error}</div>
        {startError && (
          <button type="button" className="btn ghost small" onClick={() => void refresh()}>Erneut verbinden</button>
        )}
        {!needsInstall && (
          <button type="button" className="link small" style={{ alignSelf: 'center' }}
            onClick={() => switchMode(mode === 'register' ? 'emergency' : 'register')}>
            {mode === 'register' ? <><KeyRound size={13} style={{ verticalAlign: '-2px' }} /> Notfall-Zugang für Admins</> : 'Zurück zur normalen Registrierung'}
          </button>
        )}
      </div>
    </div>
  );
}

function RegisterForm({ setError }: { setError: (s: string) => void }) {
  const { signedIn } = useAuth();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [passNumber, setPassNumber] = useState('');
  const [busy, setBusy] = useState(false);
  // nach falschen Daten alle drei Felder rot markieren (welches falsch ist, verrät der Server bewusst nicht)
  const [wrong, setWrong] = useState(false);
  const edit = (set: (v: string) => void) => (e: { target: { value: string } }) => { set(e.target.value); setWrong(false); };

  const submit = async () => {
    if (!firstName.trim() || !lastName.trim() || !passNumber.trim()) {
      return setError('Bitte Vorname, Nachname und Feuerwehrpassnummer eingeben.');
    }
    setBusy(true);
    setError('');
    setWrong(false);
    try {
      signedIn(await api.post<Me>('/register', { firstName, lastName, passNumber, deviceLabel: deviceLabel() }));
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) setWrong(true);
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="stack" style={{ gap: 12 }} onSubmit={e => { e.preventDefault(); void submit(); }}>
      <p className="small muted" style={{ margin: 0 }}>
        Einmal anmelden – danach bleibt <b>dieses Handy</b> angemeldet. Pro Kamerad ist ein Gerät möglich.
      </p>
      <div className="field">
        <label htmlFor="r-first">Vorname</label>
        <input id="r-first" className="input" value={firstName} onChange={edit(setFirstName)} aria-invalid={wrong || undefined}
          autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" required />
      </div>
      <div className="field">
        <label htmlFor="r-last">Nachname</label>
        <input id="r-last" className="input" value={lastName} onChange={edit(setLastName)} aria-invalid={wrong || undefined}
          autoComplete="family-name" autoCapitalize="words" enterKeyHint="next" required />
      </div>
      <div className="field">
        <label htmlFor="r-pass">Feuerwehrpassnummer</label>
        <input id="r-pass" className="input" value={passNumber} onChange={edit(setPassNumber)} aria-invalid={wrong || undefined}
          autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="go" required />
        <div className="small muted">So wie sie in deinem Feuerwehrpass steht.</div>
      </div>
      <button className="btn" disabled={busy}>{busy ? 'Prüfe …' : 'Gerät registrieren'}</button>
      <p className="small muted" style={{ margin: 0 }}>
        Klappt es nicht? Ein Admin prüft deine Daten in der App oder entfernt dein altes Handy.
      </p>
    </form>
  );
}

/** Notfall: Einrichtungscode → Namen wählen → bestätigen (die Person wird Admin) */
function EmergencyFlow({ setError }: { setError: (s: string) => void }) {
  const { signedIn } = useAuth();
  const [code, setCode] = useState('');
  const [members, setMembers] = useState<RegisterMember[] | null>(null);
  const [chosen, setChosen] = useState<RegisterMember | null>(null);
  const [busy, setBusy] = useState(false);

  const check = useCallback(async (value: string) => {
    const c = value.trim();
    if (!c) return setError('Bitte den Einrichtungscode eingeben.');
    setBusy(true);
    setError('');
    try {
      setMembers(await api.post<RegisterMember[]>('/emergency/check', { code: c }));
      setCode(c);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }, [setError]);

  const register = async () => {
    if (!chosen) return;
    setBusy(true);
    setError('');
    try {
      signedIn(await api.post<Me>('/emergency', { code, memberId: chosen.id, deviceLabel: deviceLabel() }));
    } catch (err) {
      setChosen(null);
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (!members) {
    return (
      <>
        <p className="small muted" style={{ margin: 0 }}>
          Nur für den Notfall, z. B. wenn alle Admins ihr Handy verloren haben: Mit dem <b>Einrichtungscode</b>
          (SETUP_CODE aus KeePass) wird dieses Gerät als Admin registriert.
        </p>
        <form className="stack" style={{ gap: 8 }} onSubmit={e => { e.preventDefault(); void check(code); }}>
          <label className="small" htmlFor="reg-code" style={{ fontWeight: 600 }}>Einrichtungscode</label>
          <input id="reg-code" className="input" value={code} onChange={e => setCode(e.target.value)}
            autoCapitalize="characters" autoComplete="off" spellCheck={false} />
          <button className="btn" disabled={busy}>{busy ? 'Prüfe …' : 'Weiter'}</button>
        </form>
      </>
    );
  }

  if (!chosen) {
    return (
      <>
        <div className="small" style={{ fontWeight: 600 }}>Wer bist du?</div>
        <div className="list" style={{ boxShadow: 'none', border: '1px solid var(--line)', maxHeight: '50dvh', overflowY: 'auto' }}>
          {members.map(m => (
            <button key={m.id} className="list-item" onClick={() => setChosen(m)}>
              <span className="grow" style={{ flex: 1 }}><div className="title">{m.name}</div></span>
              <ChevronRight className="chev" />
            </button>
          ))}
          {!members.length && <div className="empty">Noch keine Mitglieder angelegt.</div>}
        </div>
        <button className="btn ghost small" onClick={() => setMembers(null)}>Zurück</button>
      </>
    );
  }

  return (
    <>
      <div className="center stack" style={{ gap: 6 }}>
        <div className="small muted">Dieses Gerät wird registriert für</div>
        <div style={{ fontSize: 22, fontWeight: 700 }}>{chosen.name}</div>
        <div className="banner orange">Die Person wird Admin. Ein vorhandenes Gerät wird ersetzt.</div>
      </div>
      <button className="btn" onClick={() => void register()} disabled={busy}>{busy ? 'Registriere …' : 'Ja, das bin ich'}</button>
      <button className="btn ghost" onClick={() => setChosen(null)} disabled={busy}>Nein, zurück</button>
    </>
  );
}

function InstallHint({ onContinue }: { onContinue: () => void }) {
  return (
    <div className="stack">
      <div style={{ fontWeight: 700 }}>Zuerst die App installieren</div>
      <ol className="steps">
        <li>Unten auf <Share size={16} style={{ verticalAlign: '-3px' }} /> <b>Teilen</b> tippen</li>
        <li><SquarePlus size={16} style={{ verticalAlign: '-3px' }} /> <b>Zum Home-Bildschirm</b> wählen und <b>Hinzufügen</b></li>
        <li>Die App <b>FF Sirnitz</b> am Home-Bildschirm öffnen und dort mit Vorname, Nachname und Feuerwehrpassnummer registrieren</li>
      </ol>
      <p className="small muted" style={{ margin: 0 }}>
        Warum? Am iPhone hat die App am Home-Bildschirm einen eigenen Speicher. Eine Registrierung hier im Browser
        würde dort nicht gelten.
      </p>
      <button className="btn ghost small" onClick={onContinue}>Ich nutze die App nur im Browser</button>
    </div>
  );
}
