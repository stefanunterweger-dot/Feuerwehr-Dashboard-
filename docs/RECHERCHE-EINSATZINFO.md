# Recherche: Feuerwehr Einsatz Info in Kärnten – Fahrzeug-Logins, GPS-Ortung und Statusmeldungen

**Für:** FF Sirnitz (Gemeinde Albeck, Bezirk Feldkirchen) – Administration der eigenen Feuerwehr-App
**Stand:** 28.11.2026 (einzelne Quellen am 29.11.2026 nachgeprüft; Kapitel 8 ergänzt am 05.12.2026)
**Grundlage:** ausschließlich öffentlich zugängliche Quellen. Es gab kein Login, es wurden keine Codes ausprobiert und keine internen Schnittstellen mit Daten aufgerufen.

**Bezug Kärnten:** Alles in diesem Bericht gilt für **Kärnten**, sofern es nicht ausdrücklich als **[nicht Kärnten]** markiert ist. Vergleiche mit anderen Bundesländern oder mit Deutschland stehen nur zur Einordnung da und dürfen nicht auf Kärnten übertragen werden.

**Legende:**

| Kennzeichen | Bedeutung |
|---|---|
| **(A)** | So ist es heute in Kärnten |
| **(B)** | Offiziell angekündigt oder geplant |
| **(C)** | Einschätzung, also eine Folgerung aus den Quellen und kein belegter Fakt |
| sicher / wahrscheinlich / unsicher | Wie gut die Aussage belegt ist |
| [n] | Nummer der Quelle in Kapitel 7 |

---

## 1. Kurzfassung

1. **(A · sicher)** **Was es ist:** Feuerwehr Einsatz Info (FWEI) unter feuerwehr.einsatz.or.at ist die Kärntner Instanz einer ursprünglich Salzburger Community-Software.
   - Betreiber und Projektträger ist seit Jänner 2020 der Kärntner Landesfeuerwehrverband (KLFV) [1][6][12].
   - Einen kommerziellen Hersteller gibt es nicht. Der Server analytics.team122.at ist nur die Besucherstatistik (Matomo) des gemeinnützigen Vereins Team122 [2][4][41].
2. **(A · sicher)** **Fahrzeug-Logins:** Die GPS-Position kommt in Kärnten vom **Tablet oder Smartphone im Fahrzeug**, das mit einem eigenen Fahrzeug-Login angemeldet ist. Vom Funkgerät kommt sie nicht [9][13][5].
   - Andere sehen die Fahrzeuge auf der Karte in der Ebene „Fahrzeuge“. Das ist `dl.fzg`, und es ist in unserer Konfiguration schon eingeschaltet [3][4].
   - Den Fahrzeug-Login beantragen Kommandant oder Stellvertreter über ein Formular. „FF Sirnitz“ steht dort in der Auswahlliste [14].
3. **(A · sicher)** **Statusmeldungen gibt es in Kärnten bereits**, und zwar im **Testbetrieb mit freiwilliger Freischaltung auf Antrag** [18][16].
   - Grundlage ist der Arbeitsbehelf „Statusmeldesystem Leitstellenverbund Kärnten“, Version 1.1 vom 03.04.2025. Dazu gibt es seit 29.10.2025 ein eigenes Antragsformular [18][16][19].
   - Die Status gehen **direkt in das Einsatzleitsystem der LAWZ** (eurofunk ELDIS 3) [18][32].
   - Ein falscher Status kann dazu führen, dass eine andere Feuerwehr alarmiert wird [18].
4. **(A · sicher)** **Kärntner Statuskatalog:** 1, 2, 3, 4, 5, 6, 7 und **11 (= Sprechwunsch)** [18][4].
   - Er ist **nicht** das deutsche FMS und **nicht** das Schema eines anderen Bundeslands. In Kärnten bedeutet Status 5 „Am Einsatzort (im Einsatz)“.
5. **(B · sicher)** **Angekündigt** ist:
   - Nach dem Testbetrieb soll eine **Richtlinie** folgen. Ein Datum gibt es nicht [18].
   - Der Digitalfunk BOS kommt in Kärnten „ab 2028“ [37].
   - **Nicht angekündigt** ist ein Status oder GPS über Digitalfunk (TETRA) für Kärntner Feuerwehren [35][36][37].
   - Die Termine für die Statusfunktion haben sich seit 2020 mehrfach verschoben [7][33][18].
6. **(A/C · wahrscheinlich)** **Unser eingebetteter Live-Login sieht voraussichtlich keine Status.**
   - Laut Programmcode der Web-App sind die Statusanzeigen an eigene Berechtigungen gebunden, die nur das FWEI-Support-Team vergibt [4].
7. **(C · sicher als Regel)** **Was wir nie tun sollten:**
   - Einen Fahrzeug-Login in die App oder auf einen Monitor einbauen. Dann wird das Fahrzeug-Tablet abgemeldet und sendet weder GPS noch Status [13][17].
   - Eigene Status-Tasten bauen oder interne FWEI-Schnittstellen anzapfen [18][4].
8. **(A · sicher) / (C)** **Achtung Sicherheit:**
   - Die Anmeldung per Login-Code ist seit 2021 offiziell **abgekündigt**, und der frühere Login-Code ist seitdem **das Passwort** des Accounts [13][4].
   - Unser aktueller Code steht im **öffentlichen** GitHub-Repository der App (siehe Kapitel 5.4). Wir sollten ihn als bekannt ansehen und beim FWEI-Support einen neuen Zugang anfordern.

---

## 2. Was ist Feuerwehr Einsatz Info in Kärnten?

### 2.1 Betreiber, Herkunft, Zweck

- **(A · sicher) Wer betreibt das System:**
  - feuerwehr.einsatz.or.at ist laut eigener Darstellung „ein Service des Projektteams Kärnten mit Unterstützung des Salzburger feuerwehreinsatz.info unter der Projektträgerschaft des Kärntner Landesfeuerwehrverbandes“ [7].
  - Im Impressum steht der Landesfeuerwehrverband Kärnten, Rosenegger Straße 20, 9020 Klagenfurt. Support: support@einsatz.or.at [6][1].
- **(A · sicher) Geschichte in Kärnten:**

  | Zeitpunkt | Ereignis |
  |---|---|
  | Frühjahr 2016 | Eine Projektgruppe startet |
  | Ende 2016 | Pilot im Bezirk Spittal |
  | ab März 2017 | Kooperation mit dem KLFV und Nutzung in ganz Kärnten |
  | seit Jänner 2020 | Der KLFV ist Projektträger und zahlt die Server [8][12][26] |

- **(A · sicher) Herkunft der Software:** Sie ist dieselbe wie beim Salzburger Mutterprojekt (Verein Team122), läuft aber physisch getrennt [7][41].
  - Die Kärntner Instanz ist auf Kärnten eingestellt: Kartenausschnitt Kärnten, Landes-GIS KAGIS, Objektdatenbank kaernten.objektdatenbank.at [3][5].
  - **[nicht Kärnten]** feuerwehreinsatz.info ist der Salzburger Server, feuerwehreinsatz.at der Server der übrigen Bundesländer [20].
- **(A · sicher) Woher die Einsatzdaten kommen:**
  - Seit LAWZ 3.0 (Mai 2019) schickt das Einsatzleitsystem der LAWZ eine Alarm-Mail mit festen Koordinaten an FWEI. Die Ortsanzeige ist damit dieselbe wie beim Disponenten [10][7].
  - Seit 2020 liefern über den Leitstellenverbund auch die Leitstellen Klagenfurt und Villach [12].
- **(A · sicher) Wichtiger Grundsatz des KLFV:** FWEI „ersetzt keinesfalls die Kontaktaufnahme mit der LAWZ und Rückmeldung an diese“ [26].
- **(A · sicher) Verbreitung, Stand März 2023:**

  | Kennzahl | Wert |
  |---|---|
  | Teilnehmende Feuerwehren | 377 (87 %) |
  | Fahrzeug-Logins | 353 |
  | Sonder-Logins | 134 |
  | Benutzer | 864 [7] |

  Neuere Zahlen sind nicht öffentlich.
- **(A · sicher) Bezirk Feldkirchen:** FWEI ist auch hier im Einsatz.
  - Die FF Feldkirchen erhält die Einsatzdetails über FWEI auf mobile Endgeräte und pflegt die Daten der Objekte mit Brandmeldeanlage in FWEI ein [40].
  - Die FF Glanhofen nutzt seit 2017 Tablets für die Einsatz-App [39].
- **(A · sicher) Nicht verwechseln mit der öffentlichen Einsatzübersicht:** alarmierungen.feuerwehr-ktn.at gibt der KLFV bzw. die LAWZ heraus. Sie läuft ohne Login und auf derselben Plattform [30].
  - Ihre Spalte „Status“ zeigt nur „laufend“ oder „beendet“, keine Fahrzeugstatus.
  - Die Daten sind zeitverzögert und vereinfacht, die Seite ist kein Warnmedium [30].

### 2.2 Zugänge (Logins) in Kärnten

| Login | Wofür | Beleg |
|---|---|---|
| Mannschafts-Login (`ff<EDV-Nr>`) | Einsatzinfo für Mitglieder. Ein Einsatz bleibt standardmäßig 4 h sichtbar, Einsätze aus dem Leitstellensystem bis zum Abschluss | [7][13][3][4] (A · sicher) |
| Kommando-Login (`kdo-ff<EDV-Nr>`) | Einsätze bis 3 Monate sichtbar, Einsätze und Übungen anlegen | [7][13] (A · sicher) |
| Fahrzeug-Login (`<taktischer Name>-ff<EDV-Nr>`, z. B. `tlfa4000-ff12345678`) | Für Fahrzeuge mit Tablet. Zeigt die Position des Fahrzeugs auf der Einsatzkarte. **Nur eine Anmeldung gleichzeitig** | [7][13] (A · sicher) |
| Dienststellen-Login (Rüsthaus) | Gerät im Rüsthaus für die Einsatzübernahme beim Statusmeldesystem | [18] (A · sicher) |
| Funktionärs-Login (GFK/AFK/BFK/LFK) | Für Funktionäre | [7] (A · sicher) |
| Leitstellen-, Abschnitts- und Bezirks-Logins (LAWZ, BAWZ, Florianstationen) | Gilt jeweils nur für **ein** Endgerät | [7][17] (A · sicher) |

Ergänzungen zur Tabelle:

