# Rettungskarten und Kennzeichenabfrage

## Was der Reiter kann

- **Suche** nach Marke, Modell, Baujahr und Antrieb (Elektro, Plug-in-Hybrid, Hybrid, Wasserstoff, Gas).
- **Anzeige direkt in der App** (eingebauter PDF-Viewer, Zoomen, Drehen) – auf iPhone und Android gleich,
  ohne Download.
- **QR-Code am Fahrzeug** scannen (Tankdeckel, B-Säule, Scheibe).
- **Kennzeichenabfrage** über den Teilungs-Link von feuerwehrapp.at.
- **Nicht dabei?** Sprung zum Hersteller-Portal, zu Euro Rescue und zur ÖAMTC-Herstellerliste.
- **Offline** (wenn ein Admin es erlaubt): Karten mit Stern merken, Pakete laden (Feuerwehr-Paket,
  alternative Antriebe, einzelne Hersteller, alle).

## Woher kommen die Rettungskarten?

Die App enthält **eine eigene Liste mit Links auf die offiziellen Rettungskarten der Hersteller**
(`data/rettungskarten/*.json`, je Hersteller eine Datei). Die Hersteller-Portale haben oft auch ältere
Modelle und die neuesten Modelle früher als Euro Rescue. Es werden **keine Kopien** der PDFs gespeichert:

- Beim Antippen holt unser Server (Cloudflare) die Karte von der offiziellen Adresse und reicht sie an
  die App weiter – **ohne sie zu speichern**. Nötig, weil Hersteller fremden Apps den direkten Abruf
  meist nicht erlauben und Android PDFs sonst herunterlädt statt anzeigt.
- Abrufen kann nur, wer ein registriertes Gerät hat, und nur von freigegebenen Quellen
  (`server/rk-hosts.ts`, wird aus der Liste erzeugt). Gratis-Tarif: höchstens 50.000 Abrufe pro Tag.

Liste neu erzeugen nach Änderungen an den Herstellerdateien: `npm run data:rettungskarten`.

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
- Deshalb ist die Offline-Speicherung **abgeschaltet**, bis ein Admin sie im Admin-Bereich einschaltet.
  Beim Ausschalten werden gespeicherte Karten auf den Geräten wieder gelöscht.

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
  im Admin-Bereich unter **Kennzeichenabfrage** einfügen. Abfragen laufen im Namen dessen, der den Link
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
