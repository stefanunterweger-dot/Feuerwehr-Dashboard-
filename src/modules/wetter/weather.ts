import { HQ } from '../../lib/geo';

export interface Weather {
  temperature: number;
  feelsLike: number;
  humidity: number;
  windSpeed: number;
  windGusts: number;
  windDirection: number;
  visibilityKm: number | null;
  weatherCode: number;
  rainLast24h: number;
  fetchedAt: number;
}

/** Aktuelles Wetter am Feuerwehrhaus von Open-Meteo (frei für nicht-kommerzielle Nutzung) */
export async function fetchWeather(): Promise<Weather> {
  const params = new URLSearchParams({
    latitude: String(HQ.lat),
    longitude: String(HQ.lng),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,visibility',
    hourly: 'precipitation',
    past_days: '1',
    forecast_days: '1',
    timezone: 'Europe/Vienna',
    timeformat: 'unixtime',
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!res.ok) throw new Error('Wetterdienst nicht erreichbar');
  const d = await res.json();
  const c = d.current;

  // Niederschlag der letzten 24 Stunden (bis jetzt)
  const now = Date.now() / 1000;
  const times: number[] = d.hourly.time;
  const rain: number[] = d.hourly.precipitation;
  const rainLast24h = times.reduce((sum, t, i) => (t > now - 86400 && t <= now ? sum + (rain[i] ?? 0) : sum), 0);

  return {
    temperature: c.temperature_2m,
    feelsLike: c.apparent_temperature,
    humidity: c.relative_humidity_2m,
    windSpeed: c.wind_speed_10m,
    windGusts: c.wind_gusts_10m,
    windDirection: c.wind_direction_10m,
    visibilityKm: c.visibility != null ? c.visibility / 1000 : null,
    weatherCode: c.weather_code,
    rainLast24h,
    fetchedAt: Date.now(),
  };
}

export function compass(deg: number): string {
  const dirs = ['N', 'NNO', 'NO', 'ONO', 'O', 'OSO', 'SO', 'SSO', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round((deg % 360) / 22.5) % 16];
}

/**
 * Grobe eigene Schätzung der Trockenheit/Brandneigung aus Temperatur, Feuchte, Wind und Regen.
 * KEINE offizielle Waldbrand-Warnstufe – dafür UWZ bzw. Bezirkshauptmannschaft beachten.
 */
export function fireRiskEstimate(w: Weather): { level: 1 | 2 | 3 | 4; label: string } {
  let r = 1;
  if (w.temperature >= 22) r++;
  if (w.temperature >= 28) r++;
  if (w.humidity <= 45) r++;
  if (w.humidity <= 30) r++;
  if (w.windSpeed >= 20) r++;
  if (w.rainLast24h >= 2) r -= 2;
  const level = Math.max(1, Math.min(4, r)) as 1 | 2 | 3 | 4;
  return { level, label: ['gering', 'mäßig', 'erhöht', 'hoch'][level - 1] };
}

const CODES: Record<number, string> = {
  0: 'Klar', 1: 'Überwiegend klar', 2: 'Teilweise bewölkt', 3: 'Bedeckt', 45: 'Nebel', 48: 'Raureifnebel',
  51: 'Leichter Nieselregen', 53: 'Nieselregen', 55: 'Starker Nieselregen', 56: 'Gefrierender Niesel', 57: 'Gefrierender Niesel',
  61: 'Leichter Regen', 63: 'Regen', 65: 'Starker Regen', 66: 'Gefrierender Regen', 67: 'Gefrierender Regen',
  71: 'Leichter Schneefall', 73: 'Schneefall', 75: 'Starker Schneefall', 77: 'Schneegriesel',
  80: 'Regenschauer', 81: 'Regenschauer', 82: 'Heftige Regenschauer', 85: 'Schneeschauer', 86: 'Starke Schneeschauer',
  95: 'Gewitter', 96: 'Gewitter mit Hagel', 99: 'Schweres Gewitter mit Hagel',
};
export const describeCode = (code: number) => CODES[code] ?? 'Unbekannt';

/** Einsatzrelevante Kurzeinschätzung */
export function situation(w: Weather): { tone: 'green' | 'orange' | 'red'; text: string } {
  if ([95, 96, 99].includes(w.weatherCode) || w.windGusts >= 75) return { tone: 'red', text: 'Sturm/Gewitter – erhöhte Einsatzbereitschaft' };
  if ([56, 57, 66, 67].includes(w.weatherCode)) return { tone: 'red', text: 'Glatteisgefahr – Vorsicht bei Anfahrt' };
  if ([65, 75, 82, 86].includes(w.weatherCode) || w.windGusts >= 50) return { tone: 'orange', text: 'Starker Niederschlag/Wind – Vorsicht' };
  if (w.temperature <= 1 && w.rainLast24h > 0) return { tone: 'orange', text: 'Mögliche Straßenglätte' };
  if (fireRiskEstimate(w).level >= 3) return { tone: 'orange', text: 'Trocken und warm – Brandgefahr im Freien beachten' };
  return { tone: 'green', text: 'Lage ruhig – keine besonderen Wettergefahren' };
}
