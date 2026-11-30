# FF Sirnitz – Einsatz-App

Web-App (PWA) der Freiwilligen Feuerwehr Sirnitz: Live-Einsatzlage, Wetter, Gefahrgut (alle UN-Nummern mit ERICards),
Navigation, Ausbildung (Lehrgänge der Landesfeuerwehrschule mit Anmeldewunsch), Termine und Mitgliederverwaltung. Läuft kostenlos auf Cloudflare.

- **Einrichtung:** [docs/EINRICHTUNG.md](docs/EINRICHTUNG.md)
- **Analyse der alten Version:** [docs/ANALYSE.md](docs/ANALYSE.md)
- **Ideen für die nächsten Schritte:** [docs/IDEEN.md](docs/IDEEN.md)

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/` | Oberfläche (React + TypeScript) |
| `src/modules/<bereich>/` | Ein Ordner pro Tab: `live`, `wetter`, `gefahrstoff` (Gefahrgut), `navi`, `ausbildung`, `termine`, `admin` |
| `src/App.tsx` | Tab-Leiste – neuer Bereich = neuer Eintrag in `TABS` |
| `src/styles.css` | Design (Farben/Abstände als Variablen, hell + dunkel) |
| `server/` | Schnittstelle `/api` (Hono) – Login, Mitglieder, Daten |
| `server/blaulichtsms.ts` | Abruf der Einsatzdaten aus BlaulichtSMS (optional, Zugang als Cloudflare-Secrets) |
| `server/schema.ts` | Datenbank-Tabellen; legt sich selbst an und füllt Startdaten ein |
| `functions/api/` | Cloudflare-Anbindung der Schnittstelle |
| `shared/` | Typen, die Oberfläche und Server gemeinsam nutzen |
| `data/quiz.json` | Fragen der Ausbildung (240) – Änderungen werden beim nächsten Start automatisch übernommen |
| `public/data/` | Gefahrgut: `gefahrgut.json` (ADR-Verzeichnis der BAM), `ericards.json` (ERICards auf Deutsch) |
| `scripts/import-gefahrgut.mjs` | Aktualisiert die Gefahrgut-Daten: `npm run data:gefahrgut` |
| `public/` | Icons, Manifest, Service Worker (Offline) |
| `pruefung/` | Automatische Prüfung der Schnittstelle |
| `legacy/` | Unveränderter Stand der alten App (nur zum Nachschlagen) |

## Technik

- **Oberfläche:** React 19, TypeScript, Vite, Leaflet (Karte), Lucide (Icons), Schriften lokal eingebunden (kein Google-Fonts-Abruf)
- **Server:** Cloudflare Pages Functions + Hono, Datenbank Cloudflare D1 (SQLite)
- **Anmeldung:** Gerät einmal mit Vorname, Nachname und Feuerwehrpassnummer registrieren (von den Admins gepflegt,
  auch als Liste einfügbar) – danach dauerhaft angemeldet (HttpOnly-Cookie, in der DB nur ein HMAC). Ein Gerät pro
  Mitglied, Admins verwalten Geräte. Notfall-Zugang mit dem `SETUP_CODE`. Fehlversuche werden pro Name und IP begrenzt.
- **Feuerwehr Einsatz Info:** Der Admin trägt den Login-Code einmal ein, der Live-Tab zeigt die Karte dann für alle
- **Rettungskarten:** eigene Liste mit Links auf die offiziellen Hersteller-PDFs (`data/rettungskarten/`), Anzeige in
  der App mit pdf.js über einen Durchreich-Abruf am Server (nur registrierte Geräte, freigegebene Quellen, keine
  Speicherung), Kennzeichenabfrage über den Teilungs-Link von feuerwehrapp.at – siehe [docs/RETTUNGSKARTEN.md](docs/RETTUNGSKARTEN.md)
- **Nur eine App:** die Web-App (PWA) – am iPhone, Android-Handy und PC zum Home-Bildschirm hinzufügen;
  der QR-Code am Aushang öffnet sie. Keine App-Store-Apps, keine APK-Dateien.
- **Offline:** Der Service Worker speichert beim ersten Öffnen die ganze App inkl. Gefahrgut-Daten; Termine, Quiz
  und Einstellungen kommen ohne Netz aus dem zuletzt geladenen Stand
- **Sicherheit:** Content-Security-Policy und weitere Header in `public/_headers`

## Gefahrgut-Daten und Quellen

- **Stoffdaten (UN-Nr., Benennung, Klasse, Gefahrnummer, Gefahrzettel):** Bundesanstalt für Materialforschung und
  -prüfung (BAM) – Datenbank GEFAHRGUT, https://tes.bam.de/en/dangerous-goods-database –
  Lizenz: Datenlizenz Deutschland – Namensnennung – Version 2.0 (https://www.govdata.de/dl-de/by-2-0).
  Auszug der feuerwehrrelevanten Spalten, ergänzt um die ERICard-Zuordnung.
- **Einsatzhinweise:** ERICards (Emergency Response Intervention Cards), © European Chemical Industry Council (Cefic),
  https://ericards.net – Kartenkopf und Karteninhalt unverändert wiedergegeben, nicht zum Verkauf; Leitlinien
  und Haftungsausschluss sind in der App abrufbar. Weicht die ERICard-Einstufung von der aktuellen ADR-Einstufung
  ab, zeigt die App einen Warnhinweis.
- **Aktualisieren** (z. B. bei neuer ADR-Ausgabe): `npm run data:gefahrgut`, danach `public/data/` committen.

## Am eigenen Rechner ausprobieren (vor dem Veröffentlichen)

Es gibt nur **ein** System – die App unter der eigenen Adresse. Zum Ausprobieren einer Änderung am
eigenen Rechner (wird nirgends veröffentlicht):

```bash
npm install
cp .dev.vars.example .dev.vars     # Geheimnisse nur für den eigenen Rechner (Dateiname gibt Cloudflare vor)
npm run lokal                      # baut die App und startet http://localhost:8788
```

Ersteinrichtung lokal mit dem `SETUP_CODE` aus `.dev.vars`.

**Einsatz-Anzeige (BlaulichtSMS) lokal testen** – mit einer Nachbildung der Schnittstelle, ohne echten Zugang:
siehe Anleitung oben in `pruefung/mock-blaulichtsms.mjs`.

**Automatische Prüfung der Schnittstelle** braucht eine leere Datenbank und zwei Terminals:

```bash
# Terminal 1 – Server mit eigener, leerer Datenbank am Rechner
rm -rf .wrangler/pruef-db && npm run lokal -- --persist-to .wrangler/pruef-db
# Terminal 2
npm run pruefen
```
