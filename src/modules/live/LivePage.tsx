import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ExternalLink, Lock, MapPin, Move, Navigation, RefreshCw } from 'lucide-react';
import type { Settings } from '../../../shared/types';
import { api, currentCacheEpoch, isServerTrouble, readCache, removeCache, writeCache } from '../../lib/api';
import { geocode, openNavigation } from '../../lib/geo';
import { blocksEmbeddedLogin } from '../../lib/device';
import { useApiError } from '../../auth';
import type { PageProps } from '../../App';
import { Mitteilungen } from './Mitteilungen';
import { InstallBanner } from '../../components/InstallButton';
import { EinsatzCard } from './EinsatzCard';

/**
 * Durchleitung der Einsatzkarte für iPhones (Branch „fwei“ → fwei.<app>.pages.dev, dieselbe „Site“ wie die App).
 * Am iPhone blockiert Apple Cookies fremder Seiten in eingebetteten Seiten; Feuerwehr Einsatz Info merkt sich die
 * Anmeldung per Cookie – direkt eingebettet sähe man dort nur den Demo-Einsatz. Über die Durchleitung klappt es.
 * (localStorage „ffs-fwei-origin“ nur für lokale Tests.)
 */
function fweiOrigin(): string | null {
  try {
    const test = localStorage.getItem('ffs-fwei-origin');
    if (test) return test;
  } catch { /* ohne Speicher */ }
  return location.hostname.endsWith('.pages.dev') ? `https://fwei.${location.hostname}` : null;
}

export function LivePage({ navigateTo }: PageProps) {
  const toError = useApiError();
  const [liveUrl, setLiveUrl] = useState('');
  const [liveLogin, setLiveLogin] = useState<'crew' | 'command'>('crew');
  const [liveError, setLiveError] = useState('');
  const [frameKey, setFrameKey] = useState(0);
  /** Einsatzkarte fest (nicht verschiebbar); „Karte bewegen“ gibt sie vorübergehend frei */
  const [mapLocked, setMapLocked] = useState(true);
  const [address, setAddress] = useState('');
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [alarmActive, setAlarmActive] = useState(false);
  // iPhone/iPad: Karte über die Durchleitung einbetten, sofern sie bereitsteht (sonst direkt + Hinweis)
  const blocked = blocksEmbeddedLogin();
  const proxy = useMemo(() => (blocked ? fweiOrigin() : null), [blocked]);
  const [via, setVia] = useState<'checking' | 'proxy' | 'direct'>(proxy ? 'checking' : 'direct');
  const [check, setCheck] = useState(0); // „Neu laden“ prüft die Durchleitung erneut
  useEffect(() => {
    if (!proxy) return;
    let cancelled = false;
    setVia('checking');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    fetch(`${proxy}/__ffs/ok`, { mode: 'cors', credentials: 'omit', cache: 'no-store', signal: ctrl.signal })
      .then(r => r.ok, () => false)
      .then(ok => { if (!cancelled) setVia(ok ? 'proxy' : 'direct'); })
      .finally(() => clearTimeout(timer));
    return () => { cancelled = true; ctrl.abort(); clearTimeout(timer); };
  }, [proxy, check]);
  const frameUrl = useMemo(() => {
    if (!liveUrl || via !== 'proxy' || !proxy) return liveUrl;
    try {
      const u = new URL(liveUrl);
      if (u.hostname !== 'feuerwehr.einsatz.or.at') return liveUrl;
      return `${proxy}${u.pathname}${u.search}${u.hash}`;
    } catch {
      return liveUrl;
    }
  }, [liveUrl, via, proxy]);
  const openMap = () => window.open(liveUrl, '_blank', 'noopener');

  useEffect(() => {
    // Der Kommando-Link wird nie im Gerät gespeichert (nur der Mannschafts-Link als Offline-Rückfall)
    const epoch = currentCacheEpoch();
    api.get<Settings>('/settings')
      .then(data => {
        setLiveUrl(data.liveUrl);
        setLiveLogin(data.liveLogin ?? 'crew');
        if (epoch !== currentCacheEpoch()) return;
        if (data.liveLogin === 'command') removeCache('/settings');
        else writeCache('/settings', { liveUrl: data.liveUrl, liveLogin: 'crew' });
      })
      .catch(err => {
        const cached = readCache<Settings>('/settings');
        if (isServerTrouble(err) && cached?.liveUrl && cached.liveLogin !== 'command') {
          setLiveUrl(cached.liveUrl);
          setLiveLogin('crew');
        } else setLiveError(toError(err));
      });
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

      <InstallBanner />
      <Mitteilungen />
      <EinsatzCard navigateTo={navigateTo} onActiveChange={setAlarmActive} mapBelow={!!liveUrl} />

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
      <div className="card flush">
        {liveUrl && via === 'checking' ? (
          <div className="empty" style={{ minHeight: 420, display: 'grid', placeItems: 'center' }}>Einsatzkarte wird geladen …</div>
        ) : liveUrl ? (
          <div className="live-frame">
            <iframe key={frameKey} className="embed" style={{ height: '62dvh', minHeight: 420 }} src={frameUrl} title="Einsatzkarte LFV Kärnten" allow="geolocation" />
            {/* Karte fest: Wischen über die Kartenfläche scrollt die Seite. Frei bleiben die Leiste oben (Neu laden, Menü)
                und die Knöpfe rechts (Ebenen, Route, Einsatzort zentrieren, Zoom + / −) */}
            {mapLocked && <div className="live-frame-guard" aria-hidden="true" />}
          </div>
        ) : (
          <div className="empty">Noch kein Login-Code für Feuerwehr Einsatz Info hinterlegt. Ein Admin trägt ihn im Admin-Bereich ein.</div>
        )}
      </div>
      <div className="btn-row">
        <button className="btn ghost" onClick={() => { setFrameKey(k => k + 1); setCheck(c => c + 1); }}><RefreshCw /> Neu laden</button>
        {liveUrl && via !== 'checking' && (
          <button className="btn ghost" aria-pressed={!mapLocked} onClick={() => setMapLocked(l => !l)}>
            {mapLocked ? <><Move /> Karte bewegen</> : <><Lock /> Karte fixieren</>}
          </button>
        )}
      </div>
      {/* Nur als Notlösung, falls die Durchleitung (fwei.…) nicht erreichbar ist und das Gerät die Anmeldung in der Karte blockiert */}
      {liveUrl && via === 'direct' && (
        <p className="small muted" style={{ margin: 0 }}>
          Steht in der Karte „Du bist nicht eingeloggt“ oder „Demoeinsatz“? Erst „Neu laden“ tippen. Hilft das nicht:{' '}
          <button className="link small" onClick={openMap}><ExternalLink size={14} /> Karte im Browser öffnen</button>
        </p>
      )}
      {liveUrl && liveLogin === 'command' && (
        <p className="small muted" style={{ margin: 0 }}><b>Kommando-Login</b> – du siehst die Einsatzkarte mit den Kommando-Rechten (z. B. Menü „Einsätze“ mit vergangenen Einsätzen).</p>
      )}
      <p className="small muted" style={{ margin: 0 }}>Einsatzkarte von Feuerwehr Einsatz Info (feuerwehr.einsatz.or.at, Kärntner Landesfeuerwehrverband). Die eingebettete Seite zählt Seitenaufrufe anonym (Matomo, ohne Cookies).</p>
    </div>
  );
}
