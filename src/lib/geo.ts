export interface Place {
  lat: number;
  lng: number;
  label: string;
}

/** Feuerwehrhaus FF Sirnitz */
export const HQ: Place = { lat: 46.821933, lng: 14.059696, label: 'Feuerwehrhaus FF Sirnitz, Sirnitz 8, 9571 Sirnitz' };

export function distanceKm(a: Place, b: Place): number {
  const R = 6371;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Grobe Fahrzeit: Luftlinie × 1,3 (Straßenumweg) bei ~50 km/h */
export function estimateMinutes(km: number): number {
  return Math.max(1, Math.round(((km * 1.3) / 50) * 60));
}

/** Adresssuche über OpenStreetMap (Nominatim) – nur Österreich */
export async function geocode(query: string): Promise<Place | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=at&limit=1&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { 'Accept-Language': 'de' } });
  if (!res.ok) throw new Error('Adresssuche nicht erreichbar');
  const list = (await res.json()) as { lat: string; lon: string; display_name: string }[];
  return list[0] ? { lat: Number(list[0].lat), lng: Number(list[0].lon), label: list[0].display_name } : null;
}

export const isApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);

/**
 * Navigations-Link zum Ziel (Koordinaten oder Adresstext).
 * fromHq=true: Route ab Feuerwehrhaus (Einsatz); false: ab dem aktuellen Standort (z. B. zu einem Termin).
 */
export function appleMapsUrl(target: Place | string, fromHq = true): string {
  const daddr = typeof target === 'string' ? encodeURIComponent(target) : `${target.lat},${target.lng}`;
  return `https://maps.apple.com/?${fromHq ? `saddr=${HQ.lat},${HQ.lng}&` : ''}daddr=${daddr}&dirflg=d`;
}

export function googleMapsUrl(target: Place | string, fromHq = true): string {
  const dest = typeof target === 'string' ? encodeURIComponent(target) : `${target.lat},${target.lng}`;
  return `https://www.google.com/maps/dir/?api=1${fromHq ? `&origin=${HQ.lat},${HQ.lng}` : ''}&destination=${dest}&travelmode=driving`;
}

/** Nur "Gerätehaus" bzw. "Feuerwehrhaus (FF) Sirnitz" ohne weitere Angaben meint das eigene Haus → genaue Koordinaten */
export const placeFromText = (text: string): Place | string =>
  /^\s*(gerätehaus|feuerwehrhaus|rüsthaus|zeughaus)(\s+(der\s+)?(ff\s+)?sirnitz)?\s*$/i.test(text) ? HQ : text;

/**
 * Öffnet die passende Karten-App des Geräts (Apple Karten auf iPhone/iPad, sonst Google Maps).
 * Bewusst über location.href statt window.open: funktioniert auch nach einer Adresssuche
 * (kein Popup-Blocker) und öffnet am Handy direkt die Karten-App.
 */
export function openNavigation(target: Place | string, fromHq = true) {
  window.location.href = isApple() ? appleMapsUrl(target, fromHq) : googleMapsUrl(target, fromHq);
}
