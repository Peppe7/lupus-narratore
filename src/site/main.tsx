import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/cinzel/latin-400.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '../styles.css';
import '../online/client/online.css';
import '../atmosphere.css';
import { NARRATOR_PATH, ONLINE_PATH, SUPERADMIN_PATH } from '../links';
import { checkSuperadmin } from '../online/client/superadmin';
import { registerServiceWorker } from '../pwa';
import { dropOldVoices, keepVoiceOffline } from '../ui/offlineVoice';
import { unlockAudio } from '../ui/sounds';
import { installViewportFix } from '../ui/viewport';
import { Crash } from './Crash';
import { Landing } from './Landing';
import { Gate } from './Maintenance';

/**
 * Sito unico: "/" è la scelta, "/narratore" l'assistente, "/online" (o un invito "?s=CODICE") il gioco a distanza.
 * "/superadmin" è il pannello di chi amministra, aperto anche in manutenzione.
 * Si passa dall'uno all'altro con un vero cambio di pagina, così audio e connessioni ripartono puliti.
 */
const Narrator = lazy(() => import('../App'));
const Online = lazy(() => import('../online/client/OnlineApp').then((m) => ({ default: m.OnlineApp })));

const Superadmin = lazy(() => import('./Superadmin').then((m) => ({ default: m.Superadmin })));

void checkSuperadmin();
const path = location.pathname.replace(/\/+$/, '');
const admin = path === SUPERADMIN_PATH;
const page = new URLSearchParams(location.search).has('s') || path === ONLINE_PATH ? <Online /> : path === NARRATOR_PATH ? <Narrator /> : <Landing />;

installViewportFix();
// iOS sblocca l'audio solo dentro un tocco.
window.addEventListener('pointerup', () => unlockAudio(), { once: true, capture: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Crash>
      <Suspense fallback={null}>{admin ? <Superadmin /> : <Gate>{page}</Gate>}</Suspense>
    </Crash>
  </StrictMode>,
);

registerServiceWorker();
// L'assistente funziona anche senza rete, con tutta la voce; le stanze la rete l'hanno sempre.
if (path === NARRATOR_PATH) keepVoiceOffline();
else if ('caches' in window) void dropOldVoices().catch(() => undefined);
// Musiche di prima, che non servono più.
if ('caches' in window) void caches.delete('musiche-1').catch(() => undefined);
