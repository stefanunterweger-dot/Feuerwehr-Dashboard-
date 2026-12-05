# Benachrichtigungen (Push)

## Was die App verschickt

- **Termin-Erinnerung:** automatisch einige Tage vor jedem Termin (Standard **4 Tage**, im Admin-Bereich unter
  „Gruppen und Benachrichtigungen“ einstellbar, 1–30 Tage).
- **„Push sofort versenden“:** Häkchen beim Anlegen oder Bearbeiten eines Termins – für kurzfristige Termine
  oder Änderungen. Kurzfristige Termine (näher als die Vorlaufzeit) werden **nicht** automatisch erinnert,
  sondern nur mit diesem Häkchen.
- **Nur für die Zielgruppe:** Beim Termin „Für wen?“ wählen – **Alle** (z. B. Gesamtübung, Ausrückung) oder
  Gruppen wie **1. Zug, 2. Zug, Atemschutz, Maschinisten, Kommandantschaft**. Ein Gruppen-Termin ist **nur für die
  Mitglieder dieser Gruppen sichtbar** (und für Administratoren, die die Termine pflegen), und nur sie bekommen
  Erinnerung und Push. Dasselbe gilt für Nachrichten an Gruppen.
  **Grundregel: Wer einen Termin sieht, bekommt auch Erinnerung und Push dazu** – außer der Termin ist „nur im
  Kalender“ eingetragen (siehe unten).
  **Ausnahme je Gruppe:** In der aufgeklappten Gruppe (Admin-Bereich → Gruppen) lässt sich „Termine dieser Gruppe sehen
  alle“ einschalten – dann sehen alle den Termin und alle bekommen die Benachrichtigungen. Bei **Einsatzgruppe, 1. Zug
  und 2. Zug** ist das von Anfang an eingeschaltet (wer im 1. Zug ist, sieht auch die Termine des 2. Zugs und umgekehrt;
  ohne Zuteilung sieht man die Termine für alle und beider Züge). Die Zuteilung pflegt ein Admin bei jedem Mitglied
  („Zuteilung“). Gruppen lassen sich im Admin-Bereich anlegen, umbenennen und löschen.
- **Nur im Kalender (ohne Benachrichtigung):** Bei „Für wen?“ nochmals auf **Alle** tippen, sodass **keine Gruppe**
  markiert ist („Keine Gruppe gewählt – nur im Kalender“). Dann sehen alle den Termin, aber **niemand** bekommt eine
  Erinnerung oder einen Push – auch „Push sofort versenden“ entfällt. In der Liste steht beim Termin
  „ohne Erinnerung“. Wird später wieder „Alle“ oder eine Gruppe gewählt, gelten die normalen Benachrichtigungen.
- **An alle Administratoren** (Rolle Administrator – nicht die Gruppe Kommandantschaft), auf jedem ihrer Geräte mit
  eingeschalteten Benachrichtigungen:
  - **Zurücksetzung beantragt** (Kamerad hat neues Handy oder Daten vergessen) – zusätzlich per **E-Mail**, wenn
    die E-Mail-Adresse der Admins und der E-Mail-Dienst eingerichtet sind (siehe unten).
  - **Neues Feedback** (Problem oder Änderungswunsch aus dem Reiter „Feedback“) – nur als Push; der Eingang steht
    im Reiter Feedback.
