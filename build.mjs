// Baut die "Seite" der Durchleitung: es gibt keine eigenen Dateien – jede Anfrage geht an functions/[[path]].js.
import { mkdirSync, writeFileSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
writeFileSync('dist/_routes.json', JSON.stringify({ version: 1, include: ['/*'], exclude: ['/robots.txt', '/basemap/*'] }));
// Kartenkacheln brauchen keine Anmeldung → der Browser lädt sie direkt beim Original (kein Function-Aufruf)
writeFileSync('dist/_redirects', '/basemap/* https://feuerwehr.einsatz.or.at/basemap/:splat 302\n');
writeFileSync('dist/robots.txt', 'User-agent: *\nDisallow: /\n');
console.log('fwei: dist/_routes.json geschrieben');
