import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, KeyRound, Link2, LogIn, Send, Share, SquarePlus } from 'lucide-react';
import type { Me, RegisterMember } from '../../shared/types';
import { api, ApiError, errorText } from '../lib/api';
import { deviceLabel, isIos, isStandalone } from '../lib/device';
import { askPermissionEarly, subscribeAfterRegister } from '../lib/push';
import { useAuth } from '../auth';
import { LoginHero } from '../components/LoginLogos';
import { InstallButton } from '../components/InstallButton';

type Mode = 'register' | 'emergency' | 'reset' | 'pair';

/** Kopplungscode aus der Adresse (QR-Code „Weiteres Gerät hinzufügen“): ?koppeln=ABCD2345 */
const codeFromUrl = () => new URLSearchParams(location.search).get('koppeln') ?? '';

/**
 * Gerät registrieren: einmal Vorname, Nachname und Feuerwehrpassnummer eingeben – stimmen die Angaben mit
 * den von den Admins gepflegten Daten überein, bleibt dieses Handy angemeldet.
 * Notfall-Zugang: mit dem Einrichtungscode (SETUP_CODE aus KeePass) als Admin registrieren.
 * Kopplung: Administratoren schalten weitere Geräte am angemeldeten Gerät mit einem Kopplungscode frei.
 */
