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
| APP_SECRET | – | Generator: 48 Zeichen, nur Buchstaben + Ziffern | **Nie mehr ändern!** Sonst müssen sich alle Geräte neu registrieren |
| SETUP_CODE | – | Generator: 12 Zeichen, nur Großbuchstaben + Ziffern (mind. 8) | Ersteinrichtung **und Notfall-Zugang** – gut aufheben! |

Dringend empfohlen: Bei Cloudflare die Zwei-Faktor-Anmeldung einschalten (Profil → My Profile → Authentication →
„Mobile App Authentication“) und die Wiederherstellungscodes ebenfalls in KeePass ablegen. Richtest du sie am selben
Handy ein, auf dem der QR-Code angezeigt wird: „Can't scan QR code“ wählen und den Schlüssel in die Authenticator-App
kopieren.

---

## Schritt 1: Cloudflare-Konto anlegen

1. https://dash.cloudflare.com/sign-up öffnen
2. E-Mail und das Passwort aus KeePass eingeben → **Sign up**
3. Bestätigungs-Mail öffnen und den Link anklicken
4. Fragen nach einer Domain oder einem Tarif überspringen (**Free** / „Skip“)

## Schritt 2: Datenbank anlegen

1. Links im Menü **Storage & databases → D1 SQLite Database**
2. **Create Database**
3. Name: `ff-sirnitz`
4. Location: **Western Europe** (falls gefragt)
5. **Create**

Tabellen musst du keine anlegen – das macht die App beim ersten Start selbst.

## Schritt 3: App mit GitHub verbinden

1. Links **Compute → Workers & Pages** → **Create application**.
   Cloudflare zeigt zuerst den Ablauf für „Workers“ – **den nicht verwenden**. Ganz oben steht klein
   *„Need to use the legacy Pages workflow? **Continue to Pages**“* → das antippen → **Connect to Git**.
   (Pages ist weiterhin gratis und voll unterstützt; „legacy“ heißt nur, dass Cloudflare gerade Workers bewirbt.)
2. GitHub verbinden. Wenn GitHub fragt, welche Repositories: **Only select repositories** → `Feuerwehr-Dashboard-`
3. Repository `Feuerwehr-Dashboard-` auswählen → **Begin setup**
4. Einstellungen:
   - **Project name:** `ff-sirnitz` → daraus wird die Adresse `ff-sirnitz.pages.dev`.
     **Achtung:** Cloudflare schlägt den Repo-Namen vor (`feuerwehr-dashboard`) – den Vorschlag löschen und
     `ff-sirnitz` eintragen. Der Name lässt sich später **nicht** ändern (nur Projekt löschen und neu anlegen).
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
   - Type: **Secret** (nicht „Text“!), Name: `APP_SECRET`, Value: aus KeePass → Speichern
   - Type: **Secret**, Name: `SETUP_CODE`, Value: aus KeePass → Speichern
   - Danach steht bei beiden „Value encrypted“. Die Werte nie in Chats, Mails oder Screenshots weitergeben.

Danach unter **Deployments** beim obersten Eintrag **⋯ → Retry deployment**, damit die Einstellungen aktiv werden.

## Schritt 5: Ersteinrichtung in der App

