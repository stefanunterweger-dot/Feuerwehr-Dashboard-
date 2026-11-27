import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: true },
  server: {
    // "npm run dev": API-Anfragen an den lokalen Cloudflare-Server (npm run preview) weiterleiten
    proxy: { '/api': 'http://localhost:8788' },
  },
});