export function RegisterScreen() {
  const { startError, refresh } = useAuth();
  const [mode, setMode] = useState<Mode>(() => (codeFromUrl() ? 'pair' : 'register'));
  const [error, setError] = useState(startError ?? '');
  useEffect(() => setError(startError ?? ''), [startError]);
  // iPhone: Die App vom Home-Bildschirm hat einen eigenen Speicher – deshalb erst installieren, dann registrieren
  const [needsInstall, setNeedsInstall] = useState(() => isIos() && !isStandalone());

  const switchMode = (m: Mode) => {
    setMode(m);
    setError('');
  };

  const title = needsInstall ? 'App installieren'
    : mode === 'register' ? 'Gerät registrieren' : mode === 'reset' ? 'Zurücksetzung beantragen'
      : mode === 'pair' ? 'Weiteres Gerät koppeln' : 'Notfall-Zugang für Admins';

  return (
    <div className="login">
      <LoginHero />

      <div className="login-card">
        <h2>{title}</h2>
        {needsInstall ? (
          <InstallHint onContinue={() => setNeedsInstall(false)} />
        ) : mode === 'register' ? (
          <>
            {/* Android/PC: erst installieren, dann registrieren (gleicher Speicher – die Anmeldung gilt auch in der App) */}
            <InstallButton className="btn secondary" />
            <RegisterForm setError={setError} />
          </>
        ) : mode === 'reset' ? (
          <ResetForm setError={setError} onBack={() => switchMode('register')} />
        ) : mode === 'pair' ? (
          <PairForm setError={setError} onBack={() => switchMode('register')} />
        ) : (
          <EmergencyFlow setError={setError} />
        )}

        <div className="msg error" role="alert">{error}</div>
        {startError && (
          <button type="button" className="btn ghost small" onClick={() => void refresh()}>Erneut verbinden</button>
        )}
        {!needsInstall && mode === 'register' && (
          <div className="login-help">
            <p className="small muted">Klappt es nicht? Ein Admin prüft deine Daten in der App oder entfernt dein altes Handy.</p>
            <button type="button" className="link small" onClick={() => switchMode('reset')}>
              Neues Handy oder Daten vergessen? Zurücksetzung beantragen
            </button>
            <button type="button" className="link small" onClick={() => switchMode('pair')}>
              <Link2 /> Administrator: weiteres Gerät mit Kopplungscode verbinden
            </button>
          </div>
        )}
        {!needsInstall && mode !== 'reset' && mode !== 'pair' && (
          <button type="button" className="link small"
            onClick={() => switchMode(mode === 'register' ? 'emergency' : 'register')}>
            {mode === 'register' ? <><KeyRound /> Notfall-Zugang für Admins</> : 'Zurück zur normalen Registrierung'}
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
  // neues Handy, altes noch registriert → Admin um Freigabe bitten
  const [deviceExists, setDeviceExists] = useState(false);
  const [requested, setRequested] = useState('');
  const edit = (set: (v: string) => void) => (e: { target: { value: string } }) => { set(e.target.value); setWrong(false); };

  const submit = async () => {
    if (!firstName.trim() || !lastName.trim() || !passNumber.trim()) {
      return setError('Bitte Vorname, Nachname und Feuerwehrpassnummer eingeben.');
    }
    const permission = askPermissionEarly(); // Benachrichtigungen gleich mit diesem Fingertipp erlauben lassen
    setBusy(true);
    setError('');
    setWrong(false);
    setDeviceExists(false);
    try {
      signedIn(await api.post<Me>('/register', { firstName, lastName, passNumber, deviceLabel: deviceLabel() }));
      void subscribeAfterRegister(permission);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) setWrong(true);
      if (err instanceof ApiError && err.code === 'device-exists') {
        setDeviceExists(true);
        return;
      }
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const requestReset = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await api.post<{ message: string; registerNow: boolean }>('/register/request-reset', {
        firstName, lastName, passNumber, deviceLabel: deviceLabel(), message: 'Neues Handy',
      });
      if (r.registerNow) {
        setDeviceExists(false);
        setBusy(false);
        return void submit();
      }
      setRequested(r.message);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="stack" style={{ gap: 12 }} onSubmit={e => { e.preventDefault(); void submit(); }}>
      <p className="small muted" style={{ margin: 0 }}>
        Einmal anmelden – danach bleibt <b>dieses Handy</b> angemeldet. Pro Mitglied ist ein Gerät möglich.
      </p>
      <div className="field-row">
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
      </div>
      <div className="field">
        <label htmlFor="r-pass">Feuerwehrpassnummer</label>
        <input id="r-pass" className="input num" value={passNumber} onChange={edit(setPassNumber)} aria-invalid={wrong || undefined}
          autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="go" required />
        <div className="small muted">So wie sie in deinem Feuerwehrpass steht.</div>
      </div>
      {deviceExists && (
        <div className="banner orange stack" style={{ gap: 8 }}>
          <div>
            <b>Für dich ist bereits ein anderes Gerät registriert</b> (z. B. dein altes Handy).
            {requested ? <> {requested}</> : <> Hast du das alte Handy noch: dort unter „Mein Konto → Dieses Gerät abmelden“. Sonst die Admins um Freigabe bitten:</>}
          </div>
          {!requested && (
            <div className="small">
              Administratoren können mehrere Geräte nutzen: am bereits angemeldeten Gerät unter „Mein Konto → Weiteres Gerät
              hinzufügen“ einen Kopplungscode erzeugen.
            </div>
          )}
          {!requested && (
            <button type="button" className="btn small" disabled={busy} onClick={() => void requestReset()}>Admin um Freigabe bitten</button>
          )}
        </div>
      )}
      <button className="btn" disabled={busy}><LogIn /> {busy ? 'Prüfe …' : 'Gerät registrieren'}</button>
      <p className="small muted" style={{ margin: 0 }}>Danach fragt das Handy, ob die App Benachrichtigungen schicken darf – bitte <b>„Erlauben“</b> (Termin-Erinnerungen).</p>
    </form>
  );
}

/** Weiteres Gerät eines Administrators: Kopplungscode vom bereits angemeldeten Gerät eingeben */
function PairForm({ setError, onBack }: { setError: (s: string) => void; onBack: () => void }) {
  const { signedIn } = useAuth();
  const [code, setCode] = useState(() => formatPair(codeFromUrl()));
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length !== 8) return setError('Bitte den 8-stelligen Kopplungscode eingeben.');
    const permission = askPermissionEarly();
    setBusy(true);
    setError('');
    try {
      signedIn(await api.post<Me>('/register/pair', { code: clean, deviceLabel: deviceLabel() }));
      void subscribeAfterRegister(permission);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="stack" style={{ gap: 12 }} onSubmit={e => { e.preventDefault(); void submit(); }}>
      <p className="small muted" style={{ margin: 0 }}>
        Nur für Administratoren: Am bereits angemeldeten Gerät unter <b>Mein Konto → Weiteres Gerät hinzufügen</b> einen
        Kopplungscode erzeugen und hier eingeben (oder den QR-Code scannen). Der Code gilt 10 Minuten.
      </p>
      <div className="field">
        <label htmlFor="p-code">Kopplungscode</label>
        <input id="p-code" className="input num pair-code" value={code} onChange={e => setCode(formatPair(e.target.value))}
          placeholder="ABCD-2345" autoCapitalize="characters" autoComplete="one-time-code" spellCheck={false} maxLength={9} enterKeyHint="go" />
      </div>
      <button className="btn" disabled={busy}><Link2 /> {busy ? 'Koppeln …' : 'Gerät koppeln'}</button>
      <button type="button" className="btn ghost" onClick={onBack}>Zurück</button>
    </form>
  );
}

/** „abcd2345“ → „ABCD-2345“ */
function formatPair(v: string): string {
  const c = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}

/** Zurücksetzung beantragen: Vorname, Nachname, Telefonnummer – die Antwort ist immer gleich */
function ResetForm({ setError, onBack }: { setError: (s: string) => void; onBack: () => void }) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');

  const submit = async () => {
    if (!firstName.trim() || !lastName.trim() || !phone.trim()) return setError('Bitte Vorname, Nachname und Telefonnummer eingeben.');
    setBusy(true);
    setError('');
    try {
      const r = await api.post<{ message: string }>('/reset-request', { firstName, lastName, phone, message, deviceLabel: deviceLabel() });
      setDone(r.message);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="stack" style={{ gap: 12 }}>
        <div className="banner green">{done}</div>
        <p className="small muted" style={{ margin: 0 }}>
          Sobald ein Admin dein altes Gerät entfernt hat, kannst du dich hier mit Vorname, Nachname und Feuerwehrpassnummer neu registrieren.
        </p>
        <button className="btn secondary" onClick={onBack}>Zurück zur Registrierung</button>
      </div>
    );
  }

  return (
    <form className="stack" style={{ gap: 12 }} onSubmit={e => { e.preventDefault(); void submit(); }}>
      <p className="small muted" style={{ margin: 0 }}>
        Für ein neues Handy oder wenn du deine Daten nicht mehr weißt: Ein Admin wird informiert und meldet sich bei dir.
      </p>
      <div className="field-row">
        <div className="field">
          <label htmlFor="z-first">Vorname</label>
          <input id="z-first" className="input" value={firstName} onChange={e => setFirstName(e.target.value)} autoComplete="given-name" required />
        </div>
        <div className="field">
          <label htmlFor="z-last">Nachname</label>
          <input id="z-last" className="input" value={lastName} onChange={e => setLastName(e.target.value)} autoComplete="family-name" required />
        </div>
      </div>
      <div className="field">
        <label htmlFor="z-phone">Telefonnummer</label>
        <input id="z-phone" className="input" type="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)}
          autoComplete="tel" placeholder="z. B. 0664 1234567" required />
        <div className="small muted">Die Nummer, die bei der Feuerwehr hinterlegt ist.</div>
      </div>
      <div className="field">
        <label htmlFor="z-msg">Nachricht (optional)</label>
        <input id="z-msg" className="input" value={message} onChange={e => setMessage(e.target.value)} maxLength={300} placeholder="z. B. neues Handy" />
      </div>
      <button className="btn" disabled={busy}><Send /> {busy ? 'Sendet …' : 'Zurücksetzung beantragen'}</button>
      <button type="button" className="btn ghost" onClick={onBack}>Zurück</button>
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
    const permission = askPermissionEarly();
    setBusy(true);
    setError('');
    try {
      signedIn(await api.post<Me>('/emergency', { code, memberId: chosen.id, deviceLabel: deviceLabel() }));
      void subscribeAfterRegister(permission);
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
          Nur für den Notfall, z. B. wenn alle Admins ihr Handy verloren haben: Mit dem <b>Einrichtungscode</b>{' '}
          (SETUP_CODE aus KeePass) wird dieses Gerät als Admin registriert.
        </p>
        <form className="stack" style={{ gap: 12 }} onSubmit={e => { e.preventDefault(); void check(code); }}>
          <div className="field">
            <label htmlFor="reg-code">Einrichtungscode</label>
            <input id="reg-code" className="input" value={code} onChange={e => setCode(e.target.value)}
              autoCapitalize="characters" autoComplete="off" spellCheck={false} />
          </div>
          <button className="btn" disabled={busy}>{busy ? 'Prüfe …' : 'Weiter'}</button>
        </form>
      </>
    );
  }

  if (!chosen) {
    return (
      <>
        <div className="small" style={{ fontWeight: 600 }}>Wer bist du?</div>
        <div className="list" style={{ boxShadow: 'none', maxHeight: '50dvh', overflowY: 'auto' }}>
          {members.map(m => (
            <button key={m.id} className="list-item" onClick={() => setChosen(m)}>
              <span className="grow"><div className="title">{m.name}</div></span>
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
        <div className="banner orange">Die Person wird Admin. Alle bisher registrierten Geräte dieser Person werden abgemeldet.</div>
      </div>
      <button className="btn" onClick={() => void register()} disabled={busy}>{busy ? 'Registriere …' : 'Ja, das bin ich'}</button>
      <button className="btn ghost" onClick={() => setChosen(null)} disabled={busy}>Nein, zurück</button>
    </>
  );
}

function InstallHint({ onContinue }: { onContinue: () => void }) {
  return (
    <div className="stack">
      <p className="small muted" style={{ margin: 0 }}>Zuerst die App auf den Home-Bildschirm legen, dann registrieren:</p>
      <ol className="steps">
        <li>In Safari auf <Share size={16} style={{ verticalAlign: '-3px' }} /> <b>Teilen</b> tippen (bei neueren iPhones zuerst auf <b>⋯</b>)</li>
        <li>Nach unten scrollen → <SquarePlus size={16} style={{ verticalAlign: '-3px' }} /> <b>Zum Home-Bildschirm</b> → „Als Web-App öffnen“ eingeschaltet lassen → <b>Hinzufügen</b></li>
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
