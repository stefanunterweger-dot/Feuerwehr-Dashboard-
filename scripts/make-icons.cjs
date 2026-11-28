// Aufruf (im Projektordner, braucht Playwright mit Chromium): node scripts/make-icons.cjs <Zielordner>
// Danach: Dateien nach public/ (icon-192, icon-512, apple-touch-icon, favicon) und assets/ (für die Apps) kopieren.
// App-Symbole aus Wappen + Feuerwehr-Logo erzeugen (alle Größen, inkl. maskierbar und Android adaptiv)
const { chromium } = require('playwright');
const fs = require('fs');
const repo = process.cwd();
const wappen = fs.readFileSync(`${repo}/src/assets/wappen.svg`, 'utf8');
const flamme = fs.readFileSync(`${repo}/src/assets/logo-feuerwehr.svg`, 'utf8');
const dataUrl = s => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');
// content: Breite des Logo-Paars relativ zur Kantenlänge; bg: Hintergrund
function html(size, { scale, bg, transparent }) {
  const H = size * scale;               // Logohöhe
  const gap = H * 0.11;
  return `<!doctype html><html><body style="margin:0;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;background:${transparent ? 'transparent' : bg}">
    <div style="display:flex;align-items:center;gap:${gap}px">
      <img src="${dataUrl(wappen)}" style="height:${H}px">
      <div style="width:${Math.max(1, size / 256)}px;height:${H * 0.8}px;background:#d4d4d8"></div>
      <img src="${dataUrl(flamme)}" style="height:${H * 1.02}px">
    </div></body></html>`;
}
(async () => {
  const b = await chromium.launch();
  const out = process.argv[2];
  fs.mkdirSync(out, { recursive: true });
  const shoot = async (name, size, opts) => {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    await p.setContent(html(size, opts));
    await p.waitForTimeout(100);
    await p.screenshot({ path: `${out}/${name}`, omitBackground: !!opts.transparent });
    await p.close();
  };
  const W = { bg: '#ffffff' };
  await shoot('icon-1024.png', 1024, { ...W, scale: 0.44 });          // iOS / Capacitor (vollflächig, iOS rundet selbst)
  await shoot('icon-512.png', 512, { ...W, scale: 0.43 });            // PWA, maskierbar (Inhalt im sicheren Kreis)
  await shoot('icon-192.png', 192, { ...W, scale: 0.43 });
  await shoot('apple-touch-icon.png', 180, { ...W, scale: 0.44 });
  await shoot('fav-48.png', 48, { ...W, scale: 0.62 });
  await shoot('fav-32.png', 32, { ...W, scale: 0.66 });
  await shoot('fav-16.png', 16, { ...W, scale: 0.72 });
  await shoot('android-foreground.png', 1024, { scale: 0.33, transparent: true });
  await shoot('splash.png', 2732, { ...W, scale: 0.12 });
  await shoot('splash-dark.png', 2732, { bg: '#111214', scale: 0.12 }); // adaptiv: Vordergrund (sicherer Bereich 66 %)
  await b.close();
})();
