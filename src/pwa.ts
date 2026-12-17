import { registerSW } from 'virtual:pwa-register';

/**
 * Registra il service worker generato da vite-plugin-pwa (precache completo per l'uso offline).
 * Con una nuova versione la pagina si ricarica da sola: la partita in corso è in localStorage
 * e riprende esattamente dal punto in cui era.
 */
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  registerSW({ immediate: true });
}
