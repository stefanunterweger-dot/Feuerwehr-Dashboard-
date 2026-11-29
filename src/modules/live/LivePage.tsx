import { useEffect, useState, type ReactNode } from 'react';
import { ExternalLink, Map as MapIcon, MapPin, Navigation, RefreshCw } from 'lucide-react';
import type { Settings } from '../../../shared/types';
import { getCached } from '../../lib/api';
import { geocode, openNavigation } from '../../lib/geo';
import { isIos } from '../../lib/device';
import { useApiError } from '../../auth';
import type { PageProps } from '../../App';
import { EinsatzCard } from './EinsatzCard';

export function LivePage({ navigateTo }: PageProps) {
  const toError = useApiError();
  const [liveUrl, setLiveUrl] = useState('');
  const [liveError, setLiveError] = useState('');
  const [frameKey, setFrameKey] = useState(0);
  const [address, setAddress] = useState('');
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [alarmActive, setAlarmActive] = useState(false);
  // iPhone/iPad: Apple blockiert Cookies fremder Seiten in eingebetteten Seiten – Feuerwehr Einsatz Info merkt sich die
  // Anmeldung aber per Cookie. Eingebettet zeigt die Karte dort nur den Demo-Einsatz → stattdessen direkt öffnen.
  const embedBlocked = isIos();
  const openMap = () => window.open(liveUrl, '_blank', 'noopener');

  useEffect(() => {
    getCached<Settings>('/settings')
      .then(r => setLiveUrl(r.data.liveUrl))
      .catch(err => setLiveError(toError(err)));
  }, [toError]);

  const startNavigation = async (inApp: boolean) => {
    const query = address.trim();
    if (!query) return setMsg({ text: 'Bitte zuerst die Einsatzadresse eingeben.', error: true });
    setMsg({ text: 'Suche Adresse …' });
    try {
      const place = await geocode(query);
      if (!place) {
        if (inApp) return setMsg({ text: 'Adresse nicht gefunden.', error: true });
        setMsg(null);
        return openNavigation(query); // Karten-App sucht selbst
      }
      setMsg(null);
      if (inApp) navigateTo(place);
      else openNavigation(place);
    } catch {
      if (inApp) return setMsg({ text: 'Adresssuche nicht erreichbar.', error: true });
      openNavigation(query);
    }
  };

  // Navigation zu einer Adresse, die man z. B. in der Einsatzkarte sieht.
  // Weiß und – solange ein Einsatz läuft – zugeklappt: unter der Alarmkarte konkurriert keine zweite rote Fläche.
  const navForm: ReactNode = (
    <form className="stack" onSubmit={e => { e.preventDefault(); void startNavigation(false); }}>
      <input className="input" placeholder="Einsatzadresse eingeben" aria-label="Einsatzadresse" value={address}
        onChange={e => setAddress(e.target.value)} enterKeyHint="go" autoComplete="street-address" />
      <div className="btn-row">
        <button className="btn" type="submit"><Navigation /> Navigation</button>
        <button className="btn secondary" type="button" onClick={() => void startNavigation(true)}><MapPin /> In der App</button>
      </div>
      {msg ? <div className={`msg${msg.error ? ' error' : ''}`} role="status">{msg.text}</div>
        : <div className="small muted">Adresse z. B. aus der Einsatzkarte unten übernehmen.</div>}
    </form>
  );

  return (
    <div className="stack">
      <div className="page-head">
        <h2 className="page-title">Einsatzlage</h2>
        <span className="live-pill">Live</span>
      </div>

      <EinsatzCard navigateTo={navigateTo} onActiveChange={setAlarmActive} />

      {alarmActive ? (
        <details className="card">
          <summary><Navigation /> Andere Adresse navigieren</summary>
          {navForm}
        </details>
      ) : (
        <div className="card stack">
          <h3><Navigation /> Einsatzadresse navigieren</h3>
          {navForm}
        </div>
      )}

      {liveError && !liveUrl && <div className="banner orange">{liveError}</div>}
      {liveUrl && embedBlocked ? (
        <div className="card stack">
          <h3><MapIcon /> Einsatzkarte</h3>
          <button className="btn" onClick={openMap}><ExternalLink /> Einsatzkarte öffnen</button>
          <div className="small muted">
            Die Karte von Feuerwehr Einsatz Info öffnet sich in Safari – dort bist du automatisch angemeldet.
            In die App eingebettet geht es am iPhone nicht: Apple blockiert dabei die Anmeldung, man sähe nur den Demo-Einsatz.
          </div>
        </div>
      ) : (
        <>
          <div className="card flush">
            {liveUrl ? (
              <iframe key={frameKey} className="embed" style={{ height: '62dvh', minHeight: 420 }} src={liveUrl} title="Einsatzkarte LFV Kärnten" allow="geolocation" />
            ) : (
              <div className="empty">Noch kein Login-Code für Feuerwehr Einsatz Info hinterlegt. Ein Admin trägt ihn im Admin-Bereich ein.</div>
            )}
          </div>
          <div className="btn-row">
            <button className="btn ghost" onClick={() => setFrameKey(k => k + 1)}><RefreshCw /> Neu laden</button>
            <button className="btn ghost" disabled={!liveUrl} onClick={openMap}><ExternalLink /> Im Browser</button>
          </div>
          {liveUrl && (
            <p className="small muted" style={{ margin: 0 }}>
              Steht in der Karte „Du bist nicht eingeloggt“ oder „Demoeinsatz“? Dann blockiert der Browser die Anmeldung
              in eingebetteten Seiten – bitte „Im Browser“ öffnen.
            </p>
          )}
        </>
      )}
      <p className="small muted" style={{ margin: 0 }}>Einsatzkarte von Feuerwehr Einsatz Info (feuerwehr.einsatz.or.at, Kärntner Landesfeuerwehrverband). Die eingebettete Seite zählt Seitenaufrufe anonym (Matomo, ohne Cookies).</p>
    </div>
  );
}
