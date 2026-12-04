import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Navigation, RotateCcw, Search } from 'lucide-react';
import { appleMapsUrl, distanceKm, estimateMinutes, geocode, googleMapsUrl, HQ, isApple, type Place } from '../../lib/geo';
import type { PageProps } from '../../App';

const pin = (cls: string, text: string) =>
  L.divIcon({ className: '', html: `<div class="map-pin ${cls}">${text}</div>`, iconSize: [32, 32], iconAnchor: [16, 16] });

/** Popup-Inhalt immer als Text, nie als HTML (Adressen kommen von OpenStreetMap und können beliebigen Text enthalten) */
const textNode = (text: string) => {
  const el = document.createElement('div');
  el.textContent = text;
  return el;
};

export function NaviPage({ navTarget, clearNavTarget }: PageProps) {
  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  /** feste Ansicht: Feuerwehrhaus allein oder Feuerwehrhaus + Ziel (Mitte, um die gezoomt wird) */
  const home = useRef<{ bounds: L.LatLngBounds | null; center: L.LatLng }>({ bounds: null, center: L.latLng(HQ.lat, HQ.lng) });
  /** während die Ansicht eingepasst wird, nicht „zurückspringen“ (moveend kommt mitten im Einpassen) */
  const fitting = useRef(false);
  const [target, setTarget] = useState<Place | null>(navTarget);
  const [query, setQuery] = useState('');
  const [msg, setMsg] = useState('');

  /** Ansicht herstellen: Feuerwehrhaus bzw. Feuerwehrhaus + Ziel ganz im Bild */
  const fitHome = (m: L.Map) => {
    const b = home.current.bounds;
    fitting.current = true;
    try {
      if (b) m.fitBounds(b, { padding: [40, 40], maxZoom: 16, animate: false });
      else m.setView([HQ.lat, HQ.lng], 13, { animate: false });
    } finally {
      fitting.current = false;
    }
    home.current.center = m.getCenter();
  };

  // Karte einmalig aufbauen – fest: nicht verschiebbar (Wischen scrollt die Seite), Zoomen um die Mitte der Ansicht,
  // Ziel weiterhin per Antippen
  useEffect(() => {
    if (!mapEl.current) return;
    const m = L.map(mapEl.current, {
      dragging: false, touchZoom: 'center', doubleClickZoom: 'center', scrollWheelZoom: false, boxZoom: false, keyboard: false,
    }).setView([HQ.lat, HQ.lng], 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap', maxZoom: 19 }).addTo(m);
    L.marker([HQ.lat, HQ.lng], { icon: pin('hq', 'FF') }).addTo(m).bindPopup(textNode('Feuerwehrhaus FF Sirnitz'), { autoPan: false });
    layer.current = L.layerGroup().addTo(m);
    // Ziel antippen – aber nicht, wenn man (am PC mit der Maus) über die Karte gezogen hat
    let down: { x: number; y: number } | null = null;
    const onDown = (ev: PointerEvent) => { down = { x: ev.clientX, y: ev.clientY }; };
    const el = mapEl.current;
    el.addEventListener('pointerdown', onDown);
    m.on('click', e => {
      const ev = e.originalEvent as MouseEvent;
      if (down && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 10) return;
      setTarget({ lat: e.latlng.lat, lng: e.latlng.lng, label: `${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}` });
    });
    // falls die Karte doch verschoben wird (z. B. Popup), springt sie zurück auf die Mitte der Ansicht
    m.on('moveend', () => {
      if (fitting.current) return;
      const off = m.latLngToContainerPoint(home.current.center).distanceTo(m.getSize().divideBy(2));
      if (off > 2) m.setView(home.current.center, m.getZoom(), { animate: false });
    });
    // Größe ändert sich (iPhone: Kasten bekommt seine Höhe erst nach dem Aufbau, Drehen) → Ansicht neu einpassen
    const ro = new ResizeObserver(() => { m.invalidateSize({ pan: false }); fitHome(m); });
    ro.observe(el);
    map.current = m;
    return () => { ro.disconnect(); el.removeEventListener('pointerdown', onDown); m.remove(); map.current = null; };
  }, []);

  // Ziel einzeichnen
  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    if (!target) { home.current.bounds = null; fitHome(m); return; }
    L.marker([target.lat, target.lng], { icon: pin('target', '!') }).addTo(g).bindPopup(textNode(target.label), { autoPan: false });
    const line = L.polyline([[HQ.lat, HQ.lng], [target.lat, target.lng]], { color: '#C8292D', weight: 4, dashArray: '8 8' }).addTo(g);
    home.current.bounds = line.getBounds();
    fitHome(m);
  }, [target]);

  const search = async () => {
    if (!query.trim()) return;
    setMsg('Suche …');
    try {
      const place = await geocode(query.trim());
      setMsg(place ? '' : 'Adresse nicht gefunden.');
      if (place) setTarget(place);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Fehler bei der Adresssuche');
    }
  };

  const km = target ? distanceKm(HQ, target) : 0;
  const apple = isApple();

  return (
    <div className="stack">
      <h2 className="page-title">Navigation</h2>
      <form className="card stack" onSubmit={e => { e.preventDefault(); void search(); }}>
        <div className="field">
          <label htmlFor="nav-q">Einsatzort</label>
          <input id="nav-q" className="input" placeholder="z. B. Sirnitz 12, 9571 Sirnitz" value={query} onChange={e => setQuery(e.target.value)} enterKeyHint="search" />
        </div>
        <div className="btn-row">
          <button className="btn" type="submit"><Search /> Suchen</button>
          <button className="btn ghost" type="button" onClick={() => { setTarget(null); setQuery(''); setMsg(''); clearNavTarget(); }}><RotateCcw /> Zurücksetzen</button>
        </div>
        <div className="small muted">{msg || 'Tipp: Ziel auch direkt auf der Karte antippen.'}</div>
      </form>

      <div className="card flush"><div ref={mapEl} className="map" /></div>

      {target && (
        <div className="card">
          <h3><MapPin /> Ziel</h3>
          <div className="nav-target">{target.label}</div>
          <div className="kv"><span className="k">Luftlinie ab Feuerwehrhaus</span><span className="v">{km.toLocaleString('de-AT', { maximumFractionDigits: 1 })} km</span></div>
          <div className="kv"><span className="k">Fahrzeit (grob geschätzt)</span><span className="v">ca. {estimateMinutes(km)} Min</span></div>
          <div className="btn-row" style={{ marginTop: 10 }}>
            <a className={`btn ${apple ? '' : 'secondary'}`} href={appleMapsUrl(target)}><Navigation /> Apple Karten</a>
            <a className={`btn ${apple ? 'secondary' : ''}`} href={googleMapsUrl(target)} target="_blank" rel="noopener"><Navigation /> Google Maps</a>
          </div>
        </div>
      )}
    </div>
  );
}
