# Rettungskarten und Kennzeichenabfrage

## Was der Reiter kann

**Reihenfolge:** zuerst **Euro RESCUE**, erst wenn dort nichts gefunden wird, beim Hersteller.

- **Euro RESCUE direkt in der App:** Oben im Reiter ist die offizielle Webseite **rescue.euroncap.com** (Euro NCAP / CTIF)
  eingebettet – dieselben Rettungskarten wie in der Euro-Rescue-App, ohne die App zu wechseln. Die Seite wird unverändert
  angezeigt (wie ein Link, keine Kopie; sie erlaubt das Einbetten technisch). Beim ersten Öffnen zeigt Euro NCAP einen
  Haftungsausschluss („Verstanden“). Braucht Netz.
- **„Nicht in Euro RESCUE gefunden? Beim Hersteller suchen“** öffnet darunter unsere Herstellerliste:
- **Suche** nach Marke, Modell, Baujahr und Antrieb (Elektro, Plug-in-Hybrid, Hybrid, Wasserstoff, Gas).
- **Öffnen der Rettungskarte** im Original beim Hersteller – am iPhone und an Android-Handys ab Android 12
  öffnet sie sich direkt als PDF. **Optional** (Admin-Schalter) die Anzeige im eingebauten PDF-Viewer der App.
- **QR-Code am Fahrzeug** scannen (Tankdeckel, B-Säule, Scheibe).
- **Kennzeichenabfrage** über den Teilungs-Link von feuerwehrapp.at.
- **Nicht dabei?** Sprung zum Hersteller-Portal, zu Euro Rescue und zur ÖAMTC-Herstellerliste.
- **Offline** (wenn ein Admin es erlaubt): Karten mit Stern merken, Pakete laden (Feuerwehr-Paket,
  alternative Antriebe, einzelne Hersteller, alle).

## Woher kommen die Rettungskarten?

Die App enthält **eine eigene Liste mit Links auf die offiziellen Rettungskarten der Hersteller**
(`data/rettungskarten/*.json`, je Hersteller eine Datei). Die Hersteller-Portale haben oft auch ältere
Modelle und die neuesten Modelle früher als Euro Rescue. Es werden **keine Kopien** der PDFs gespeichert.

**Standard (empfohlen):** Ein Tipp öffnet die Rettungskarte **im Original beim Hersteller**. Das ist
rechtlich unbedenklich (Verlinken).

**Optional – Admin-Bereich → Rettungskarten → „In der App anzeigen (über unseren Server)“:** Dann holt
unser Server die Karte beim Antippen von der offiziellen Adresse und reicht sie an den eingebauten
PDF-Viewer weiter (ohne Speicherung; nur registrierte Geräte; nur freigegebene Quellen aus
`server/rk-hosts.ts`; höchstens 50.000 Abrufe pro Tag). **Achtung:** Einige Hersteller verbieten das
ausdrücklich ohne schriftliche Genehmigung – Audi („Jede Vervielfältigung, Verbreitung, Speicherung,
Übermittlung … ist ohne schriftliche Genehmigung … untersagt“), Mercedes-Benz („… nicht … auf anderen
Web-Sites verwendet werden“). Erst einschalten, wenn Genehmigungen vorliegen oder die Feuerwehr das bewusst
verantwortet. Details: [RECHERCHE-RETTUNGSKARTEN.md](RECHERCHE-RETTUNGSKARTEN.md).

Liste neu erzeugen nach Änderungen an den Herstellerdateien: `npm run data:rettungskarten`.

### Stand der Liste (29.11.2026)

**74 Hersteller, 2.623 geprüfte Rettungskarten** von 61 offiziellen Hersteller-Servern, aufgeteilt in
„Pkw und Transporter“ (64 Marken) und „Lkw und Busse“ (10 Marken: DAF, IVECO, MAN, Mercedes-Benz Trucks,
Mercedes-Benz Busse/Setra, Renault Trucks, Scania, Solaris, Volvo Buses, Volvo Trucks). Jede Karte wurde
beim Sammeln abgerufen und als PDF bestätigt.

