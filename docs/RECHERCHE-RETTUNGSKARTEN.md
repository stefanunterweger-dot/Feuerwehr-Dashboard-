# Rettungskarten in der FF-Sirnitz-App – Recherche und Empfehlung

**Stand der Recherche:** 28.11.2026 · **Für:** Admin bzw. Kommando der FF Sirnitz (Bezirk Feldkirchen, Kärnten)
**Grundlage:** ausschließlich öffentlich zugängliche Quellen. Wir haben uns nirgends angemeldet, nichts in großem Umfang abgerufen und keine undokumentierten Schnittstellen benutzt. Die Aussagen wurden in einem eigenen Durchgang gegengeprüft.

**So sind die Aussagen markiert:**
- **(sicher)**: Primärquelle selbst gelesen
- **(wahrscheinlich)**: Sekundärquelle oder Schluss aus einer Primärquelle
- **(unsicher)**: widersprüchliche Angaben, alte Quelle oder eigene rechtliche Einschätzung
- **[nur DE]**: gilt nur in Deutschland, nicht in Österreich bzw. Kärnten

Rechtliche Aussagen sind **Einschätzungen, keine Rechtsberatung**. Quellen stehen als [n] im Text, die Liste ist in Abschnitt 8.

---

## 1. Kurzfassung mit Empfehlung

### Die Empfehlung in einem Satz

Wir bauen **keine eigene Datenbank mit kopierten Rettungskarten**. Stattdessen machen wir den Reiter zum **schnellsten Weg in Euro RESCUE**. Diese Datenbank gibt es schon, sie ist kostenlos und wird vom ÖBFV empfohlen; in der App lässt sie sich offline nutzen. Dazu kommen unser **eigener, offline durchsuchbarer Modell-Index**, der die Karte **im Original beim Hersteller** öffnet, und der Absprung zur **Kennzeichenabfrage auf feuerwehrapp.at**.
→ Das ist **Variante 2** in Abschnitt 5.

### Warum diese Variante

| Anforderung | So wird sie erfüllt |
|---|---|
| **Rettungskarte (fast) jedes Fahrzeugs** | Eine Rettungskarten-Datenbank „aller Fahrzeuge“ gibt es bereits: **Euro RESCUE** von Euro NCAP und CTIF. Sie hat rund 1.500–2.000 Karten nach ISO 17840 (die genaue Zahl ist unsicher, CTIF nennt widersprüchliche Werte [6]), Pkw und seit 07.01.2025 auch Lkw und Busse [7]. Der ÖBFV empfiehlt sie in der Richtlinie E-20 V5.0 ausdrücklich [1] (sicher), die LFS Kärnten bildet damit aus [27] (sicher). |
| **Legal** | **Verlinken** ist unbedenklich [54] (wahrscheinlich). **Kopieren, über den eigenen Server durchreichen oder als Offline-Paket an alle Geräte verteilen** ist ohne schriftliche Erlaubnis nicht gedeckt. Gründe: die Bedingungen von Euro NCAP [12], das Datenbankrecht [57][58], das ausdrückliche Verbot von „Übermittlung … Weitergabe“ bei Audi [39] und „auf anderen Web-Sites verwendet“ bei Mercedes [43] (Wortlaut sicher, Anwendung auf unseren Fall wahrscheinlich). |
| **Immer aktuell** | Euro NCAP und die Hersteller pflegen die Originalquellen. Euro NCAP ersetzt Karten auch unter gleichem Dateinamen [10]. Eine eigene Kopie würde unbemerkt veralten (sicher). |
| **Schnell, auch bei schwachem Netz** | In der **Euro-RESCUE-App** kann man in den Optionen **alle Karten aufs Handy laden** [8][1]. Danach findet man sie ohne Netz, auch per **QR-Code-Scan** (seit Version 1.9.0, 30.10.2020) [2] (sicher). Unsere App liefert das Offline-Wissen dazu: Suche, Ablauf und Hinweise. |
| **Kostenlos** | Euro RESCUE ist gratis [15], feuerwehrapp.at ist für österreichische Feuerwehren gratis [20] (sicher). |

### Was das für unsere App heißt

Die App hat **bereits einen Rettungskarten-Reiter** (eigene Prüfung des Repos [68]). Er enthält einen Index mit 110 Audi-, 147 VW- und 72 VW-Nutzfahrzeuge-Einträgen und zeigt die PDFs über unseren Server an. Die Offline-Pakete sind standardmäßig aus. Dazu kommen ein QR-Scanner und **ein zentral hinterlegter Token-Link** für feuerwehrapp.at. Nach der Recherche empfehlen wir diese Änderungen:

1. **Audi-Karten nicht mehr über unseren Server anzeigen**, sondern das **Original-PDF beim Hersteller** öffnen. Für VW und VW Nutzfahrzeuge machen wir das vorsorglich genauso, bis eine Antwort da ist. Grund: Audi verbietet ausdrücklich die „Übermittlung“ ohne schriftliche Genehmigung [39] (sicher). Bei VW ist die Rechtslage unklar [42] (unsicher).
2. **Offline-Speicherung weiter ausgeschaltet lassen.** Einschalten nur für Hersteller, die schriftlich zugestimmt haben.
3. **Euro RESCUE an die erste Stelle setzen.** Dazu kommen eine Einmal-Checkliste „App installieren und Offline-Download machen“ und der Hinweis „QR-Code am Fahrzeug? Mit Euro RESCUE scannen“.
4. **Den Token-Link für die Kennzeichenabfrage einschränken.** Er soll nur noch für die Einsatzleitung bzw. das Fahrzeug-Tablet verfügbar sein. Vor dem Öffnen muss man „nur im Einsatz“ bestätigen (Details in Abschnitt 5.5).
5. **Parallel schriftlich anfragen**, am besten über den KLFV bzw. ÖBFV: bei Euro NCAP wegen Schnittstelle und Offline-Erlaubnis, bei Audi, VW und Mercedes wegen einer Freigabe (Texte in Abschnitt 7).
6. **Optional, kostenpflichtig:** Bliksund CRS Full um 459 € pro Jahr auf einem Fahrzeug-Tablet. Damit geht der Weg vom Kennzeichen zur Karte offline in einem Schritt [48] (Preis sicher; ob netto oder brutto und ob pro Gerät, ist unklar).

### Was keine Lösung abdeckt

- Ältere Modelle (vor etwa 2020) fehlen teilweise oder sind „not always ISO-compliant“ [15] (sicher).
- **Motorräder:** Wir haben keine öffentliche zentrale Quelle gefunden (sicher für „nicht gefunden“).
- **Nachgerüstete Gasanlagen (LPG/CNG)** stehen auf keiner Online-Karte [1]. Ein Hinweis darauf findet sich nur in der Kennzeichenabfrage (zugelassene Antriebsart) und auf der Papierkarte im Fahrzeug, wenn der Nachrüster sie eingetragen hat [35] (sicher).
- **Ausländische Kennzeichen** kann man über feuerwehrapp.at nicht abfragen. Hier hilft nur die Polizei (EUCARIS) bzw. kostenpflichtiges CRS, und auch dieses nicht für alle Länder [24][1] (sicher).

---

## 2. Woher kommen Rettungskarten? (Quellen, Abdeckung, Kosten)

