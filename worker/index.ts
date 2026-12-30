/**
 * Server del gioco online (Cloudflare Workers + Durable Objects).
 * Ogni stanza è un Durable Object: tiene la partita, riceve le scelte dai telefoni
 * via WebSocket e manda a ognuno la sua vista. La logica sta in src/online/room.ts.
 */
import { DurableObject } from 'cloudflare:workers';
import { diff } from '../src/online/patch';
import type { ClientMsg, RoomView, ServerMsg } from '../src/online/protocol';
import { matchId, report, reportKey, roomId } from '../src/online/registry';
import { universeOf, type UniverseId } from '../src/logic/universes';
import { dropClaim, handle, isOldDuplicate, MAX_MEMBERS, newRoom, nextWake, roomLife, setOnline, stopGame, sync, tick, turnOf, upgradeRoom, viewFor, type Outcome, type Room } from '../src/online/room';
import { body, inMaintenance, site, slow, type Env } from './env';
import { ADMIN_API, isAdmin, superadmin } from './superadmin';

export { SiteDO } from './site';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_RE = /^[A-Z2-9]{4,8}$/;

function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

const NO_ROOM = 'Questa stanza non c’è: il codice è sbagliato, oppure la stanza è stata chiusa. Puoi crearne una nuova.';
/** Connessioni aperte per stanza: tutte le persone ammesse, con qualche scheda in più. */
const MAX_SOCKETS = 2 * MAX_MEMBERS;

const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

interface Attachment {
  memberId: string | null;
  /** Codice del dispositivo che aspetta la conferma per riprendersi il posto. */
  claim?: string;
  /** L'app sa ricevere le sole differenze. */
  patch?: boolean;
  /** Pagina da cui arriva la connessione. */
  page?: string;
  /** È il Superadmin: entra anche in manutenzione. */
  admin?: true;
}

/** Scelte che per gli altri cambiano solo un conteggio, finché non chiudono lo scrutinio. */
const COUNTED: ClientMsg['t'][] = ['suspect', 'vote', 'coinPower', 'coinTarget', 'readyToVote'];
/** In una votazione arrivano tutte insieme: gli altri le vedono raggruppate, chi ha scelto ha subito la conferma. */
const GROUP_MS = 80;

const attachment = (ws: WebSocket) => (ws.deserializeAttachment() as Attachment | null) ?? { memberId: null };

function tell(ws: WebSocket, msg: ServerMsg) {
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    /* connessione chiusa */
  }
}

export class RoomDO extends DurableObject<Env> {
  private room: Room | null = null;
  /** Ultimo segno di vita di ogni connessione. */
  private seen = new WeakMap<WebSocket, number>();
  /** Ultima vista mandata a ogni connessione. Se il server si riaddormenta si perde, e si riparte da una vista intera. */
  private sent = new WeakMap<WebSocket, { memberId: string; rev: number; view: RoomView }>();
  /** Conteggi ancora da mandare. Finché aspetta il server resta sveglio; se cadesse, cadrebbero anche le connessioni. */
  private group: ReturnType<typeof setTimeout> | null = null;
  /** Aggiornamenti per il registro del Superadmin, uno dopo l'altro. */
  private reports: Promise<void> = Promise.resolve();
  /** L'ultimo arrivato al registro; undefined se il server si è riaddormentato. */
  private reported: string | null | undefined;

  /** Null se la stanza non è mai stata creata, o è stata cancellata. */
  private async load(): Promise<Room | null> {
    if (!this.room) {
      const saved = await this.ctx.storage.get<Room>('room');
      this.room ??= saved ? upgradeRoom(saved) : null;
    }
    return this.room;
  }

  /** `used`: qualcuno sta usando la stanza (non è solo l'orologio del gioco). */
  private async save(room: Room, used = true): Promise<void> {
    if (used || !room.usedAt) room = { ...room, usedAt: Date.now() };
    // Le stanze di prima del registro ci entrano da adesso.
    room.createdAt ??= Date.now();
    this.room = room;
    try {
      await this.ctx.storage.put('room', room);
    } catch (e) {
      // Troppo grande per essere salvata: si rinuncia alle mosse annullabili più vecchie, non alla partita.
      if (!room.past?.length) throw e;
      console.error('Stanza troppo grande: restano solo gli ultimi annullamenti', e);
      return this.save({ ...room, past: room.past.length > 10 ? room.past.slice(-10) : [] }, used);
    }
    await this.ctx.storage.setAlarm(nextWake(room) ?? Math.max(Date.now() + 3_600_000, room.usedAt! + roomLife(room)));
    this.record(room);
  }