- **Die meisten Karten:** Mercedes-Benz 688, BMW 172, Opel 157, Volkswagen 147, Audi 110, Peugeot 90,
  Toyota 89, Renault 82, Škoda 77, VW Nutzfahrzeuge 72, SEAT 68, Mazda 61, Citroën 59.
- **Nur Portal-Link** (die Marke hat in der Liste keine einzelnen Karten; ein Tipp öffnet das Portal des
  Herstellers):
  - Der Hersteller sperrt automatische Abrufe: Tesla, Bentley, XPENG, Ferrari, Piaggio.
  - Keine öffentlichen Herstellerblätter gefunden: Aston Martin, INEOS, Lotus, McLaren, Zeekr, IVECO,
    Solaris, Aixam/Ligier/Microcar (dort hilft Euro Rescue oder der QR-Code am Fahrzeug).
  - Nicht automatisch prüfbar, weil die robots.txt PDF-Abrufe verbietet: Fiat, Abarth, Alfa Romeo, Jeep,
    Lancia, Mercedes-Benz Busse/Setra.
- **Bekannte Lücken:**
  - Toyota ohne die neuesten Modelle 2025/26 (die fehlen auf allen Toyota-Länderseiten).
  - Volvo Pkw meist nur englische Emergency Response Guides (volvocars.com sperrt den Abruf).
  - Porsche nur als zwei Sammel-PDFs.
  - Für alles, was fehlt: Euro Rescue, QR-Code am Fahrzeug oder „Ergänzen“ im Admin-Bereich.

### Fehlende Fahrzeuge ergänzen (Admin)

Admin-Bereich → **Rettungskarten → Ergänzen**: Hersteller, Modell, Baujahre, Antrieb und die Adresse der
Rettungskarte (PDF beim Hersteller). Ergänzte Fahrzeuge erscheinen sofort bei allen.

### Links prüfen (Admin)

Admin-Bereich → **Rettungskarten → Links prüfen**: prüft alle Einträge, ob die Rettungskarte noch
erreichbar ist (Hersteller bauen ihre Seiten manchmal um). Nicht erreichbare Einträge werden aufgelistet.

## Offline-Speicherung – rechtlicher Hinweis

*Keine Rechtsberatung – Stand der öffentlichen Quellen, Recherche 28.11.2026.*

- **Anzeigen und Verlinken** ist unproblematisch (EuGH Svensson C-466/12, GS Media C-160/15). Auch ÖAMTC
  und ADAC verlinken nur.
- **Offline-Kopien** auf vielen Geräten sind eine Vervielfältigung. Weder die Hersteller noch Euro NCAP
  erlauben das ausdrücklich; Euro NCAP verlangt in seinen Bedingungen vorab eine Erlaubnis. § 41 UrhG
  (öffentliche Sicherheit) könnte greifen – ob Menschenrettung durch eine Freiwillige Feuerwehr darunter
  fällt, ist nicht geklärt.
- Deshalb ist die Offline-Speicherung **abgeschaltet**; einschalten lässt sie sich nur zusammen mit der
  Anzeige in der App. Beim Ausschalten werden gespeicherte Karten auf den Geräten wieder gelöscht.
- **Für unterwegs ohne Netz:** jeder installiert die kostenlose App **Euro Rescue** (vom ÖBFV empfohlen)
  und lädt dort in den Optionen alle Karten aufs eigene Handy – das ist erlaubt.

### Anfrage an Euro NCAP (Vorlage, Englisch)

> To: rescueapp@euroncap.com
> Subject: Euro Rescue – offline use / data access for a volunteer fire brigade (Austria)
>
> Dear Euro Rescue team,
>
> we are the volunteer fire brigade Freiwillige Feuerwehr Sirnitz (Carinthia, Austria). Our members use
> Euro Rescue in the field. For our internal, non-commercial operations app we would like to
> (1) link to rescue sheets in Euro Rescue and (2) allow our trained members to keep selected rescue sheets
> available offline on their own phones (areas with poor mobile coverage).
>
> Could you please tell us whether this is permitted, and whether there is an API or data feed for
> emergency services (we read that an API for third-party integration exists)?
>
> Kind regards, …

