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

/** Browser, die Cookies fremder Seiten in eingebetteten Seiten sperren: alle Browser am iPhone/iPad, Safari am Mac */
export const blocksEmbeddedLogin = () => {
  const ua = navigator.userAgent;
  return isIos() || (/Macintosh/.test(ua) && /Version\/[\d.]+.*Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox/.test(ua));
};

/** Läuft die App vom Home-Bildschirm (installiert) statt im Browser? */
export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Adresse der App – steht im QR-Code am Aushang im Feuerwehrhaus */
export const appUrl = () => `${location.origin}/`;