- **(A · sicher) Sonder-Logins im Bezirk Feldkirchen:** Im Antragsformular stehen unter anderem „BAWZ Feldkirchen“, „Bezirk Feldkirchen“ und die Abschnitte Feldkirchen-Ossiachersee, Gurktal und Oberes Gurktal [17].
- **(A · sicher) Benutzername und Passwort statt Login-Code:** Seit Juli 2021 meldet man sich mit Benutzername und Passwort an.
  - Der frühere Login-Code „wird in Zukunft als Passwort verwendet“ [13].
  - Die Anmeldung per Login-Code wurde abgekündigt. In der Admin-Maske der heutigen Web-App steht beim Feld „Login-Code“: „ACHTUNG: Soll nicht mehr verwendet werden.“ [13][4]
- **(A · sicher) Gerätefreischaltung:** Im Code gibt es eine neue „Gerätefreischaltung“, sie steht aber „derzeit im Testbetrieb“.
  - In der Kärntner Instanz ist sie im Login-Dialog ausgeblendet. Sichtbar sind nur „E-Mail / Passwort“ und „Login-Code“ [4][2].
- **(A · sicher) Monitore im Rüsthaus:** Die offizielle Kärntner Anleitung sieht Benutzername und Passwort mit „Login dauerhaft speichern“ und einem Sitzungsnamen vor. Ein solcher Login bleibt 3 Jahre gültig [20][24].

### 2.3 Kartenebenen und unsere Ansichts-Konfiguration (`c=`)

Das ist unsere aktuelle Konfiguration:
`c={map:{tl:opho,z:17,az:1,dl:{wts:1,fzg:1,BMA:1,DEF:1,HWS:1,HSL:1,PHO:1,SLK:1,KNG:1,OIL:1,WAS:1,INF:1,DEB:1,NOT:0,OBB:0,STK:0},om:1,gps:1,lm:1,pb:1,ob:1,zb:1},mo:{wd:6,to:0},qsw:0}`

Die Bedeutungen stammen aus dem öffentlich ausgelieferten Code der **Kärntner** Instanz (Karteneinstellungen und `map.config.js`) [3][4][5].

**Karten-Grundeinstellungen**

| Schlüssel | Unser Wert | Bedeutung | Sicherheit |
|---|---|---|---|
| `map.tl` | `opho` | Kartenvorlage „Orthofotos mit Overlay“ (basemap.at-Luftbild 30 cm plus Beschriftung). Andere Werte: `base` (Basemap), `gray` (Basemap grau mit Höhenlinien), `oph` (Orthofoto ohne Beschriftung), `osm` (OpenStreetMap) | sicher [3] |
| `map.z` | `17` | Zoomstufe (wählbar 10–18) | sicher [4] |
| `map.az` | `1` | „Adaptiver Zoom“: Je nach Bebauungsdichte am Einsatzort zoomt die Karte automatisch etwas heraus (0 = aus) | sicher [4] |
| `map.om` | `1` | Übersichtskarte (0 Standard, 1 sichtbar, 2 versteckt) | sicher [4] |
| `map.gps` | `1` | Button „GPS“ einschaltbar (0 aus, 2 sofort aktiv) | sicher [4] |
| `map.lm` | `1` | Button „Layer auswählen“ | sicher [4] |
| `map.pb` | `1` | Button „PDF generieren“ | sicher [4] |
| `map.ob` | `1` | Button „Externe Anwendungen“ (Google Maps, Google Navigation, Google Earth, KAGIS, PDF) | sicher [3][5] |
| `map.zb` | `1` | Zoom-Buttons +/− | sicher [4] |
| `mo.wd` | `6` | Mosaik-Ansicht: höchstens 6 Einsätze gleichzeitig (2/4/6/8) | sicher [4] |
| `mo.to` | `0` | Zeitlimit der Mosaik-Ansicht: „Keine Einschränkung“ (sonst 1–240 min) | sicher [4] |
| `qsw` | `0` | „Schnellstart Fenster“ (Karteneinstellungen): 0 = deaktiviert, 1 = aktiviert (Standard). Beim Kommando-Login sonst bei jedem Öffnen über der Karte (Letzte Einsätze, Neuen Einsatz anlegen …). Die App ergänzt es beim Ausliefern auch bei schon gespeicherten Links | sicher [4] |

**Daten-Ebenen (`dl.*`, 1 = ein, 0 = aus)**

| Kürzel | Unser Wert | Bedeutung | Sicherheit |
|---|---|---|---|
| `wts` | 1 | „Wasserkarte“: Wasserentnahmestellen bzw. Hydranten mit Zustand (verwendbar, eingeschränkt usw.) | sicher [4][5] |
| `fzg` | 1 | „Fahrzeuge“: GPS-Positionen der Fahrzeug-Logins | sicher [4][5] |
| `BMA` | 1 | Kategorie der Objektdatenbank Kärnten, sehr wahrscheinlich **Brandmeldeanlagen** | wahrscheinlich [22][11] |
| `DEF` | 1 | Kategorie der Objektdatenbank, vielleicht Defibrillatoren | unsicher (Einschätzung) |
| `HSL` | 1 | Kategorie der Objektdatenbank, vielleicht Hubschrauberlandeplätze | unsicher (Einschätzung) |
| `PHO` | 1 | Kategorie der Objektdatenbank, vielleicht Photovoltaik-Anlagen | unsicher (Einschätzung) |
| `SLK` | 1 | Kategorie der Objektdatenbank, vielleicht Schlüsselsafe bzw. Schlüsselkasten | unsicher (Einschätzung) |
| `OIL` | 1 | Kategorie der Objektdatenbank, vielleicht Öl (Ölsperren/Material) | unsicher (Einschätzung) |
| `OBB` | 0 | Kategorie der Objektdatenbank, vielleicht ÖBB/Bahn | unsicher (Einschätzung) |
| `HWS`, `KNG`, `WAS`, `INF`, `DEB` | 1 | Kategorien der Objektdatenbank, Bedeutung **nicht belegt** | – |
| `NOT`, `STK` | 0 | Kategorien der Objektdatenbank, Bedeutung **nicht belegt** | – |

**Wichtig zu den Kürzeln der Objektdatenbank (A · sicher):**

- Die Kürzel sind Kategorien der Objektdatenbank Kärnten. Ihre vollen Namen schickt der Server erst **nach dem Login**, im öffentlichen Code stehen sie nicht [4][5].
- Kategorien legt jede Feuerwehr selbst an und gibt sie für Nachbarfeuerwehren frei [20][22]. Die Liste zeigt also, welche Kategorien der FF Sirnitz zur Verfügung stehen.
- **Selbst nachsehen:** eingeloggt in FWEI unter Einstellungen → Karteneinstellungen → Daten-Layer. Dort steht zu jedem Kürzel der volle Name.

**Weitere Schlüssel, die wir setzen könnten (A · sicher)** [3][4]:

| Schlüssel | Bedeutung |
|---|---|
| `map.fgi` | „Fahrzeuge verfolgen bei unbekanntem Einsatzort“. Benötigt die internen Benutzer-IDs der Fahrzeug-Accounts, mit „-“ getrennt |
| `map.ov` | Linie vom Feuerwehrhaus zum Einsatzort |
| `map.cz` | Größe der Bedienelemente (0.5–2.0), praktisch für Touch und Monitor |
| `map.dlz` | Ab welcher Zoomstufe Objektdaten erscheinen (Standard 14) |
| `at` | „Timeout aktueller Einsatz“ (Standard 240 min). Gilt nur für Einsätze ohne Status aus dem Leitstellensystem |
| `iw` | Info-Screen-Webseite (nur HTTPS), die erscheint, solange kein Einsatz ansteht |
| `map.sta` | Nur für Fahrzeug-Geräte: nach wie vielen Sekunden das GPS-Senden automatisch startet. Für eine reine Anzeige ohne Bedeutung |

---

## 3. Fahrzeug-Logins und GPS-Ortung

### 3.1 So funktioniert es (A · sicher)

- **Seit wann:** GPS-Ortung von Einsatzfahrzeugen gibt es in Kärnten seit **Jänner 2019**.
  - Nötig sind ein „GPS-fähiges Endgerät mit Mobilen Daten (Einsatztablet)“ und eine „gesonderte Fahrzeug-Freischaltung durch das FWEI-Admin Team“ [9].
  - Zweck laut KLFV: Wenn der Einsatzort unklar ist, kann man im Rüsthaus am Monitor dem ersten Fahrzeug folgen [9].
- **Technisch** ist ein „Fahrzeug“ ein eigener Benutzer-Account mit eingeschaltetem GPS-Tracking.
  - Das Gerät im Fahrzeug sendet über die Standortfunktion des Browsers bzw. der FWEI-App nur Breite, Länge und Genauigkeit [5].
  - Die offiziellen FWEI-Apps für Android und iOS gelten gemeinsam für Salzburg und Kärnten. Den Kärntner Server wählt man in den App-Einstellungen, und die Apps zeigen die Web-App an [42][43][5].
  - Gesendet wird, wenn sich das Gerät mindestens 25 m bewegt hat oder 60 s vergangen sind. Geprüft wird alle 5 s [5].
- **Kein Funkgerät:** Die Position kommt **nicht vom Funkgerät.** Die Kärntner Feuerwehren funken heute analog, und im Programmcode gibt es keine Anbindung an Digitalfunk-Geräte [25][27][5].
- **Wer entscheidet:** Der Fahrzeugkommandant entscheidet bei jedem Einsatz, ob der Standort weitergeleitet wird [9]. Am Gerät gibt es dafür „GPS Status freigeben“ bzw. „GPS Status stoppen“ [5].
- **Datenschutz:** Personenbezogene Daten werden laut KLFV nicht erfasst [9].
- **Eine Anmeldung pro Fahrzeug-Login (A · sicher):**
  - Begründung: „damit gewährleistet werden kann, dass die GPS-Daten nur von einem Endgerät gesendet werden können“ [13].
  - Wortlaut in einem Kärntner Formular: „Versucht man sich mit einem zweiten Gerät anzumelden, wird man automatisch am vorherigen Gerät abgemeldet.“ [17]
- **Dauerhaft senden (A · sicher / wahrscheinlich):**
  - Auf der Kärntner Supportseite liegt seit 10.02.2024 eine Anleitung für die Android-„GPS-Service App“. Sie überträgt die Fahrzeugposition dauerhaft, auch wenn das Tablet gerade nicht aktiv ist [23].
  - Die Anleitung und der Download stammen vom Salzburger Team, den Begleittext hat das Support-Team Kärnten verfasst [23][44].
  - Dass sie in Kärnten angeboten wird, ist sicher. Dass sie offiziell voll unterstützt wird, ist wahrscheinlich.

