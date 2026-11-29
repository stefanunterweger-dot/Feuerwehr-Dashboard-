# fwei – Durchleitung der Einsatzkarte (nur für die FF-Sirnitz-App)

Dieser Branch ist **nicht** die App. Er enthält nur eine kleine Cloudflare-Pages-Function, die die Seite von
**Feuerwehr Einsatz Info** (feuerwehr.einsatz.or.at) unter `https://fwei.ff-sirnitz.pages.dev` durchreicht.

**Warum?** Am iPhone blockiert Apple Cookies fremder Seiten, wenn eine Seite in eine andere eingebettet ist.
Feuerwehr Einsatz Info merkt sich die Anmeldung aber per Cookie – in der App eingebettet sieht man am iPhone deshalb nur
den „Demoeinsatz“. Über `fwei.ff-sirnitz.pages.dev` (gleiche „Site“ wie die App) gilt das Cookie nicht als fremd, die
Anmeldung funktioniert und die Karte bleibt in der App.

- Ziel ist fest `feuerwehr.einsatz.or.at`, kein offener Proxy.
- Nur aus der App heraus nutzbar (erster Aufruf mit Referer der App, danach Cookie `ffs_fwei`), direkt aufgerufen: 403.
- Nur GET/HEAD/POST, Live-Verbindung (socket.io/WebSocket) wird durchgereicht.
- Die App nutzt die Durchleitung nur am iPhone/iPad und nur, wenn `/__ffs/ok` antwortet – sonst wie bisher direkt.

## Einrichtung in Cloudflare (einmalig)

Pages-Projekt `ff-sirnitz` → **Settings → Build → Branch control** → bei den Preview-Branches **Custom branches** →
**Include Preview branches:** `fwei` → Speichern. Danach baut Cloudflare diesen Branch bei jedem Push und
`https://fwei.ff-sirnitz.pages.dev` ist erreichbar. Weitere Einstellungen (Datenbank, Secrets) braucht dieser Branch nicht.

Code: `functions/[[path]].js`. Lokaler Test: `npx wrangler pages dev dist --binding APP_ORIGIN=http://localhost:8788`
(vorher `npm run build`).