### Anfrage an LFV Kärnten / ÖBFV (Vorlage)

> Betreff: Rettungsdatenblätter offline in einer internen Feuerwehr-App – rechtliche Einschätzung
>
> Sehr geehrte Damen und Herren,
>
> die FF Sirnitz nutzt eine interne Einsatz-App (nicht kommerziell). Darin werden die offiziellen
> Rettungsdatenblätter der Hersteller verlinkt und angezeigt. Wir möchten unseren Mitgliedern ermöglichen,
> ausgewählte Rettungsdatenblätter offline am eigenen Handy zu speichern (schlechte Netzabdeckung im
> Einsatzgebiet). Gibt es dazu eine Einschätzung des Verbands (z. B. zu § 41 UrhG) oder eine Vereinbarung
> mit Euro NCAP bzw. den Herstellern? Gibt es eine offizielle Schnittstelle Kennzeichen → Rettungsdatenblatt?
>
> Mit freundlichen Grüßen, …

## Kennzeichenabfrage (feuerwehrapp.at)

- Rechtsgrundlage: § 47 Abs. 4d KFG 1967 – **nur im Einsatz**, jede Abfrage wird bei feuerwehrapp.at
  protokolliert (Benutzer, Zeit, Kennzeichen, IP).
- Ergebnis: Marke, Type, Baujahr, Antriebsart – **kein** Rettungsdatenblatt. Danach in der App die
  Rettungskarte suchen. Nur österreichische Kennzeichen; ausländische Fahrzeuge über die Polizei.
- **Einrichten:** bei feuerwehrapp.at angemeldet unter „Token verwalten“ einen Teilungs-Link erstellen,
  im Admin-Bereich unter **Kennzeichenabfrage** einfügen. **Abfragen dürfen nur Administratoren und Mitglieder der
  Gruppe „Kommandantschaft“** (der ÖBFV hatte die Token-Links für Einsatzleiter gedacht). Abfragen laufen im Namen dessen, der den Link
  erstellt hat; die App merkt sich zusätzlich, **wer den Link wann geöffnet hat** (Admin-Bereich →
  „Wer hat abgefragt?“, Einträge werden nach 3 Jahren gelöscht).
- Link weitergegeben oder Verdacht auf Missbrauch: bei feuerwehrapp.at den Token deaktivieren und im
  Admin-Bereich einen neuen Link eintragen.
- Übungen: feuerwehrapp.at hat ein Übungssystem mit den Übungskennzeichen FW-KFZ1 bis FW-KFZ5.

## Quellen

- ÖBFV Info E-20 V5.0 (alternative Antriebe, Kap. 11.4):
  https://www.bundesfeuerwehrverband.at/wp-content/uploads/2026/10/E-20-Info_2024.pdf
- ÖBFV: Technische Fahrzeugdaten per Kennzeichenabfrage:
  https://www.bundesfeuerwehrverband.at/2020/11/13/technische-fahrzeugdaten-per-kennzeichenabfrage/
- LFV Burgenland: Kennzeichenabfrage erweitert (Token-Links):
  https://www.lfv-bgld.at/index.php/news-termine/aktuelles/kennzeichenabfrage-erweitert
- § 47 KFG: https://www.jusline.at/gesetz/kfg/paragraf/47 · § 41/§ 42 UrhG:
  https://www.jusline.at/gesetz/urhg/paragraf/41
- Euro NCAP Nutzungsbedingungen: https://www.euroncap.com/terms-conditions/
- LFS Kärnten, Lehrgang Technische Rettung (VU):
  https://www.feuerwehr-ktn.at/news/detailansicht/lehrgang-technische-rettung-vu/
- ÖAMTC Rettungskarte: https://www.oeamtc.at/mitgliedschaft/leistungen/rettungskarte-zum-ausdrucken-was-ist-das-16185316