### 3.2 Was man auf der Karte sieht (A · sicher)

- **Marker:** Die Ebene **„Fahrzeuge“** (`dl.fzg`) zeigt jedes sendende Fahrzeug als Marker mit seinem **GPS-Namen** in der eingestellten **GPS-Farbe** [5].
- **Popup:** Klickt man auf ein Fahrzeug, erscheinen:
  - die Uhrzeit der letzten Position und die „Abweichung: X m“
  - „Öffnen mit …“ (Google Maps, Google Navigation, KAGIS)
  - die **gefahrene Spur** als Linie [5]
- **Aktualität:**

  | Zeit seit letzter Position | Anzeige |
  |---|---|
  | bis 3 min | aktiv |
  | 3 bis 30 min | „inaktiv“ bzw. ausstehend |
  | danach | Das Fahrzeug verschwindet von der Karte [5] |

- **Verfolgen:** Im GPS-Menü kann man „<Name> Position verfolgen“ wählen [5].
- **Kein Status am Fahrzeug:** Marker und Popup zeigen **keinen Fahrzeugstatus**. GPS-Ortung und Statusmeldung sind getrennte Funktionen [5].
  - Der Arbeitsbehelf zum Statusmeldesystem erwähnt GPS nicht. Es gibt also keinen automatischen Status bei Ankunft und kein Geofencing [18].
- **Wer sieht die Fahrzeuge:**
  - Nur Logins, bei denen das Admin-Team „Darf GPS-Positionen sehen“ gesetzt hat, mit den Stufen Keine, Nur Haupt-Feuerwehr oder Alle Feuerwehren [4].
  - Laut KLFV sieht die Position „jeweils die eigene Feuerwehr“ [9].
  - Ob **unser** eingebetteter Login dieses Recht hat, ist öffentlich nicht feststellbar.

### 3.3 Voraussetzungen und Antrag (A · sicher)

- **Formular „Aktivierungsanfrage für Fahrzeuge“** [14]:
  - Ausfüllen dürfen nur der Kommandant oder sein Stellvertreter.
  - Erforderlich ist die dienstliche KLFV-E-Mail-Adresse (OFK/BTFK/BF). Private Adressen werden nicht akzeptiert.
  - Mehrere Fahrzeuge kann man mit Beistrich getrennt eintragen. „FF Sirnitz“ steht in der Feuerwehrliste.
- **Voraussetzungen** [14][29]:
  1. FWEI ist für die Feuerwehr aktiviert.
  2. Bei Neufahrzeugen ist die „Meldung der Indienststellung“ an die LAWZ erfolgt.
  3. Ein mobiles Gerät mit GPS und Internet ist vorhanden.
- **Neuer Fahrzeugname:** Für eine Umbenennung, etwa beim Fahrzeugtausch, gibt es das Formular „Fahrzeugumbenennung“ [15].
- **Praxis-Hinweis (A · sicher):**
  - Am 14.07.2026 brannte das Rüsthaus der FF Lieserhofen (Bezirk Spittal) ab. Ursache war laut ORF ein elektrischer Defekt beim Laden eines Tablets im Löschfahrzeug, das dauerhaft am 230-V-Netz hing [38].
  - Beim Verband wurde eine Arbeitsgruppe eingerichtet [38]. FWEI wird im Bericht nicht genannt.
  - Für dauerhaft geladene Fahrzeug-Tablets lohnt sich der Blick auf eine sichere Ladelösung.

### 3.4 Zum Vergleich – **[nicht Kärnten]**

- **[nicht Kärnten – Salzburg, gleiche Software]** Dort hat der Fahrzeug-Login Kommando-Rechte und zeigt Einsätze 12 h. Auf der Karte stehen Kurznamen (KDO, TANK, LF1) [47].
  - Für Kärnten ist nichts davon belegt.
  - In Kärnten sind die Benutzernamen anders aufgebaut [13], und der Kärntner FAQ-Wert „12 h“ ist veraltet: Er stammt aus 2017, aktuell gelten 4 h [20][7][3].

---

## 4. Statusmeldungen

### 4.1 Heute ohne Statusmeldesystem: Sprechfunk (A · sicher)

- **Funk heute:** Kärntner Feuerwehren funken **analog** [27][28].

  | Kanal | Verwendung |
  |---|---|
  | 1 | Abschnitts- bzw. Arbeitskanal |
  | 2 | Bezirks- und Alarmierungskanal, Verbindung zur LAWZ mit ca. 3 s Rufton |
  | 3 | Landesweiter Arbeitskanal |

- **Meldepflicht:** „Jede Ausfahrt zu einem Einsatz ist der LAWZ zu melden“, ebenso nicht einsatzbereite Fahrzeuge oder Geräte. Gemeldet wird per Sprache [27].
- **Kein Zahlenschema im Funk:** In den Kärntner Ausbildungsunterlagen gibt es kein Statusschema mit Nummern (2014 bis 2025) [27][28].
- **Wer setzt heute den Status:** Bisher setzt der **Disponent** nach der Funkmeldung den Status im Einsatzleitsystem [18].

### 4.2 Heute: Statusmeldesystem über FWEI im Testbetrieb (A · sicher)

**Offizielle Grundlage**

- KLFV-Arbeitsbehelf „Statusmeldesystem Leitstellenverbund Kärnten“, **Version 1.1 vom 03.04.2025**, seit 09.12.2025 auf einsatz.or.at [18][19].
  - Frühere Versionen: 0.8 vom 08.04.2024 bis 1.0 vom 31.10.2024.
  - Erstellt von Martin Tidl (2020 als Teil der operativen Leitung des LAWZ-3.0-Leitstellenverbunds genannt) und Christoph Feistritzer (Support-Team Kärnten von FWEI) [18][33][44].
  - Das Dokument kommt also gemeinsam von LAWZ und FWEI.
- Der Arbeitsbehelf „wird während des Testbetriebs weiterentwickelt“. Nach dem Testzeitraum soll eine **Richtlinie** folgen. Kontakt: alarmierung@feuerwehr-ktn.at [18].
- **Herkunft:** Schon die Ausschreibung zu LAWZ 3.0 hatte verlangt, dass Feuerwehren über eine Webanwendung Einsätze übernehmen und an das Einsatzleitsystem zurückmelden können. Dafür wurde FWEI weiterentwickelt [18].

**Freischaltung heute**

- Formular „Aktivierungsformular für Statusmeldefunktion für Fahrzeuge“, veröffentlicht am 29.10.2025, zuletzt geändert am 28.01.2026 [16][19].
- Gilt nur für **bereits vergebene Fahrzeug-Logins**. Ausfüllen dürfen Kommandant oder Stellvertreter, mit OFK-, BTFK- oder BF-Adresse vom KLFV.
- Pflicht ist eine Lesebestätigung: „…dass der Arbeitsbehelf gelesen wurde und mir bewusst ist, dass ein falscher Status erhebliche Auswirkungen auf Alarmierungen hat.“
- „FF Sirnitz“ steht in der Liste [16].
- Danach muss die **LAWZ die Einsatzmittel im Einsatzleitsystem freigeben** [18].
- Der Weg führt also in **drei Schritten** dorthin:
  1. Fahrzeug-Login beantragen [14]
  2. Statusfunktion beantragen [16]
  3. LAWZ gibt frei [18]

**Wohin die Status gehen**

- Direkt in das Einsatzleitsystem des Leitstellenverbunds Kärnten (eurofunk **ELDIS 3**, bei der LAWZ seit 07.05.2019) [18][32][7].
  - Auch eurofunk schreibt, dass über feuerwehreinsatz.info Statusmeldungen und Rückmeldungen an ELDIS 3 gehen können [34]. Dass sich das auf Kärnten bezieht, ist wahrscheinlich, steht dort aber nicht ausdrücklich.
- Jeder Status wird mit Zeitstempel erfasst und in die Einsatznachbearbeitung übernommen [18].
- Die Leitstelle **kann Status nicht in Echtzeit prüfen**. Ein falscher Status kann die Disposition beeinflussen und eine weitere oder andere Feuerwehr auslösen. Die Verantwortung liegt bei der Feuerwehr [18].
- Bei Teilnehmern am Statusmeldesystem ändert die Leitstelle den Status grundsätzlich nicht selbst [18].

**Kärntner Statuskatalog** (Arbeitsbehelf Tabelle 4.1, deckungsgleich mit der Konfiguration im Kärntner FWEI-Code) [18][4]

| Status | Fahrzeug-Login | Dienststellen-Login (Rüsthaus) | danach erlaubt |
|---|---|---|---|
| **1** | Einsatzbereit über Funk (Ausfahrt ohne Einsatz in Reichweite: Übung, Tanken, Besorgung …) | Feuerwehr über Funk erreichbar | 1, 2, 3, 6, 11 |
| **2** | Einsatzbereit auf der Wache | Feuerwehr einsatzbereit | 1, 2, 3, 6, 11 |
| **3** | Einsatzauftrag übernommen (rückt aus) | Einsatzübernahme bestätigt | 2, 3, 4, 5, 7, 11 |
| **4** | Am Einsatzort (einsatzbereit für Folgeeinsatz) | nicht vorgesehen | 4, 5, 6, 7, 11 |
| **5** | Am Einsatzort (im Einsatz gebunden) | nicht vorgesehen | 4, 5, 6, 7, 11 |
| **6** | Nicht einsatzbereit (**Bemerkung ist Pflicht**) | Feuerwehr nicht einsatzbereit | 2, 6, 11 |
| **7** | Abrücken vom Einsatz | Feuerwehr empfangsbereit für Folgeeinsatz | 1, 2, 3, 6, 7, 11 |
| **11** | Sprechwunsch | Sprechwunsch an die Leitstelle | immer |

Was nicht erlaubt ist, ist im Menü ausgegraut [18][4].

**Bedienung laut Arbeitsbehelf** [18]

- **Wo:** In der Einsatzinfo zeigt eine Schaltfläche **rechts unten** immer den aktuellen Status. Darüber öffnet sich „Status setzen“. Das ist in der Web-App selbst eingebaut, nicht nur in einer eigenen App [5].
- **Kein Netz:** Blinkt die Schaltfläche **gelb**, fehlt das Netz. Die Status werden dann mit dem echten Zeitpunkt nachgesendet.
- **Wann:**
  - Status gibt es nur zu Einsätzen und Übungen, die der **Leitstellenverbund** alarmiert hat.
  - Bei selbst angelegten Einsätzen ist nur Status 1 oder 6 zu verwenden.
