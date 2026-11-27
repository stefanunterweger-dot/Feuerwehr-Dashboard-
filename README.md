# FF Sirnitz – Einsatz-App

Web-App (PWA) der Freiwilligen Feuerwehr Sirnitz: Live-Einsatzlage, Wetter, Gefahrstoffe,
Navigation, Ausbildung (Quiz) und Mitgliederverwaltung. Läuft kostenlos auf Cloudflare.

- **Einrichtung:** [docs/EINRICHTUNG.md](docs/EINRICHTUNG.md)
- **Analyse der alten Version:** [docs/ANALYSE.md](docs/ANALYSE.md)
- **Ideen für die nächsten Schritte:** [docs/IDEEN.md](docs/IDEEN.md)

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/` | Oberfläche (React + TypeScript) |
| `src/modules/<bereich>/` | Ein Ordner pro Tab: `live`, `wetter`, `gefahrstoff`, `navi`, `ausbildung`, `admin` |
| `src/App.tsx` | Tab-Leiste – neuer Bereich = neuer Eintrag in `TABS` |
| `src/styles.css` | Design (Farben/Abstände als Variablen, hell + dunkel) |
| `server/` | Schnittstelle `/api` (Hono) – Login, Mitglieder, Daten |
| `server/schema.ts` | Datenbank-Tabellen; legt sich selbst an und füllt Startdaten ein |
| `functions/api/` | Cloudflare-Anbindung der Schnittstelle |
| `shared/` | Typen, die Oberfläche und Server gemeinsam nutzen |
| `data/` | Startdaten: `quiz.json` (240 Fragen), `gefahrstoffe.json` (59 Stoffe) |
| `public/` | Icons, Manifest, Service Worker (Offline) |
| `tests/` | API-Tests |
| `legacy/` | Unveränderter Stand der alten App (nur zum Nachschlagen) |

## Technik

- **Oberfläche:** React 19, TypeScript, Vite, Leaflet (Karte), Lucide (Icons), Schriften lokal eingebunden (kein Google-Fonts-Abruf)
- **Server:** Cloudflare Pages Functions + Hono, Datenbank Cloudflare D1 (SQLite)
- **Login:** Name + PIN (4–6 Ziffern). PIN wird am Server geprüft (PBKDF2 + Salt + geheimer Schlüssel),
  Sperre nach Fehlversuchen, Sitzung als HttpOnly-Cookie
- **Offline:** App startet ohne Netz; Gefahrstoffe, Quiz und Einstellungen kommen aus dem zuletzt geladenen Stand

## Lokal entwickeln

```bash
npm install
cp .dev.vars.example .dev.vars     # lokale Geheimnisse
npm run preview                    # baut die App und startet http://localhost:8788
npm run test:api                   # API-Tests (bei leerer lokaler Datenbank)
```

Ersteinrichtung lokal mit dem `SETUP_CODE` aus `.dev.vars`.
