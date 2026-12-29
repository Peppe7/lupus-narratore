import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { voiceCache, voiceFiles } from './vite.voice.ts';

/**
 * Build del sito unico (scelta iniziale, assistente, gioco online), servito da Cloudflare insieme al server delle stanze
 * (vedi wrangler.jsonc). In sviluppo le chiamate /api vanno a `wrangler dev` (porta 8787).
 */
const dir = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: dir('online'),
  base: '/',
  publicDir: dir('public'),
  define: {
    __SITE__: 'true',
    __APP_VERSION__: JSON.stringify((process.env.GITHUB_SHA ?? 'locale').slice(0, 7)),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    voiceFiles('dist-online'),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeManifestIcons: false,
      manifest: {
        id: '/',
        name: 'LUPUS! – Cronache di un villaggio',
        short_name: 'LUPUS!',
        description: 'Scopri chi si nasconde nel branco prima che cali la notte. Gioca al tavolo o online nel Villaggio, a Hogwarts o tra i pirati, in modalità Classica o Party.',
        lang: 'it',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#070b1c',
        theme_color: '#070b1c',
        categories: ['games', 'entertainment'],
        icons: [
          { src: '/icons/cronache-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/cronache-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/cronache-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest,m4a,webp,pdf}'],
        ...voiceCache,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  build: {
    outDir: dir('dist-online'),
    emptyOutDir: true,
  },
  server: { proxy: { '/api': { target: 'http://localhost:8787', ws: true } } },
});
