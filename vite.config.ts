import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Il base path deve corrispondere al nome del repository su GitHub Pages
// (https://<utente>.github.io/<repository>/). Il workflow lo passa in BASE_PATH.
const base = process.env.BASE_PATH ?? '/lupus-narratore/';

export default defineConfig(() => ({
  base,
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
}));