  /** Il registro serve solo al Superadmin: se non risponde la stanza va avanti, e si riprova alla mossa dopo. */
  private record(room: Room) {
    const now = report(room);
    const key = reportKey(now);
    this.later(async () => {
      if (this.reported === undefined) this.reported = (await this.ctx.storage.get<string>('registro')) ?? null;
      if (this.reported === key) return;
      await site(this.env).report(now);
      this.reported = key;
      // Nel frattempo la stanza può essere stata cancellata.
      if (this.room) await this.ctx.storage.put('registro', key);
    });
  }

  private later(job: () => Promise<void>) {
    this.reports = this.reports.then(job).catch((e) => console.error('Registro non aggiornato', e));
  }

  /** Dal pannello Superadmin: cancella la stanza, se è ancora quella. */
  async destroy(id: string) {
    const room = await this.load();
    if (room && roomId(room) === id) await this.erase('La stanza è stata eliminata da chi gestisce l’app. Il codice non è più valido.');
    // Un aggiornamento in ritardo la rimetterebbe nel registro.
    await this.reports;
  }

  /** Dal pannello Superadmin: cancella la partita, se è ancora nella stanza, e riporta tutti in sala d'attesa. */
  async stopMatch(id: string) {
    const room = await this.load();
    if (room && matchId(room) === id) {
      await this.save(stopGame(room, 'La partita è stata eliminata da chi gestisce l’app.', Date.now()), false);
      await this.settle();
      this.broadcast({});
    }
    await this.reports;
  }

