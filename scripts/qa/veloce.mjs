// Il server vero con l'orologio di gioco accelerato: voci, turni e scadenze durano VELOCITA volte meno, così una partita
// automatica intera si prova in un paio di minuti. Serve solo per le prove in locale e non fa parte di ciò che si pubblica.
//   npx wrangler dev scripts/qa/veloce.mjs --port 8787
import server, { RoomDO as Room, SiteDO } from '../../worker/index.ts';

const VELOCITA = 20;
const real = Date.now;
let start;
Date.now = () => (start ??= real()) + (real() - start) * VELOCITA;
/** La sveglia della stanza suona all'ora vera: in millisecondi interi e mai prima, altrimenti il server locale la perde. */
const wakeAt = (at) => Math.ceil(real() + Math.max(0, at - Date.now()) / VELOCITA);

export { SiteDO };
export class RoomDO extends Room {
  constructor(ctx, env) {
    const { storage } = ctx;
    const setAlarm = storage.setAlarm.bind(storage);
    storage.setAlarm = (at) => setAlarm(wakeAt(at));
    super(ctx, env);
  }
}
export default {
  fetch: (request, env, ctx) => (new URL(request.url).pathname === '/api/velocita' ? Response.json(VELOCITA) : server.fetch(request, env, ctx)),
};