- **Sprechwunsch (11):** Er ersetzt den Rufton. Das Gespräch selbst läuft weiter **per Funk auf Kanal 2**.
  - Abmelden von Fahrzeugen geht über den Status, Lagemeldungen gehen über „Rückmeldung zum Einsatz“.
  - Geräteausfälle meldet man per Funk oder Telefon.
- **„Rückmeldung zum Einsatz“:** Text an die Leitstelle, höchstens 160 Zeichen. Löst dort keine Signalisierung aus.
- **„Bemerkung zum Einsatzmittel“:** eine pro Fahrzeug, mit der Option „bei nächster Status 2 Meldung löschen“.
- **Dienststellen-Login im Rüsthaus:** Das erste Mitglied bestätigt mit Status 3 die Übernahme, noch bevor ein Fahrzeug ausrückt, und setzt dann Status 7, damit Folgeeinsätze möglich sind. Das ersetzt die Abfrage des Einsatzbefehls per Funk.
- **Typische Abläufe:**

  | Login | Ablauf |
  |---|---|
  | Fahrzeug | 3 → 4 oder 5 → 7 → 2 |
  | Dienststelle | 3 → 7 → … → 2 |

- **Einsatzliste:** Ein grüner Punkt heißt, dass Status 3 schon gesendet wurde.
- **„Alarmierte Einheiten“:** Status aller alarmierten Feuerwehren und Fahrzeuge, solange der Einsatz läuft.
- **Kleiner Fehler im Arbeitsbehelf:** Abschnitt 7.3.1 nennt beim Abrücken „Status 1“. Tabelle und Programm erlauben nach Status 4 aber gar keinen Status 1.
  - Gemeint ist sehr wahrscheinlich **Status 7** (wahrscheinlich).
  - Beim Support nachfragen, siehe Kapitel 6.

**Wer sieht Status? Wichtig für unseren Live-Tab**

- **Offiziell (A · sicher):** Laut Arbeitsbehelf sieht man Status nur an zwei Stellen [18]:
  1. am jeweiligen Fahrzeug- oder Dienststellen-Login rechts unten
  2. während eines laufenden Einsatzes unter „Alarmierte Einheiten“. Nach Einsatzende verschwindet der Status dort.
- **Laut Programmcode der Web-App (A · wahrscheinlich, nur die Browserseite geprüft)** [4]:
  - „Alarmierte Einheiten“ erscheint erst ab Berechtigungsstufe **Kommando** und nur bei Einsätzen aus dem Leitstellensystem.
  - Eine Seite „Statusübersicht Einsatzmittel“, die monitortauglich und live ist, gibt es nur mit dem Account-Recht „Status Seite“. Bei neuen Accounts steht es auf „Keine“.
  - Eine dauerhafte Statusübersicht für normale Logins beschreibt die Kärntner Doku nicht.
- **Folgerung (C · wahrscheinlich):** Ein eingebetteter Mannschafts-Login zeigt **keine Status**, solange das FWEI-Team kein zusätzliches Recht freischaltet.

**Bisher nicht öffentlich:** Wie viele Kärntner Feuerwehren schon teilnehmen und ob im Bezirk Feldkirchen bereits eine Feuerwehr Status über FWEI sendet, wurde nicht gefunden.

### 4.3 Offiziell angekündigt / geplant (B)

- **Richtlinie statt Arbeitsbehelf** nach Ende des Testbetriebs, ohne Datum [18] (sicher).
- **KLFV zu LAWZ 3.0:** „Statusmeldungen und spezifische Einsatzinformationen werden im Endausbau vor Ort über mobile Endgeräte erfasst und an das Einsatzleitsystem rückgemeldet.“ [25] (sicher; die Seite ist undatiert, der Testbetrieb ist die Umsetzung davon).
- **Der Zeitplan hat sich mehrfach verschoben** (sicher):

  | Zeitpunkt | Stand |
  |---|---|
  | Februar 2020 | Testeinsätze ELDIS/FWEI bei der LAWZ [7] |
  | November 2020 | eurofunk: „ab dem Jahr 2021“ [33] |
  | März 2023 | „Für 2023 im Test geplant und soll in Folge auf freiwilliger Basis ausgerollt werden“ [7] |
  | 2024–2025 | Arbeitsbehelf Version 0.8 bis 1.1 [18] |
  | Oktober 2025 | Antragsformular [16][19] |
  | November 2026 | laut neuestem öffentlichem Dokument weiter Testbetrieb |

- **Digitalfunk BOS Austria in Kärnten** (sicher):
  - Kärnten ist das letzte Bundesland. Die Vereinbarung zwischen Bund und Land stammt vom Mai 2024 [35][36].
  - Geplant sind rund 250 Sendeanlagen, davon errichtet das Land 145 [36].
  - In Phase 1 gibt es bis zu 700 Geräte. **Jede Feuerwehr bekommt eines** für die Verbindung zu anderen Organisationen [35].
  - Das Analognetz bleibt [35][37].
  - Im Bezirk Feldkirchen ist von einer Umstellung „ab 2028“ die Rede, ein Umsetzungsplan wird auf Landesebene erarbeitet [37].
  - **Statusmeldungen oder GPS-Ortung über Digitalfunkgeräte sind für Kärntner Feuerwehren nirgends angekündigt.** Wie weit der Ausbau 2026 tatsächlich ist, wurde öffentlich nicht gefunden.
- **Abgrenzung moPS** (sicher, dass es existiert):
  - Der KLFV nennt im November 2026 die „neu eingeführte Alarmierungssoftware moPS“ für Verfügbarkeitsabfragen der Katastrophenhilfsdienst-Bereitschaften (F-KAT) [31].
  - Das ist ein **eigenes System**. Eine Verbindung zu FWEI-Fahrzeugstatus ist nicht belegt.

### 4.4 Was realistisch kommen könnte (C – Einschätzung)

- **(C · wahrscheinlich) Grundmodell bleibt:** Das Grundmodell steht fest, ein anderes Modell ist nicht zu erwarten.
  - Je Fahrzeug ein Tablet mit eigenem Fahrzeug-Login, dazu optional ein Dienststellen-Login im Rüsthaus.
  - Status 1–7 und 11 direkt ins Einsatzleitsystem der LAWZ.
  - Grund: Das Modell stammt aus der LAWZ-3.0-Ausschreibung und wurde mit eurofunk umgesetzt [18][25].
- **(C · wahrscheinlich) Nächste Schritte:** mehr teilnehmende Feuerwehren, die Richtlinie und eventuell eine breitere Freigabe der schon programmierten Statusübersicht. Diese Ansichten stehen bereits im Code [4].
- **(C · wahrscheinlich bzw. unsicher) Tablet bleibt Hauptweg:** Weil es in Phase 1 nur ein Digitalfunkgerät pro Feuerwehr gibt und das Analognetz bleibt, wird der **Tablet-Weg über FWEI auf Jahre der Hauptweg für Status** in Kärnten sein [35][37] (wahrscheinlich).
  - Status über Funkgerät-Tasten wie in anderen Bundesländern ist langfristig denkbar, aber für Kärnten nicht angekündigt (unsicher).
- **(C · wahrscheinlich) GPS:** Es kommt weiterhin vom Tablet bzw. der GPS-Service-App. Ein automatischer Status über GPS ist nicht vorgesehen [18][5].

### 4.5 Vergleich – **[nicht Kärnten], nicht übertragbar**

| Wo | Schema (Auszug) | Quelle |
|---|---|---|
| **[nicht Kärnten]** Salzburg, gleiche FWEI-Software | 1 Frei über Funk, 2 Frei auf Wache, 3 Ausgerückt, 4 Eingetroffen, **5 Sprechwunsch**, 6 Außer Dienst, 8 Alarm angekommen | [45] |
| **[nicht Kärnten]** Niederösterreich (ELKOS) | Kurzwahltasten am Digitalfunkgerät, z. B. 1 Ausgerückt, 2 Am Einsatzort, 5 Sprechwunsch, 9 Nicht einsatzbereit | [48] |
| **[nicht Kärnten]** Oberösterreich | Statusfunktasten 0–7, z. B. 1 Frei Wache, 2 Frei Funk, 5 Sprechwunsch | [49] |
| **[nicht Kärnten]** Tirol | 1 frei Funk, 2 frei Wache, 3 ausgerückt, 4 eingetroffen, 5 Sprechwunsch, 6 außer Dienst (über Funkgeräte) | [50] |
| **[nicht Kärnten]** Deutschland (FMS) | 5 = Sprechwunsch, 7/8 Patient/Transport | [51] |

- **Der Katalog ist pro Bundesland-Instanz eingestellt.** Die ELS-Anbindung ist auch kein Kärnten-Alleinstellungsmerkmal: Salzburg hat sie ebenfalls (mit anderem Katalog), feuerwehreinsatz.at (übrige Bundesländer) hat sie ausgeschaltet [45][46] **[nicht Kärnten]**.
- **[nicht Kärnten – Oberösterreich]** Dort legt das Leitstellensystem über eine eigene Schnittstelle Einsätze in FWEI an [52]. Für Kärnten ist so etwas nicht dokumentiert.

---

## 5. Was das für unsere App bedeutet

### 5.1 Geht heute, ohne Erlaubnis des Betreibers (innerhalb der bestehenden Einbettung)

1. **Fahrzeuge im Live-Tab (A · sicher, sobald die Voraussetzungen erfüllt sind):** Unsere Konfiguration hat `fzg:1` und `gps:1` schon gesetzt [3][4]. Fahrzeuge erscheinen, wenn zwei Dinge erfüllt sind:
   - (a) Ein Fahrzeug-Tablet der FF Sirnitz sendet, das heißt ein Fahrzeug-Login ist beantragt und am Tablet angemeldet [14][9].
   - (b) Der eingebettete Login hat „Darf GPS-Positionen sehen“ [4].

   Außerhalb von Einsätzen ist die Ebene meist leer, weil Fahrzeuge 30 min nach der letzten Position verschwinden [5].
