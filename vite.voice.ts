import { cpSync } from 'node:fs';
import { type Plugin } from 'vite';
import type { VitePWAOptions } from 'vite-plugin-pwa';
import VOICE from './src/online/voce-versione.json' with { type: 'json' };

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

// La versione sta in src/online/voce-versione.json: la leggono anche il lettore e lo scaricamento per l'uso senza rete.
export const voiceCache: VitePWAOptions['workbox'] = {
  // Le icone grandi servono solo al telefono quando installa l'app; `lupus*` e `narratore*` sono quelle di prima.
  globIgnores: ['voce/**', 'icons/{lupus,narratore}*', 'icons/cronache-{512,maskable}.png'],
  runtimeCaching: [{
    // Il percorso può includere il nome del repository prima di /voce/.
    urlPattern: new RegExp(`/voce/[0-9a-f]{8}\\.m4a\\?v=${VOICE.versione}$`),
    handler: 'CacheFirst',
    options: { cacheName: `voce-${VOICE.versione}`, cacheableResponse: { statuses: [200] } },
  }],
};
