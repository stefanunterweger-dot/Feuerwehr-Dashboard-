// Baut die "Seite" der Durchleitung: es gibt keine eigenen Dateien – jede Anfrage geht an functions/[[path]].js.
import { mkdirSync, writeFileSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
writeFileSync('dist/_routes.json', JSON.stringify({ version: 1, include: ['/*'], exclude: ['/robots.txt'] }));
writeFileSync('dist/robots.txt', 'User-agent: *\nDisallow: /\n');
console.log('fwei: dist/_routes.json geschrieben');