2. **Eigene „Fahrzeug-Ansicht“ als zweiter Reiter (C · wahrscheinlich, nicht getestet):**
   - Dafür braucht es **keinen zweiten Login**, nur einen zweiten Link mit anderer `c=`-Konfiguration.
   - Beispiel: Straßenkarte statt Luftbild, etwas weiter herausgezoomt, nur die Ebene Fahrzeuge:
     `c={map:{tl:base,z:15,az:0,dl:{wts:0,fzg:1,BMA:0,DEF:0,HWS:0,HSL:0,PHO:0,SLK:0,KNG:0,OIL:0,WAS:0,INF:0,DEB:0,NOT:0,OBB:0,STK:0},om:2,gps:1,lm:1,pb:0,ob:1,zb:1}}`
   - Einfacher geht es so: im eingebetteten FWEI unter Karteneinstellungen die gewünschte Ansicht einstellen und den Link mit dem neu erzeugten `c=` übernehmen (Einschätzung, wahrscheinlich [4]).
   - Ein fester Link auf ein bestimmtes Fahrzeug ist nicht möglich. Es gibt nur `fgi` für „Fahrzeuge verfolgen bei unbekanntem Einsatzort“, und dafür braucht man die internen Benutzer-IDs der Fahrzeuge [4].
3. **Weitere Ansichten der FWEI-App** über den Link-Anhang: `#navList` (Liste), `#navMosaic` (mehrere Einsätze), `#navOverview` (Übersicht) [4] (A · sicher).
4. **Statuscodes in der eigenen App nur nach dem Kärntner Katalog bezeichnen** (1–7, 11; 11 = Sprechwunsch), falls wir sie irgendwo erwähnen. Niemals nach FMS oder anderen Bundesländern [18].
5. **Datenschutzhinweis der App ergänzen (A · sicher):** Die eingebettete FWEI-Seite meldet Seitenaufrufe an die Matomo-Statistik analytics.team122.at [2][4][41].
   - Es werden keine Cookies gesetzt, und der Login-Code wird ausgeblendet.
   - Der **Kurzname des Logins** wird aber mitgeschickt.

### 5.2 Geht nur mit Freischaltung bzw. Erlaubnis von FWEI-Team, KLFV oder LAWZ

| Vorhaben | Wer entscheidet | Weg |
|---|---|---|
| Fahrzeug-Logins für unsere Fahrzeuge | FWEI-Admin-Team | Formular „Aktivierungsanfrage für Fahrzeuge“ (Kdt/Stv, OFK-Adresse) [14] |
| Statusmeldefunktion für diese Fahrzeuge | FWEI-Team und LAWZ (Freigabe im Einsatzleitsystem) | „Aktivierungsformular für Statusmeldefunktion“ [16][18] |
| Dienststellen-Login fürs Rüsthaus | FWEI-Team / LAWZ | **kein öffentliches Formular**, nachfragen [19] |
| GPS-Sichtrecht für unseren Anzeige-Login prüfen oder setzen | FWEI-Admin-Team | Anfrage support@einsatz.or.at [4] |
| Status im Live-Tab anzeigen (Recht „Status Seite: Nur Haupt Feuerwehr“ für den Anzeige-Login, **ohne** „Status setzen“) | FWEI-Admin-Team | Anfrage, ob das zulässig ist (C · wahrscheinlich, dass das der gangbare Weg ist [4]) |
| Zukunftssicherer Anzeige-Login statt Login-Code | FWEI-Admin-Team | Anfrage, welcher Login für eine vereinsinterne App vorgesehen ist [13][4] |
| Öffentliche Einsatzübersicht (alarmierungen.feuerwehr-ktn.at) als Zusatz-Reiter | KLFV / LAWZ | vorher fragen. Die Seite erlaubt technisch die Einbettung, ist aber zeitverzögert und kein Warnmedium [30] |
| Daten aus FWEI in eigene App-Teile übernehmen (eigene Fahrzeugliste, eigene Statusanzeige, Push-Nachrichten) | FWEI-Team / KLFV | **nur über eine offizielle Schnittstelle oder Absprache.** Öffentlich gibt es keine API [20][21][4] |

Zum Recht „Status Seite“: Einen **Kommando-Login** sollten wir dafür **nicht** einbetten. Er darf Einsätze und Übungen anlegen und sieht Einsätze 3 Monate lang, das ist für eine Anzeige zu viel Recht (C · wahrscheinlich) [7].

### 5.3 Was wir nicht tun sollten

- **Nie einen Fahrzeug-Login in der App, im Browser am Monitor oder auf einem zweiten Gerät verwenden.**
  - Pro Fahrzeug-Login ist nur eine Anmeldung erlaubt. Das Tablet im Fahrzeug würde sofort abgemeldet und sendet dann weder GPS noch Status [13][17][4] (sicher).
  - Fahrzeug-Logins **senden**, die Anzeige läuft über einen anderen Login.
- **Keine eigenen Status-Tasten bauen.** Keine internen FWEI-Adressen wie `/status/…` oder `/els/…` aufrufen, keine Live-Verbindungen mitlesen, nichts aus der eingebetteten Seite auslesen.
  - Diese Schnittstellen sind nicht für Dritte freigegeben [4].
  - Jeder Status wirkt direkt auf die Alarmierung, und die Leitstelle kann ihn nicht in Echtzeit prüfen [18].
  - Status setzt man nur in der offiziellen FWEI-Oberfläche am Fahrzeug- oder Rüsthaus-Gerät.
- **Nicht den Eindruck erwecken, die App ersetze die Meldung an die LAWZ.** Ohne Statusfunktion bleibt die Meldung per Funk auf Kanal 2 Pflicht [26][27].
- **Nicht dauerhaft auf den Login-Code-Link (`/l/<code>`) bauen.** Er ist seit 2021 abgekündigt und kann jederzeit wegfallen [13][4]. Laut Supportinfo zeigen nicht umgestellte Monitore dann nur noch den Demo-Login [13].
- **Nur die nackte Karte (`/leaflet/…`) einbetten ist schlechter** als die ganze App. Einige Buttons wie die Dispoliste oder die Einsatzhistorie brauchen die umgebende FWEI-Seite [5] (C · wahrscheinlich).
- **iPhone/iPad testen:** Safari blockiert Cookies fremder Seiten. Das Login in der eingebetteten Seite kann dort scheitern (C · unsicher, nicht getestet) [2].
- **Keine Zuordnungen aus anderen Bundesländern oder aus Deutschland übernehmen**, siehe Kapitel 4.5.

### 5.4 Dringend: Sicherheit des Login-Codes

- **(A · sicher)** Laut 16. Supportinfo ist der frühere Login-Code seit Juli 2021 das **Passwort** des Accounts. Abgeschafft wurde er, weil er „sehr leicht weiterzugeben“ ist und so Unbefugte an Alarminformationen kommen könnten [13].
- **(A · sicher, am 29.11.2026 geprüft)** Der derzeit eingebettete Code steht im Klartext an mehreren Stellen:
  - im Quelltext der App, in folgenden Dateien:
    - `server/schema.ts` (Standardwert)
    - `server/app.ts`
    - `src/modules/admin/AdminPage.tsx`
    - `legacy/index.html`
    - `pruefung/api-smoke.mjs`
  - in mindestens drei Commits der Versionsgeschichte
  - Das GitHub-Repository der App ist **öffentlich**.
  - Er steht auch im iframe-Link, den jeder Nutzer der App im Browser sehen kann.
- **(C · Empfehlung)** Was wir tun sollten:
  1. Den Code als **bekannt** betrachten und beim FWEI-Support (support@einsatz.or.at, durch Kdt/Stv) einen neuen Zugang bzw. ein neues Passwort anfordern.
  2. Den Code aus Quelltext und Standardwerten entfernen und nur noch als geschützte Admin-Einstellung speichern.
  3. Das Löschen aus der Git-Historie hilft nur bedingt, weil der Code schon öffentlich war. Entscheidend ist der neue Zugang.

---

## 6. Offene Fragen – fertig zum Weiterleiten

**Vorschlag:** Die Anfrage schicken Kommandant oder Stellvertreter von der OFK-Adresse des KLFV. Formulare und Support akzeptieren nur offizielle Adressen [14][16].

> **An:** support@einsatz.or.at
> **Cc:** alarmierung@feuerwehr-ktn.at
> **Betreff:** FF Sirnitz (Bezirk Feldkirchen) – Fragen zu Fahrzeug-Logins, Statusmeldefunktion und Anzeige-Login
>
> Liebes FWEI-Team Kärnten, liebe LAWZ,
>
> die FF Sirnitz möchte Fahrzeug-Ortung und künftig das Statusmeldesystem nutzen. Außerdem zeigen wir die FWEI-Karte in einer vereinsinternen App unserer Feuerwehr an. Dazu haben wir folgende Fragen:
>
> 1. **Statusmeldefunktion:** Gibt es für die FF Sirnitz bzw. den Bezirk Feldkirchen Voraussetzungen über das Aktivierungsformular hinaus? Muss die LAWZ unsere Einsatzmittel im Einsatzleitsystem erst anlegen bzw. freigeben, und wie läuft das ab?
> 2. **Dienststellen-Login:** Wie beantragen wir einen Dienststellen-Login für ein Gerät im Rüsthaus (Einsatzübernahme mit Status 3)? Wir haben dafür kein Formular gefunden.
> 3. **Zeitplan:** Wann ist das Ende des Testbetriebs geplant, und wann erscheint die angekündigte Richtlinie zum Statusmeldesystem?
> 4. **Arbeitsbehelf 7.3.1:** Beim Folgeeinsatz steht „Status 1 (Abrücken von der Einsatzstelle)“, laut Statustabelle ist Abrücken aber Status 7. Ist Status 7 gemeint?
> 5. **Anzeige-Login für unsere App:** Welcher Login-Typ ist für eine dauerhafte Anzeige in einer vereinsinternen App bzw. am Monitor vorgesehen, wenn der Login-Code ausläuft? Benutzername und Passwort mit „Login dauerhaft speichern“, die Gerätefreischaltung oder etwas anderes? Ist die Einbettung der FWEI-Ansicht in eine eigene App (iframe) aus Ihrer Sicht in Ordnung?
> 6. **Login-Code:** Wie lange werden Links der Form `/l/<Login-Code>` noch angenommen? Unser derzeitiger Code ist versehentlich öffentlich geworden. Bitte vergeben Sie uns einen neuen Zugang bzw. ein neues Passwort.
> 7. **Rechte des Anzeige-Logins:** Hat unser Anzeige-Login das Recht „Darf GPS-Positionen sehen“ (Nur Haupt-Feuerwehr)? Kann er zusätzlich „Status Seite: Nur Haupt Feuerwehr“ bekommen, also nur Status ansehen, ohne selbst Status zu setzen? Ist das vorgesehen, oder sehen nur Fahrzeug-, Dienststellen- und Kommando-Logins Status?
> 8. **GPS-Service-App:** Ist die Android-GPS-Service-App (Anleitung auf einsatz.or.at) in Kärnten offiziell unterstützt und für dauerhaftes Senden am Fahrzeug-Tablet empfohlen?
> 9. **Schnittstelle:** Gibt es eine offizielle Schnittstelle oder ist eine geplant, über die eine Feuerwehr die GPS-Positionen bzw. Status der **eigenen** Fahrzeuge in einer eigenen Anwendung anzeigen darf? Oder ist die Einbettung der FWEI-Ansicht der einzige vorgesehene Weg?
> 10. **Öffentliche Einsatzübersicht:** Dürfen wir alarmierungen.feuerwehr-ktn.at als zusätzliche Ansicht in unsere vereinsinterne App einbinden?
> 11. **Einbettung am iPhone:** Eingebettet (iframe) zeigt die Karte am iPhone nur „Demoeinsatz – Du bist nicht eingeloggt“, weil iOS das Sitzungs-Cookie `connect.sid` (SameSite=None) als Drittanbieter-Cookie blockiert. Könnten Sie das Cookie zusätzlich mit dem Attribut `Partitioned` setzen (CHIPS) oder die Storage Access API unterstützen? Dann funktioniert die Anmeldung auch eingebettet am iPhone, ohne dass jeder Nutzer den Tracking-Schutz von Safari ausschalten muss.
>
> Danke und kameradschaftliche Grüße
> [Name, Funktion], FF Sirnitz

