import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { promptInstall, useInstallState } from '../lib/install';

const DISMISS_KEY = 'ffs-install-dismissed';

/** Knopf „App installieren“ – nur sichtbar, wenn der Browser die Installation per Knopf anbietet */
export function InstallButton({ className = 'btn' }: { className?: string }) {
  const state = useInstallState();
  const [msg, setMsg] = useState('');
  if (state === 'installed') return <div className="msg ok">Installiert – die App ist jetzt auf dem Startbildschirm.</div>;
  if (state !== 'available') return null;
  const install = async () => {
    const r = await promptInstall().catch(() => 'unavailable' as const);
    if (r === 'dismissed') setMsg('Abgebrochen – du kannst es jederzeit unter „Mein Konto“ nochmal versuchen.');
  };
  return (
    <>
      <button type="button" className={className} onClick={() => void install()}><Download /> App installieren</button>
      {msg && <div className="small muted">{msg}</div>}
    </>
  );
}

/** Hinweis oben im Live-Reiter, solange die App im Browser läuft und installiert werden kann (wegtippbar) */
export function InstallBanner() {
  const state = useInstallState();
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; }
  });
  if (hidden || (state !== 'available' && state !== 'installed')) return null;
  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* Speicher gesperrt */ }
    setHidden(true);
  };
  return (
    <div className="card stack install-banner" style={{ gap: 8 }}>
      <div className="row" style={{ alignItems: 'flex-start', gap: 8 }}>
        <div className="grow small">
          <b>App auf den Startbildschirm</b><br />
          Mit einem Tippen installieren – dann öffnet sie sich wie eine normale App, ohne Browser.
        </div>
        <button type="button" className="icon-btn" aria-label="Hinweis ausblenden" onClick={dismiss}><X size={18} /></button>
      </div>
      <InstallButton />
    </div>
  );
}

/** Karte in „Mein Konto“: Knopf oder Anleitung, je nach Gerät */
export function InstallCard() {
  const state = useInstallState();
  if (state === 'standalone') return null;
  return (
    <div className="card inset stack" style={{ gap: 8 }}>
      <div className="overline">App auf dem Startbildschirm</div>
      {state === 'available' || state === 'installed' ? (
        <InstallButton className="btn secondary" />
      ) : state === 'ios' ? (
        <div className="small">In Safari unten auf <b>Teilen</b> tippen (bei neueren iPhones zuerst auf <b>⋯</b>) → <b>Zum Home-Bildschirm</b> → „Als Web-App öffnen“ eingeschaltet lassen → Hinzufügen.</div>
      ) : (
        <div className="small">Im Browser-Menü <b>⋮</b> auf <b>App installieren</b> bzw. <b>Zum Startbildschirm hinzufügen</b> tippen.</div>
      )}
    </div>
  );
}
