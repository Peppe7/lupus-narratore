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
import { NARRATOR_PATH, ONLINE_PATH } from '../links';
import { ownerKey, takeOwnerLink } from '../online/client/owner';
import { registerServiceWorker } from '../pwa';
import { unlockAudio } from '../ui/sounds';
import { installViewportFix } from '../ui/viewport';
import { Landing } from './Landing';

/**
 * Sito unico: "/" è la scelta, "/narratore" l'assistente, "/online" (o un invito "?s=CODICE") il gioco a distanza.
 * Si passa dall'uno all'altro con un vero cambio di pagina, così audio e connessioni ripartono puliti.
 */
const Narrator = lazy(() => import('../App'));
const Online = lazy(() => import('../online/client/OnlineApp').then((m) => ({ default: m.OnlineApp })));

takeOwnerLink();
const owner = !!ownerKey();
const path = location.pathname.replace(/\/+$/, '');
const page = new URLSearchParams(location.search).has('s') || path === ONLINE_PATH ? <Online /> : path === NARRATOR_PATH ? <Narrator /> : <Landing owner={owner} />;

installViewportFix();
// iOS sblocca l'audio solo dentro un tocco.
window.addEventListener('pointerup', () => unlockAudio(), { once: true, capture: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={null}>{page}</Suspense>
  </StrictMode>,
);

registerServiceWorker();
// Registrazioni e musiche di prima, che non servono più.
if ('caches' in window) for (const old of ['voce', 'voce-2', 'voce-3', 'voce-4', 'voce-5', 'voce-6', 'musiche-1']) void caches.delete(old).catch(() => undefined);
