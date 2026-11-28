# Verbesserungen und Ideen

## Bereits umgesetzt (Version 2.0)

### Technik
- **Anmeldung mit Feuerwehrpassnummer statt PIN:** Handy einmal mit Vorname, Nachname und Feuerwehrpassnummer
  registrieren, danach dauerhaft angemeldet. Ein Gerät pro Kamerad, Admins pflegen die Daten (auch als Liste aus
  Excel), sehen und entfernen Geräte. Aushang mit QR-Code zur App, Notfall-Zugang mit dem Einrichtungscode.
- **Feuerwehr Einsatz Info mit Login-Code:** Admin trägt den Code einmal ein – gilt für alle im Live-Tab.
- **Keine Geheimnisse mehr im Einladungslink** der alten App (dort stand die Datenbank-Konfiguration drin).
- **Rollen:** beliebig viele Admins statt eines fest eingetragenen Namens, eigener Abschnitt „Administratoren“.
- **Offline-fähig:** Nach dem ersten Öffnen ist die ganze App samt Gefahrgut im Gerät gespeichert; Termine und Quiz
  zeigen ohne Netz den letzten Stand. Bei schwachem Netz startet die App sofort mit den gespeicherten Daten.
- **Schneller Start:** Bereiche werden erst bei Bedarf geladen, danach im Hintergrund für offline nachgeladen.
- **Datenschutz:** Schriften liegen in der App (kein Google-Fonts-Abruf), keine Firebase/Google-Abhängigkeit mehr.
- **Wartbar:** ein Ordner pro Bereich, gemeinsame Typen für App und Server, Daten als JSON, automatische Tests der Schnittstelle.
- **Datenbank richtet sich selbst ein** – keine manuellen SQL-Schritte in Cloudflare.

### Bedienung und Optik
- Einheitliches Design in Feuerwehr-Rot, Icons statt Emojis, **automatischer Dunkelmodus** (wichtig nachts im Fahrzeug).
- **iPhone und Android:** Navigation öffnet automatisch Apple Karten bzw. Google Maps.
- **Wetter:** echte Niederschlagsmenge der letzten 24 h (vorher falsch berechnet), Windböen, Glätte- und Gewitterhinweis,
  Brandneigung klar als Schätzung gekennzeichnet.
- **Gefahrgut aus amtlichen Quellen:** alle UN-Nummern des ADR (BAM) mit der passenden **ERICard auf Deutsch**
  (Eigenschaften, Gefahren, Schutzausrüstung, Einsatzmaßnahmen, Erste Hilfe). Eingabe wie auf der orangen Warntafel,
  Bedeutung der Gefahrnummer, offline verfügbar.
- **Fahrzeit** berücksichtigt den Straßenumweg (vorher reine Luftlinie).
- **Ausbildung:** Antworten werden gemischt (vorher war die richtige fast immer die zweite), falsche GAMS-Erklärung
  korrigiert; neue Mitglieder sehen standardmäßig alle Kategorien. Die Fragen stammen aus der alten App –
  ein Ausbildner sollte sie einmal fachlich durchsehen.
- **Admin:** Mitglieder deaktivieren statt löschen (Ergebnisse bleiben erhalten), letzter Login direkt in der Liste.

### Neu: Termine
- Eigener Tab **Termine**: Admins legen Übungen, Ausbildungen, Sitzungen, Veranstaltungen und Bewerbe an,
  alle Kameraden sehen sie (auch offline). Ein Tipp übernimmt den Termin in den eigenen Handy-Kalender,
  ein weiterer startet die Navigation zum Ort.
- Der Admin-Bereich ist jetzt über das Schild-Symbol oben rechts erreichbar (nur für Admins sichtbar).

## Noch offen aus der alten App
- **KI-Einsatzberater** – kommt zurück, aber mit dem Schlüssel nur am Server (Kosten: ca. 0,1 Cent pro Frage mit Claude Haiku 5.5).
- **Alarm-Funktion** – kommt als echte Push-Benachrichtigung (siehe unten), nicht mehr nur bei offener App.
- **Fragen-Editor** in der App (bis dahin: `data/quiz.json` im Repo bearbeiten).

## Ideen für Einsatz und Dienst

Sortiert nach Nutzen im Einsatz. **Fett** = meine Empfehlung für die nächsten Schritte.

| # | Idee | Nutzen | Aufwand |
|---|---|---|---|
| 1 | ✅ **BlaulichtSMS angebunden** – wartet nur noch auf den Dashboard-Zugang (Anleitung Schritt 8) | Einsatz, Navigation, Rückmeldungen nach Funktion, ERICard zur UN-Nummer im Alarmtext | erledigt |
| 2 | **Push-Benachrichtigungen** für Mitteilungen und Übungen (nicht für Alarme – die kommen über BlaulichtSMS) | Infos kommen an, ohne die App zu öffnen | mittel |
| 3 | **Hydranten & Löschwasserentnahmestellen** auf der Karte (aus OpenStreetMap + eigene Einträge) | Wasserversorgung schneller finden, auch für Nachbarwehren | mittel |
| 4 | **Atemschutzüberwachung** digital: Trupp anlegen, Startdruck, Uhr mit Warnung bei 1/3 und 2/3 Luftverbrauch | Unterstützt den Atemschutzüberwacher, läuft offline | mittel |
| 5 | **Wichtige Telefonnummern** (BH, Bürgermeister, Wasserversorger, Abschleppdienst, Nachbarwehren, LAWZ) | Ein Tipp zum Anrufen statt suchen | klein |
| 6 | **Fahrzeuge & Geräte:** Checkliste nach Einsatz/Übung, Mängelmeldung mit Foto | Nichts fehlt beim nächsten Einsatz | mittel |
| 7 | **Termine erweitern:** Zu-/Absage, Anwesenheitsliste, Kalender-Abo (Termine erscheinen automatisch im Handy-Kalender). ✅ Schon da: Jahresplan, Serientermine, Duplizieren, Drucken, alle Termine in den Kalender | Weniger WhatsApp-Chaos, Ausbildungsnachweis | mittel |
| 8 | **Einsatztagebuch / Bericht:** Zeiten, Fahrzeuge, Mannschaft, Maßnahmen → als PDF für den Bericht | Spart Schreibarbeit nach dem Einsatz | groß |
| 9 | **Fristen:** Atemschutz-Untersuchung, Lehrgänge, Führerschein C – Erinnerung vor Ablauf | Niemand fällt unbemerkt aus | klein |
| 10 | **Objektinfos** für besondere Objekte (BMA, Zufahrt, Schlüsseltresor, Gefahren) | Schnelle Lageinfos beim Anfahren | mittel |
| 11 | **Schwarzes Brett** für Mitteilungen des Kommandos | Infos an alle an einem Ort | klein |

Später möglich: Die App lässt sich mit Capacitor als echte iPhone-/Android-App verpacken
(z. B. für „Critical Alerts“, die den Lautlos-Modus übergehen). Kosten dann: Apple 99 $/Jahr, Google einmalig 25 $.
