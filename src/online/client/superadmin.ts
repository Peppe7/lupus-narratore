import type { MatchPage, RoomPage } from '../registry';
import { local } from '../../ui/safeStorage';
import { signal } from '../../ui/signal';

/**
 * Accesso del Superadmin. La prova vera è un cookie che la pagina non può leggere: qui resta solo il fatto di essere
 * entrati, per sapere cosa mostrare. Ogni comando lo verifica il server.
 */
const KEY = 'lupus.superadmin';
const signedIn = signal(local.get(KEY) === '1');
export const useSuperadmin = signedIn.use;

function update(on: boolean) {
  if (on) local.set(KEY, '1');
  else local.remove(KEY);
  if (on !== signedIn.get()) signedIn.set(on);
}

/** Con `data` è un comando, senza è una lettura. */
async function call<T>(path: string, data?: object): Promise<T> {
  const r = await fetch(`/api/superadmin/${path}`, data ? { method: 'POST', body: JSON.stringify(data) } : { cache: 'no-store' }).catch(() => null);
  if (!r) throw new Error('Il server non risponde. Controlla la connessione e riprova.');
  if (r.status === 401) update(false);
  // Il limite di richieste risponde con un testo semplice.
  const text = await r.text();
  let out: { error?: string } = {};
  try {
    out = JSON.parse(text) as typeof out;
  } catch {
    if (r.ok) throw new Error('Risposta non valida. Riprova.');
  }
  if (!r.ok) throw new Error(out.error ?? (r.status === 429 ? text : 'Operazione non riuscita. Riprova.'));
  return out as T;
}

export async function signIn(user: string, password: string) {
  await call('accesso', { user, password });
  update(true);
}

export async function signOut() {
  await call('uscita', {});
  update(false);
}

/** All'avvio, solo su un dispositivo che era entrato: se l'accesso è scaduto l'app torna quella di tutti. */
export async function checkSuperadmin() {
  if (signedIn.get()) await call('sessione').catch(() => undefined);
}

export interface Lists {
  stanze: RoomPage;
  partite: MatchPage;
}
export const list = <K extends keyof Lists>(what: K, state: string | null, page: number) =>
  call<Lists[K]>(`${what}?pagina=${page}${state ? `&stato=${state}` : ''}`);
export const erase = (what: keyof Lists, ids: string[]) => call<{ deleted: number; failed: number }>(`${what}/elimina`, { ids });
export const setMaintenance = (maintenance: boolean) => call<{ maintenance: boolean }>('manutenzione', { maintenance });