  /** Crea la stanza, se il codice è libero. */
  async create(code: string, universe: UniverseId = 'classico'): Promise<boolean> {
    if (await this.load()) return false;
    await this.save(newRoom(code, universe));
    return true;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Serve un WebSocket.', { status: 426 });
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response('Troppe connessioni a questa stanza.', { status: 429 });
    const admin = await isAdmin(request, this.env);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ memberId: null, ...(admin && { admin }) } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    if (typeof data !== 'string' || data.length > 4000) return;
    this.seen.set(ws, Date.now());
    let msg: ClientMsg;
    try {
      msg = JSON.parse(data) as ClientMsg;
    } catch {
      return;
    }
    if (!msg || typeof msg.t !== 'string') return;
    if (msg.t === 'ping') return tell(ws, { t: 'pong' });
    if (msg.t === 'join') {
      if (!attachment(ws).admin && (await inMaintenance(this.env))) {
        tell(ws, { t: 'maintenance' });
        return ws.close(4003, 'manutenzione');
      }
      // Nell'attesa può aver già chiuso: non deve risultare collegato.
      if (ws.readyState !== WebSocket.OPEN) return;
    }
    const room = await this.load();
    if (!room) {
      if (msg.t === 'join') tell(ws, { t: 'error', message: NO_ROOM });
      return;
    }
    const att = attachment(ws);
    if (msg.t === 'sync') {
      this.sent.delete(ws);
      return this.show(ws, null);
    }
    if (isOldDuplicate(room, msg, Date.now())) return this.show(ws, null);
    let base = room;
    let out: Outcome;
    try {
      out = handle(base, att.memberId, msg, Date.now(), rand);
      if (out.busy && (await this.release(out.busy))) {
        // Nell'attesa la partita è andata avanti.
        base = (await this.load())!;
        out = handle(base, att.memberId, msg, Date.now(), rand);
      }
    } catch (e) {
      // Un messaggio malfatto (non dall'app) non deve fermare la stanza.
      console.error('Messaggio non valido', msg.t, e);
      out = { room: base, error: 'Richiesta non valida.' };
    }
    // Durante l'attesa la stanza può essere stata cancellata: non va salvata di nuovo.
    if (!this.room) return tell(ws, { t: 'error', message: NO_ROOM });
    if (out.closeRoom) return this.erase('La stanza è stata chiusa. Il codice non è più valido.', true);
    if (msg.t === 'join') {
      // Chi entra o rientra riparte da una vista intera.
      this.sent.delete(ws);
      att.patch = msg.patch === true;
      att.page = typeof msg.page === 'string' ? msg.page.slice(0, 40) : undefined;
      ws.serializeAttachment(att);
    }
    if (out.memberId && out.memberId !== att.memberId) {
      att.memberId = out.memberId;
      delete att.claim;
      ws.serializeAttachment(att);
      if (att.page) this.replaced(ws, out.memberId, att.page);
    } else if (out.waiting && msg.t === 'join') {
      att.claim = msg.token;
      ws.serializeAttachment(att);
    }
    if (out.room === base && att.memberId && msg.t !== 'join') {
      // Niente di nuovo per gli altri: un errore, o una scelta per un momento già passato.
      for (const s of this.socketsOf(att.memberId)) this.show(s, out.error ?? null);
      return;
    }
    const counted = !out.error && COUNTED.includes(msg.t) && !!base.game && !!out.room.game && turnOf(base) === turnOf(out.room);
    if (out.room !== base) await this.save(out.room);
    if (counted) {
      this.show(ws, null, msg.t);
      this.group ??= setTimeout(() => this.broadcast({}), GROUP_MS);
      return;
    }
    await this.settle();
    if (out.error && !att.memberId) {
      tell(ws, { t: 'error', message: out.error, back: out.back, waiting: out.waiting });
      if (out.waiting) this.broadcast({});
      return;
    }
    this.broadcast(att.memberId ? { [att.memberId]: out.error ?? null } : {}, out.error ? undefined : { ws, action: msg.t });
  }

  /**
   * Cancella la stanza: il codice torna libero. `message`: l'ha chiusa qualcuno, e chi c'è va salutato.
   * `forget`: spariscono anche le sue righe dal registro. Restano solo quelle delle stanze scadute da sole.
   */
  private async erase(message?: string, forget = false) {
    const id = this.room && roomId(this.room);
    this.room = null;
    for (const ws of this.ctx.getWebSockets()) {
      if (message && ws.readyState === WebSocket.OPEN) {
        ws.serializeAttachment({ memberId: null } satisfies Attachment);
        tell(ws, { t: 'out', message });
        ws.close(4001, 'stanza chiusa');
        continue;
      }
      // Chi aspettava di riprendersi il posto non ha più nessuno che possa confermare.
      if (ws.readyState !== WebSocket.OPEN || !attachment(ws).claim) continue;
      ws.serializeAttachment({ memberId: null } satisfies Attachment);
      tell(ws, { t: 'error', message: NO_ROOM });
    }
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.later(async () => {
      this.reported = null;
      if (id) await (forget ? site(this.env).forgetRooms([id]) : site(this.env).closed(id));
    });
  }

  /** Dopo ogni mossa: saluta chi non è più al tavolo e fa entrare chi ha avuto la conferma. */
  private async settle() {
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      const att = attachment(ws);
      const room = this.room!;
      if (att.memberId) {
        if (room.members.some((m) => m.id === att.memberId)) continue;
        // Da qui questa connessione non riceve più niente della stanza.
        ws.serializeAttachment({ memberId: null } satisfies Attachment);
        tell(ws, { t: 'out', message: 'Chi gestisce la stanza ti ha tolto dal tavolo.' });
        ws.close(4001, 'fuori dalla stanza');
      } else if (att.claim) {
        const member = room.members.find((m) => m.token === att.claim);
        if (member) {
          const out = handle(room, null, { t: 'join', name: member.name, token: att.claim }, Date.now(), rand);
          ws.serializeAttachment({ memberId: member.id, patch: att.patch, page: att.page } satisfies Attachment);
          await this.save(out.room);
        } else if (!room.claims?.some((c) => c.token === att.claim)) {
          ws.serializeAttachment({ memberId: null, patch: att.patch, page: att.page } satisfies Attachment);
          tell(ws, { t: 'error', message: 'Il rientro non è stato confermato. Se sei davvero tu, avvisa chi gestisce la stanza e riprova.', back: true });
        }
      }
    }
  }

  /** Un telefono chiuso di colpo può sembrare ancora collegato: gli si chiede un cenno, e se tace si libera il posto. */
  private async release(memberId: string): Promise<boolean> {
    const mine = () => this.socketsOf(memberId);
    const asked = Date.now();
    for (const s of mine()) tell(s, { t: 'check' });
    await new Promise((r) => setTimeout(r, 2500));
    if (!this.room || mine().some((s) => (this.seen.get(s) ?? 0) >= asked)) return false;
    for (const s of mine()) {
      s.serializeAttachment({ memberId: null } satisfies Attachment);
      s.close(4000, 'altro dispositivo');
    }
    await this.save(setOnline((await this.load())!, memberId, false, Date.now(), rand));
    return true;
  }

  async webSocketClose(ws: WebSocket) {
    const disconnected = this.disconnect(ws);
    // Completa la chiusura prima di attendere il salvataggio della stanza.
    ws.close();
    await disconnected;
  }

  async webSocketError(ws: WebSocket) {
    await this.disconnect(ws);
  }

  private async disconnect(ws: WebSocket) {
    const att = attachment(ws);
    if (!att.memberId && !att.claim) return;
    const others = this.ctx.getWebSockets().some((s) => {
      if (s === ws || s.readyState !== WebSocket.OPEN) return false;
      const other = attachment(s);
      return att.memberId ? other.memberId === att.memberId : other.claim === att.claim;
    });
    const room = await this.load();
    if (others || !room) return;
    await this.save(att.memberId ? setOnline(room, att.memberId, false, Date.now(), rand) : dropClaim(room, att.claim!));
    this.broadcast({});
  }

  async alarm() {
    // In manutenzione nessuno può rientrare: le stanze ferme non scadono.
    const keep = !this.ctx.getWebSockets().length && (await inMaintenance(this.env));
    const room = await this.load();
    if (!room) return;
    const now = Date.now();
    if (!this.ctx.getWebSockets().length && now >= (room.usedAt ?? now) + roomLife(room)) return keep ? this.save(room) : this.erase();
    let next = tick(room, now, rand);
    if (next === room) next = sync(structuredClone(room), now, rand);
    await this.save(next, false);
    await this.settle();
    this.broadcast({});
  }

  /**
   * La stessa pagina si è ricollegata: la connessione di prima, magari caduta senza dirlo, non parla più per questa
   * persona. Una mossa rimasta per strada non vale più dopo che è rientrata.
   */
  private replaced(ws: WebSocket, memberId: string, page: string) {
    for (const s of this.socketsOf(memberId)) {
      if (s === ws || attachment(s).page !== page) continue;
      s.serializeAttachment({ memberId: null } satisfies Attachment);
      s.close(4000, 'pagina ricollegata');
    }
  }

  private socketsOf = (memberId: string) => this.ctx.getWebSockets().filter((s) => attachment(s).memberId === memberId);

  /** Manda a ogni telefono la sua vista (e l'eventuale errore a chi ha sbagliato). */
  private broadcast(errors: Record<string, string | null>, ack?: { ws: WebSocket; action: ClientMsg['t'] }) {
    clearTimeout(this.group);
    this.group = null;
    for (const ws of this.ctx.getWebSockets()) {
      // Soltanto il mittente riceve la conferma, senza rivelare le azioni notturne agli altri.
      this.show(ws, errors[attachment(ws).memberId ?? ''] ?? null, ack?.ws === ws ? ack.action : undefined);
    }
  }

  /** La vista di chi sta a questa connessione: intera la prima volta, poi solo quello che cambia rispetto alla sua di prima. */
  private show(ws: WebSocket, error: string | null, received?: ClientMsg['t']) {
    const room = this.room;
    const { memberId, patch } = attachment(ws);
    if (!room || ws.readyState !== WebSocket.OPEN || !memberId || !room.members.some((m) => m.id === memberId)) return;
    let view: RoomView;
    try {
      view = viewFor(room, memberId, Date.now(), error);
    } catch (e) {
      // Il problema di uno non deve lasciare gli altri senza aggiornamenti.
      return console.error('Vista non disponibile', e);
    }
    if (!patch) return tell(ws, { t: 'view', view, received });
    const last = this.sent.get(ws);
    const rev = (last?.rev ?? 0) + 1;
    this.sent.set(ws, { memberId, rev, view });
    // Una vista vale solo per la persona per cui è stata fatta.
    if (last?.memberId === memberId) tell(ws, { t: 'patch', base: last.rev, rev, patch: diff(last.view, view), received });
    else tell(ws, { t: 'view', view, rev, received });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const key = request.headers.get('cf-connecting-ip') ?? 'locale';
    if (url.pathname === '/api/nuova' && request.method === 'POST') {
      if (env.LIMIT_CREATE && !(await env.LIMIT_CREATE.limit({ key })).success) return slow();
      const options = await body(request);
      if ((await inMaintenance(env)) && !(await isAdmin(request, env))) return new Response('App in manutenzione.', { status: 423 });
      for (let i = 0; i < 5; i++) {
        const code = newCode();
        if (await env.ROOMS.get(env.ROOMS.idFromName(code)).create(code, universeOf(options.universe).id)) return Response.json({ code });
      }
      return new Response('Nessun codice libero.', { status: 503 });
    }
    const m = url.pathname.match(/^\/api\/stanza\/([A-Za-z0-9]+)$/);
    if (m) {
      const code = m[1].toUpperCase();
      if (!CODE_RE.test(code)) return new Response('Codice non valido.', { status: 400 });
      if (env.LIMIT_JOIN && !(await env.LIMIT_JOIN.limit({ key })).success) return slow();
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
    }
    if (url.pathname === '/api/stato') {
      if (request.method !== 'GET') return new Response('Metodo non previsto.', { status: 405 });
      if (env.LIMIT_JOIN && !(await env.LIMIT_JOIN.limit({ key })).success) return slow();
      // Lo legge anche la copia dell'assistente su GitHub Pages, che sta a un altro indirizzo.
      return Response.json({ maintenance: await site(env).maintenance() }, { headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } });
    }
    if (url.pathname.startsWith(ADMIN_API)) return superadmin(request, env, url, key);
    if (url.pathname.startsWith('/api/')) return new Response('Non trovato.', { status: 404 });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