1. Die App am eigenen Handy installieren (siehe Schritt 7) und vom Home-Bildschirm öffnen
   (Adresse: https://ff-sirnitz.pages.dev bzw. die aus Schritt 3)
2. Es erscheint **„Einrichtung“**:
   - Einrichtungscode: `SETUP_CODE` aus KeePass
   - Vorname, Nachname und **deine Feuerwehrpassnummer** → **Einrichtung abschließen**
     (deine Funktion kannst du danach im Admin-Bereich bei dir eintragen)
3. Du bist jetzt Administrator und dein Handy ist registriert – ein Passwort gibt es nicht.
   Über das **Schild-Symbol oben rechts** kommst du in den Admin-Bereich.

Die Einrichtungsseite verschwindet automatisch, sobald es ein Mitglied gibt.

## Schritt 6: Kameraden anlegen, Einsatz-Info-Code eintragen, Aushang aufhängen

1. Admin-Bereich → **Mitglieder**: alle Kameraden mit **Vorname, Nachname und Feuerwehrpassnummer** anlegen –
   einzeln mit **Neu** oder alle auf einmal mit **Liste**: pro Zeile
   `Vorname; Nachname; Passnummer; Funktion; Zuteilung; Telefon`, z. B.
   `Max; Muster; 123456; Lm; 1. Zug/Atemschutz; 0664 1234567`.
   Funktion, Zuteilung und Telefon dürfen fehlen; mehrere Gruppen mit `/` trennen (Gruppen: 1. Zug, 2. Zug,
   Atemschutz, Maschinisten, Kommandantschaft – weitere unter „Gruppen und Benachrichtigungen“). Die **Telefonnummer**
   braucht es für „Zurücksetzung beantragen“. Spalten aus Excel kopieren und einfügen geht auch.
   **Weitere Admins** (mindestens zwei sind sinnvoll): Admin-Bereich → Karte **Administratoren** → „Administrator
   hinzufügen“ → Mitglied wählen → **Hinzufügen**. Entziehen mit dem Schild-Symbol neben dem Namen (die eigene
   Admin-Rolle kann nur ein anderer Admin entziehen).
   **Gruppen zuteilen:** Admin-Bereich → **Gruppen und Benachrichtigungen** → Gruppe antippen → sie klappt auf:
   mit **„+ Person hinzufügen …“** jemanden dazunehmen, mit **×** neben dem Namen entfernen (sofort gespeichert).
   Für viele auf einmal: „Mehrere auf einmal an- oder abwählen“. Alternativ Mitglied antippen → „Zuteilung“.
   Die **Liste** lässt sich auch erneut einfügen: Wer schon angelegt ist (gleiche Passnummer und gleicher Name),
   bekommt nur die fehlenden Gruppen dazu – es wird niemand doppelt angelegt und nichts weggenommen.
2. Admin-Bereich → **Feuerwehr Einsatz Info**: den **Mannschafts-Login** (Login-Code) und – falls vorhanden – den
   **Kommando-Login** eintragen (oder jeweils den ganzen Link `https://feuerwehr.einsatz.or.at/l/…`) → **Speichern**.
   Den Kommando-Login bekommen im Live-Tab automatisch nur Administratoren und Mitglieder der Gruppe
   „Kommandantschaft“ (mit Kommando-Rechten, z. B. Menü „Einsätze“ mit den vergangenen Einsätzen); alle anderen den
   Mannschafts-Login. Der Kommando-Code wird anderen Geräten nie übertragen. Niemand muss etwas selbst eingeben.
3. Admin-Bereich → **Aushang Feuerwehrhaus → Aushang drucken** und im Feuerwehrhaus aufhängen.
   Der QR-Code öffnet nur die App; anmelden kann sich nur, wer in der Mitgliederliste steht.
4. Jeder Kamerad: App installieren (Schritt 7), öffnen und **Vorname, Nachname, Feuerwehrpassnummer** eingeben –
   fertig. Das Handy bleibt angemeldet, nichts muss bei jedem Öffnen neu eingegeben werden.
   Pro Kamerad ist **ein** Gerät möglich. Groß-/Kleinschreibung, Umlaute (ä = ae) und Leerzeichen in der
   Passnummer sind egal.

Termine pflegst du direkt im Tab **Termine** (nur Admins): **Neu** → für wiederkehrende Termine bei
„Wiederholen“ z. B. „monatlich am 1. Freitag“ wählen – damit ist der ganze Jahresplan in einem Schritt angelegt.
Unter **Jahresplan** lässt er sich drucken oder komplett in den Handy-Kalender übernehmen.

**Übungsplan:** Mehr → **Übungsplan** → unten „Übungsplan verwalten“ → Jahr wählen → PDF hochladen (höchstens 2 MB;
zu groß? beim Speichern als PDF „Minimale Größe“ wählen). Die Kameraden sehen immer nur den Plan des laufenden Jahres –
ein Plan für das nächste Jahr erscheint bei allen automatisch am 1. Jänner.
**Die Termine im Plan werden beim Hochladen automatisch erkannt** und in Termine → Jahresplan und „Kommende“
eingetragen (mit Gruppe, z. B. „ZUG 1“ → 1. Zug, „ATEMSCHUTZ“ → Atemschutz; Übungsgestaltung in der Beschreibung;
Erinnerung wie bei jedem Termin, keine Sofort-Benachrichtigung). Danach zeigt die App, was übernommen wurde und was nicht
(z. B. ein Datum aus dem falschen Jahr – Tippfehler im Plan). Wird der Plan ersetzt, werden auch diese Termine ersetzt;
„Übernommene Termine entfernen“ macht es rückgängig. Für einen schon hochgeladenen Plan: „Termine aus dem Plan übernehmen“.
Klappt die Erkennung nicht (z. B. eingescannter Plan ohne Text): Termine → ganz unten **Termine importieren (CSV)** →
**Vorlage herunterladen**, am PC in Excel ausfüllen (eine Zeile pro Termin), als „CSV UTF-8“ speichern und dort
auswählen. Beides sehen und dürfen nur Administratoren.

**Reihenfolge der Reiter:** Admin-Bereich → **Reihenfolge der Reiter** → mit ↑/↓ sortieren → **Für alle speichern**.
Die ersten vier stehen in der Leiste unten, der Rest unter „Mehr“. Jeder kann zusätzlich unter **Mein Konto →
Reihenfolge der Reiter** eine eigene Reihenfolge für sein Handy einstellen („Wie für alle“ setzt sie zurück).

**Einsatzarchiv:** Mehr → **Einsatzarchiv** – Liste der Einsätze (Stichwort, Zeit, Zusagen). Ein Einsatz antippen:
oben das Wesentliche (Stichwort, Zeit, Einsatzort, Zusatzinfo), darunter die Karte (Straßenkarte oder Luftbild) mit
Navigation, dann alarmierte Gruppen und Zu-/Absagen, ganz unten Original-Alarmtext, Notiz und Quelle. Neue BlaulichtSMS-Alarme kommen automatisch dazu (mit Namen der Zu- und Absagen).
Sichtbar standardmäßig nur für Admins und die Gruppe Kommandantschaft (umstellbar unten im Archiv). Ältere Einsätze
übernehmen (unten im Archiv, „Einsatzarchiv verwalten“):
- **BlaulichtSMS (bis 12 Monate zurück):** im BlaulichtSMS-Portal im Webbrowser **Auswertungen → Alarme** →
  Zeitraum wählen → **Exportieren** → die Excel-Datei bei „BlaulichtSMS-Export importieren“ auswählen. Der Export
  enthält nur die Zahl der Zu-/Absagen, keine Namen. Telefonnummern werden nicht übernommen. **Nur Alarme** werden übernommen, Infos nie.
- **Feuerwehr Einsatz Info (etwa 3 Monate):** mit dem Kommando-Login **Einsätze → Übersichtsliste → Als CSV
  herunterladen** → bei „Einsatz Info importieren“ auswählen. Gleiche Einsätze werden zusammengeführt; mehrfaches
  Importieren legt nichts doppelt an.

**Feedback:** Mehr → **Feedback** – jeder Kamerad kann ein Problem oder einen Änderungswunsch melden. Alle
Administratoren bekommen dazu eine **Push-Benachrichtigung** (wenn sie unter Mein Konto die Benachrichtigungen
eingeschaltet haben) und sehen im selben Reiter den **Eingang**: „Erledigt“, „Antworten“ (die Antwort sieht der
Absender bei „Meine Meldungen“) oder löschen.

## Schritt 7: App am Handy installieren

- **iPhone:** Adresse in **Safari** öffnen → **Teilen** (bei neueren iPhones zuerst **⋯**) → nach unten scrollen →
  **Zum Home-Bildschirm** → „Als Web-App öffnen“ eingeschaltet lassen → **Hinzufügen** → danach die App vom
  Home-Bildschirm öffnen und **dort** registrieren (die App am Home-Bildschirm hat am iPhone einen eigenen Speicher)
- **Android:** Adresse in **Chrome** öffnen → in der App auf **„App installieren“** tippen (erscheint auf der Anmeldeseite,
  oben im Live-Reiter und unter „Mein Konto“). Falls der Knopf fehlt: Menü ⋮ → **App installieren** (oder „Zum
  Startbildschirm hinzufügen“).
- **PC:** Adresse in Chrome oder Edge öffnen → **„App installieren“** in der App oder das Installieren-Symbol in der Adresszeile.

Es gibt nur diese eine App (Web-App) – keine Datei zum Herunterladen, kein App Store. Der QR-Code am Aushang öffnet sie.

**iPhone und Einsatzkarte:** Am iPhone blockiert Apple die Anmeldung von Feuerwehr Einsatz Info in eingebetteten
Seiten (man sähe nur den „Demoeinsatz“). Deshalb läuft die Karte am iPhone über eine kleine Durchleitung unter
`fwei.ff-sirnitz.pages.dev` (eigener Branch `fwei` im Repo). Einmalig einschalten: Cloudflare → Projekt `ff-sirnitz` →
**Settings → Build → Branch control** → Preview-Branches **Custom branches** → bei **Include** `fwei` eintragen →
Speichern. Danach einmal etwas auf `fwei` pushen bzw. unter Deployments den Branch bauen lassen. Solange die
Durchleitung nicht erreichbar ist, bettet die App die Karte wie bisher direkt ein (Android/PC sind nicht betroffen).

## Schritt 8 (optional): BlaulichtSMS verbinden

Dann zeigt der Live-Tab bei einem Einsatz automatisch Alarmtext, Einsatzort (ein Tipp startet die Navigation),
die Rückmeldungen mit Funktionen (z. B. „3 kommen – 2× AS, 1× MA“) und bei einer UN-Nummer im Alarmtext
direkt die passende ERICard. **Alarmiert wird weiterhin nur über BlaulichtSMS** – auch zurückmelden wie gewohnt
in der BlaulichtSMS-App.

1. Wer bei euch das BlaulichtSMS-Konto verwaltet: auf https://start.blaulichtsms.net im Menü **Einsatzmonitor** →
   **„+ Neuer Einsatzmonitor“** einen **eigenen Einsatzmonitor nur für die App** anlegen (Name z. B. „FF Sirnitz App“,
   eigener Benutzername + Passwort, alle Alarmgruppen der FF Sirnitz; falls angeboten „Teilnehmer/Rückmeldungen
   anzeigen“ einschalten). Pro Zugang ist nur eine Sitzung gleichzeitig möglich – einen bestehenden Monitor-Zugang
   nicht mitbenutzen, sonst wird der Monitor abgemeldet. Fehlt der Menüpunkt, bei BlaulichtSMS nachfragen.
2. In KeePass einen Eintrag **„BlaulichtSMS Einsatzmonitor (App)“** anlegen: Kundennummer, Benutzername, Passwort.
3. In Cloudflare im Projekt → **Settings → Variables and Secrets → Add**, jeweils Type **Secret**:
   - `BLAULICHTSMS_CUSTOMER_ID` = Kundennummer
   - `BLAULICHTSMS_USERNAME` = Benutzername
   - `BLAULICHTSMS_PASSWORD` = Passwort
4. **Deployments → ⋯ → Retry deployment.** Danach erscheint im Live-Tab „Kein aktueller Alarm“ bzw. der Einsatz.
   Hinweis: Oben stehen nur Alarme aus BlaulichtSMS. Einsätze, die die LAWZ ohne BlaulichtSMS-Alarm in
   Feuerwehr Einsatz Info einträgt (z. B. ein Wassertransport), zeigt nur die Einsatzkarte darunter – ins
   Einsatzarchiv kommen sie über den Import der Einsatz-Info-Liste (CSV).

Telefonnummern aus BlaulichtSMS werden nicht angezeigt – nur Namen, Funktion und Rückmeldung, und nur für
registrierte Kameraden.

## Schritt 9 (optional): Kennzeichenabfrage und Rettungskarten

1. Bei **feuerwehrapp.at** anmelden → „Token verwalten“ → Teilungs-Link erstellen.
2. Admin-Bereich → **Kennzeichenabfrage (feuerwehrapp.at)**: Link einfügen, „Erstellt von“ ausfüllen → Speichern.
   Ab jetzt gibt es im Reiter **Rettungskarten** den Knopf „Kennzeichen abfragen“ für alle.
3. Admin-Bereich → **Rettungskarten**: Offline-Speicherung erst einschalten, wenn die Nutzung geklärt ist
   (siehe [RETTUNGSKARTEN.md](RETTUNGSKARTEN.md) – dort auch Vorlagen für Anfragen an Euro NCAP und den LFV).

## Jedes Jahr: Lehrgänge der Landesfeuerwehrschule (Reiter „Ausbildung“)

Die Landesfeuerwehrschule Kärnten veröffentlicht jedes Jahr zwei PDFs: das **Lehrveranstaltungsprogramm**
(Jahreskalender als Plakat) und die **Voraussetzungen Lehrveranstaltungsbesuch**. Daraus macht die App die Termine
im Reiter **Ausbildung** – ohne Abtippen und ohne mich:

1. Beide PDFs von der Seite der Landesfeuerwehrschule herunterladen (Handy oder PC).
2. In der App als Administrator: Reiter **Ausbildung** → ganz unten **LFS-Programm hochladen** →
   bei „1.“ das Programm-PDF, bei „2.“ das Voraussetzungen-PDF auswählen.
3. Die App liest beide PDFs aus (dauert ein paar Sekunden) und zeigt, was erkannt wurde: Jahr (aus dem PDF), Anzahl
   der Termine und Lehrgänge, die Veranstaltungen ohne Eintrag in den Voraussetzungen (meist Bewerterschulungen und
   Leistungsprüfungen) und auf Wunsch alle Termine zum Kontrollieren.
4. **Für 2027 speichern** (bzw. das jeweilige Jahr). Fertig – alle sehen die Termine sofort.

Gut zu wissen:
- Die Dauer kommt aus den farbigen Kästchen des Plakats: auch Kurse über ein Monatsende (z. B. 30.3.–2.4.) und mit
  Feiertagen dazwischen stimmen. Die Voraussetzungen und der Bereich (Atemschutz, Führung …) kommen aus dem zweiten PDF.
- Nochmals hochladen ersetzt das Programm dieses Jahres. Abgegebene Anmeldewünsche bleiben erhalten.
- Erst speichern, wenn oben „… und 58 Lehrgänge mit Voraussetzungen“ (bzw. die Zahl des Jahres) steht. Wurde ein Jahr
  ohne das Voraussetzungen-PDF gespeichert, zeigt der Reiter den Admins einen Hinweis – dann beide PDFs nochmal hochladen.
- Angezeigt werden das aktuelle und alle kommenden Jahre – das Programm fürs nächste Jahr also gleich hochladen,
  sobald die Landesfeuerwehrschule es veröffentlicht.
- Sieht das Plakat in einem Jahr ganz anders aus und die App erkennt viel zu wenige Termine, warnt sie vor dem Speichern.
  Dann bitte nicht speichern und mir das PDF schicken.

**Anmeldewünsche:** Ein Kamerad tippt bei einem Kurs auf **„Ich möchte teilnehmen“** → alle Mitglieder der Gruppe
**Ausbildung** bekommen eine Push-Nachricht (ist dort niemand mit Benachrichtigungen erreichbar, die Administratoren –
außer der Absender ist selbst in der Gruppe Ausbildung). Der Absender selbst bekommt darüber nie einen Push.
Wer in der Gruppe Ausbildung ist (oder Admin), sieht oben im Reiter die **Anmeldewünsche**, meldet den Kameraden bei
der Landesfeuerwehrschule an und tippt dann **„Anmeldung bestätigen“** → der Kamerad bekommt die Nachricht
**„Kurs wurde vorangemeldet“**. Die Gruppe „Ausbildung“ legt die App selbst an – im Admin-Bereich unter Gruppen
die Ausbildungsbeauftragten zuteilen.

Das Quiz (Wissenstest) hat einen eigenen Reiter **Quiz**. Welche Kategorien ein Kamerad sieht, stellt ein Admin wie
bisher beim Mitglied ein.

---

## Design der App

Admin-Bereich → **Design der App**: Klassik (bisheriges Feuerwehr-Rot), Nachteinsatz, Tagesleuchtfarbe, Einsatzjacke
oder Oldtimer. Antippen zeigt die Vorschau sofort – aber nur auf deinem Gerät. **„Für alle übernehmen“** speichert;
die anderen Geräte wechseln beim nächsten Öffnen der App (auch die Anmeldeseite neuer Geräte). Jedes Design gibt es
hell und dunkel, je nach Einstellung des Handys (Nachteinsatz ist immer dunkel).

![Die fünf Designs (Live-Reiter, oben hell, unten dunkel)](screenshots/designs-live.jpg)
![Die fünf Designs im Reiter Ausbildung](screenshots/designs-ausbildung.jpg)

## Gut zu wissen

- **Hilfe für die Kameraden:** Oben in der Kopfzeile das **„?“** antippen → Fragen und Antworten zu allen Reitern,
  der Reiter, in dem man gerade ist, steht oben und ist aufgeklappt. Es gibt eine Suche (z. B. „Push“, „Kurs“). Jeder
  sieht nur die Hilfe zu den Reitern, die er auch hat; Admin-Abläufe (Termine anlegen, Mitglieder, Administration)
  sehen nur Administratoren. Die Texte stehen in `src/help/content.ts` und werden bei Änderungen an der App
  mitgezogen. Fehlt etwas, führt der Knopf „Feedback“ direkt zur Rückmeldung an die Admins.
- **Ein einziges System:** Es gibt nur die eine App – jede Änderung im GitHub-Repo (Branch `main`) wird
  automatisch veröffentlicht. Damit Cloudflare nur noch das Nötige baut: Projekt → **Settings → Build → Branch control**
  → Preview-Branches **Custom branches**, bei **Include Preview branches** nur `fwei` (nicht „None“ – sonst fehlt die
  Einsatzkarten-Durchleitung fürs iPhone). Preview-Zugriffsschutz (Cloudflare Access) nicht einschalten, sonst ist die
  Durchleitung gesperrt. Die Einsatzkarte am iPhone zählt auf das gemeinsame Gratis-Kontingent (100.000 Aufrufe/Tag) –
  unter Metrics lässt sich das beobachten.
- **Wer nutzt die App?** Admin-Bereich → Karte **Aktivität** (ganz oben): wie viele Kameraden gerade (App in den
  letzten 10 Minuten im Vordergrund offen), heute, in den letzten 7 Tagen und länger nicht aktiv waren, darunter die Namen derer, die gerade aktiv
  sind. **„Alle Mitglieder nach letzter Nutzung“** klappt die ganze Liste auf, Antippen öffnet das Mitglied. Die Karte
  lädt sich jede Minute selbst nach. Auf einem registrierten Gerät bleibt man dauerhaft angemeldet – aussagekräftig ist
  daher der Zeitpunkt der letzten Nutzung. Gespeichert wird nur dieser letzte Zeitpunkt (auf 5 Minuten genau), kein
  Verlauf. Er bleibt auch erhalten, wenn ein Gerät entfernt wird. Die offene App meldet sich dafür alle paar Minuten
  kurz beim Server, aber nur im Vordergrund.
- **Mehrere Geräte für Administratoren** (z. B. Handy und PC): Kameraden haben genau ein Gerät, Admins bis zu fünf.
  Am schon angemeldeten Gerät **Mein Konto (Personen-Symbol oben rechts) → Weiteres Gerät hinzufügen** → es erscheint
  ein QR-Code mit einem Kopplungscode (10 Minuten gültig, nur einmal). Am neuen Gerät den QR-Code scannen – oder die App
  öffnen und „Administrator: weiteres Gerät mit Kopplungscode verbinden“ wählen und den Code eintippen.
  Am iPhone den Code in der App am **Home-Bildschirm** eintippen (nicht in Safari). Unter „Meine Geräte“ siehst du alle
  deine Geräte und kannst einzelne abmelden. Wer kein Admin mehr ist, behält nur sein zuletzt benutztes Gerät.
- **Neues oder verlorenes Handy:** Admin-Bereich → Mitglied antippen → **Gerät entfernen**. Danach registriert
  sich der Kamerad am neuen Handy wieder mit Vorname, Nachname und Feuerwehrpassnummer. Das alte Gerät ist
  sofort abgemeldet.
- **Neues Handy / Daten vergessen:** Die Kameraden können in der App eine Zurücksetzung beantragen; die Admins
  bekommen Push, E-Mail (wenn eingerichtet) und eine Liste im Admin-Bereich – siehe [BENACHRICHTIGUNGEN.md](BENACHRICHTIGUNGEN.md).
  Dafür bei den Mitgliedern die Telefonnummer hinterlegen.
- **Anmeldung klappt nicht:** Admin-Bereich → Mitglied antippen und Vorname, Nachname, Passnummer mit dem
  Feuerwehrpass vergleichen. Die Meldung „bereits ein anderes Gerät registriert“ heißt: altes Gerät entfernen.
- **Feuerwehrpassnummer weitergegeben?** Solange das eigene Handy registriert ist, kann sich niemand anderer mit
  den Daten anmelden. Bei Verdacht: Gerät entfernen, Passnummer im Admin-Bereich korrigieren, neu registrieren.
- **Notfall-Zugang:** Haben alle Admins ihr Handy verloren, in der App auf **„Notfall-Zugang für Admins“** tippen
  und den `SETUP_CODE` aus KeePass eingeben – damit wird dieses Gerät als Admin registriert.
- **Schutz gegen Durchprobieren:** Registrierung: 10 Versuche pro Stunde je Name und 100 je Internet-Anschluss
  (die ganze Mannschaft im Feuerwehrhaus-WLAN kommt damit locker durch). Einrichtungs-/Notfallcode: 10 Versuche
  pro Stunde je Internet-Anschluss und 30 pro Stunde insgesamt. Der eigentliche Schutz ist ein langer Zufallscode – deshalb den `SETUP_CODE` mit dem
  KeePass-Generator erzeugen (mindestens 8, besser 12 Buchstaben/Ziffern).
- **APP_SECRET geändert?** Dann werden alle Geräte automatisch abgemeldet. Admins melden sich danach über den
  Notfall-Zugang an, alle anderen registrieren sich wie beim ersten Mal neu.
- **Datensicherung:** Cloudflare D1 speichert automatisch frühere Stände (im Gratis-Tarif 7 Tage). Zurückholen lässt
  sich ein Stand nur über die Kommandozeile von Cloudflare – im Notfall mich fragen, nicht selbst im Dashboard löschen.
- **Kosten:** Der Gratis-Tarif wird bei einer Feuerwehr nicht annähernd ausgeschöpft. Sollte doch eine Grenze
  erreicht werden, kommt keine Rechnung – die App antwortet dann nur bis zum nächsten Tag nicht (Rücksetzung um
  01:00 Uhr Winterzeit bzw. 02:00 Uhr Sommerzeit). Die App ist so gebaut, dass sie unter den Gratis-Grenzen bleibt
  (z. B. Rettungskarten höchstens 25.000 Abrufe pro Tag, Benachrichtigungen in kleinen Portionen).
