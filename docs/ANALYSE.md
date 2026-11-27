# Analyse: FF Sirnitz Einsatz-App (Stand 27.11.2026)

Grundlage ist die Live-Version unter https://feuerwehrsirnitz.netlify.app.
Der Code liegt unverändert in [`/legacy`](../legacy).

## Aufbau heute

- **Eine einzige Datei** `index.html` (~2.000 Zeilen: HTML, CSS und JavaScript gemischt)
- `quiz_data.js`: 240 Quizfragen in 10 Kategorien
- `sw.js`: Service Worker (HTML network-first, Assets cache-first)
- `manifest.json` und Icons: installierbar als PWA (iPhone-Homescreen)
- **Datenbank:** Firebase Firestore (Compat-SDK 10.12, aus dem CDN geladen)
- **Hosting:** Netlify, vermutlich per Drag-and-drop hochgeladen (ohne Git, ohne Build)
- **Externe Dienste:** Open-Meteo (Wetter), Windy (Karte), Leaflet + OpenStreetMap/Nominatim
  (Karte und Adresssuche), feuerwehr.einsatz.or.at (LFV-Einsatzkarte als iframe),
  Anthropic API (KI-Chat)

### Firestore-Collections

| Collection | Inhalt |
|---|---|
| `members` | Name, Dienstgrad, `pinHash`, `isAdmin`, `aiAccess`, `quizAccess` |
| `activity` | letzter Login und Anzahl der Logins pro Mitglied |
| `quizQuestions/data` | bearbeitete Quizfragen (überschreibt `quiz_data.js`) |
| `quizResults` | Quiz-Ergebnisse pro Mitglied |
| `config/live` | URL der LFV-Einsatzkarte |
| `config/ai` | Anthropic-API-Key (**im Klartext**) |
| `alarms` | ausgelöste Alarme |

## Funktionen (Tabs)

| Tab | Inhalt |
|---|---|
| Live | LFV-Einsatzkarte (iframe), Adresse → Apple Maps oder Karte in der App |
| Wetter | Open-Meteo-Werte, selbst berechnete Waldbrandgefahr, Windy-Karte, Link zu UWZ |
| Gefahrstoff | GAMS-Regel, 59 fest eingebaute Stoffe (UN-Nr., Kemler-Zahl, Maßnahmen, PSA, Absperrradius) |
| Navi | Leaflet-Karte, Adresssuche, Luftlinie und geschätzte Fahrzeit, Absprung nach Apple oder Google Maps |
| Ausbildung | Quiz, Auswertung pro Kamerad, Fragen-Editor, Kategorien pro Mitglied freigeben |
| KI | Chat mit Claude Haiku 4.5 als „Einsatzberater“ (Verlauf nur lokal) |
| Admin | Mitglieder mit PIN, KI-Freigabe, Live-URL, Einladungslink, Admin-PIN, Aktivität, Alarm auslösen |

## Probleme

### Sicherheit (kritisch)

1. **Keine echte Authentifizierung.** Der PIN wird nur im Browser geprüft. Ohne Firebase Auth
   muss Firestore offen sein. Jeder mit der Firebase-Konfiguration kann alle Daten lesen und
   ändern. Die Konfiguration steckt im Einladungslink (WhatsApp).
2. **PINs sind trivial zu knacken.** 4 Stellen, SHA-256 mit festem Salt `ff-sirnitz`, also nur
   10.000 Möglichkeiten. Wer Datenbankzugriff hat, kann sich außerdem selbst `isAdmin: true` setzen.
3. **Der API-Key liegt im Klartext in Firestore.** Laut Text in der App ist er „verschlüsselt“,
   das stimmt nicht. Jedes Gerät lädt ihn herunter (`anthropic-dangerous-direct-browser-access`)
   und kann ihn missbrauchen.
4. Die Sperre nach 5 falschen PINs steht nur im `localStorage` und lässt sich umgehen.

### Funktion

5. **Der Alarm kommt nur bei offener App an.** Es gibt keine Push-Benachrichtigung, bei gesperrtem
   Handy kommt nichts an.
6. Die Waldbrandgefahr ist eine eigene Formel und keine offizielle Warnstufe.
7. Die Navigation ist auf das iPhone ausgerichtet (Apple Maps), die Fahrzeit ist nur aus der
   Luftlinie geschätzt.
8. Die Gefahrstoffe sind fest im Code und nur durch Codeänderung pflegbar.
9. Der Admin ist namentlich fest eingetragen (`ADMIN_NAME`), es gibt nur einen.
10. Das KI-Modell ist veraltet, der Chatverlauf bleibt nur auf dem jeweiligen Gerät.

### Wartbarkeit

11. Alles liegt in einer Datei, mit Inline-Styles, Inline-Event-Handlern und Emojis als Icons.
12. Es gab keine Versionsverwaltung, keinen Build und keine Tests. Ein Fehler beim Hochladen
    überschreibt die Live-Version ohne Möglichkeit zur Rückkehr.
