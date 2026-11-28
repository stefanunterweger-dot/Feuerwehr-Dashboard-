import { createHash } from 'node:crypto';
import { cpSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Hilfsdateien des PDF-Viewers (Standardschriften, Zeichentabellen, Ersatz-Decoder) nach dist/pdfjs/ kopieren.
 * Sie werden erst bei Bedarf geladen und dann vom Service Worker dauerhaft gespeichert.
 */
function copyPdfjsAssets(): Plugin {
  let dist = 'dist';
  let root = '.';
  return {
    name: 'ff-copy-pdfjs',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      dist = resolve(config.root, config.build.outDir);
    },
    writeBundle() {
      const src = resolve(root, 'node_modules/pdfjs-dist');
      for (const dir of ['standard_fonts', 'cmaps', 'wasm']) {
        cpSync(join(src, dir), join(dist, 'pdfjs', dir), { recursive: true, filter: f => !/LICENSE/.test(f) });
      }
    },
  };
}

/**
 * Trägt nach dem Build alle Dateien in den Service Worker ein (Offline-Vorrat) und gibt ihm eine
 * Versionsnummer aus dem Inhalt – so wird nach jedem Update automatisch neu geladen und aufgeräumt.
 */
function precacheServiceWorker(): Plugin {
  let dist = 'dist';
  return {
    name: 'ff-precache-sw',
    apply: 'build',
    configResolved(config) {
      dist = resolve(config.root, config.build.outDir); // auch bei "vite build --outDir …" das richtige Verzeichnis
    },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const f of readdirSync(dir)) {
          const p = join(dir, f);
          if (statSync(p).isDirectory()) walk(p);
          else files.push('/' + relative(dist, p).split('\\').join('/'));
        }
      };
      walk(dist);
      const precache = files
        .filter(f => !/\.(map)$/.test(f) && !['/sw.js', '/index.html', '/404.html', '/_headers', '/_redirects'].includes(f))
        .filter(f => f.startsWith('/assets/') || f.startsWith('/data/') || /\.(png|ico|webmanifest)$/.test(f))
        .sort();
      const hash = createHash('sha256');
      for (const f of [...precache, '/index.html']) hash.update(f).update(readFileSync(join(dist, f)));
      const build = hash.digest('hex').slice(0, 12);
      const swPath = join(dist, 'sw.js');
      const sw = readFileSync(swPath, 'utf8')
        .replace("'__BUILD__'", JSON.stringify(build))
        .replace('/*__PRECACHE__*/ []', JSON.stringify(precache));
      writeFileSync(swPath, sw);
    },
  };
}

export default defineConfig({
  plugins: [react(), copyPdfjsAssets(), precacheServiceWorker()],
  build: { outDir: 'dist', sourcemap: true },
  server: {
    // "npm run dev": API-Anfragen an den lokalen Cloudflare-Server (npm run preview) weiterleiten
    proxy: { '/api': 'http://localhost:8788' },
  },
});
