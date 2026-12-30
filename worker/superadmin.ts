/** Rotte del pannello Superadmin: tutte, tranne l'accesso, vogliono una sessione valida. */
import { MATCH_ID, MATCH_STATES, PAGE, ROOM_ID, ROOM_STATES } from '../src/online/registry';
import { body, site, slow, type Env } from './env';

export const ADMIN_API = '/api/superadmin/';
const COOKIE = 'lupus_admin';

const reply = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const refuse = (error: string, status: number, headers?: Record<string, string>) => reply({ error }, status, headers);

function token(request: Request): string | null {
  const found = request.headers.get('Cookie')?.match(/(?:^|;\s*)lupus_admin=([0-9a-f]{64})(?:;|$)/);
  return found?.[1] ?? null;
}

/** La pagina non può leggerlo, gli altri siti non possono mandarlo. */
const cookie = (url: URL, value: string, seconds: number) =>
  `${COOKIE}=${value}; Path=/api; Max-Age=${seconds}; HttpOnly; SameSite=Strict${url.protocol === 'https:' ? '; Secure' : ''}`;

/** La richiesta arriva dal Superadmin? Senza il suo cookie non si interroga nemmeno il sito. */
export async function isAdmin(request: Request, env: Env): Promise<boolean> {
  const t = token(request);
  if (!t) return false;
  try {
    return await site(env).session(t);
  } catch (e) {
    console.error('Accesso non verificabile', e);
    return false;
  }
}

/** Con IPv6 ogni casa ha miliardi di indirizzi: conta la rete. */
export function network(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const all = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '').toLowerCase()).join(':');
}

const pick = <T extends string>(states: readonly T[], x: string | null): T | null => states.find((s) => s === x) ?? null;

/** Gli identificativi da eliminare, se sono tutti ben fatti. */
function ids(x: unknown, shape: RegExp): string[] | null {
  if (!Array.isArray(x) || !x.length || x.length > PAGE) return null;
  return x.every((id): id is string => typeof id === 'string' && shape.test(id)) ? [...new Set(x)] : null;
}

/** Prima si cancella dalla stanza, poi dal registro. Se una stanza non risponde la sua riga resta, così si può riprovare. */
async function erase(list: string[], one: (id: string) => Promise<void>, forget: (done: string[]) => Promise<void>): Promise<Response> {
  const out = await Promise.allSettled(list.map(one));
  for (const r of out) if (r.status === 'rejected') console.error('Eliminazione non riuscita', r.reason);
  const done = list.filter((_, i) => out[i].status === 'fulfilled');
  if (done.length) await forget(done);
  return reply({ deleted: done.length, failed: list.length - done.length });
}

export async function superadmin(request: Request, env: Env, url: URL, who: string): Promise<Response> {
  const path = url.pathname.slice(ADMIN_API.length);
  const post = request.method === 'POST';
  if (!post && request.method !== 'GET') return refuse('Metodo non previsto.', 405);
  const limit = path === 'accesso' ? env.LIMIT_CREATE : env.LIMIT_JOIN;
  if (limit && !(await limit.limit({ key: who })).success) return slow();
  // Un altro sito non può far partire un comando da qui.
  if (post && request.headers.get('Origin') !== url.origin) return refuse('Richiesta non valida.', 403);
  const room = (id: string) => env.ROOMS.get(env.ROOMS.idFromName(id.split('-')[0]));

  if (path === 'accesso' && post) {
    const { user, password } = await body(request);
    if (typeof user !== 'string' || typeof password !== 'string' || user.length > 200 || password.length > 200) return refuse('Richiesta non valida.', 400);
    const out = await site(env).login(user, password, network(who));
    if ('token' in out) return reply({ ok: true }, 200, { 'Set-Cookie': cookie(url, out.token, out.seconds) });
    if (out.error === 'spento') return refuse('Accesso non configurato. Imposta i segreti SUPERADMIN_USER e SUPERADMIN_PASSWORD (almeno 12 caratteri).', 503);
    if (out.error === 'troppi') return refuse('Troppi tentativi sbagliati. Riprova tra un quarto d’ora.', 429);
    return refuse('Nome utente o password sbagliati.', 401);
  }

  if (!(await isAdmin(request, env))) return refuse('Accesso scaduto. Entra di nuovo.', 401, token(request) ? { 'Set-Cookie': cookie(url, '', 0) } : undefined);

  if (post) {
    const wanted = path === 'uscita' ? {} : await body(request);
    switch (path) {
      case 'uscita':
        await site(env).logout(token(request)!);
        return reply({ ok: true }, 200, { 'Set-Cookie': cookie(url, '', 0) });
      case 'manutenzione':
        if (typeof wanted.maintenance !== 'boolean') return refuse('Richiesta non valida.', 400);
        await site(env).setMaintenance(wanted.maintenance);
        return reply({ maintenance: wanted.maintenance });
      case 'stanze/elimina': {
        const list = ids(wanted.ids, ROOM_ID);
        return list ? erase(list, (id) => room(id).destroy(id), (done) => site(env).forgetRooms(done)) : refuse('Richiesta non valida.', 400);
      }
      case 'partite/elimina': {
        const list = ids(wanted.ids, MATCH_ID);
        return list ? erase(list, (id) => room(id).stopMatch(id), (done) => site(env).forgetMatches(done)) : refuse('Richiesta non valida.', 400);
      }
    }
  } else {
    const page = Math.min(10_000, Math.max(0, Math.trunc(Number(url.searchParams.get('pagina'))) || 0));
    const state = url.searchParams.get('stato');
    switch (path) {
      case 'sessione':
        return reply({ ok: true });
      case 'stanze':
        return reply(await site(env).rooms(pick(ROOM_STATES, state), page));
      case 'partite':
        return reply(await site(env).matches(pick(MATCH_STATES, state), page));
    }
  }
  return refuse('Non trovato.', 404);
}
