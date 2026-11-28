import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Camera, ChevronRight, KeyRound, Share, SquarePlus } from 'lucide-react';
import { formatCode, type Me, type RegisterMember } from '../../shared/types';
import { api, errorText } from '../lib/api';
import { codeFromLocation, deviceLabel, extractCode, isIos, isStandalone } from '../lib/device';
import { useAuth } from '../auth';
import { ErrorBoundary } from '../components/ErrorBoundary';

const QrScanner = lazy(() => import('../components/QrScanner').then(m => ({ default: m.QrScanner })));

type Mode = 'register' | 'emergency';

/**
 * Gerät registrieren: QR-Code im Feuerwehrhaus scannen (oder Code abtippen), Namen wählen – fertig.
 * Notfall-Zugang: mit dem Einrichtungscode (SETUP_CODE aus KeePass) als Admin registrieren.
 */
export function RegisterScreen() {
  const { signedIn, startError, refresh } = useAuth();
  const [mode, setMode] = useState<Mode>('register');
  const [code, setCode] = useState(codeFromLocation);
  const [members, setMembers] = useState<RegisterMember[] | null>(null);
  const [chosen, setChosen] = useState<RegisterMember | null>(null);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(startError ?? '');
  useEffect(() => setError(startError ?? ''), [startError]);
  // iPhone: Die App vom Home-Bildschirm hat einen eigenen Speicher – deshalb erst installieren, dann registrieren
  const [needsInstall, setNeedsInstall] = useState(() => isIos() && !isStandalone());

  const base = mode === 'register' ? '/register' : '/emergency';

  const check = useCallback(async (value: string) => {
    const c = mode === 'register' ? extractCode(value) : value.trim();
    if (!c) return setError(mode === 'register' ? 'Bitte den QR-Code scannen oder den Code eingeben.' : 'Bitte den Einrichtungscode eingeben.');
    setBusy(true);
    setError('');
    try {
      setMembers(await api.post<RegisterMember[]>(`${base}/check`, { code: c }));
      setCode(c);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }, [base, mode]);

  // Code aus dem gescannten QR-Link (Adresse) automatisch prüfen
  useEffect(() => {
    if (mode === 'register' && code && !members && !needsInstall) void check(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsInstall]);

  const register = async () => {
    if (!chosen) return;
    setBusy(true);
    setError('');
    try {
      signedIn(await api.post<Me>(base, { code, memberId: chosen.id, deviceLabel: deviceLabel() }));
    } catch (err) {
      setChosen(null);
      await check(code); // Namensliste neu laden (z. B. hat sich gerade jemand anderer registriert)
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const onScan = useCallback((text: string) => {
    setScanning(false);
    void check(text);
  }, [check]);

  const switchMode = (m: Mode) => {
    setScanning(false);
    setMode(m);
    setMembers(null);
    setChosen(null);
    setCode('');
    setError('');
  };

  return (
    <div className="login">
      <div className="logo">FF</div>
      <h1>FF Sirnitz</h1>
      <div className="sub">{mode === 'register' ? 'Gerät registrieren' : 'Notfall-Zugang für Admins'}</div>

      <div className="login-card">
        {needsInstall ? (
          <InstallHint code={code} onContinue={() => setNeedsInstall(false)} />
        ) : !members ? (
          <>
            {mode === 'register' ? (
              <p className="small muted" style={{ margin: 0 }}>
                Scanne den <b>QR-Code im Feuerwehrhaus</b>. Danach wählst du deinen Namen – dieses Handy bleibt dann angemeldet.
              </p>
            ) : (
              <p className="small muted" style={{ margin: 0 }}>
                Nur für den Notfall, z. B. wenn alle Admins ihr Handy verloren haben: Mit dem <b>Einrichtungscode</b>
                (SETUP_CODE aus KeePass) wird dieses Gerät als Admin registriert.
              </p>
            )}
            {scanning ? (
              <ErrorBoundary>
                <Suspense fallback={<div className="empty">Kamera wird gestartet …</div>}>
                  <QrScanner onResult={onScan} onCancel={() => setScanning(false)} />
                </Suspense>
              </ErrorBoundary>
            ) : (
              <>
                {mode === 'register' && (
                  <button className="btn" onClick={() => setScanning(true)} disabled={busy}><Camera /> QR-Code scannen</button>
                )}
                <form className="stack" style={{ gap: 8 }} onSubmit={e => { e.preventDefault(); void check(code); }}>
                  <label className="small" htmlFor="reg-code" style={{ fontWeight: 600 }}>
                    {mode === 'register' ? 'oder Code eingeben (steht unter dem QR-Code)' : 'Einrichtungscode'}
                  </label>
                  <input id="reg-code" className="input" value={code} onChange={e => setCode(e.target.value)}
                    autoCapitalize="characters" autoComplete="off" spellCheck={false}
                    placeholder={mode === 'register' ? 'ABCDE-FGHJK' : ''} />
                  <button className={`btn ${mode === 'register' ? 'secondary' : ''}`} disabled={busy}>{busy ? 'Prüfe …' : 'Weiter'}</button>
                </form>
              </>
            )}
          </>
        ) : !chosen ? (
          <>
            <div className="small" style={{ fontWeight: 600 }}>Wer bist du?</div>
            <div className="list" style={{ boxShadow: 'none', border: '1px solid var(--line)', maxHeight: '50dvh', overflowY: 'auto' }}>
              {members.map(m => {
                const blocked = m.registered || (mode === 'register' && !!m.admin);
                return (
                  <button key={m.id} className="list-item" disabled={blocked} onClick={() => setChosen(m)}
                    style={blocked ? { opacity: 0.5 } : undefined}>
                    <span className="grow" style={{ flex: 1 }}>
                      <div className="title">{m.name}</div>
                      {m.registered ? <div className="sub">bereits registriert</div>
                        : blocked && <div className="sub">Admin – Registrierung nur über einen anderen Admin</div>}
                    </span>
                    {!blocked && <ChevronRight className="chev" />}
                  </button>
                );
              })}
              {!members.length && <div className="empty">Noch keine Mitglieder angelegt.</div>}
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              Dein Name ist grau? Dann ist schon ein Gerät für dich registriert – ein Admin kann es entfernen.
              Dein Name fehlt? Bitte einen Admin, dich anzulegen.
            </p>
            <button className="btn ghost small" onClick={() => setMembers(null)}>Zurück</button>
          </>
        ) : (
          <>
            <div className="center stack" style={{ gap: 6 }}>
              <div className="small muted">Dieses Gerät wird registriert für</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{chosen.name}</div>
              {mode === 'emergency' && <div className="banner orange">Die Person wird Admin. Ein vorhandenes Gerät wird ersetzt.</div>}
            </div>
            <button className="btn" onClick={() => void register()} disabled={busy}>{busy ? 'Registriere …' : 'Ja, das bin ich'}</button>
            <button className="btn ghost" onClick={() => setChosen(null)} disabled={busy}>Nein, zurück</button>
          </>
        )}

        <div className="msg error" role="alert">{error}</div>
        {startError && !members && (
          <button type="button" className="btn ghost small" onClick={() => void refresh()}>Erneut verbinden</button>
        )}
        {!needsInstall && !scanning && (
          <button type="button" className="link small" style={{ alignSelf: 'center' }}
            onClick={() => switchMode(mode === 'register' ? 'emergency' : 'register')}>
            {mode === 'register' ? <><KeyRound size={13} style={{ verticalAlign: '-2px' }} /> Notfall-Zugang für Admins</> : 'Zurück zur normalen Registrierung'}
          </button>
        )}
      </div>
    </div>
  );
}

function InstallHint({ code, onContinue }: { code: string; onContinue: () => void }) {
  return (
    <div className="stack">
      <div style={{ fontWeight: 700 }}>Zuerst die App installieren</div>
      <ol className="steps">
        <li>Unten auf <Share size={16} style={{ verticalAlign: '-3px' }} /> <b>Teilen</b> tippen</li>
        <li><SquarePlus size={16} style={{ verticalAlign: '-3px' }} /> <b>Zum Home-Bildschirm</b> wählen und <b>Hinzufügen</b></li>
        <li>Die App <b>FF Sirnitz</b> am Home-Bildschirm öffnen und dort registrieren</li>
      </ol>
      {code && (
        <div className="explain center">
          Dein Registrierungscode:<br />
          <span className="display" style={{ fontSize: 28, color: 'var(--red-ink)' }}>{formatCode(code)}</span><br />
          <span className="small">In der App den QR-Code nochmal scannen oder diesen Code eingeben.</span>
        </div>
      )}
      <p className="small muted" style={{ margin: 0 }}>
        Warum? Am iPhone hat die App am Home-Bildschirm einen eigenen Speicher. Eine Registrierung hier im Browser
        würde dort nicht gelten.
      </p>
      <button className="btn ghost small" onClick={onContinue}>Ich nutze die App nur im Browser</button>
    </div>
  );
}
