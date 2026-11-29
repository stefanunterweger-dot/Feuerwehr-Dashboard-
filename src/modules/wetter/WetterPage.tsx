import { useEffect, useState } from 'react';
import {
  Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudOff, CloudRain, CloudSnow, CloudSun, ExternalLink, RefreshCw,
  ShieldCheck, Sun, TriangleAlert, Wind, type LucideIcon,
} from 'lucide-react';
import { readCache, writeCache } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { HQ } from '../../lib/geo';
import { compass, describeCode, fetchWeather, fireRiskEstimate, situation, type Weather } from './weather';

/** Symbol zum WMO-Wettercode (Open-Meteo) */
const iconFor = (code: number): LucideIcon =>
  code <= 1 ? Sun : code === 2 ? CloudSun : code === 3 ? Cloud : code < 50 ? CloudFog : code < 60 ? CloudDrizzle
    : code < 70 || (code >= 80 && code < 85) ? CloudRain : code < 90 ? CloudSnow : CloudLightning;

const fmt = (n: number, digits = 0) => n.toLocaleString('de-AT', { maximumFractionDigits: digits, minimumFractionDigits: digits });

export function WetterPage() {
  const [weather, setWeather] = useState<Weather | null>(() => readCache<Weather>('weather'));
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const w = await fetchWeather();
      setWeather(w);
      writeCache('weather', w);
    } catch (err) {
      setError(err instanceof Error && /^Wetterdienst/.test(err.message) ? err.message : 'Wetterdaten nicht erreichbar (keine Verbindung?)');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const s = weather && situation(weather);
  const WeatherIcon = iconFor(weather?.weatherCode ?? 0);
  const risk = weather && fireRiskEstimate(weather);
  const windy = `https://embed.windy.com/embed2.html?lat=${HQ.lat}&lon=${HQ.lng}&zoom=10&level=surface&overlay=wind&marker=true&metricWind=km%2Fh&metricTemp=%C2%B0C`;

  return (
    <div className="stack">
      <h2 className="page-title">Wetter &amp; Lage</h2>
      {error && <div className="banner orange"><CloudOff /> {error}{weather ? ' – letzter Stand wird angezeigt' : ''}</div>}
      {s && <div className={`banner ${s.tone}`}>{s.tone === 'green' ? <ShieldCheck /> : <TriangleAlert />} {s.text}</div>}

      {weather && (
        <>
          <div className="card">
            <h3>
              <WeatherIcon /> {describeCode(weather.weatherCode)}
              <span className="aside">am Feuerwehrhaus</span>
            </h3>
            <div className="stats">
              <div className="stat"><div className="v">{fmt(weather.temperature)}°</div><div className="l">Temperatur (gefühlt {fmt(weather.feelsLike)}°)</div></div>
              <div className="stat"><div className="v">{fmt(weather.humidity)}%</div><div className="l">Luftfeuchte</div></div>
              <div className="stat"><div className="v">{fmt(weather.windSpeed)}</div><div className="l">Wind km/h (Böen {fmt(weather.windGusts)})</div></div>
              <div className="stat"><div className="v">{weather.visibilityKm != null ? fmt(weather.visibilityKm, 1) : '–'}</div><div className="l">Sicht km</div></div>
            </div>
          </div>

          <div className="card">
            <h3><Wind /> Einsatzrelevant</h3>
            <div className="kv"><span className="k">Windrichtung</span><span className="v">aus {compass(weather.windDirection)} ({fmt(weather.windDirection)}°)</span></div>
            <div className="kv"><span className="k">Niederschlag letzte 24 h</span><span className="v">{fmt(weather.rainLast24h, 1)} mm</span></div>
            <div className="kv"><span className="k">Brandneigung (Schätzung)</span><span className="v">{risk!.label}</span></div>
            <p className="small muted" style={{ margin: '8px 0 0' }}>
              Die Brandneigung ist eine grobe Schätzung aus den Wetterwerten – keine offizielle Waldbrand-Warnstufe.
            </p>
          </div>
          <div className="small muted center">Stand: {formatDateTime(weather.fetchedAt)} · Quelle: Open-Meteo</div>
        </>
      )}

      <div className="btn-row">
        <button className="btn ghost" onClick={() => void load()} disabled={loading}><RefreshCw /> {loading ? 'Lädt …' : 'Aktualisieren'}</button>
        <a className="btn secondary" href="https://uwz.at/de/r" target="_blank" rel="noopener"><ExternalLink /> Warnungen</a>
      </div>

      <h3 className="section-head">Windkarte <span className="count">Windy</span></h3>
      <div className="card flush">
        <iframe className="embed" style={{ height: 420 }} src={windy} title="Windy – Windkarte" loading="lazy" />
      </div>
    </div>
  );
}
