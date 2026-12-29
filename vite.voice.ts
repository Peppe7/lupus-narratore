import { cpSync } from 'node:fs';
import { type Plugin } from 'vite';
import type { VitePWAOptions } from 'vite-plugin-pwa';

/** Stesso archivio di registrazioni sul sito Cloudflare e sull’assistente di GitHub Pages. */
export function voiceFiles(folder: 'dist' | 'dist-online'): Plugin {
  return {
    name: 'voce',
    apply: 'build',
    writeBundle() {
      cpSync(new URL('./online/voce', import.meta.url), new URL(`./${folder}/voce`, import.meta.url), { recursive: true });
    },
  };
}

// A ogni nuova registrazione aggiornare anche ?v= in voice.ts e la pulizia delle vecchie cache.
export const voiceCache: VitePWAOptions['workbox'] = {
  // Le icone grandi servono solo al telefono quando installa l'app; `lupus*` e `narratore*` sono quelle di prima.
  globIgnores: ['voce/**', 'icons/{lupus,narratore}*', 'icons/cronache-{512,maskable}.png'],
  runtimeCaching: [{
    // Il percorso può includere il nome del repository prima di /voce/.
    urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/voce\/[0-9a-f]{8}\.m4a$/.test(url.pathname) && url.searchParams.get('v') === '7',
    handler: 'CacheFirst',
    options: { cacheName: 'voce-7', cacheableResponse: { statuses: [200] } },
  }],
};
