import { useSyncExternalStore } from 'react';
import { isIos, isStandalone } from './device';

// „App installieren“ mit einem Tippen (Android, PC: Chrome, Edge, Samsung Internet). Der Browser meldet mit
// „beforeinstallprompt“, dass die App installiert werden kann – das Ereignis kommt früh, deshalb lauscht
// initInstallPrompt() schon beim Start (main.tsx). Am iPhone gibt es das nicht: dort bleibt die Anleitung
// (Teilen → Zum Home-Bildschirm).

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let deferred: InstallEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());

export function initInstallPrompt() {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); // eigener Knopf statt der kleinen Leiste des Browsers
    deferred = e as InstallEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    notify();
  });
}

export type InstallState =
  /** läuft schon als installierte App (vom Startbildschirm) */
  | 'standalone'
  /** gerade installiert (Browser-Tab ist noch offen) */
  | 'installed'
  /** Knopf möglich */
  | 'available'
  /** iPhone/iPad im Browser: nur per Anleitung */
  | 'ios'
  /** Browser bietet es (noch) nicht an – über das Browser-Menü */
  | 'manual';

function snapshot(): InstallState {
  if (isStandalone()) return 'standalone';
  if (installed) return 'installed';
  if (deferred) return 'available';
  return isIos() ? 'ios' : 'manual';
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb); }; }, snapshot);
}

/** Installations-Dialog des Browsers öffnen */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const e = deferred;
  if (!e) return 'unavailable';
  deferred = null; // der Browser erlaubt den Dialog nur einmal je Ereignis
  notify();
  await e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === 'accepted') installed = true;
  notify();
  return outcome;
}
