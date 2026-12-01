import { DEFAULT_DESIGN, isDesignId, type DesignId } from '../../shared/types';

// Design der App: der Admin wählt es für alle (Admin-Bereich → Design). Umgesetzt über <html data-design="…">;
// jedes Design ist eine eigene CSS-Datei unter src/themes/ und überschreibt nur Variablen und einzelne Bauteile.
// Das zuletzt bekannte Design steht im Gerät, damit die App beim Öffnen gleich richtig aussieht (auch offline).

const KEY = 'ffs-design';

function readCached(): DesignId {
  try {
    const v = localStorage.getItem(KEY);
    return isDesignId(v) ? v : DEFAULT_DESIGN;
  } catch {
    return DEFAULT_DESIGN;
  }
}

let saved: DesignId = DEFAULT_DESIGN;

/** Farbe der Statusleiste (Android, installierte App) passend zur Kopfzeile */
function updateThemeColor() {
  const color = getComputedStyle(document.documentElement).getPropertyValue('--livery').trim();
  if (!color) return;
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', color));
}

function setAttr(id: DesignId) {
  if (id === DEFAULT_DESIGN) delete document.documentElement.dataset.design;
  else document.documentElement.dataset.design = id;
  updateThemeColor();
}

/** Design anwenden. persist = für dieses Gerät merken (gespeicherte Auswahl des Admins); sonst nur Vorschau */
export function applyDesign(id: unknown, persist = true) {
  const d = isDesignId(id) ? id : DEFAULT_DESIGN;
  if (persist) {
    saved = d;
    try { localStorage.setItem(KEY, d); } catch { /* Speicher gesperrt */ }
  }
  setAttr(d);
}

/** Vorschau beenden: zurück zum gespeicherten Design */
export function resetDesignPreview() {
  setAttr(saved);
}

export const currentDesign = (): DesignId => saved;

/** Beim Start: gemerktes Design sofort, dann das aktuelle vom Server (geht auch ohne Anmeldung) */
export function initDesign() {
  saved = readCached();
  setAttr(saved);
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', updateThemeColor);
  fetch('/api/design', { credentials: 'same-origin' })
    .then(r => (r.ok ? r.json() : null))
    .then((r: { design?: string } | null) => { if (r?.design && r.design !== saved && !document.documentElement.dataset.designPreview) applyDesign(r.design); })
    .catch(() => { /* offline: gemerktes Design bleibt */ });
}
