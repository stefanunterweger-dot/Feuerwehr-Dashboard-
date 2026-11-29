import { useEffect, useState } from 'react';
import { ExternalLink, MapPin, Navigation, RefreshCw } from 'lucide-react';
import type { Settings } from '../../../shared/types';
import { getCached } from '../../lib/api';
import { geocode, openNavigation } from '../../lib/geo';
import { useApiError } from '../../auth';
import type { PageProps } from '../../App';
import { EinsatzCard } from './EinsatzCard';

export function LivePage({ navigateTo }: PageProps) {
  const toError = useApiError();
  const [liveUrl, setLiveUrl] = useState('');
  const [frameKey, setFrameKey] = useState(0);
  const [address, setAddress] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    getCached<Settings>('/settings')
      .then(r => setLiveUrl(r.data.liveUrl))
      .catch(err => setMsg(toError(err)));
  }, [toError]);

  const startNavigation = async (inApp: boolean) => {
    const query = address.trim();
    if (!query) return setMsg('Bitte zuerst die Einsatzadresse eingeben.');
    setMsg('Suche Adresse …');
    try {
      const place = await geocode(query);
      if (!place) {
        if (inApp) return setMsg('Adresse nicht gefunden.');
        setMsg('');
        return openNavigation(query); // Karten-App sucht selbst
      }
      setMsg('');
      if (inApp) navigateTo(place);
      else openNavigation(place);
    } catch {
      if (inApp) return setMsg('Adresssuche nicht erreichbar.');
      openNavigation(query);
    }
  };

  return (
    <div className="stack">
      <h2 className="page-title">Einsatzlage – Live</h2>

      <EinsatzCard navigateTo={navigateTo} />

      <form className="card red stack" onSubmit={e => { e.preventDefault(); void startNavigation(false); }}>
        <div className="small" style={{ fontWeight: 700, letterSpacing: '0.04em', opacity: 0.9 }}>EINSATZADRESSE NAVIGIEREN</div>
        <input className="input on-red" placeholder="Adresse aus der Karte eingeben …" value={address} onChange={e => setAddress(e.target.value)} enterKeyHint="go" />
        <div className="btn-row">
          <button className="btn white" type="submit"><Navigation /> Navigation</button>
          <button className="btn on-red" type="button" onClick={() => void startNavigation(true)}><MapPin /> In der App</button>
        </div>
        {msg && <div className="small">{msg}</div>}
      </form>

      <div className="card flush">
        {liveUrl ? (
          <iframe key={frameKey} className="embed" style={{ height: '62dvh', minHeight: 420 }} src={liveUrl} title="Einsatzkarte LFV Kärnten" allow="geolocation" />
        ) : (
          <div className="empty">Noch kein Login-Code für Feuerwehr Einsatz Info hinterlegt. Ein Admin trägt ihn im Admin-Bereich ein.</div>
        )}
      </div>

      <div className="btn-row">
        <button className="btn ghost" onClick={() => setFrameKey(k => k + 1)}><RefreshCw /> Neu laden</button>
        <button className="btn ghost" disabled={!liveUrl} onClick={() => window.open(liveUrl, '_blank', 'noopener')}><ExternalLink /> Im Browser</button>
      </div>
      <p className="small muted" style={{ margin: 0 }}>Einsatzkarte von Feuerwehr Einsatz Info (feuerwehr.einsatz.or.at, Kärntner Landesfeuerwehrverband). Die eingebettete Seite zählt Seitenaufrufe anonym (Matomo, ohne Cookies).</p>
    </div>
  );
}