**An den KLFV (Landesreferat technische Kommunikation) – optional:**
- Sind mit dem Digitalfunk ab ca. 2028 Statusmeldungen oder GPS über Digitalfunkgeräte für Kärntner Feuerwehren vorgesehen, oder bleibt FWEI der einzige Weg für Status?
- Wie sieht der Zeitplan für den Bezirk Feldkirchen aus?

**Selbst klären (ohne Anfrage):**
- **Kürzel der Objektdatenbank:** HWS, KNG, WAS, INF, DEB, NOT, STK sowie DEF, HSL, PHO, SLK, OIL, OBB nachsehen. Eingeloggt unter Einstellungen → Karteneinstellungen → Daten-Layer.
- **Typ des eingebetteten Logins:** Ist es ein Mannschafts-Login? Sieht er schon Fahrzeuge?
- **Abschnitt:** Zu welchem Abschnitt die FF Sirnitz gehört, ist relevant für Abschnitts-Login und Florianstation.
- **Test am iPhone/iPad:** Das Login in der eingebetteten Ansicht auf einem echten Gerät ausprobieren.

---

## 7. Quellen

Abrufdatum aller Quellen: **28.11.2026**. Einzelne Quellen wurden am 29.11.2026 nachgeprüft.

**Kärnten – FWEI-Instanz feuerwehr.einsatz.or.at (öffentlich ausgelieferte Seiten und Dateien)**
1. Über uns, FWEI Kärnten – https://feuerwehr.einsatz.or.at/content/about
2. Web-App (Seite, App-Grundeinstellungen, Server-Antwortköpfe) – https://feuerwehr.einsatz.or.at/app/
3. Kartenkonfiguration der Kärntner Instanz – https://feuerwehr.einsatz.or.at/map.config.js
4. Programmcode der Web-App – https://feuerwehr.einsatz.or.at/dist/js/app-a06a6f27.js
5. Programmcode der Karte – https://feuerwehr.einsatz.or.at/dist/js/leaflet-5b5db28b.js

**Kärnten – FWEI-Supportseite einsatz.or.at (KLFV)**

6. Impressum – https://www.einsatz.or.at/impressum/
7. Präsentation FWEI Kärnten, Stand 30.03.2023 – https://www.einsatz.or.at/wp-content/uploads/2023/11/230330_feuerwehr-einsatz-or-at_praesentation-kurz_Kursx.pdf (identisch: https://www.einsatz.or.at/fwei_praesentation_kurz.pdf)
8. Präsentation FWEI Kärnten (lang), 05.02.2020 – https://www.einsatz.or.at/wp-content/uploads/2020/03/200205_feuerwehr-einsatz-or-at_praesentation-lang.pdf
9. 11. Supportinfo (Jänner 2019, GPS-Tracking) – https://www.einsatz.or.at/wp-content/uploads/2019/01/FWEI-11.Supportinfo.pdf
10. 12. Supportinfo (2019, LAWZ 3.0, Team122) – https://www.einsatz.or.at/wp-content/uploads/2019/10/FWEI-12.Supportinfo.pdf
11. 13. Supportinfo (2019, Objektdaten) – https://www.einsatz.or.at/wp-content/uploads/2019/10/FWEI-13.Supportinfo.pdf
12. 14. Supportinfo (2020, KLFV-Projektträgerschaft, Leitstellenverbund) – https://www.einsatz.or.at/wp-content/uploads/2020/04/FWEI-14.Supportinfo.pdf
13. 16. Supportinfo (Juli 2021, Benutzernamen, Ende des Login-Codes, eine Anmeldung pro Fahrzeug) – https://www.einsatz.or.at/wp-content/uploads/2021/07/FWEI-16.Supportinfo.pdf
14. Aktivierungsanfrage für Fahrzeuge – https://www.einsatz.or.at/aktivierungsanfrage-fuer-fahrzeuge/
15. Fahrzeugumbenennung – https://www.einsatz.or.at/fahrzeugumbenennung/
16. Aktivierungsformular für Statusmeldefunktion für Fahrzeuge – https://www.einsatz.or.at/aktivierungsformular-fuer-statusmeldefunktion-fuer-fahrzeuge/
17. Aktivierungsanfrage für Abschnitts- oder Bezirks-Logins – https://www.einsatz.or.at/aktivierungsanfrage-fuer-abschnitts-oder-bezirks-logins/
18. Arbeitsbehelf „Statusmeldesystem Leitstellenverbund Kärnten“ V 1.1 (03.04.2025) – https://www.einsatz.or.at/wp-content/uploads/2025/12/Arbeitsbehelf-FWEI-Statusmeldesystem-Version-1.1-1.pdf
19. Seiten- und Medienverzeichnis der Supportseite (Veröffentlichungs- und Änderungsdaten) – https://www.einsatz.or.at/wp-json/wp/v2/pages ; https://www.einsatz.or.at/wp-json/wp/v2/media
20. FAQs – https://www.einsatz.or.at/faqs/
21. Downloads – https://www.einsatz.or.at/downloads/
22. Präsentation Objektdatenbank (27.04.2020) – http://www.einsatz.or.at/wp-content/uploads/2020/04/Objektdatenbank_Praesentation_27042020.pdf
23. Anleitung FWEI GPS-Service-App (Upload 10.02.2024) – https://www.einsatz.or.at/wp-content/uploads/2024/02/FWEI-GPS-Service.pdf
24. Anleitung Einsatzmonitor mit Raspberry Pi – https://www.einsatz.or.at/wp-content/uploads/2021/07/fweiktn4rpi4.pdf

**Kärnten – KLFV / LAWZ**

25. KLFV: LAWZ – Leitstellenverbund (LAWZ 3.0) – https://www.feuerwehr-ktn.at/verband/lawz/lawz-leitstellenverbund/
26. KLFV: feuerwehr.einsatz.or.at – https://www.feuerwehr-ktn.at/verband/lawz/feuerwehreinsatzorat/
27. LFS Kärnten: Ausbildungsunterlage „Feuerwehrfunk“ – https://www.feuerwehr-ktn.at/fileadmin/user_upload/6_Feuerwehrfunk.pdf
28. KLFV: Ausbildung in der Feuerwehr 2025 – https://www.feuerwehr-ktn.at/fileadmin/KLFV/Downloads/Ausbildungsunterlagen/Ausbildung_in_der_Feuerwehr2025_print_1__1_.pdf
29. KLFV: Formular „Meldung der Indienststellung“ – https://www.feuerwehr-ktn.at/verband/lawz/formulare/meldung-indienststellung/
30. Öffentliche Einsatzübersicht KLFV/LAWZ und Nutzungshinweise – https://alarmierungen.feuerwehr-ktn.at/ ; https://alarmierungen.feuerwehr-ktn.at/termsOfUse.html
31. KLFV-News „Großübung Combined Success 2026“ (moPS) – https://www.feuerwehr-ktn.at/news/detailansicht/grossuebung-combined-success-2026/

**Kärnten – Leitstellentechnik, Medien, Feuerwehren im Bezirk**

32. eurofunk: Inbetriebnahme LAWZ Kärnten (10.05.2019) – https://www.eurofunk.com/blog/inbetriebnahme-lawz-kaernten/
33. eurofunk NEWS Ausgabe 04 (2020) – https://www.eurofunk.com/wp-content/uploads/eurofunk_NEWS_Ausgabe_04_DE.pdf
34. eurofunk News 2021 – https://www.eurofunk.com/wp-content/uploads/EF_News_2021_DE_Kern_web.pdf
35. ORF Kärnten, 12.05.2024 (Digitalfunk) – https://kaernten.orf.at/stories/3256684/
36. ORF Kärnten, 14.05.2024 (Digitalfunk-Vereinbarung) – https://kaernten.orf.at/stories/3256958/
37. meinbezirk Feldkirchen, 29.05.2024 „Im Jahr 2028 wird auf Digitalfunk umgestellt“ – https://www.meinbezirk.at/feldkirchen/c-lokales/im-jahr-2028-wird-auf-digitalfunk-umgestellt_a6716018
38. ORF Kärnten, 16.07.2026 (Brand Rüsthaus FF Lieserhofen) – https://kaernten.orf.at/stories/3362916/
39. FF Glanhofen: iPads für die Einsatz-App (17.12.2024) – https://www.ff-glanhofen.net/2024/12/allgemein/ipads-fuer-die-einsatz-app-schneller-moderner-und-noch-besser-informiert/ ; Tablets 2017: https://www.ff-glanhofen.net/2017/06/allgemein/tablets-fuer-die-einsatz-app/
40. FF Feldkirchen, Jahresbericht 2024 – https://www.feuerwehr-feldkirchen.com/dokumente/JB/jahresbericht_2024.pdf

**Team122 und Apps (gemeinsam für Salzburg und Kärnten)**

41. Team122.at (Verein, Matomo-Statistik) – https://www.team122.at/
42. Google Play: feuerwehreinsatz.info (at.fwei.app) – https://play.google.com/store/apps/details?id=at.fwei.app&hl=de
43. Apple App Store: Feuerwehreinsatz.info – https://apps.apple.com/at/app/feuerwehreinsatz-info/id1083837106
44. Support-Beitrag GPS-App (Text: Support-Team Kärnten, 29.10.2022) – https://support.feuerwehreinsatz.info/2022/10/29/gps/

