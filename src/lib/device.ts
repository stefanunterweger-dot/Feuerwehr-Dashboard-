import { normalizeCode } from '../../shared/types';

/** Kurze Gerätebezeichnung für die Geräteliste der Admins */
export function deviceLabel(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
  const android = ua.match(/Android[^;)]*;\s*([^;)]+?)(?:\sBuild|\))/);
  if (android) return `Android (${android[1].trim().slice(0, 30)})`;
  if (/Android/.test(ua)) return 'Android-Gerät';
  if (/Windows/.test(ua)) return 'Windows-PC';
  if (/Macintosh/.test(ua)) return 'Mac';
  return 'Gerät';
}

export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Läuft die App vom Home-Bildschirm (installiert) statt im Browser? */
export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Adresse, die im QR-Code steht: …/#/r/<Code> */
export const registrationUrl = (code: string) => `${location.origin}/#/r/${code}`;

/** Code aus gescanntem Text (ganze Adresse oder nur der Code) bzw. aus der aktuellen Adresse holen */
export function extractCode(text: string): string {
  const m = text.match(/#\/r\/([A-Za-z0-9-]+)/);
  return normalizeCode(m ? m[1] : text);
}

export function codeFromLocation(): string {
  return /#\/r\//.test(location.hash) ? extractCode(location.hash) : '';
}
