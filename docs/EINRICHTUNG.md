# Einrichtung: FF Sirnitz App auf Cloudflare (kostenlos)

Dauer: ca. 10–15 Minuten. Geht auch am Handy im Browser.
Kosten: **0 €** – der Cloudflare-Gratis-Tarif reicht, eine Kreditkarte ist nicht nötig.

> Die Menüs von Cloudflare ändern sich ab und zu ein wenig. Wenn etwas anders heißt als hier
> beschrieben: Screenshot schicken, dann helfe ich weiter.

---

## Schritt 0: KeePass vorbereiten

Lege in eurer KeePass-Datenbank eine Gruppe **„FF Sirnitz App“** an und darin diese Einträge.
Passwörter jeweils mit dem **KeePass-Passwortgenerator** erzeugen – nichts davon per Chat oder Mail verschicken.

| Eintrag | Benutzername | Passwort / Wert | Hinweis |
|---|---|---|---|
| Cloudflare-Konto | E-Mail-Adresse, mit der ihr euch registriert | Generator: 24 Zeichen | Login auf dash.cloudflare.com |
| APP_SECRET | – | Generator: 48 Zeichen, nur Buchstaben + Ziffern | **Nie mehr ändern!** Sonst sind alle PINs ungültig |
| SETUP_CODE | – | Generator: 10 Zeichen, nur Buchstaben + Ziffern | Nur für die Ersteinrichtung |
| Admin-PIN App | dein Name in der App | deine 6-stellige PIN | Login in der App |

Optional: Bei Cloudflare die Zwei-Faktor-Anmeldung einschalten (Profil → Authentication) und die
Wiederherstellungscodes ebenfalls in KeePass ablegen.

---

## Schritt 1: Cloudflare-Konto anlegen

1. https://dash.cloudflare.com/sign-up öffnen
2. E-Mail und das Passwort aus KeePass eingeben → **Sign up**
3. Bestätigungs-Mail öffnen und den Link anklicken
4. Fragen nach einer Domain oder einem Tarif überspringen (**Free** / „Skip“)

## Schritt 2: Datenbank anlegen

1. Links im Menü **Storage & Databases → D1 SQL Database** (manchmal unter „Workers & Pages“)
2. **Create Database**
3. Name: `ff-sirnitz`
4. Location: **Western Europe** (falls gefragt)
5. **Create**

Tabellen musst du keine anlegen – das macht die App beim ersten Start selbst.

## Schritt 3: App mit GitHub verbinden

1. Links **Workers & Pages** → **Create** → Reiter **Pages** → **Connect to Git** (bzw. „Import an existing Git repository“)
2. GitHub verbinden. Wenn GitHub fragt, welche Repositories: **Only select repositories** → `Feuerwehr-Dashboard-`
3. Repository `Feuerwehr-Dashboard-` auswählen → **Begin setup**
4. Einstellungen:
   - **Project name:** `ff-sirnitz` → daraus wird die Adresse `ff-sirnitz.pages.dev`
     (falls schon vergeben, z. B. `ff-sirnitz-app`)
   - **Production branch:** `main`
   - **Framework preset:** None
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
5. **Save and Deploy** – der erste Build dauert 1–2 Minuten.

## Schritt 4: Datenbank und Geheimnisse verknüpfen

Im Pages-Projekt `ff-sirnitz` → **Settings**:

1. **Bindings** → **Add** → **D1 database**
   - Variable name: `DB`
   - D1 database: `ff-sirnitz`
   - Speichern
2. **Variables and Secrets** → **Add**
   - Type: **Secret**, Name: `APP_SECRET`, Value: aus KeePass → Speichern
   - Type: **Secret**, Name: `SETUP_CODE`, Value: aus KeePass → Speichern

Danach unter **Deployments** beim obersten Eintrag **⋯ → Retry deployment**, damit die Einstellungen aktiv werden.

## Schritt 5: Ersteinrichtung in der App

1. https://ff-sirnitz.pages.dev öffnen (bzw. die Adresse aus Schritt 3)
2. Es erscheint **„Einrichtung“**:
   - Einrichtungscode: `SETUP_CODE` aus KeePass
   - Name, Funktion und eine **6-stellige PIN** → **Einrichtung abschließen**
3. Du bist jetzt Administrator. Über das **Schild-Symbol oben rechts** kommst du in den Admin-Bereich –
   dort legst du unter **Neu** die Kameraden an. Termine pflegst du direkt im Tab **Termine**.

Die Einrichtungsseite verschwindet automatisch, sobald es ein Mitglied gibt.

## Schritt 6: App am Handy installieren

- **iPhone:** Adresse in **Safari** öffnen → Teilen-Symbol → **Zum Home-Bildschirm**
- **Android:** Adresse in **Chrome** öffnen → Menü ⋮ → **App installieren**

Den Link an die Kameraden schickst du am einfachsten über **Admin → Einladung teilen**.
Die PIN sagst du jedem persönlich – sie steht nie im Link.

---

## Gut zu wissen

- **Updates:** Jede Änderung im GitHub-Repo (Branch `main`) wird automatisch veröffentlicht.
  Andere Branches bekommen eine eigene Vorschau-Adresse zum Testen.
- **PIN vergessen:** Admin → Mitglied antippen → „PIN zurücksetzen“. Das hebt auch eine Sperre auf.
- **Sperre:** Nach 5 falschen PINs ist der Login 15 Minuten gesperrt, bei weiteren Fehlversuchen länger (bis 24 h).
- **Datensicherung:** Cloudflare D1 hat eine eingebaute Zeitreise-Funktion (im Gratis-Tarif Wiederherstellung der letzten 7 Tage).
- **Kosten:** Der Gratis-Tarif wird bei einer Feuerwehr nicht annähernd ausgeschöpft. Sollte doch eine Grenze
  erreicht werden, kommt keine Rechnung – die App antwortet dann nur bis zum nächsten Tag nicht.
