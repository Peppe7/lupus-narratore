import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { voiceCache, voiceFiles } from './vite.voice.ts';

// Il base path deve corrispondere al nome del repository su GitHub Pages
// (https://<utente>.github.io/<repository>/). Il workflow lo passa in BASE_PATH.
const base = process.env.BASE_PATH ?? '/lupus-narratore/';

export default defineConfig(() => ({
  base,
  define: {
    __SITE__: 'false',
    __APP_VERSION__: JSON.stringify((process.env.GITHUB_SHA ?? 'locale').slice(0, 7)),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    voiceFiles('dist'),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeManifestIcons: false,
      includeAssets: ['icons/cronache-favicon.png', 'icons/cronache-apple.png'],
      manifest: {
        id: base,
        name: 'LUPUS! – Cronache di un villaggio',
        short_name: 'LUPUS!',
        description: 'Scopri chi si nasconde nel branco prima che cali la notte. Gioca al tavolo o online nel Villaggio, a Hogwarts o tra i pirati, in modalità Classica o Party.',
        lang: 'it',
        dir: 'ltr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#070b1c',
        theme_color: '#070b1c',
        categories: ['games', 'entertainment'],
        icons: [
          { src: 'icons/cronache-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/cronache-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/cronache-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Tutto il necessario (codice, stili, font, icone) è precaricato: l'app funziona offline.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest,m4a,webp,pdf}'],
        ...voiceCache,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
}));
