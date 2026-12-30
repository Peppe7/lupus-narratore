import type { RoomDO } from './index';
import type { SiteDO } from './site';

export interface Env {
  ROOMS: DurableObjectNamespace<RoomDO>;
  SITE: DurableObjectNamespace<SiteDO>;
  ASSETS: Fetcher;
  /** Limiti per indirizzo, contro chi crea stanze o connessioni a raffica. */
  LIMIT_CREATE?: RateLimit;
  LIMIT_JOIN?: RateLimit;
  /** Credenziali del Superadmin: segreti del Worker, mai nel codice. Se mancano il pannello resta chiuso. */
  SUPERADMIN_USER?: string;
  SUPERADMIN_PASSWORD?: string;
}

export const site = (env: Env) => env.SITE.get(env.SITE.idFromName('sito'));

/** Se lo stato del sito non si riesce a leggere, si gioca. */
export async function inMaintenance(env: Env): Promise<boolean> {
  try {
    return await site(env).maintenance();
  } catch (e) {
    console.error('Stato del sito non disponibile', e);
    return false;
  }
}

/** Il contenuto di una richiesta, vuoto se manca o non è valido. */
export async function body(request: Request): Promise<Record<string, unknown>> {
  const data: unknown = await request.json().catch(() => null);
  return data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
}

export const slow = () => new Response('Troppe richieste. Riprova tra un minuto.', { status: 429 });
