import { cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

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
    { name: 'voce', closeBundle: () => cpSync(dir('online/voce'), dir('dist-online/voce'), { recursive: true }) },
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: {
        id: '/',
        name: 'Lupus',
        short_name: 'Lupus',
        description: 'Lupi e villaggio: assistente per il narratore e gioco online.',
        lang: 'it',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#070b1c',
        theme_color: '#070b1c',
        categories: ['games', 'entertainment'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest,m4a,webp}'],
        // La voce sono oltre mille file: si conservano man mano che servono, non tutti subito.
        globIgnores: ['voce/**'],
        runtimeCaching: [
          // Se si rifanno le registrazioni va cambiato questo nome (e tolto il vecchio in src/site/main.tsx), o i telefoni tengono le vecchie.
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/voce/'),
            handler: 'CacheFirst',
            options: { cacheName: 'voce-4', cacheableResponse: { statuses: [200] } },
          },
        ],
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