| Quelle | Was sie liefert | Abdeckung | Offline | Kosten | Geltung | Sicherheit | Quelle |
|---|---|---|---|---|---|---|---|
| **Euro RESCUE App** (Euro NCAP + CTIF), iOS/Android | Rettungskarten nach ISO 17840, teils mit Einsatzleitfaden (ERG); Suche nach Marke, Modell, Baujahr und Antrieb; QR-Scan | ca. 1.500–2.000 Karten (Zahl unsicher); Pkw, seit 01/2025 Lkw und Bus. Oberfläche in DE, EN, FR, ES; Karten je Sprache, sonst in der Originalsprache | **Ja**, Komplett-Download in den Optionen. Speicherbedarf ist nicht veröffentlicht | **gratis** | EU, AT | sicher | [2][3][6][7][8][15] |
| **Euro RESCUE Web-App** rescue.euroncap.com (seit 26.03.2024) | wie die App, im Browser | wie die App | **Nein**, laut CTIF gedacht für Leitstellen „with a stable internet connection“ | gratis | EU, AT | sicher | [4][5] |
| **Herstellerportale** (Audi, VW, Mercedes rk.mb-qr.com mit FIN-Suche, BMW, Toyota, Stellantis, Renault …) | Original-Karten und ERGs als PDF | je Marke unterschiedlich, oft auch ältere Modelle | nur wenn man das PDF selbst speichert | gratis | EU, AT | sicher | [40][41][43][44][45] |
| **ÖAMTC-Linkliste** | Links zu 58 Herstellerseiten, sonst Verweis auf Euro RESCUE; hostet keine Karten | ca. 56 Marken. Bei unserer Prüfung waren ca. 13–17 % der Links defekt und ca. 20 % verschoben | nein | gratis | AT | sicher | [35] |
| **ADAC-Linkliste** | wie ÖAMTC, über 55 Marken | meist deutsche Herstellerseiten, Modelle weitgehend wie in AT (wahrscheinlich) | nein | gratis | DE, in AT nutzbar | sicher | [36] |
| **feuerwehrapp.at** (ÖBFV) | **keine Rettungskarte**, sondern Fahrzeugdaten zum Kennzeichen: Antriebsart, Marke, Handelsname, Type/Variante, Erstzulassung, Türen, Gesamtmasse | nur **österreichische** Kennzeichen | nein, Login nötig | gratis für Feuerwehren | AT | sicher | [17][18][20][24] |
| **Polizei vor Ort (EKIS)** | Marke, Type und Baujahr auf Ersuchen der Feuerwehr (BMI-Erlass 2013); ausländische Fahrzeuge über EUCARIS | AT-Zulassungen; Ausland über EUCARIS | – | gratis | AT | sicher | [1] |
| **Papierkarte im Fahrzeug** (hinter der Fahrer-Sonnenblende) | Karte vom Halter; Nachrüstungen soll der Nachrüster eintragen | **freiwillig**, also nur in manchen Fahrzeugen | ja (Papier) | – | AT | sicher | [35][37] |
| **QR-Code am Fahrzeug** (Mercedes/smart: Tankklappe und B-Säule; Renault QRescue: Front-/Heckscheibe; Aufkleber von Drittanbietern) | führt zur Karte. Was im Code steht, legt jeder Hersteller selbst fest (ISO 17840 regelt das nicht) | Mercedes ab Werk, nachrüstbar ab Baujahr 1990 (wahrscheinlich); Renault bei neuen Modellen ab 2022 (wahrscheinlich) | online, oder offline über Euro RESCUE (Renault wirbt mit „selbst in Funklöchern“) | – | EU | sicher bis unsicher | [1][43][47][64][66] |
| **Bliksund CRS** (ehemals Moditech Crash Recovery System) | eigene Offline-Datenbank, monatliche Updates; Pkw, Lkw, Bus, eingeschränkt Zweiräder; Kennzeichenabfrage für AT in der Full Edition | breit; die Einschränkung „mit Airbag und/oder alternativem Antrieb“ gilt für mehrere Fahrzeugklassen | **ja** | Full: **459 € (1 Jahr)**, 1.308 € (3 Jahre), 2.066 € (5 Jahre); Standard 346 € pro Jahr, aber nur für Länder **ohne** Kennzeichenabfrage gedacht | AT (kommerziell) | sicher (Preise); unsicher, ob netto oder pro Gerät | [48][49][50] |
| **ResQTools** (Mopius Mobile GmbH, Linz) | Gratis-App: „Rettungskarten über das Kennzeichen … basierend auf Daten der FeuerwehrApp und der Euro Rescue Plattform“. Jede Einsatzkraft gibt dort ihren eigenen Zugriffslink ein | – | unbekannt | gratis | AT | sicher (Beschreibung im App Store); ob eine Vereinbarung mit Euro NCAP besteht, ist **unbekannt** | [16] |
| **Rescue Code** (Desin'car, Frankreich) | QR-Aufkleber plus App mit interner Datenbank | ca. 1.500 Karten, derzeit nur Französisch | ja | für Retter gratis | EU, in AT kaum verbreitet (Einschätzung) | sicher | [51] |
| **Busbetreiber** (z. B. Postbus, Kärntner Linien) | ISO-17840-2-Unterlagen der eigenen Flotte | nur auf Anfrage | – | – | KTN | unsicher (Empfehlung von UITP/CTIF, nicht angefragt) | [65] |

**Euro NCAP und die Hersteller (sicher [9][10][11]):** Hersteller liefern die Karten als PDF nach ISO 17840-1, höchstens 4 Seiten, eine Datei pro Sprache, mit fester Namensregel. Für Modelle mit Marktstart ab 2020 sind Karten Pflicht, auch für Modelle, die Euro NCAP nicht bewertet hat. Für Österreich muss die Karte auf **Deutsch** vorliegen. Eine Suche per Fahrgestellnummer (VIN) ist erst ein Ziel für 2027 und noch nicht verpflichtend.

**Schnittstelle (API) von Euro RESCUE:** Öffentlich ist keine dokumentiert. Eine einzige Quelle berichtet, dass beim Relaunch im November 2023 eine „API for third-party integration“ eingeführt wurde. Es ist ein Beitrag über die Arbeit von Deloitte Digital für Euro NCAP [13]. Dass es die Schnittstelle gibt, ist **wahrscheinlich**. Zugang und Bedingungen sind **unsicher** und nur über eine Anfrage zu klären (rescueapp@euroncap.com [3]).

---

## 3. Was dürfen wir? (je Quelle)

**Legende:**
- **✔** erlaubt bzw. unbedenklich
- **(✔)** vermutlich erlaubt, mit Einschränkung
- **✘** ohne schriftliche Erlaubnis nicht zulässig oder technisch gesperrt
- **?** ungeklärt

Die Spalten bedeuten:
- **Verlinken:** Link zum Original.
- **Einbetten:** Fremdseite in unserer App anzeigen (iframe).
- **Über unseren Server:** PDF über die FF-App holen und anzeigen („durchreichen“).
- **Zentrales Offline-Paket:** von uns bestimmte Karten auf allen Geräten speichern.
- **Einsatzkraft lädt selbst:** jeder lädt die Karte direkt beim Hersteller auf sein eigenes Gerät.

| Quelle | Verlinken | Einbetten | Über unseren Server | Zentrales Offline-Paket | Einsatzkraft lädt selbst | Begründung (Sicherheit) | Quelle |
|---|---|---|---|---|---|---|---|
| **Euro RESCUE** (App/Web) | ✔ | ? technisch möglich (keine Sperre gesetzt) und urheberrechtlich wohl zulässig, aber die AGB verlangen „Prior permission … for the reproduction or use“; offline geht es nicht | ✘ | ✘ ohne Vereinbarung | ✔ über die **eigene Offline-Funktion der App** | AGB wörtlich (sicher). Das Datenbankrecht (§§ 76c/76d UrhG) schützt die Datenbank als Ganzes; die Ausnahme für den Privatgebrauch gilt bei elektronisch abrufbaren Datenbanken nicht (Gesetzestext sicher, Anwendung wahrscheinlich) | [12][54][57][58] |
| **Audi** | ✔ | ✘ (nicht empfohlen) | **✘** | **✘** | **✔** Audi lädt ein, die Blätter „auf Ihren Computer oder Ihr mobiles Endgerät“ zu laden | Wörtlich: „Jede Vervielfältigung, Verbreitung, Speicherung, Übermittlung … und Wieder- bzw. Weitergabe der Inhalte … ist ohne schriftliche Genehmigung … untersagt“ (sicher) | [39][40] |
| **Volkswagen** (Pkw) | ✔ | ✘ technisch gesperrt | ? | ? | **✔** VW lädt zum Download „auf Ihren Computer oder Ihr mobiles Endgerät“ ein | „Durch die Abrufbarkeit … wird keine Lizenz … gewährt“; „gewerbliche, systematische Nutzung … ohne Zustimmung unzulässig“. Ob das unsere nicht kommerzielle Nutzung erfasst, ist **unsicher**. Die Bedingungen von VW Nutzfahrzeuge haben wir nicht eigens geprüft | [41][42] |
| **Mercedes-Benz / smart** (rk.mb-qr.com) | ✔ mit stabilen Modell-Adressen, FIN-Suche und QR-Ziel | ✘ technisch gesperrt | **✘** | **✘** | (✔) vermutlich ja, aber nicht zur Weitergabe | Wörtlich: Inhalte dürfen „weder für Handelszwecke oder zur Weitergabe kopiert, noch verändert und auf anderen Web-Sites verwendet werden“ (sicher). Bei Mercedes deshalb **nur verlinken** | [43] |
| **BMW / MINI** | ✔ | ✘ technisch gesperrt (nur BMW-eigene Seiten) | ? | ? | ? | Nutzungsbedingungen nicht im Detail geprüft | [44] |
| **Toyota / Lexus** | ✔ | ? | ? | ? | ? | „ausschließlich für ausgebildete Rettungsfachkräfte zum Zweck der technischen Personenrettung bestimmt“; eine Regel zur Weitergabe haben wir nicht gefunden (sicher) | [45] |
| **VDA-Sammelseite** [nur DE] | ✔ | – | – | – | – | Nutzung nur „at the scene of an accident **in Germany**“ (sicher). Für eine Kärntner App ungeeignet | [46] |
| **ÖAMTC- und ADAC-Linklisten** | ✔ | – | – (hosten keine Karten) | – | – | Auch die Automobilclubs verlinken nur. Eine eigene Linkliste nach diesem Vorbild ist unbedenklich (wahrscheinlich) | [35][36] |
| **feuerwehrapp.at** | ✔ (Login nötig) | ✘ | ✘ keine automatische Abfrage über unseren Server | ✘ | – | § 47 Abs. 4d KFG: nur Feuerwehren, nur „im Falle eines Einsatzes“; alle erfolgten **und versuchten** Abfragen werden protokolliert, die Protokolle nach 3 Jahren gelöscht (sicher). Eine öffentliche Schnittstelle für Apps gibt es nicht; die Schnittstelle für Alarmzentralen ist nur für diese gedacht (wahrscheinlich) | [17][19][20][21] |
| **Token-Link** von feuerwehrapp.at | (✔) | – | – | – | – | Jeder Benutzer erzeugt den Link selbst; die Abfragen laufen „im Namen jenes … Benutzers …, der den Link erstellt hat“ (sicher). Geplant war er als „Zugang für EL-Tablets mit Token“ (sicher als Plan von 2021). Ob man ihn an alle Mitglieder weitergeben darf, ist **nicht geregelt** | [21][22] |
| **CTIF/ÖBFV-Handbuch „Einsätze an Fahrzeugen“** | ✔ | ✘ | ✘ | ✘ | – | Weiterverbreitung nur mit schriftlicher Genehmigung des SDIS 86 (sicher) | [38] |
| **Euro-NCAP-Protokolle** (nicht die Karten) | ✔ | – | – | – | – | Weitergabe für „non-commercial, educational purposes“ erlaubt, mit Copyright-Vermerk (sicher). Gilt **nicht** für die Rettungskarten selbst: Das Urheberrecht an den Karten haben die Hersteller, Euro NCAP hat nur ein Recht zur Veröffentlichung (Folgerung unsicher) | [9] |
| **Bliksund CRS** | ✔ | ✘ | ✘ | ✔ **innerhalb** der gekauften App | – | Lizenz an einen Kunden gebunden, keine öffentliche Web-Schnittstelle (sicher) | [48][49] |

**Rechtlicher Rahmen kurz (Einschätzung, kein Rechtsrat):**
- **Link und Deep-Link** auf frei zugängliche Inhalte sind keine neue „öffentliche Wiedergabe“ (EuGH Svensson C-466/12, GS Media C-160/15) [54] (wahrscheinlich).
- **Framing** frei zugänglicher Inhalte gilt als stillschweigend erlaubt, **außer** wenn technische Sperren umgangen werden (EuGH BestWater C-348/13, VG Bild-Kunst C-392/19) [54] (wahrscheinlich). VW, BMW und Mercedes setzen solche Sperren [43][44][41]. Ein Durchreichen über unseren Server würde sie umgehen.
- **§ 42 UrhG:** Kopien **auf Papier** zum eigenen Gebrauch sind erlaubt. Digitale Kopien sind nur für natürliche Personen zum privaten Gebrauch erlaubt, ein Zugänglichmachen ist verboten [56] (Gesetzestext sicher). Eine zentrale digitale Sammlung der Feuerwehr ist davon eher **nicht** gedeckt (wahrscheinlich).
- **§ 41 UrhG** („Zwecke der öffentlichen Sicherheit“): Ob die technische Menschenrettung einer Freiwilligen Feuerwehr darunter fällt, ist **ungeklärt**; eine Entscheidung dazu haben wir nicht gefunden [55] (unsicher). Darauf sollten wir uns nur nach juristischer Prüfung stützen.
- **Datenbankrecht (§§ 76c/76d UrhG):** Eine Datenbank „aus Euro RESCUE“ nachzubauen ist ohne Vereinbarung ausgeschlossen [57][58] (wahrscheinlich). Unser **eigener Index** mit Links, selbst aus Herstellerseiten zusammengestellt, ist davon nicht betroffen (wahrscheinlich).

---

## 4. Was Feuerwehren in Österreich und Kärnten verwenden

### Österreich (offizielle Linie)

- **ÖBFV-Richtlinie Info E-20, Version 5.0 (Stand 03.12.2024), Kap. 11.4** [1] (sicher):
  - Der ÖBFV „empfiehlt die Verwendung der kostenlosen Euro RESCUE App“. Der Datenbestand kann offline heruntergeladen werden, das „benötigt Speicherplatz“.
  - Als kostenpflichtige Alternative nennt die Richtlinie das **Crash Recovery System (CRS)** von Moditech (heute Bliksund) „mit direkter Anbindung an die Kfz-Kennzeichenabfrage“.
  - Laut E-20 sind Rettungsdatenblätter auch auf Herstellerseiten und bei oeamtc.at abrufbar. Nachgerüstete Antriebe sind darauf **nicht** erkennbar.
  - Manche Hersteller (z. B. Daimler) bringen **QR-Codes im Tankdeckel** an.
  - Grüne Kennzeichen für E-Fahrzeuge sind **nicht verpflichtend** und gibt es erst ab 04/2017.
  - Hinweis: Die oft zitierte Version 4.0 von 2022 ist überholt.
- **Kennzeichenabfrage über feuerwehrapp.at** (ÖBFV Medien GmbH) [17][18][20] (sicher):
  - Seit 01.10.2020 nach § 47 Abs. 4d KFG, nur im Einsatz, jede Abfrage wird mit Benutzername, Datum, Kennzeichen und IP protokolliert.
  - Liefert **kein** Rettungsdatenblatt und keine Halterdaten. Bei Wechselkennzeichen zeigt sie alle Fahrzeuge.
  - **Übungssystem** mit 5 Übungskennzeichen [20][24]: FW-KFZ1 Opel Astra Diesel 2018, FW-KFZ2 Mazda 2 Benzin 2007, FW-KFZ3 Tesla Model 3 Elektro 2019, FW-KFZ4 Opel Ampera Hybrid 2012, FW-KFZ5 Fiat Doblo Benzin/CNG 2011. Das Produktivsystem darf **nicht** zum Üben verwendet werden.
  - Seit April 2021 gibt es **persönliche Token-Links** (Menü „Token verwalten“), die man jederzeit deaktivieren kann [21] (sicher). Laut FF Walding (OÖ) geht bei jedem Zugriff eine Mail an die Feuerwehr [8] (wahrscheinlich, Wiki einer einzelnen Wehr aus 2021).
- **Polizei-EKIS** (BMI-Erlass GZ BMI-EE2000/0161-II/12/a/2013): Die Polizei vor Ort fragt auf Ersuchen Marke, Type und Baujahr ab, wenn ein Mensch zu retten ist. Bei ausländischen Fahrzeugen holt sie Daten über EUCARIS [1] (sicher).
- **Ausgebildeter Ablauf** im Webinar des OÖ LFV vom 29.01.2026 [25] (sicher): Kennzeichenabfrage auf feuerwehrapp.at → Rettungsdatenblatt in der Euro-RESCUE-App oder auf rescue.euroncap.com → Hochvolt-Trennstellen. Laut OÖ LFV ist Euro RESCUE auch für das **private Handy** der Einsatzkräfte gedacht [22] (sicher).
- **Ausländische Kennzeichen:** Über feuerwehrapp.at geht das nicht. Laut OÖ LFS geht es derzeit „nur über ein kostenpflichtiges System wie das Crash Recovery System und da auch nicht alle Länder“ [24] (sicher).
- **LFV Salzburg** (Mai 2026): Ohne Karte im Auto muss die Feuerwehr „am Tablet online suchen“. Das funktioniert, kostet aber Zeit [37] (sicher).
- Dass ein Landesverband oder der ÖBFV CRS-Lizenzen **flächendeckend bezahlt**, haben wir nicht belegt gefunden (unsicher: nicht gefunden heißt nicht, dass es das nicht gibt).

### Kärnten

- **LFS Kärnten**, Lehrgang „Technische Rettung (VU)“ (Bericht vom 16.05.2025): Kennzeichenabfrage, „Rettungsblätterdatenbank (EuroRescue)“ und alternative Antriebe werden „laufend in die praktische Ausbildung integriert“ [27] (sicher).
- **Technisches Leistungsabzeichen Silber (Kärnten):** Der Maschinist zeichnet auf einer vorgegebenen Rettungskarte, meist eines E-Fahrzeugs, einsatzrelevante Punkte ein: Airbags, Gurtstraffer, 12-V-Batterie, HV-Batterie, HV-Trennstelle, Karosserieverstärkungen, Gasgeneratoren und Gasdruckdämpfer [28] (sicher). Alternative Antriebe werden nach ÖBFV E-20 geschult [29] (sicher).
- **Anmeldung bei feuerwehrapp.at mit Kärntner Konto:** Die öffentliche Anmeldeseite hat einen aktiven Button **„LFV K – @feuerwehr-ktn.at“** [19][26]. Dass es die Möglichkeit gibt, ist sicher. Ob die Mitglieder der FF Sirnitz solche Konten haben, ist offen. Die alte Anleitung von 2020 („nur @feuerwehr.or.at“) ist in diesem Punkt überholt [20].
- Nicht gefunden haben wir: eine **eigene Rettungskarten-Lösung des KLFV**, eine vom KLFV bezahlte CRS-Lizenz und eine Kennzeichenabfrage über die **LAWZ Kärnten** [30][31] (unsicher, nur nicht gefunden). Das Einsatzinfosystem FWEI nennt Rettungskarten-Apps nur als Beispiel für Tablet-Apps im Fahrzeug [31] (sicher).
- Der KLFV nutzt seit 15.01.2020 **MP-FEUER** als Verwaltungssoftware [33] (sicher). Der Anbieter vertreibt auch CRS-Lizenzen [49]. Ob Kärntner Feuerwehren CRS darüber beziehen, ist **nicht belegt**.
- **§ 71 K-FWG 2021** erlaubt laut Wortlaut die Verarbeitung von Sachdaten einschließlich Kfz-Kennzeichen [34]. Das ist wahrscheinlich; den Text haben wir nur auf einer Drittseite gesehen, weil das RIS nicht erreichbar war.

### Nur Deutschland – in Kärnten nicht anwendbar

- **[nur DE]** Die **Leitstelle** fragt beim KBA (ZEVIS, auch per FIN aus eCall) ab und funkt der Feuerwehr den 5-stelligen **CRS-ID-Code** oder Hinweise. Die Feuerwehr braucht dafür eine eigene CRS-Lizenz [52][50] (sicher). In Österreich fragt die **Feuerwehr selbst** ab (feuerwehrapp.at) oder bittet die **Polizei** (EKIS) [1].
- **[nur DE]** „SilverDAT FRS“ (DAT): Rettungsdatenblatt per Kennzeichen für Leitstellen, mit KBA-Genehmigung und kostenpflichtig. Nachrüstungen wie Gasantrieb werden dort automatisch übernommen [53][46] (sicher).
- **[nur DE]** Die Rettungskarten-Sammelseite des VDA ist nur für Rettungseinsätze „in Germany“ freigegeben [46] (sicher).
- Die ADAC-Seite ist deutsch, ihre Herstellerlinks sind aber auch in Österreich nutzbar [36] (wahrscheinlich).

---

## 5. Umsetzungsvarianten für unsere App

### 5.1 Ausgangslage in unserer App (eigene Prüfung des Repos, 28.11.2026 [68])

Bereits vorhanden:
- ein Reiter „Rettungskarten“ mit Suche nach Marke, Modell, Baujahr und Antrieb, mit 329 Einträgen (Audi 110, VW 147, VW Nutzfahrzeuge 72)
- Anzeige der PDFs **über unseren Server** im eingebauten Viewer
- Offline-Pakete, standardmäßig **aus** (Admin-Schalter)
- ein QR-Scanner
- Admin-Funktionen „Ergänzen“ und „Links prüfen“
- **ein** zentral hinterlegter Token-Link für feuerwehrapp.at, den **jedes Mitglied** öffnen kann (die App kennt nur die Rollen „Admin“ und „Mitglied“). Die App vermerkt, wer ihn wann geöffnet hat.

Die Sicherheitseinstellungen der App erlauben die Kamera bereits; für Links ist keine Änderung nötig (sicher).

### 5.2 Die Varianten im Überblick

| | **V1 Wegweiser** | **V2 Wegweiser + eigener Index → Original** (empfohlen) | **V3 Eigene Offline-Datenbank** | **V4 Bliksund CRS** (kommerziell) |
|---|---|---|---|---|
| **Was** | Buttons zu Euro RESCUE (App/Web), feuerwehrapp.at, Herstellerliste (ÖAMTC-Basis), Polizei-EKIS-Hinweis, Übungsmodus | wie V1, dazu unser **Modell-Index**: Suche Marke → Modell → Baujahr → Antrieb. Ein Tipp öffnet das **Original-PDF beim Hersteller** | wie V2, aber PDFs laufen **über unseren Server** und werden als **Offline-Paket** auf allen Geräten gespeichert | eigene App auf 1–2 Fahrzeug-Tablets, neben unserer App |
| **Kosten** | gratis | gratis | gratis (Server im Gratis-Tarif) | 459 € pro Jahr (Full); ob pro Gerät und ob netto, ist unklar |
| **Aufwand neu** (Schätzung) | 0,5–1 Tag | 2–4 Tage | 4–7 Tage | Beschaffung und Einrichtung |
| **Aufwand für uns** (Schätzung, unsicher) | – | **ca. 0,5–1 Tag Umbau**, weil das meiste schon da ist | im Wesentlichen fertig | – |
| **Offline** | nur Texte und Liste; Karten über die **Euro-RESCUE-App** | Suche und Index offline; PDF **nur online**; Karten offline über die **Euro-RESCUE-App** | **ja**: ca. 150 MB für 100 Karten (Rechnung); iPhone und Android halten die Daten, wenn die App als dauerhaft eingestuft ist [61] | **ja**, monatliche Updates |
| **Kennzeichen → Karte** | zwei Schritte (feuerwehrapp.at, dann Euro RESCUE) | zwei Schritte | zwei Schritte | **ein Schritt**, auch für einen Teil der ausländischen Kennzeichen |
| **Rechtlich** | unbedenklich | unbedenklich (reine Links) | **nur mit schriftlicher Freigabe je Hersteller** (Audi, Mercedes: ausdrückliche Verbote [39][43]) | lizenziert |
| **Aktualität** | immer Original | immer Original; defekte Links werden automatisch gemeldet | Kopien können veralten, regelmäßiger Abgleich nötig | monatliche Updates vom Anbieter |
| **Pflege** | ca. 1 h pro Quartal (Linkliste) | ca. 1–2 h pro Monat. Rechnung: ca. 15–20 % Linkverfall pro Jahr gemessen | wie V2, dazu Freigaben verwalten | Lizenz verlängern |
| **Bedienung** | viele Klicks, jede Herstellerseite ist anders | schnell zur richtigen Karte; auf älteren Android-Handys wird das PDF heruntergeladen statt angezeigt, am iPhone (installierte App) öffnet es in einem Overlay [62][63] | am besten: auf allen Geräten gleich, auch ohne Netz | eigene, getestete Bedienung |

**Nicht empfohlen** (Begründung in Abschnitt 3):
- Euro RESCUE ohne Erlaubnis per iframe einbetten. Dazu kommen schlechte Bedienbarkeit und keine Offline-Funktion [4][12].
- Euro RESCUE oder Herstellerseiten abgrasen und PDFs selbst hosten [57][58][39].
- Hersteller-Portale einbetten (technisch gesperrt).
- Die Kennzeichenabfrage über unseren Server automatisieren (keine öffentliche Schnittstelle, Einsatzbindung nach § 47 Abs. 4d KFG [17]).

### 5.3 Empfehlung: V2 jetzt, V3 nur mit Freigabe, V4 optional

**Konkret für unsere App:**

1. **Anzeige über unseren Server** für Audi abschalten und auf „Original beim Hersteller öffnen“ umstellen. Für VW und VW Nutzfahrzeuge vorsorglich genauso, bis eine Antwort da ist. Das Offline-Paket bleibt aus. Beide Funktionen technisch behalten und nur für Hersteller mit **schriftlicher Freigabe** einschalten.
2. **Euro RESCUE an die erste Stelle:**
   - Ein großer Button „Euro RESCUE öffnen“. Auf eine bestimmte Karte kann man nicht direkt springen, weil die App keine dokumentierten Fahrzeug-Links hat [4] (sicher).
   - Store-Links: iOS [2], Android [3].
   - Eine **Einmal-Checkliste:** App installieren, in den Optionen alle Karten laden (im WLAN, Speicherbedarf vorher in der App ansehen), QR-Scan einmal ausprobieren.
3. **Die Zwischenlösung zum Selbst-Speichern zulassen:** Audi und VW laden ausdrücklich ein, die Karten selbst aufs eigene Gerät zu laden [40][41]. Wer für häufige Modelle vorsorgen will, öffnet das Original und speichert es selbst. Rechtlich ist das näher am Erlaubten als ein zentrales Paket (unsicher).
4. **Den Index nur mit Augenmaß erweitern:** Gut geeignet sind Hersteller mit festen PDF-Adressen, laut eigener Prüfung u. a. Toyota (ca. 348), BYD (ca. 58), Mazda (ca. 55), Cupra (ca. 47), Suzuki (ca. 36) und Land Rover (ca. 33). Bei VW-Portal, BMW, Stellantis und Škoda baut sich die Liste erst im Browser auf; dort reicht der Link auf die Herstellerseite. Vor jeder Aufnahme die **Rechtlichen Hinweise** des Herstellers lesen. Welche Marken zuerst drankommen, richtet sich nach dem Fahrzeugbestand im Einsatzgebiet (offene Frage).
5. **Die Link-Prüfung schonend einstellen:** höchstens **1 Anfrage pro Sekunde und Hersteller**, eine feste Obergrenze und höchstens **wöchentlich**. Heute prüft die App bis zu 8 Links gleichzeitig ohne Pause pro Hersteller [68]. Das kann Bot-Sperren (HTTP 403) auslösen und kommt in die Nähe der „systematischen Nutzung“, die VW untersagt [42] (wahrscheinlich).

### 5.4 QR-Code am Fahrzeug

- ISO 17840 legt **kein** QR-Format fest; was im Code steht, bestimmt jeder Hersteller selbst [64] (sicher).
- **Mercedes/smart:** Der Code innen an der Tankklappe und an der B-Säule führt zu rk.mb-qr.com [43][66] (wahrscheinlich). Online funktioniert er, ohne Netz nicht.
- **Renault QRescue:** Der Code an der Front- und Heckscheibe soll laut Renault „selbst in Funklöchern“ funktionieren, in „Partnerschaft … mit Euro NCAP“ [47]. Was genau im Code steckt, ist **nicht dokumentiert** (unsicher).
- **Aufkleber von Drittanbietern** zeigen auf eigene Webseiten, teils mit KI-erzeugten Karten. Die App soll deshalb **immer die Ziel-Domain anzeigen** (Schutz vor gefälschten QR-Codes) (wahrscheinlich).
- **Empfehlung:**
  - Zuerst der Hinweis **„QR-Code? → Euro RESCUE öffnen und dort scannen“**, weil das offline geht [2][8].
  - Unser eigener Scanner ist nur ein **Zusatz**: Bekannte Hersteller-Seiten öffnet er direkt, bei allen anderen zeigt er die Domain an und fragt nach.
- **Technik:** Am **iPhone** fehlt die eingebaute Barcode-Erkennung des Browsers (nur über einen Entwickler-Schalter verfügbar), deshalb braucht es den Ersatz-Scanner, den die App schon hat [59] (sicher). Die Kamera in der **installierten iPhone-App** hat bekannte Fehler: Die Berechtigung wird nicht gemerkt, die Kamera friert ein [60] (wahrscheinlich). Deshalb **auf echten iPhones testen**.

### 5.5 Kennzeichenabfrage in der App

- **Besser:** Jede Person aus der Einsatzleitung meldet sich mit dem **eigenen** Kärntner Konto (@feuerwehr-ktn.at) bei feuerwehrapp.at an [19]. So steht im Protokoll die richtige Person. ResQTools macht es ähnlich: Jede Einsatzkraft gibt dort ihren eigenen Zugriffslink ein [16].
- **Wenn der zentrale Token-Link bleibt:**
  - Freigabe nur für Einsatzleitungsfunktionen bzw. das Fahrzeug-Tablet. Dafür braucht die App eine kleine Erweiterung, z. B. ein Häkchen „darf Kennzeichenabfrage“, weil es heute nur Admin und Mitglied gibt.
  - Vor dem Öffnen bestätigen lassen: „Nur im Einsatz – wird beim ÖBFV unter dem Namen von [Ersteller] protokolliert“.
  - Bei Geräteverlust oder Austritt den Token deaktivieren und einen neuen erzeugen.
  - Beim KLFV bzw. ÖBFV nachfragen, ob das zulässig ist (Abschnitt 7).
  - Hintergrund: Die Abfragen laufen im Namen des Erstellers, auch versuchte Abfragen werden protokolliert, und geplant war ein „Zugang für EL-Tablets mit Token“ [17][21][22] (sicher).
- **Übungsmodus:** Übungskennzeichen FW-KFZ1 bis 5 und ein Hinweis auf das Übungssystem [20]. Das passt zur Aufgabe beim TLP Silber [28].

### 5.6 E- und Hybridfahrzeuge, alternative Antriebe

- **Wie häufig:** Laut Statistik Austria (zitiert vom OÖ LFV) hatten mit 31.12.2025 **13,3 %** der Pkw in Österreich einen E- oder Hybridantrieb, 4,9 % waren reine E-Autos [25] (wahrscheinlich, Sekundärquelle).
- **Antrieb erkennen:**
  - Die **Kennzeichenabfrage** liefert die **zugelassene Antriebsart**. Das ist der einzige amtliche Hinweis auf eine Nachrüstung [1][18] (sicher).
  - Das **grüne Kennzeichen** ist nicht verlässlich: nicht verpflichtend und erst ab 04/2017 [1].
  - Die Antriebs-Symbole am Fahrzeug regelt ISO 17840-4 [10] (sicher).
- **In der Karte:**
  - Euro RESCUE filtert nach Antrieb (Elektro, Hybrid, Plug-in-Hybrid, Gas, Wasserstoff). Benzin und Diesel sind zusammengefasst [10] (sicher).
  - Für E-, Hybrid- und Wasserstoff-Fahrzeuge verlangt Euro NCAP fast alle Kapitel des Einsatzleitfadens (ERG), Kapitel 3 zeigt die **Deaktivierung** [10] (sicher).
  - ERGs können sehr groß sein, gemessen bis 21 MB (Cupra). Deshalb nur verlinken, nicht offline halten.
- **Nachrüstung (LPG/CNG):**
  - Steht **nicht** auf Online-Karten [1].
  - Die **Papierkarte hinter der Sonnenblende** prüfen; dort soll der Nachrüster sie eintragen [35] (sicher).
  - Zeigt die Kennzeichenabfrage einen anderen Antrieb als die Karte, z. B. CNG statt Benzin, von einem Umbau ausgehen.
- **Hinweistext in der App (offline):** kurze Punkte nach ÖBFV E-20 [1], z. B. „12-V-Batterie abklemmen allein reicht nicht“ und HV-Trennstelle laut Karte. Den Inhalt soll ein Ausbilder freigeben.

---

## 6. Empfohlener Ablauf im Einsatz: in ca. 30 Sekunden zur Rettungskarte

> **Ehrlicher Hinweis:** Die 30 Sekunden haben wir nicht gemessen. Realistisch sind sie nur, wenn **Euro RESCUE vorher installiert und offline geladen** ist und der Ablauf **geübt** wurde.

### Einmalige Vorbereitung (nicht im Einsatz)

1. Alle Einsatzkräfte: **Euro RESCUE installieren** [2][3], dann **Optionen → alle Rettungskarten laden** (im WLAN) [8].
2. Einsatzleitung: **Anmeldung bei feuerwehrapp.at** mit dem eigenen @feuerwehr-ktn.at-Konto testen [19], bzw. den Token am Fahrzeug-Tablet einrichten.
3. Üben: im **Übungssystem** mit FW-KFZ1 bis 5 [20]; Rettungskarten lesen wie beim TLP Silber [28].

### Im Einsatz

| Zeit (Richtwert) | Wer | Was |
|---|---|---|
| **0–10 s** | erste Kraft am Fahrzeug | **Erkunden:** Marke und Modell am Heck ablesen. Gibt es einen **QR-Code** (Tankklappe innen, B-Säule, Front- oder Heckscheibe)? Liegt eine **Papierkarte** hinter der Fahrer-Sonnenblende? Antriebs-Symbole (ISO 17840-4), grünes Kennzeichen (nicht verlässlich) [1] |
| **10–30 s, Weg A: QR vorhanden** | dieselbe Kraft | **Euro RESCUE öffnen → QR-Scan** (laut Anleitung von 2021 der runde Button rechts unten [8]; wahrscheinlich, die Oberfläche kann sich geändert haben) → Karte, auch offline |
| **10–30 s, Weg B: kein QR** | Einsatzleiter/Gruppenkommandant **und parallel** eine zweite Kraft | Die Einsatzleitung gibt das Kennzeichen in **feuerwehrapp.at** ein und erhält Marke, Type, Erstzulassung und **Antriebsart** [18]. Die zweite Kraft sucht **gleichzeitig in Euro RESCUE** nach Marke und Modell, mit Antriebsfilter und „Baujahr ab“ nicht später als die Erstzulassung [10] |
| **Weg C: kein Netz oder keine Abfrage möglich** | Einsatzleitung | **Polizei vor Ort** um EKIS-Abfrage bitten (Marke, Type, Baujahr). **Ausländische Fahrzeuge:** Polizei bzw. EUCARIS [1]. Parallel in Euro RESCUE offline nach Augenschein suchen |
| **Weg D: nicht in Euro RESCUE** | zweite Kraft | **Unsere App → Reiter Rettungskarte** → Marke, Modell, Baujahr, Antrieb → **Original-PDF** (braucht Netz), sonst Herstellerseite |
| **immer** | Einsatzleitung | **Antrieb abgleichen:** Antriebsart aus der Kennzeichenabfrage mit der Karte vergleichen; bei Abweichung von einem Umbau ausgehen. **Papierkarte** auf Einträge des Nachrüsters prüfen [35] |

**Merksatz für den Reiter (als Text oben):**
QR-Code? → Euro RESCUE scannen. Kein QR? → Kennzeichen (Einsatzleitung), gleichzeitig Euro RESCUE nach Marke und Modell. Kein Netz? → Euro RESCUE offline, Polizei-EKIS. Immer → Sonnenblende und Antrieb prüfen.

---

## 7. Offene Fragen (fertig formuliert)

### An den KLFV (support@feuerwehr-ktn.at) bzw. das BFKDO Feldkirchen

> Betreff: Rettungskarten und Kennzeichenabfrage – Fragen der FF Sirnitz
>
> Sehr geehrte Damen und Herren,
>
> die FF Sirnitz bindet Rettungskarten in ihre interne, nicht kommerzielle Einsatz-App ein und orientiert sich dabei an der ÖBFV-Richtlinie E-20 V5.0. Wir bitten um Auskunft zu folgenden Punkten:
>
> 1. Haben die Mitglieder unserer Feuerwehr (insbesondere Kommando und Gruppenkommandanten) @feuerwehr-ktn.at-Konten, mit denen die Anmeldung bei feuerwehrapp.at über „LFV K – @feuerwehr-ktn.at“ funktioniert? Wer vergibt bzw. aktiviert diese Konten?
> 2. Hat die LAWZ Kärnten die Alarmzentralen-Schnittstelle der Kennzeichenabfrage umgesetzt? Kann also ein Disponent im Einsatz auf Zuruf abfragen?
> 3. Gibt es eine vom KLFV, vom Bezirk oder vom ÖBFV bezahlte Sammellizenz für das Crash Recovery System (Bliksund/Moditech), eventuell über MP-FEUER?
> 4. Gibt es eine Position des KLFV oder ÖBFV dazu, ob Feuerwehren Rettungsdatenblätter offline in internen Apps speichern dürfen (z. B. nach § 41 UrhG, „öffentliche Sicherheit“)?
> 5. Wäre der KLFV bereit, gemeinsam mit dem ÖBFV und gegebenenfalls dem BMK (Euro-NCAP-Mitglied für Österreich) bei Euro NCAP eine Freigabe bzw. einen Datenzugang für österreichische Feuerwehr-Apps anzufragen?
>
> Mit freundlichen Grüßen
> FF Sirnitz, …

### An den ÖBFV bzw. die ÖBFV Medien GmbH (support@feuerwehr.or.at)

> 1. Darf ein Token-Link der Kennzeichenabfrage innerhalb einer Feuerwehr über eine interne App an mehrere Personen ausgegeben werden, oder ist er nur für das Einsatzleiter-Tablet bzw. die erstellende Person gedacht?
> 2. Wurden die 2021 angekündigte CRS-Schnittstelle bzw. die „eigene Entwicklung zur Darstellung von Rettungsdatenblättern“ umgesetzt, oder ist das geplant?
> 3. Gibt es einen offiziellen Link, mit dem man feuerwehrapp.at mit vorbefülltem Kennzeichen öffnen kann?
> 4. Besteht zwischen dem ÖBFV und Euro NCAP eine Vereinbarung über Rettungskarten-Daten, die auch Feuerwehr-Apps nutzen dürfen?

### An Euro NCAP (rescueapp@euroncap.com), auf Englisch

> Subject: Euro Rescue – data access and offline use for a volunteer fire brigade (Austria)
>
> Dear Euro Rescue team,
>
> we are the volunteer fire brigade FF Sirnitz (Carinthia, Austria). Our members use Euro Rescue in the field, as recommended by the Austrian Fire Brigade Association (ÖBFV, guideline E-20). For our internal, non-commercial operations app we kindly ask:
>
> 1. We read that an "API for third-party integration" was introduced in 2023. Is it available to fire brigades, and under which conditions (non-commercial use, attribution, offline caching)?
> 2. May our app keep selected rescue sheets available offline on our members' phones (areas with poor mobile coverage)? If not, is there an approved way to do so?
> 3. Is there a supported link format (universal link / app link) to open a specific vehicle in the Euro Rescue app or web app?
> 4. How much storage does the complete offline download in the app currently require?
>
> Kind regards, …

### An Audi, Volkswagen und Mercedes-Benz (über die Kontaktadressen auf den Rettungskarten-Seiten)

> Die FF Sirnitz (Freiwillige Feuerwehr, Kärnten) betreibt eine interne, nicht kommerzielle Einsatz-App für ausgebildete Einsatzkräfte. Wir bitten um schriftliche Zustimmung, Ihre Rettungsdatenblätter (1) über unseren Server abzurufen und in der App anzuzeigen und (2) ausgewählte Blätter auf den Geräten unserer Mitglieder offline zu speichern, mit Quellenangabe und regelmäßigem Abgleich mit Ihrer aktuellen Fassung. Falls Sie das nicht erlauben: Dürfen wir direkt auf Ihre PDF-Adressen verlinken?

### Intern bzw. selbst zu klären

1. Welche **Marken und Modelle** sind im Einsatzgebiet am häufigsten (z. B. Kfz-Bestand laut Statistik Austria für den Bezirk Feldkirchen)? Danach richtet sich, welche Hersteller wir im Index ergänzen.
2. Was enthalten die QR-Codes von **Renault QRescue** und **Rescue Code**? An echten Fahrzeugen bzw. Aufklebern prüfen.
3. Funktioniert der **Kamera-Scanner** in der als App installierten Version auf echten **iPhones**, und zwar auf den Versionen, die unsere Mitglieder tatsächlich nutzen?
4. Wie viel **Speicher** braucht der Komplett-Download in Euro RESCUE? In der App unter Optionen nachsehen.
5. **Bliksund CRS:** Sind die Preise netto oder brutto, gelten sie pro Gerät, und welche Berechtigung braucht man für die österreichische Kennzeichenabfrage? Beim Anbieter nachfragen.
6. **Busbetreiber** in Kärnten (z. B. Postbus, Kärntner Linien): Bekommen wir Rettungsunterlagen nach ISO 17840-2 für ihre Fahrzeuge?
7. **Motorräder und E-Roller:** Gibt es Quellen bei einzelnen Herstellern? Eine zentrale Quelle haben wir nicht gefunden.
8. **§ 71 K-FWG 2021** im RIS im Wortlaut nachlesen (das RIS war bei der Recherche nicht erreichbar). Wichtig für den Vermerk „wer hat die Kennzeichenabfrage geöffnet“.
9. Haben ResQTools (Mopius) oder der OÖ LFV eine Vereinbarung mit Euro NCAP? Das wäre ein Vorbild für Österreich.

---

## 8. Quellen (alle abgerufen am 2026-11-28)

**Euro NCAP / Euro RESCUE**
1. ÖBFV, Richtlinie/Info E-20 V5.0, Stand 03.12.2024 (Kap. 11.4, S. 41–43): https://www.bundesfeuerwehrverband.at/wp-content/uploads/2026/10/E-20-Info_2024.pdf
2. Euro RESCUE im App Store (Version 2.2.6, Versionsverlauf, Datenschutz): https://apps.apple.com/at/app/euro-rescue/id1516807765
3. Euro RESCUE bei Google Play (com.euroncap.rescue): https://play.google.com/store/apps/details?id=com.euroncap.rescue
4. Euro RESCUE Web-App (Header selbst geprüft; version.json): https://rescue.euroncap.com/ · https://rescue.euroncap.com/version.json
5. CTIF, Desktop-Version von Euro Rescue (26.03.2024): https://ctif.org/news/euro-ncap-ctif-releases-online-desktop-version-euro-rescue-app
6. CTIF, „1.2 million users can't be wrong“: https://www.ctif.org/news/12-million-users-cant-be-wrong-download-euro-ncap-ctif-euro-rescue-app
7. CTIF, Lkw und Busse in Euro Rescue (07.01.2025): https://ctif.org/news/rescue-sheets-trucks-and-buses-are-now-integrated-eurorescue-app
8. FF Walding, Wiki Rettungskarten: https://wiki.feuerwehr-walding.at/doku.php?id=ausbildung:ausbildungsunterlagen:verkehrsunfall:rettungskarten
9. Euro NCAP, Rescue & Extrication Protocol v1.1: https://cdn.euroncap.com/cars/assets/euro_ncap_protocol_post_crash_v11_83a7d345b4.pdf
10. Euro NCAP, PC 101-1 Rescue Sheet Guidelines v2.2: https://cdn.euroncap.com/cars/assets/pc_101_1_rescue_sheet_guidelines_v22_7c8ac92f40.pdf
11. Euro NCAP, TB 002 Application Area and Official Languages: https://cdn.euroncap.com/cars/assets/tb_002_euro_ncap_application_area_and_official_languages_v12_9340b466c0.pdf
12. Euro NCAP, Terms & Conditions: https://www.euroncap.com/terms-conditions/
13. Digital Delight (Deloitte Digital für Euro NCAP, 17.07.2025): https://digitaldelight.be/digital-transformation-at-euroncap-setting-the-standard-for-automotive-safety/
14. Euro NCAP, Österreich wird Mitglied (20.01.2022): https://www.euroncap.com/press-media/euro-ncap-welcomes-new-member-austria/
15. Euro NCAP, Start der Rescue-App (17.06.2020): https://www.euroncap.com/press-media/pressmeddelanden/euro-ncap-improves-tertiary-safety-by-introducing-a-mobile-app-for-first-responders-in-europe/
16. ResQTools im App Store: https://apps.apple.com/at/app/resqtools/id6753298872

**Österreich: Kennzeichenabfrage, ÖBFV, Landesverbände**

17. § 47 KFG 1967: https://www.jusline.at/gesetz/kfg/paragraf/47
18. ÖBFV, Technische Fahrzeugdaten per Kennzeichenabfrage (13.11.2020): https://www.bundesfeuerwehrverband.at/2020/11/13/technische-fahrzeugdaten-per-kennzeichenabfrage/
19. feuerwehrapp.at, Startseite und öffentliche Anmeldeseite (ohne Anmeldung): https://www.feuerwehrapp.at/
20. feuerwehrapp.at, Anleitung v3 (18.11.2020): https://www.feuerwehrapp.at/int/anleitung_v3.pdf
21. LFV Burgenland, Kennzeichenabfrage erweitert (09.04.2021): https://www.lfv-bgld.at/index.php/news-termine/aktuelles/kennzeichenabfrage-erweitert
22. OÖ LFV, Webinar Kennzeichenabfrage (23.02.2021): https://www.ooelfv.at/downloadcenter/03_Aus_und_Weiterbildung/3.06_Ausbildungs-Webinare_und_Videos/Fuehrungskraefte-Weiterbildung_2021/KDTW_20210223/3.6.018_AU_KDTW_KFZ_Kennzeichenabfrage_20210223.pdf
23. OÖ LFV, FAQ (23.02.2021): https://www.ooelfv.at/downloadcenter/03_Aus_und_Weiterbildung/3.06_Ausbildungs-Webinare_und_Videos/Fuehrungskraefte-Weiterbildung_2021/KDTW_20210223/3.6.020_AID_KDTW_FAQ_20210223.pdf
24. OÖ LFV, FAQ zum Webinar (29.01.2026): https://www.ooelfv.at/downloadcenter/03_Aus_und_Weiterbildung/3.06_Ausbildungs-Webinare_und_Videos/Fuehrungskraefte-Weiterbildung_2026/Fuehrungskraefte-Weiterbildung_Webinar_2026-01-29/3.6.098_AID_FAQs.pdf
25. OÖ LFV, Einsätze mit alternativ betriebenen Fahrzeugen (29.01.2026): https://www.ooelfv.at/downloadcenter/03_Aus_und_Weiterbildung/3.06_Ausbildungs-Webinare_und_Videos/Fuehrungskraefte-Weiterbildung_2026/Fuehrungskraefte-Weiterbildung_Webinar_2026-01-29/3.6.096_AU_Einsaetze_mit_alt_betriebenen_Fahrzeugen_1.pdf
26. ÖBFV Cloud / feuerAUTH, zugelassene Verbände: https://cloud.oebfv.at/

**Kärnten**

27. LFS Kärnten, Lehrgang Technische Rettung (VU) (16.05.2025): https://www.feuerwehr-ktn.at/news/detailansicht/lehrgang-technische-rettung-vu/
28. KLFV, Durchführungsbestimmungen TLP Silber v3: https://www.feuerwehr-ktn.at/fileadmin/KLFV/LFS/TLP/DO_KTN_TLP_Silber_v3.pdf
29. LFS Kärnten, Ausbildungstools des ÖBFV: https://www.feuerwehr-ktn.at/landesfeuerwehrschule/ausbildungstools-des-oebfv/
30. KLFV, LAWZ: https://www.feuerwehr-ktn.at/verband/lawz/
31. KLFV, Feuerwehr-Einsatzinfo FWEI: https://www.feuerwehr-ktn.at/verband/lawz/feuerwehreinsatzorat/
32. KLFV, EDV und IT: https://www.feuerwehr-ktn.at/verband/edv-und-it/
33. KLFV, MP-FEUER eingeführt: https://www.feuerwehr-ktn.at/news/detailansicht/klfv-fuehrt-neue-verwaltungssoftware-mp-feuer-ein/
34. § 71 K-FWG 2021 (Drittseite; RIS war nicht erreichbar): https://gesetzefinden.at/landesrecht/landesgesetze/k-fwg-2021/para-71

**Automobilclubs, Medien, Handbücher**

35. ÖAMTC, Rettungskarte zum Ausdrucken: https://www.oeamtc.at/mitgliedschaft/leistungen/rettungskarte-zum-ausdrucken-was-ist-das-16185316
36. ADAC, Rettungskarte zum Download: https://www.adac.de/rund-ums-fahrzeug/unfall/rettungskarte/
37. Salzburg24, LFV Salzburg zur Rettungskarte (Mai 2026): https://www.salzburg24.at/news/salzburg/pkw-lenker-helfen-sich-dadurch-selbst-dieses-blatt-papier-kann-euer-leben-retten-art-325598
38. CTIF/ÖBFV, Feuerwehr-Einsatzhandbuch „Einsätze an Fahrzeugen“ (2022): https://www.bundesfeuerwehrverband.at/wp-content/uploads/2022/11/A01_20220823_Feuerwehr_Einsatzhandbuch_Fahrzeuge_Interaktiv-Einzelseiten.pdf

**Hersteller**

39. Audi, Rechtliches: https://www.audi.com/de/rechtliches-17121
40. Audi, Informationen zur Unfallrettung: https://www.audi.com/de/informationen-zur-unfallrettung-17123
41. Volkswagen, Rettungsdatenblätter: https://www.volkswagen.de/de/besitzer-und-service/ueber-ihr-auto/kundeninformationen/rechtliches/rescue-data.html
42. Volkswagen, Nutzungsbedingungen: https://www.volkswagen.de/de/mehr/rechtliches/nutzungsbedingungen.html
43. Mercedes-Benz Rettungskarten (inkl. Rechtliche Hinweise; Header selbst geprüft): https://rk.mb-qr.com/de/
44. BMW Group, Rescue Information: https://aos.bmwgroup.com/services/rescue-information/bmw/overview
45. Toyota, Rettungsdatenblätter: https://www.toyota.de/zubehoer-service/fahrzeuginformationen/rettungsdatenblaetter
46. VDA, Rescue and Recovery [nur DE]: https://www.vda.de/en/topics/automotive-industry/standardization-and-technical-standards/rescue-and-recovery
47. Renault Österreich, QRescue: https://www.renault.at/safety/sicherheit-qrescue.html

**Kommerziell und Deutschland**

48. Bliksund, CRS-Preise und Editionen: https://bliksund.com/pricing-comparing-crs
49. MP-FEUER, Lizenzierung Crash Recovery System: https://support.mp-feuer.de/support/solutions/articles/36000241641-lizenzierung-crash-recovery-system
50. Bliksund CRS, Flyer (Jan. 2025): https://www.mpsoft4u-server.de/products/Bliksund_CRS/Bliksund-CRS-Online-Flyer.pdf
51. CTIF, Rescue Code: https://ctif.org/associate-member/rescue-code
52. Leitstelle Lausitz, Rettungskarten-Informationen [nur DE]: https://www.leitstelle-lausitz.de/rettungskarten-informationen-fuer-einsatzkraefte-vor-ort/
53. DAT, Anmeldung SilverDAT FRS [nur DE]: https://Www.dat.de/fileadmin/de/download/Infos_Dateien/23_FRS/01_Anmeldung_zum_SilverDAT-FRS.pdf

**Recht**

54. Osborne Clarke, Linking und Framing nach EuGH (Svensson, BestWater, GS Media, VG Bild-Kunst): https://osborneclarke.com/insights/can-link-frame-third-party-content-without-permission
55. § 41 UrhG: https://www.jusline.at/gesetz/urhg/paragraf/41
56. § 42 UrhG: https://www.jusline.at/gesetz/urhg/paragraf/42
57. § 76c UrhG: https://www.jusline.at/gesetz/urhg/paragraf/76c
58. § 76d UrhG: https://www.jusline.at/gesetz/urhg/paragraf/76d

**Technik**

59. caniuse, BarcodeDetector: https://caniuse.com/mdn-api_barcodedetector
60. WebKit-Fehler zur Kamera in Homescreen-Web-Apps: https://bugs.webkit.org/show_bug.cgi?id=273938 · https://bugs.webkit.org/show_bug.cgi?id=185448 · https://bugs.webkit.org/show_bug.cgi?id=275527
61. WebKit, Speicherregeln ab Safari 17: https://webkit.org/blog/14403/updates-to-storage-policy/ · web.dev, Persistent Storage: https://web.dev/articles/persistent-storage
62. Droid-Life, PDF-Anzeige in Chrome für Android (2025): https://www.droid-life.com/2025/04/25/chrome-on-android-lets-you-open-pdfs-after-all-these-years/
63. Apple Developer Forum, PDF im iframe auf iOS: https://developer.apple.com/forums/thread/649982
64. ISO 17840-1 (Abstract): https://www.iso.org/standard/67246.html · ISO 17840-2: https://www.iso.org/standard/67351.html
65. UITP, Rescue Sheet for Buses: https://www.uitp.org/wp-content/uploads/sites/7/2025/08/EU-RESCUE-SHEET-FOR-BUSES_.pdf
66. kfz.net, Mercedes-Benz und smart serienmäßig mit QR-Code: https://www.kfz.net/allgemein/mercedes-benz-und-smart-serienmaessig-mit-qr-code/
67. Euro NCAP, ÖAMTC wird Partner (2020): https://www.euroncap.com/press-media/euro-ncap-mobilizes-new-partners-to-promote-safer-and-cleaner-mobility-in-europe/
68. Eigene Prüfung des App-Repos (nur gelesen, keine URL): `public/_headers`, `public/sw.js`, `server/app.ts`, `server/rettungskarten.ts`, `data/rettungskarten/*.json`, `docs/RETTUNGSKARTEN.md`. Stand 28./29.11.2026

### Hinweise zur Recherche

- Link-Prüfungen und Größenmessungen: je **1 Anfrage pro Adresse**, ohne Anmeldung.
- **Panne:** Bei einer Stichprobe auf toyota.de hatte ein Prüfskript einen Fehler. Es schickte ca. 5 Minuten lang geschätzt 400–600 einfache Statusabfragen an die Startseite von toyota.de, bis es von Hand gestoppt wurde. Heruntergeladen oder gespeichert wurde dabei nichts. Für künftige automatische Link-Prüfungen gilt deshalb: feste Obergrenze und höchstens 1 Anfrage pro Sekunde und Hersteller (siehe 5.3).
- Nicht geöffnet haben wir die E-20-Beilage V5.0 (ZIP, 25 MB). Sie enthält eventuell weitere Linksammlungen und Erkundungsübungen.