- **Ausbildung (Lehrgänge der Landesfeuerwehrschule):** „Ich möchte teilnehmen“ → Push an die Gruppe **Ausbildung**
  (niemand dort erreichbar → an die Administratoren; nicht, wenn der Absender selbst in der Gruppe Ausbildung ist). „Anmeldung bestätigen“ → Push an den Kameraden
  **„Kurs wurde vorangemeldet“**. Wer den Wunsch abgibt, bekommt darüber **selbst keinen Push** (auch nicht als Admin
  oder Mitglied der Gruppe Ausbildung) – die App sagt das nach dem Absenden dazu. Zum Ausprobieren als Admin: eigenen
  Wunsch abgeben und oben bei „Anmeldewünsche“ selbst „Anmeldung bestätigen“ tippen – dann kommt „Kurs wurde
  vorangemeldet“ aufs eigene Handy. Oben im Reiter sehen Admins, ob jemand aus der Gruppe Ausbildung erreichbar ist. Details in [EINRICHTUNG.md](EINRICHTUNG.md#jedes-jahr-lehrgänge-der-landesfeuerwehrschule-reiter-ausbildung).
- **Nachricht an alle (nur Administratoren):** Reiter **Nachrichten** (unter „Mehr“, nur für Admins sichtbar) → Empfänger
  „Alle“ oder Gruppen wählen → Text → senden. Die Nachricht kommt als Push und steht 7 Tage oben im Live-Reiter
  (dort pro Gerät wegtippbar). Ein Protokoll zeigt, wer wann was an wen geschickt hat. Für Alarmierungen weiterhin BlaulichtSMS.
- In der Benachrichtigung steht das App-Symbol (Wappen + Feuerwehr-Logo) vorne, dahinter der Text.
  Android zeigt in der Statusleiste eine einfarbige Flamme (Android-Vorgabe).

## Was jedes Mitglied tun muss

**Neu:** Beim Tippen auf **„Gerät registrieren“** fragt das Handy sofort, ob die App Benachrichtigungen schicken darf –
„Erlauben“ genügt, die Benachrichtigungen sind dann gleich eingeschaltet (auch beim Kopplungscode und Notfall-Zugang).
Wer das ablehnt oder schon vorher registriert war, schaltet sie wie unten beschrieben ein.


Einmal **Benachrichtigungen einschalten**: im Reiter Termine („Benachrichtigungen einschalten“) oder unter
„Mein Konto“. Dort gibt es auch **„Probe senden“**.

- **iPhone:** nur in der App **am Home-Bildschirm** (ab iOS 16.4), nicht im Safari-Fenster.
- **Android / PC:** Web-App in Chrome, Edge oder Firefox.
- **Admins mit mehreren Geräten:** auf jedem Gerät einmal einschalten – jedes Gerät bekommt die Nachrichten.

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

## Zurücksetzung beantragen (neues Handy, Daten vergessen)

- **Neues Handy, altes noch registriert:** Der Kamerad gibt am neuen Handy Vorname, Nachname und
  Feuerwehrpassnummer ein → Hinweis „bereits ein anderes Gerät registriert“ → Knopf **„Admin um Freigabe
  bitten“**. Hat er das alte Handy noch: dort „Mein Konto → Dieses Gerät abmelden“.
- **Daten vergessen:** Link „Neues Handy oder Daten vergessen? Zurücksetzung beantragen“ → Vorname,
  Nachname, **Telefonnummer**. Nur wenn alles mit den hinterlegten Daten übereinstimmt, werden die Admins
  informiert. Die Antwort ist **immer** „Zurücksetzung wurde beantragt“ (so lässt sich nichts ausprobieren).
  Dafür muss beim Mitglied im Admin-Bereich die **Telefonnummer** hinterlegt sein (auch im Listen-Import
  als 6. Spalte).
- Die Admins bekommen eine **Push-Nachricht**, eine **E-Mail** (wenn eingerichtet, siehe unten) und einen
  Eintrag **„Offene Anfragen auf Zurücksetzung“** oben im Admin-Bereich → **„Altes Gerät entfernen &
  erledigt“**. Danach kann sich der Kamerad am neuen Handy registrieren. Zurückgesetzt wird nie automatisch.

## E-Mail an die Admins einrichten (kostenlos, Resend)

Cloudflare kann im Gratis-Tarif ohne eigene Domain keine E-Mails verschicken. Dafür gibt es den
Gratis-Dienst **Resend** (3.000 E-Mails pro Monat). **Ohne eigene Domain schickt Resend nur an die
E-Mail-Adresse, mit der das Konto angelegt wurde** – diese Adresse ist dann die Admin-Adresse
(z. B. eine gemeinsame Kommando-Adresse, auf die alle Admins Zugriff haben).

1. Auf **resend.com** mit der Admin-Adresse ein kostenloses Konto anlegen (Zugang in KeePass speichern).
2. In Resend → **API Keys → Create API Key** (Berechtigung „Sending access“) → Schlüssel kopieren und in
   KeePass speichern.
3. **Cloudflare → Workers & Pages → ff-sirnitz → Settings → Variables and Secrets → Add**:
   Type **Secret**, Name `RESEND_API_KEY`, Wert = der Schlüssel. Danach **Deployments → ⋯ → Retry deployment**.
4. In der App: **Admin-Bereich → E-Mail an die Admins** → dieselbe Adresse eintragen → **Speichern** →
   **Probe-E-Mail**. (Die erste E-Mail kann im Spam-Ordner landen – als „kein Spam“ markieren.)

Mit eigener Domain (siehe Frage zur Adresse) kann Resend an beliebige Adressen senden; dann zusätzlich die
Domain in Resend bestätigen und in Cloudflare die Variable `MAIL_FROM` (z. B. `FF Sirnitz <app@ff-sirnitz.at>`)
setzen.

## Grenzen (ehrlich)

- Web-Push ist kein Alarm: kein eigener Alarmton, kein Durchbrechen von „Nicht stören“. Alarmiert wird
  weiterhin über BlaulichtSMS.
- Cloudflare erlaubt im Gratis-Tarif 50 Sendungen pro Aufruf – die App verschickt deshalb in Portionen
  (wenige Minuten Verzögerung bei vielen Empfängern möglich).
