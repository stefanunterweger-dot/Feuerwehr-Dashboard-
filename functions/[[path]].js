// Durchleitung der Einsatzkarte von Feuerwehr Einsatz Info (feuerwehr.einsatz.or.at) für die FF-Sirnitz-App.
//
// Warum? Am iPhone blockiert Apple Cookies fremder Seiten in eingebetteten Seiten. Feuerwehr Einsatz Info merkt sich
// die Anmeldung aber per Cookie – eingebettet zeigt die Karte dort nur den Demo-Einsatz. Läuft die Karte über diese
// Adresse (fwei.<app>.pages.dev = dieselbe "Site" wie die App), gilt das Cookie nicht als fremd und die Anmeldung klappt.
//
// Sicherheit:
//  - Ziel ist fest feuerwehr.einsatz.or.at (kein offener Proxy für beliebige Adressen).
//  - Nur aus der App heraus nutzbar: der erste Aufruf muss aus der App kommen (Referer), danach gilt ein Cookie
//    dieser Adresse. Direkt aufgerufen → 403.
//  - Nur GET, HEAD und POST (Anzeige der Karte); keine Admin-Aktionen wie Löschen.
//  - Cookies der App werden nicht weitergegeben (die liegen auf einer anderen Adresse und kommen hier gar nicht an).
const UPSTREAM = 'https://feuerwehr.einsatz.or.at';
const GATE = 'ffs_fwei';
const GATE_MAX_AGE = 30 * 86400;
const METHODS = new Set(['GET', 'HEAD', 'POST']);
// Kopfzeilen, die nicht zum Ziel weitergegeben werden (Cloudflare-intern, Weiterleitungs-Infos)
const DROP_REQUEST = /^(cf-|x-forwarded-|forwarded$|via$|proxy-|x-real-ip$|cdn-loop$|true-client-ip$|x-original-url$|x-rewrite-url$|x-host$)/i;
// statische Dateien von Feuerwehr Einsatz Info (das Original schickt max-age=0 → jeder Aufruf wäre ein Function-Aufruf)
const STATIC = /^\/(libs|dist|images|sounds|leaflet\/images)\//;

/** Adresse der App: fwei.ff-sirnitz.pages.dev → https://ff-sirnitz.pages.dev (oder APP_ORIGIN für lokale Tests) */
function appOrigin(url, env) {
  if (env && env.APP_ORIGIN) return env.APP_ORIGIN;
  return `https://${url.hostname.replace(/^fwei\./, '')}`;
}

const hasGate = cookie => new RegExp(`(?:^|;\\s*)${GATE}=1(?:;|$)`).test(cookie || '');
// eigene Cookies (Gate, und sicherheitshalber alle ffs_* der App) nie an Feuerwehr Einsatz Info weitergeben
const stripOwn = cookie =>
  (cookie || '').split(/;\s*/).filter(c => c && !c.startsWith('ffs_')).join('; ');

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const app = appOrigin(url, env);

  // Lebenszeichen für die App (prüft, ob die Durchleitung bereitsteht)
  if (url.pathname === '/__ffs/ok') {
    return new Response('ok', {
      headers: { 'access-control-allow-origin': app, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
    });
  }

  if (!METHODS.has(request.method)) return new Response('Nicht erlaubt', { status: 405 });

  const cookie = request.headers.get('cookie') || '';
  const referer = request.headers.get('referer') || '';
  const fromApp = referer === app || referer.startsWith(`${app}/`);
  const fromHere = referer.startsWith(`${url.origin}/`);
  const gated = hasGate(cookie);
  if (!gated && !fromApp && !fromHere) {
    return new Response('Diese Adresse ist nur aus der FF-Sirnitz-App heraus nutzbar.', {
      status: 403, headers: { 'content-type': 'text/plain; charset=utf-8', 'x-robots-tag': 'noindex' },
    });
  }

  const target = UPSTREAM + url.pathname + url.search;
  const headers = new Headers();
  for (const [k, v] of request.headers) if (!DROP_REQUEST.test(k)) headers.set(k, v);
  headers.delete('host');
  const upstreamCookie = stripOwn(cookie);
  if (upstreamCookie) headers.set('cookie', upstreamCookie);
  else headers.delete('cookie');
  if (headers.has('origin')) headers.set('origin', UPSTREAM);
  if (referer) headers.set('referer', fromHere ? UPSTREAM + referer.slice(url.origin.length) : `${UPSTREAM}/`);

  // Live-Verbindung (socket.io über WebSocket) direkt durchreichen – keinen Weiterleitungen folgen
  if ((request.headers.get('upgrade') || '').toLowerCase() === 'websocket') {
    const ws = await fetch(target, { method: 'GET', headers, redirect: 'manual' });
    return ws.status === 101 ? ws : new Response('Keine Live-Verbindung', { status: 502 });
  }

  const upstream = await fetch(target, {
    method: request.method,
    headers,
    body: request.method === 'POST' ? request.body : undefined,
    redirect: 'manual',
  });

  const out = new Headers(upstream.headers);
  // Weiterleitungen auf feuerwehr.einsatz.or.at bleiben bei uns; andere Ziele bleiben unverändert (öffnet der Browser selbst)
  const loc = out.get('location');
  if (loc) {
    try {
      const u = new URL(loc, UPSTREAM + url.pathname);
      if (u.origin === UPSTREAM) out.set('location', url.origin + u.pathname + u.search + u.hash);
    } catch { /* unlesbar – so lassen */ }
  }
  // Cookies: eine Domain-Angabe von einsatz.or.at würde der Browser hier ablehnen → entfernen
  const setCookies = typeof upstream.headers.getSetCookie === 'function' ? upstream.headers.getSetCookie() : [];
  if (setCookies.length) {
    out.delete('set-cookie');
    for (const c of setCookies) out.append('set-cookie', c.replace(/;\s*domain=[^;]*/gi, ''));
  }
  if (!gated) out.append('set-cookie', `${GATE}=1; Path=/; Max-Age=${GATE_MAX_AGE}; Secure; HttpOnly; SameSite=Lax`);
  // Bibliotheken/Bilder im Browser behalten (/dist/ hat Prüfsummen im Namen); auch bei 304, sonst wird der Eintrag zurückgesetzt
  if (request.method === 'GET' && (upstream.status === 200 || upstream.status === 304) && STATIC.test(url.pathname)) {
    out.set('cache-control', url.pathname.startsWith('/dist/') ? 'public, max-age=31536000, immutable' : 'public, max-age=86400');
  }
  out.set('x-robots-tag', 'noindex');
  // Die Karte darf nur in der App eingebettet werden (eigene, zusätzlich geltende Richtlinie)
  out.append('content-security-policy', `frame-ancestors 'self' ${app}`);

  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}
