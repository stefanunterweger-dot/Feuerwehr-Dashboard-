# Benachrichtigungen (Push)

## Was die App verschickt

- **Termin-Erinnerung:** automatisch einige Tage vor jedem Termin (Standard **7 Tage**, im Admin-Bereich unter
  „Gruppen und Benachrichtigungen“ einstellbar, 1–30 Tage).
- **„Push sofort versenden“:** Häkchen beim Anlegen oder Bearbeiten eines Termins – für kurzfristige Termine
  oder Änderungen. Kurzfristige Termine (näher als die Vorlaufzeit) werden **nicht** automatisch erinnert,
  sondern nur mit diesem Häkchen.
- **Nur an die Zielgruppe:** Beim Termin „Für wen?“ wählen – **Alle** (z. B. Gesamtübung, Ausrückung) oder
  Gruppen wie **1. Zug, 2. Zug, Atemschutz, Maschinisten**. Die Zuteilung pflegt ein Admin bei jedem Mitglied
  („Zuteilung“). Gruppen lassen sich im Admin-Bereich anlegen, umbenennen und löschen.
- In der Benachrichtigung steht das App-Symbol (Wappen + Feuerwehr-Logo) vorne, dahinter der Text.
  Android zeigt in der Statusleiste eine einfarbige Flamme (Android-Vorgabe).

## Was jedes Mitglied tun muss

Einmal **Benachrichtigungen einschalten**: im Reiter Termine („Benachrichtigungen einschalten“) oder unter
„Mein Konto“. Dort gibt es auch **„Probe senden“**.

- **iPhone:** nur in der App **am Home-Bildschirm** (ab iOS 16.4), nicht im Safari-Fenster.
- **Android / PC:** Web-App in Chrome, Edge oder Firefox.
- **Android-App:** Benachrichtigungen kommen mit einem späteren Update (braucht Googles Gratis-Dienst
  Firebase Cloud Messaging). Bis dahin für Benachrichtigungen die Web-App verwenden.

Kosten: keine. Die Schlüssel für die Benachrichtigungen erzeugt der Server beim ersten Gebrauch selbst.

## Pünktlichkeit: der Wecker (empfohlen, kostenlos)

Ohne weitere Einrichtung prüft die App bei jedem Öffnen (höchstens alle 5 Minuten), ob Erinnerungen fällig
sind. Damit sie auch kommen, wenn ein paar Stunden niemand die App öffnet, gibt es einen kleinen **Wecker**
(eigener Cloudflare Worker, Ordner `cron-worker/`), der dreimal täglich anstößt:

1. In **KeePass** einen Eintrag „App Wecker (CRON_KEY)“ mit einem Generator-Passwort anlegen
   (mindestens 32 Zeichen, Buchstaben und Ziffern).
2. **Cloudflare → Workers & Pages → ff-sirnitz (App) → Settings → Variables and Secrets → Add**:
   Type **Secret**, Name `CRON_KEY`, Wert aus KeePass. Danach **Deployments → ⋯ → Retry deployment**.
3. **Cloudflare → Workers & Pages → Create → Worker** → Name `ff-sirnitz-wecker` → **Deploy** →
   **Edit code**: den Inhalt von `cron-worker/index.js` einfügen → **Deploy**.
4. Im Worker → **Settings → Variables and Secrets**:
   - Type **Text**, Name `APP_URL`, Wert `https://ff-sirnitz.pages.dev` (bzw. eure Adresse)
   - Type **Secret**, Name `CRON_KEY`, derselbe Wert wie in Schritt 2
5. Im Worker → **Settings → Trigger Events → Add → Cron Triggers**: `0 6,12,18 * * *` (Zeiten in UTC).

Alternativ mit der Kommandozeile im Ordner `cron-worker/`: `npx wrangler deploy` und
`npx wrangler secret put CRON_KEY`.

## Grenzen (ehrlich)

- Web-Push ist kein Alarm: kein eigener Alarmton, kein Durchbrechen von „Nicht stören“. Alarmiert wird
  weiterhin über BlaulichtSMS.
- Cloudflare erlaubt im Gratis-Tarif 50 Sendungen pro Aufruf – die App verschickt deshalb in Portionen
  (wenige Minuten Verzögerung bei vielen Empfängern möglich).
