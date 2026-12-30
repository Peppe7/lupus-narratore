import DURATIONS from '../online/durations.json';
import VOICE from '../online/voce-versione.json';

/**
 * Le registrazioni del narratore sul telefono: il service worker conserva quelle ascoltate (vedi vite.voice.ts),
 * qui si scaricano le altre con calma, così la voce c'è tutta anche senza rete.
 * La versione è in voce-versione.json: cambia da sola quando si pubblica una voce nuova.
 */
export const VOICE_CACHE = `voce-${VOICE.versione}`;
export const voiceUrl = (id: string) => `${import.meta.env.BASE_URL}voce/${id}.m4a?v=${VOICE.versione}`;

const PARALLEL = 4;
const START_AFTER_MS = 6000;
const RETRY_MS = 60_000;
const MAX_RETRY_MS = 30 * 60_000;

/** Toglie le registrazioni delle versioni precedenti, che nessuno chiede più. */
export async function dropOldVoices() {
  for (const key of await caches.keys()) if (/^voce(-\d+)?$/.test(key) && key !== VOICE_CACHE) await caches.delete(key);
}

/** Scarica quello che manca. Vero se alla fine c'è tutto. */
export async function fetchVoices(ids: string[] = Object.keys(DURATIONS)): Promise<boolean> {
  const cache = await caches.open(VOICE_CACHE);
  const have = new Set((await cache.keys()).map((r) => r.url));
  const missing = ids.map((id) => new URL(voiceUrl(id), location.href).href).filter((url) => !have.has(url));
  let ok = true;
  const next = async () => {
    for (let url = missing.shift(); url && ok; url = missing.shift()) {
      try {
        const r = await fetch(url, { priority: 'low' } as RequestInit);
        // Una pagina d'errore non deve restare al posto di una registrazione.
        if (r.status !== 200 || /^text\//.test(r.headers.get('content-type') ?? '')) throw new Error(`${r.status}`);
        await cache.put(url, r);
      } catch {
        // Senza rete o senza spazio si smette: si riprova più tardi.
        ok = false;
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, next));
  return ok;
}

/** All'avvio dell'assistente: pulizia subito, il resto quando la pagina è già in uso. Rispetta il risparmio dati. */
export function keepVoiceOffline() {
  if (!('caches' in globalThis) || !('serviceWorker' in navigator)) return;
  void dropOldVoices().catch(() => undefined);
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  let busy = false;
  let done = false;
  let pause = RETRY_MS;
  const run = async () => {
    if (busy || done || !navigator.onLine) return;
    busy = true;
    done = await fetchVoices().catch(() => false);
    busy = false;
    if (done) return;
    window.setTimeout(run, pause);
    pause = Math.min(MAX_RETRY_MS, pause * 2);
  };
  window.addEventListener('online', () => void run());
  window.setTimeout(run, START_AFTER_MS);
}