**[nicht Kärnten] – nur zum Vergleich**

45. Salzburger Instanz, Programmcode (Statuskatalog Salzburg) – https://www.feuerwehreinsatz.info/dist/js/app-871cc483.js
46. Instanz übrige Bundesländer – https://feuerwehreinsatz.at/app/
47. Salzburger Support: GPS-Tracking von Fahrzeugen – https://support.feuerwehreinsatz.info/2021/04/29/wie-funktioniert-das-gps-tracking-von-fahrzeugen/
48. Niederösterreich, ELKOS-Wiki: Statusmeldungen – https://wiki.feuerwehr.gv.at/display/ELKOSInfos/Statusmeldungen
49. Oberösterreich, OÖ LFV: Hilfestellung Statusfunk – https://www.ooelfv.at/downloadcenter/01_Technik_und_Ausruestung/1.6_Kommunikationstechnik/1.6.022_AU_Hilfestellung_und_Erklaerung_Statusfunk.pdf
50. Tirol, Leitstelle Tirol: BOS-Portal Feuerwehr – https://www.leitstelle.tirol/service/bos-portal-feuerwehr/
51. Deutschland, BRK Schweinfurt: Erläuterung Statusmeldungen der Feuerwehr (FMS) – https://www.rettungsdienst.brk.de/fileadmin/Eigene_Bilder_und_Videos/Leitstellen/Schweinfurt/Dateien/Digitalfunk/Erl%C3%A4uterung_zu_Statusmeldung_der_Feuerwehr_5.pdf
52. Oberösterreich, Schnittstelle ELIS → FWEI – https://support.feuerwehreinsatz.info/2024/10/21/schnittstelle-ooe-oberoesterreich/

---

### Grenzen dieser Recherche

- **Nicht abrufbar:**
  - Bericht des Kärntner Landesrechnungshofs zur LAWZ (Zugriff verweigert)
  - Landespressedienst ktn.gv.at (Verbindung abgebrochen)
  - zwei EU-Ausschreibungsbekanntmachungen (nur mit JavaScript)
- **Nicht öffentlich:**
  - Teilnehmerzahlen am Statusmeldesystem
  - Supportinfos nach Nr. 16 (Juli 2021). Laut KLFV gehen sie nur an die offiziellen Feuerwehr-Adressen.
  - die Bedeutung der Kürzel der Objektdatenbank
- **Nur die Browserseite geprüft:** Aussagen zu Berechtigungen beruhen auf dem öffentlich ausgelieferten Programmcode. Was der Server zusätzlich prüft, ist nicht bekannt.
- **Hinweis zur Methode:** Bei der Recherche wurde die eingebettete Adresse `/l/<Login-Code>` einmal als reine HTML-Seite abgerufen. Ein Login fand dabei nicht statt, weil der erst im Browser per Skript erfolgt. Der Code ging dabei aber an den FWEI-Server.

---

## 8. Nachtrag 05.12.2026: Können wir Einsätze aus FWEI in die App holen?

**Anlass:** Am 05.12.2026 stand in der Einsatzkarte ein Einsatz „T0 – Wassertransport/Wasserversorgung“ (Absender „Leitstellenverbund Kärnten“). In BlaulichtSMS fehlte er, weder unter Alarmen noch unter Infos. Oben in der App stand deshalb „Kein aktueller Alarm“.

**Grundlage:** wie oben nur öffentliche Quellen: Support-Seiten, Supportinfos, Arbeitsbehelf, Nutzungsbedingungen und der öffentlich ausgelieferte Programmcode. Es gab kein Login, und interne Abfragen wurden nicht aufgerufen.

### 8.1 Kurzantwort

- **(A · sicher)** Es gibt **keine Schnittstelle**, über die eine Feuerwehr Einsätze aus FWEI abholen kann: keine API, keinen Webhook, keine Push-Nachricht und kein Datenabo. Das gilt für Kärnten und für Salzburg (gleicher Programmcode). Auch für Oberösterreich ist nichts dokumentiert.
- **(A · sicher)** Alle dokumentierten Schnittstellen führen nur **in** FWEI hinein:
  - In Kärnten schickt das Einsatzleitsystem der LAWZ seit LAWZ 3.0 (Mai 2019) ein Alarmmail an FWEI [N1][N2].
  - In Salzburg leiten Feuerwehren SMS oder Mail weiter, in Oberösterreich legt ELIS die Einsätze an [N9][N10].
- **(A · sicher)** Der einzige offizielle automatische Weg **aus** FWEI heraus ist die **Alarm-E-Mail („Alarmdrucker“)**. Bei einem Einsatz schickt FWEI ein PDF mit der Einsatzkarte an eine beim Support hinterlegte Adresse [N3][N4][N5][N6]. Das aktuelle Aktivierungsformular fragt diese Adresse weiterhin ab [N7]. Eintragen kann sie nur das FWEI-Team. Im Programmcode ist es das Feld „Alarm E-Mail“, das je Login gilt und nur mit Admin-Recht änderbar ist [N8].

### 8.2 Warum der Einsatz nur in FWEI stand

- **(A · sicher)** Laut Arbeitsbehelf Statusmeldesystem V1.1, Kapitel 7.2 [N11], gilt für **manuelle Einsätze**:
  - Das sind Einsätze, zu denen die Feuerwehr **auf eigene Initiative** ausrückt, z. B. Wassertransport, Kommunalarbeiten, Straßenreinigung oder Brandsicherheitswache.
  - „Hierfür erfolgt seitens der Leitstelle keine Alarmierung.“ Die Feuerwehr meldet das Ausrücken per Funk an die Leitstelle (Status 11 – Sprechwunsch, Kanal 2).
  - Der Disponent legt den Einsatz dann im Einsatzleitsystem an. Die Daten gehen an FWEI und erscheinen dort als aktueller Einsatz.
- **(A · sicher)** Einsätze gehen immer an **alle Logins** der Feuerwehr, also auch an den in der App eingebetteten Login [N11].
- **(B · wahrscheinlich)** Der T0 vom 05.12.2026 war so ein manueller Einsatz.
- **Folge für uns:** Bei manuellen Einsätzen gibt es nichts zu alarmieren, denn die ausrückende Mannschaft weiß schon Bescheid. Die Lücke betrifft vor allem die **Information der übrigen Mitglieder** und das **Einsatzarchiv**.

### 8.3 Erlaubte Wege, nach Nutzen gereiht

| Rang | Weg | Was die App dann kann | Aufwand / Kosten |
|---|---|---|---|
| 1 | **Alarm-E-Mail** von FWEI an eine Empfangsadresse der App. Wir müssen beim Support offen sagen, dass eine App die Mail einliest. | Signal „Neuer Einsatz in Einsatz Info“: Push an Mitglieder, Eintrag im Archiv, PDF der Karte. Ob Einsatzart und Adresse als Text mitkommen, ist **unbekannt**. Ob die Mail auch bei manuellen Einsätzen kommt, ist **unbekannt**. | Anfrage beim Support. Empfang gratis, entweder über Cloudflare Email Routing (nur mit eigener Domain bei Cloudflare) oder über ein eigenes Gratis-Postfach mit Google Apps Script (1–5 Minuten Verzögerung). App-Umbau ca. 1–2 Tage. |
| 2 | **BlaulichtSMS-Infos** zusätzlich lesen. Bei manuellen Einsätzen schickt die FF selbst eine Info. | Der Einsatz erscheint sofort in der App, mit Push und Archiveintrag, solange jemand die Info schickt. | Kleine App-Änderung: Die App liest derzeit nur „alarms“, nicht „infos“ [N12]. Ob Infos SMS-Kosten verursachen, ist unbekannt. |
| 3 | **Eingebettete Karte** als Quelle kennzeichnen. Das ist schon umgesetzt: Hinweis unter „Kein aktueller Alarm“. | Die Mitglieder wissen, wo solche Einsätze stehen. Die App selbst bemerkt sie nicht. | erledigt |
| 4 | **Infoscreen am Rüsthaus-Monitor:** In FWEI wird eine HTTPS-Seite der App als Infoscreen eingetragen. Bei einem Einsatz schaltet FWEI selbst auf die Karte [N13]. | Der Monitor zeigt im Ruhezustand die App und bei einem Einsatz die Karte. Laut Code passiert das nur bei Einträgen vom Typ „alarm“; ob manuelle Einsätze diesen Typ haben, ist unbekannt. | Die App müsste eine eigene Seite für das Einbetten durch feuerwehr.einsatz.or.at freigeben. Derzeit verbietet sie jedes Einbetten. |
| 5 | **CSV-Export der „Übersichtsliste“** mit dem Kommando-Login und Import ins Einsatzarchiv. Beides gibt es schon. | Ein vollständiges Archiv, auch mit manuellen Einsätzen. Das geht nur nachträglich, nicht live. | Händisch, mindestens vierteljährlich (der Kommando-Login zeigt ca. 3 Monate). Nur in der Desktop-Ansicht. |
| 6 | **Lese-Schnittstelle anregen** beim FWEI-Team bzw. KLFV, z. B. Webhook oder JSON-Abruf für die eigene Feuerwehr. | Echte Einsatzdaten in Echtzeit, falls sie kommt. | Eine Anfrage (Punkt 3 der Mail unten). Ausgang offen. |
| 7 | **Anfrage über den Dienstweg an die LAWZ:** BlaulichtSMS-Info bei manuellen Einsätzen? | Wie Rang 2, aber automatisch. | Eher unwahrscheinlich, weil manuelle Einsätze bewusst nicht alarmiert werden. |
| 8 | **Öffentliche Einsatzübersicht** alarmierungen.feuerwehr-ktn.at nur verlinken. | Wenig: zeitverzögert, Zeiten gerundet, kein Einsatzort, nicht vollständig. | Als Alarmquelle ungeeignet. Nur verlinken, nicht automatisch auslesen [N14]. |

**Einsatzliste statt Karte einbetten (geprüft im Programmcode, nicht ausprobiert):**
- Die Web-App kennt die Seite „Liste“ unter dem Sprungziel `#navList` [N8].
- Die Ansichts-Konfiguration `c=` hat ein Feld `hp` für die Startseite [N8]. Damit ließe sich die offizielle Liste genauso einbetten wie die Karte, z. B. als Umschalter „Karte | Liste“ im Live-Reiter.
- Die Daten liest die App dabei nicht. Es bleibt die offizielle Oberfläche, wie bei der Karte.
- Ob die Einbettung erwünscht ist, fragt Punkt 4 der Mail unten.

### 8.4 Was nicht erlaubt bzw. nicht sinnvoll ist

