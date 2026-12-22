import { cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * Build del gioco online: pagine servite da Cloudflare insieme al server delle stanze
 * (vedi wrangler.jsonc). In sviluppo le chiamate /api vanno a `wrangler dev` (porta 8787).
 */
const dir = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: dir('online'),
  base: '/',
  publicDir: dir('public'),
  // La voce registrata serve solo online: non finisce nell'app del narratore.
  plugins: [react(), { name: 'voce', closeBundle: () => cpSync(dir('online/voce'), dir('dist-online/voce'), { recursive: true }) }],
  build: {
    outDir: dir('dist-online'),
    emptyOutDir: true,
  },
  server: { proxy: { '/api': { target: 'http://localhost:8787', ws: true } } },
});
