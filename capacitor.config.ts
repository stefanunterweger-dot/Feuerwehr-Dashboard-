import type { CapacitorConfig } from '@capacitor/cli';

// Die Apps für Android und iPhone zeigen die Web-App von unserer eigenen Adresse an.
// Vorteil: jede Änderung an der Web-App ist sofort auch in den Apps – ohne neue Installation.
// Nach dem ersten Start funktioniert alles auch offline (Service Worker der Web-App).
// Adresse der Web-App: Umgebungsvariable APP_URL (in GitHub als Repository-Variable APP_URL einstellbar).
const appUrl = process.env.APP_URL ?? 'https://ff-sirnitz.pages.dev';

const config: CapacitorConfig = {
  appId: 'at.ffsirnitz.einsatzapp',
  appName: 'FF Sirnitz',
  // Nur die Ersatzseite für den allerersten Start ohne Netz – die eigentliche App kommt von appUrl
  webDir: 'native-shell',
  server: {
    url: appUrl,
    errorPath: 'index.html',
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#ffffff',
  },
  ios: {
    // Service Worker (Offline) funktionieren im iPhone-WebView nur für "App-Bound Domains"
    limitsNavigationsToAppBoundDomains: true,
    backgroundColor: '#ffffff',
    contentInset: 'never',
  },
};

export default config;