- **Interne FWEI-Abfragen** (`/list`, `/activeAlert`, Echtzeitverbindung) vom App-Server aus mit Mannschafts- oder Kommando-Zugang abfragen:
  - Diese Abfragen sind undokumentiert und nicht für Dritte freigegeben.
  - Laut Nutzungsbedingungen Punkt 6 sind Zugangsdaten vertraulich und dürfen nicht an Dritte gehen [N15].
  - Die Daten können Name und Telefonnummer des Anrufers enthalten [N8].
- Die **iPhone-Durchleitung** (fwei.…pages.dev) so erweitern, dass sie Einsatzdaten mitliest oder speichert. Ebenso wenig darf ein Skript den Inhalt der eingebetteten Seite auslesen.
- **Fahrzeug-, Funktionärs- oder Dienststellen-Logins** in App, Server oder Monitor verwenden, oder **Status an FWEI bzw. LAWZ** senden [N11][N16].
- Den abgekündigten **Login-Code** weitergeben oder öffentlich ablegen [N16]. Login-Codes durchprobieren, Bot-Schutz umgehen oder Formulare automatisch absenden.
- Die **öffentliche Einsatzübersicht** automatisch auslesen, oder sie ohne schriftliche Erlaubnis von KLFV bzw. LAWZ einbetten [N14].
- Die Adresse eines bestehenden **Alarmdruckers** ohne Wissen des Supports auf die App umleiten.
- **Nicht sinnvoll:**
  - Ein Drittsystem dazwischenschalten (z. B. Alamos FE2, DIVERA 24/7, Fireboard): Es kostet Lizenzen und hätte auch nur die Alarm-E-Mail als Quelle.
  - Das PDF im Cloudflare-Worker auswerten: Im Gratis-Tarif sind es nur 10 ms Rechenzeit pro Anfrage.

### 8.5 Anfrage an den Support – fertig zum Absenden

Absender ist die offizielle KLFV-Adresse der FF (OFK…@feuerwehr-ktn.at). Private Adressen nimmt das Team nicht an [N7]. Die Mail ergänzt die Anfrage in Kapitel 6; beide lassen sich zusammen schicken.

> **An:** support@einsatz.or.at
> **Betreff:** FF Sirnitz – Bitte um Alarm-E-Mail an unsere vereinsinterne App und Frage nach einer Schnittstelle
>
> Liebes FWEI-Team Kärnten,
>
> wir, die Freiwillige Feuerwehr Sirnitz (Gemeinde Albeck, Bezirk Feldkirchen), nutzen Feuerwehr Einsatz Info täglich – vielen Dank für eure ehrenamtliche Arbeit!
>
> Wir betreiben eine vereinsinterne Web-App, die nur angemeldete Mitglieder unserer Feuerwehr nutzen können. Sie zeigt oben den aktuellen Alarm über die offizielle Dashboard-Schnittstelle von BlaulichtSMS. Darunter ist eure Einsatzkarte mit unserem Mannschafts-Login eingebettet. Manuelle Einsätze ohne Alarmierung im Sinne des Arbeitsbehelfs Statusmeldesystem kommen bei uns aber nur in FWEI an, etwa Wassertransport/Wasserversorgung (zuletzt am 05.12.2026 als „T0“). Unsere App bemerkt sie nicht und kann die übrigen Mitglieder nicht informieren.
>
> FWEI automatisch auslesen oder interne Schnittstellen nutzen wollen wir ausdrücklich nicht. Deshalb unsere Bitten und Fragen:
>
> 1. **Alarm-E-Mail:** Könnt ihr für die FF Sirnitz die Alarm-Email-Funktion (Einsatzkarte als PDF) zusätzlich an [Empfangsadresse der App] einrichten? Ein bestehender Alarmdrucker soll unverändert bleiben. Unsere App empfängt die Mail automatisch und schickt unseren Mitgliedern nur die Nachricht „Neuer Einsatz in Einsatz Info“ mit Verweis auf die Karte. Ein Exemplar pro Einsatz genügt. Wenn es für euch einfacher ist, gern auf einem eigenen Login nur für diesen Zweck.
> 2. **Fragen dazu:**
>    a) Kommt die Alarm-E-Mail auch bei manuellen Einsätzen ohne Alarmierung, bei „T0“ bzw. Alarmstufe 0, bei von Hand angelegten Einsätzen und bei Übungen?
>    b) Was enthält die Mail (Betreff, Text, PDF)? Steht im PDF lesbarer Text wie Einsatzart und Adresse, oder ist es nur ein Kartenbild? Sind Anruferdaten enthalten?
>    c) Welche Absenderadresse verwendet ihr heute?
>    d) Ist es für euch und den KLFV in Ordnung, dass eine vereinsinterne App die Mail automatisch verarbeitet? Wir würden nur Zeitpunkt, Einsatzart und Ort speichern, keine Anruferdaten, und sie nur unseren eigenen Mitgliedern zeigen.
>    e) Könnt ihr uns nach der Einrichtung eine Testmail schicken, oder dürfen wir mit unserem Kommando-Login einen Übungseinsatz anlegen?
> 3. **Schnittstelle:** Gibt es eine offizielle Möglichkeit, neue Einsätze der eigenen Feuerwehr maschinenlesbar zu erhalten, z. B. per Webhook oder JSON-Abruf? Oder ist so etwas geplant? Wir würden gern testen und unterstützen. Falls darüber die LAWZ bzw. der KLFV entscheidet, sagt uns bitte, an wen wir uns wenden sollen.
> 4. **Einbettung und Zugang:**
>    - Eure Mannschaftsansicht (Karte, eventuell auch die Liste) ist in unserer App nur für angemeldete Mitglieder eingebettet.
>    - Auf iPhones leiten wir sie über eine eigene Subdomain unserer App durch, weil Safari die Anmeldung in eingebetteten fremden Seiten sonst blockiert. Wir lesen dabei keine Daten aus und speichern nichts.
>    - Passt das für euch?
>    - Außerdem bitten wir um neue Zugangsdaten (Benutzername und Passwort) für unseren Mannschafts-Login, weil der Login-Code abgekündigt ist. Den bisherigen Code betrachten wir als nicht mehr vertraulich.
>
> Uns ist bewusst, dass FWEI die Alarmierung und Rückmeldung über die LAWZ nicht ersetzt. Unsere App ist nur eine Zusatzinformation für die Mitglieder.
>
> Für Rückfragen erreicht ihr mich unter [Telefonnummer].
>
> Kameradschaftliche Grüße
> [Name], [Funktion]
> Freiwillige Feuerwehr Sirnitz

### 8.6 Offene Fragen

- Kommt die Alarm-E-Mail auch bei manuellen Einsätzen, Alarmstufe 0, von Hand angelegten Einsätzen und Übungen? Was steht in Betreff, Text und PDF? Ist der Absender noch alarm@einsatz.or.at (2018 nur angekündigt)? Gehen mehrere Adressen je Login? (unbekannt, nur Support oder Testmail klärt das)
- Hat die FF eine eigene Domain, die zu Cloudflare umziehen kann? Sonst bleibt für den Empfang nur das Gratis-Postfach mit Google Apps Script.
- Wie lange ist ein Einsatz im Mannschafts-Login sichtbar? Die Kärntner FAQ nennt 12 h, die Präsentation 4 h. Der Wert ist je Login einstellbar.
- Verursachen BlaulichtSMS-Infos im Tarif der FF Kosten?
- Wechselt der FWEI-Infoscreen auch bei manuellen Einsätzen auf die Karte?

### 8.7 Quellen zu Kapitel 8 (abgerufen am 05.12.2026)

- N1. 12. Supportinfo (Okt. 2019, LAWZ 3.0) – https://www.einsatz.or.at/wp-content/uploads/2019/10/FWEI-12.Supportinfo.pdf
- N2. 14. Supportinfo (Apr. 2020, Leitstellenverbund) – https://www.einsatz.or.at/wp-content/uploads/2020/04/FWEI-14.Supportinfo.pdf
- N3. 1. Supportinfo Kärnten (Dez. 2016) – https://www.einsatz.or.at/wp-content/uploads/2016/12/FWEI-Kaernten-01.-Supportinfo_Dez16.pdf
- N4. 8. Supportinfo (März 2018, Alarmdrucker) – https://www.einsatz.or.at/wp-content/uploads/2018/03/FWEI-08.Supportinfo.pdf
- N5. 15. Supportinfo (2021) – https://www.einsatz.or.at/wp-content/uploads/2021/06/FWEI-15.Supportinfo.pdf
- N6. Präsentation FWEI Kärnten (2023) – https://www.einsatz.or.at/fwei_praesentation_kurz.pdf
- N7. Aktivierungsanfrage – https://www.einsatz.or.at/aktivierungsanfrage-fuer-fwei/
- N8. Programmcode der Web-App – https://feuerwehr.einsatz.or.at/dist/js/app-a06a6f27.js
- N9. Salzburg, E-Mail-Schnittstelle – https://support.feuerwehreinsatz.info/2021/05/05/was-ist-die-e-mail-schnittstelle-was-ist-der-unterschied-zu-sms-uebertragung/
- N10. Oberösterreich, ELIS → FWEI – https://support.feuerwehreinsatz.info/2024/10/21/schnittstelle-ooe-oberoesterreich/
- N11. Arbeitsbehelf FWEI-Statusmeldesystem V1.1 (Kap. 5.2, 7.2) – https://www.einsatz.or.at/wp-content/uploads/2025/12/Arbeitsbehelf-FWEI-Statusmeldesystem-Version-1.1-1.pdf
- N12. BlaulichtSMS Dashboard-API – https://github.com/blaulichtSMS/docs/blob/master/dashboard_api_v1.md
- N13. FAQ FWEI Kärnten (Infoscreen, Sichtdauer) – https://www.einsatz.or.at/faqs/
- N14. Nutzungshinweise öffentliche Einsatzübersicht – https://alarmierungen.feuerwehr-ktn.at/termsOfUse.html
- N15. Nutzungsbedingungen FWEI Kärnten – https://www.einsatz.or.at/allgemeine-nutzungsbedingungen/
- N16. 16. Supportinfo (Juli 2021, Login-Code) – https://www.einsatz.or.at/wp-content/uploads/2021/07/FWEI-16.Supportinfo.pdf
- Cloudflare Email Routing – https://developers.cloudflare.com/email-routing/email-workers/ und https://developers.cloudflare.com/email-routing/limits/
- Google Apps Script, Kontingente – https://developers.google.com/apps-script/guides/services/quotas
