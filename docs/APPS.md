# Apps für Android und iPhone

Die FF-Sirnitz-App gibt es auf drei Wegen. Alle zeigen **dieselbe Oberfläche** – eine Änderung an der
Web-App ist sofort überall, ohne neue Installation.

| Weg | Kosten | Nachfragen bei der Installation | Für wen |
|---|---|---|---|
| **Web-App** (Zum Home-Bildschirm / App installieren) | 0 € | keine | alle – iPhone, Android, PC |
| **Android-App** (Datei von unserer Seite) | 0 € | einmal „Dieser Quelle vertrauen“, evtl. Play-Protect-Hinweis | Android, wer eine „echte“ App möchte |
| **iPhone-App** (App Store / TestFlight) | 99 €/Jahr Apple-Konto *oder* Gebührenbefreiung | keine | erst, wenn ein Apple-Konto da ist |

## Aushang und QR-Codes

Admin-Bereich → **Aushang Feuerwehrhaus → Aushang drucken**. Darauf:

- **QR „Web-App“** → die App-Adresse (iPhone und alle Geräte)
- **QR „Android-App“** → `…/app/android/` – eine Anleitungsseite mit Download-Knopf und Erklärung der
  beiden Android-Nachfragen

Die Registrierung bleibt im Gerät gespeichert – niemand muss die App als Favorit speichern oder sich
neu anmelden. Am iPhone ist wichtig: in der **am Home-Bildschirm installierten** App registrieren.

## Android-App: einmalige Einrichtung (Admin)

Die Android-App wird von GitHub automatisch gebaut, sobald sich etwas an der App-Hülle ändert
(Workflow `.github/workflows/android-app.yml`). Damit Updates sich über die alte Version installieren
lassen, wird sie mit einem eigenen Schlüssel signiert. Dafür einmalig:

1. In **KeePass** einen Eintrag „Android-App Signierschlüssel“ anlegen, Passwort mit dem Generator
   erzeugen (**mindestens 24 Zeichen**, Buchstaben und Ziffern).
2. In **GitHub** im Repository → **Settings → Secrets and variables → Actions → New repository secret**:
   Name `ANDROID_KEYSTORE_PASSWORD`, Wert = das Passwort aus KeePass.
3. Falls die Web-App nicht unter `https://ff-sirnitz.pages.dev` läuft: im selben Menü unter **Variables**
   die Variable `APP_URL` mit der richtigen Adresse anlegen (z. B. `https://ff-sirnitz.pages.dev`).
4. **Actions → Android-App → Run workflow**. Beim ersten Lauf erzeugt der Workflow den Signierschlüssel
   (`android/app/release.p12`, mit dem Passwort geschützt) und legt ihn im Repository ab. Danach liegt die
   App unter **Releases → android-app** und ist über `…/app/android.apk` erreichbar.

> **Das Passwort nie ändern oder verlieren.** Mit einem neuen Schlüssel ließe sich die App nicht mehr
> über die alte installieren – alle müssten sie einmal deinstallieren und neu installieren.

### Warum fragt Android nach?

Apps außerhalb des Play Stores muss man in Android einmal erlauben („Dieser Quelle vertrauen“).
Google Play Protect kennt eine selbst verteilte App außerdem nicht und kann „Unbekannte App“ melden
(„Details → Trotzdem installieren“). Ganz ohne diese Nachfragen ginge es nur über den Play Store
(einmalig 25 $) – nicht eingeplant, weil keine Kosten entstehen sollen.

**Neue Google-Regel:** Google verlangt für Apps außerhalb des Play Stores künftig bestätigte Entwickler
(„Android developer verification“). Seit 30.09.2026 erst in Brasilien, Indonesien, Singapur und Thailand,
weltweit geplant für 2027. Ein kostenloses Konto ist auf 20 Geräte begrenzt. Sobald die Regel für
Österreich gilt, muss die Feuerwehr sich dort registrieren – vorher ändert sich nichts.
Quellen: [Android Developers Blog](https://android-developers.googleblog.com/2026/06/android-developer-verification.html),
[developer.android.com/developer-verification](https://developer.android.com/developer-verification).

## iPhone-App (vorbereitet)

Das Xcode-Projekt liegt unter `ios/`. Der Workflow **iPhone-App bauen (ohne Signatur)** prüft, dass es sich bauen
lässt (ohne Signatur). Zum Installieren auf iPhones braucht es ein **Apple-Entwicklerkonto**:

- regulär 99 € pro Jahr, oder
- **Gebührenbefreiung** für gemeinnützige Organisationen / öffentliche Stellen beantragen
  (developer.apple.com → Programm → Fee Waiver). Der Antrag kostet nichts.

Danach: App-ID `at.ffsirnitz.einsatzapp` anlegen, Verteilung als **„nicht gelistete App“** (nur per Link
auffindbar) oder über **TestFlight**. Die Signatur und der Upload kommen dann in den Workflow –
einfach Bescheid geben.

## Technik

- [Capacitor](https://capacitorjs.com) verpackt die Web-App: `capacitor.config.ts` (Adresse über
  `APP_URL`), Projekte `android/` und `ios/`.
- `native-shell/index.html` ist nur die Ersatzseite für den allerersten Start ohne Netz.
- App-Symbole und Startbilder: `assets/` (erzeugt mit `scripts/make-icons.cjs`), in die Projekte
  übernommen mit `npx @capacitor/assets generate --android --ios --iconBackgroundColor '#ffffff'`.
- Berechtigungen: Kamera (QR-Code am Fahrzeug), Standort (Navi, Einsatzkarte).
