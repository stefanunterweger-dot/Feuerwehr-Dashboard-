# FF Sirnitz – Einsatz-App

Web-App (PWA) der Freiwilligen Feuerwehr Sirnitz: Live-Einsatzlage, Wetter, Gefahrstoffe,
Navigation, Ausbildung (Quiz), KI-Einsatzberater und Administration.

Live: https://feuerwehrsirnitz.netlify.app

## Ordner

| Pfad | Inhalt |
|---|---|
| `legacy/` | Unveränderter Originalstand der Live-Seite (gesichert am 27.11.2026) |
| `docs/ANALYSE.md` | Analyse des Originalstands: Aufbau, Funktionen, Probleme |
| `netlify.toml` | Netlify-Konfiguration (aktuell: `legacy/` wird ausgeliefert) |

## Plan für eine wartbare Version

1. **Phase 0: Quellcode sichern** ✅
   Originalstand liegt in `legacy/`. Netlify wird mit diesem GitHub-Repo verbunden,
   dann deployt jeder Push automatisch. Die URL bleibt gleich.
2. **Phase 1: Neue Struktur, gleiche Funktionen**
   Vite + TypeScript, ein Modul pro Tab, CSS getrennt, Daten (Gefahrstoffe, Quiz) als JSON.
3. **Phase 2: Sicherheit**
   Firebase Auth, Firestore-Regeln im Repo, KI-Key nur serverseitig (Netlify Function),
   Firebase-Konfiguration als Umgebungsvariable statt Einladungslink.
4. **Phase 3: Neue Funktionen** (später festzulegen)
