import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Schriften lokal gebündelt (offline, CSP-konform), nur Latin – enthält ä ö ü ß „ “ – · × °
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';
import '@fontsource/bebas-neue/latin-400.css';
import '@fontsource/saira-stencil-one/latin-400.css';
import '@fontsource/alfa-slab-one/latin-400.css';
import './styles.css';
// Designs (Admin wählt eines für alle) – nach styles.css, damit sie dessen Werte überschreiben
import './themes/nachteinsatz.css';
import './themes/signal.css';
import './themes/einsatzjacke.css';
import './themes/oldtimer.css';
import { AuthProvider } from './auth';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initInstallPrompt } from './lib/install';
import { initDesign } from './lib/design';

// früh lauschen: der Browser meldet „kann installiert werden“ oft schon beim Laden
initInstallPrompt();
initDesign();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'));
}
