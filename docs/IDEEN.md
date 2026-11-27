# Verbesserungen und Ideen

## Bereits umgesetzt (Version 2.0)

### Technik
- **Sicherer Login:** PIN wird am Server geprüft statt im Handy, Sperre nach 5 Fehlversuchen (steigend bis 24 h),
  Abmelden beendet die Sitzung wirklich, neue PIN meldet alle Geräte ab.
- **Keine Geheimnisse mehr im Einladungslink** – der Link ist nur noch die Adresse der App.
- **Rollen:** beliebig viele Admins statt eines fest eingetragenen Namens. Jeder kann seine PIN selbst ändern.
- **Offline-fähig:** Die App startet ohne Netz; Gefahrstoffe, Quiz und Einstellungen sind im Gerät gespeichert.
- **Schneller Start:** Bereiche werden erst bei Bedarf geladen, danach im Hintergrund für offline nachgeladen.
- **Datenschutz:** Schriften liegen in der App (kein Google-Fonts-Abruf), keine Firebase/Google-Abhängigkeit mehr.
- **Wartbar:** ein Ordner pro Bereich, gemeinsame Typen für App und Server, Daten als JSON, automatische Tests der Schnittstelle.
- **Datenbank richtet sich selbst ein** – keine manuellen SQL-Schritte in Cloudflare.

### Bedienung und Optik
- Einheitliches Design in Feuerwehr-Rot, Icons statt Emojis, **automatischer Dunkelmodus** (wichtig nachts im Fahrzeug).
- **iPhone und Android:** Navigation öffnet automatisch Apple Karten bzw. Google Maps.
- **Wetter:** echte Niederschlagsmenge der letzten 24 h (vorher falsch berechnet), Windböen, Glätte- und Gewitterhinweis,
  Brandneigung klar als Schätzung gekennzeichnet.
- **Gefahrstoffe:** Suche auch nach Gefahrnummer (Kemler-Zahl), Hinweis auf ERI-Card/Sicherheitsdatenblatt.
- **Fahrzeit** berücksichtigt den Straßenumweg (vorher reine Luftlinie).
- **Ausbildung:** neue Mitglieder sehen standardmäßig alle Kategorien; Admin kann einschränken.
- **Admin:** Mitglieder deaktivieren statt löschen (Ergebnisse bleiben erhalten), letzter Login direkt in der Liste.

## Noch offen aus der alten App
- **KI-Einsatzberater** – kommt zurück, aber mit dem Schlüssel nur am Server (Kosten: ca. 0,1 Cent pro Frage mit Claude Haiku 5.5).
- **Alarm-Funktion** – kommt als echte Push-Benachrichtigung (siehe unten), nicht mehr nur bei offener App.
- **Fragen- und Gefahrstoff-Editor** in der App (bis dahin: `data/*.json` im Repo bearbeiten).

## Ideen für Einsatz und Dienst

Sortiert nach Nutzen im Einsatz. **Fett** = meine Empfehlung für die nächsten Schritte.

| # | Idee | Nutzen | Aufwand |
|---|---|---|---|
| 1 | **Einsatz-Rückmeldung** „Komme / komme später / komme nicht“ mit geschätzter Ankunftszeit, Übersicht im Gerätehaus | Einsatzleiter weiß sofort, wer kommt und wie viele Atemschutzträger/Maschinisten | mittel |
| 2 | **Push-Benachrichtigungen** (Einsatzinfo, Übung, Mitteilung) – auch bei gesperrtem Handy | Infos kommen an, ohne die App zu öffnen. Ergänzung zur offiziellen Alarmierung, kein Ersatz | mittel |
| 3 | **Hydranten & Löschwasserentnahmestellen** auf der Karte (aus OpenStreetMap + eigene Einträge) | Wasserversorgung schneller finden, auch für Nachbarwehren | mittel |
| 4 | **Atemschutzüberwachung** digital: Trupp anlegen, Startdruck, Uhr mit Warnung bei 1/3 und 2/3 Luftverbrauch | Unterstützt den Atemschutzüberwacher, läuft offline | mittel |
| 5 | **Wichtige Telefonnummern** (BH, Bürgermeister, Wasserversorger, Abschleppdienst, Nachbarwehren, LAWZ) | Ein Tipp zum Anrufen statt suchen | klein |
| 6 | **Fahrzeuge & Geräte:** Checkliste nach Einsatz/Übung, Mängelmeldung mit Foto | Nichts fehlt beim nächsten Einsatz | mittel |
| 7 | **Termine & Übungen** mit Zu-/Absage und Anwesenheitsliste | Weniger WhatsApp-Chaos, Ausbildungsnachweis | mittel |
| 8 | **Einsatztagebuch / Bericht:** Zeiten, Fahrzeuge, Mannschaft, Maßnahmen → als PDF für den Bericht | Spart Schreibarbeit nach dem Einsatz | groß |
| 9 | **Fristen:** Atemschutz-Untersuchung, Lehrgänge, Führerschein C – Erinnerung vor Ablauf | Niemand fällt unbemerkt aus | klein |
| 10 | **Objektinfos** für besondere Objekte (BMA, Zufahrt, Schlüsseltresor, Gefahren) | Schnelle Lageinfos beim Anfahren | mittel |
| 11 | **Schwarzes Brett** für Mitteilungen des Kommandos | Infos an alle an einem Ort | klein |

Später möglich: Die App lässt sich mit Capacitor als echte iPhone-/Android-App verpacken
(z. B. für „Critical Alerts“, die den Lautlos-Modus übergehen). Kosten dann: Apple 99 $/Jahr, Google einmalig 25 $.
