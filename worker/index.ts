/**
 * Server del gioco online (Cloudflare Workers + Durable Objects).
 * Ogni stanza è un Durable Object: tiene la partita, riceve le scelte dai telefoni
 * via WebSocket e manda a ognuno la sua vista. La logica sta in src/online/room.ts.
 */
import { DurableObject } from 'cloudflare:workers';
import type { ClientMsg, ServerMsg } from '../src/online/protocol';
import { isOwnerKey } from '../src/online/owner';
import { handle, newRoom, nextWake, setOnline, setOwner, sync, tick, viewFor, type Room } from '../src/online/room';

interface Env {
  ROOMS: DurableObjectNamespace<RoomDO>;
  ASSETS: Fetcher;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_RE = /^[A-Z2-9]{4,8}$/;

function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

interface Attachment {
  memberId: string | null;
}

export class RoomDO extends DurableObject<Env> {
  private room: Room | null = null;
  /** Ultimo segno di vita di ogni connessione. */
  private seen = new WeakMap<WebSocket, number>();

  private async load(code: string): Promise<Room> {
    if (!this.room) this.room = (await this.ctx.storage.get<Room>('room')) ?? newRoom(code);
    return this.room;
  }

  private async save(room: Room) {
    this.room = room;
    await this.ctx.storage.put('room', room);
    const wake = nextWake(room);
    if (wake !== null) await this.ctx.storage.setAlarm(wake);
    else await this.ctx.storage.deleteAlarm();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const code = url.searchParams.get('code') ?? '';
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Serve un WebSocket.', { status: 426 });
    await this.load(code);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ memberId: null } satisfies Attachment);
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
    if (msg.t === 'ping') {
      ws.send(JSON.stringify({ t: 'pong' } satisfies ServerMsg));
      return;
    }
    const room = await this.load('');
    const att = (ws.deserializeAttachment() as Attachment | null) ?? { memberId: null };
    if (msg.t === 'owner') {
      if (!att.memberId || !(await isOwnerKey(msg.key))) return;
      await this.save(setOwner(await this.load(''), att.memberId));
      this.broadcast({});
      return;
    }
    let out = handle(room, att.memberId, msg, Date.now(), rand);
    if (out.busy && (await this.release(out.busy))) out = handle(await this.load(''), att.memberId, msg, Date.now(), rand);
    if (out.memberId && out.memberId !== att.memberId) {
      ws.serializeAttachment({ memberId: out.memberId } satisfies Attachment);
      att.memberId = out.memberId;
    }
    if (out.room !== room) await this.save(out.room);
    if (out.error && !att.memberId) {
      ws.send(JSON.stringify({ t: 'error', message: out.error, back: out.back } satisfies ServerMsg));
      return;
    }
    this.broadcast(att.memberId ? { [att.memberId]: out.error ?? null } : {}, out.error ? undefined : { ws, action: msg.t });
  }

  /** Un telefono chiuso di colpo può sembrare ancora collegato: gli si chiede un cenno, e se tace si libera il posto. */
  private async release(memberId: string): Promise<boolean> {
    const mine = () => this.ctx.getWebSockets().filter((s) => (s.deserializeAttachment() as Attachment | null)?.memberId === memberId);
    const asked = Date.now();
    for (const s of mine()) {
      try {
        s.send(JSON.stringify({ t: 'check' } satisfies ServerMsg));
      } catch {
        /* connessione chiusa */
      }
    }
    await new Promise((r) => setTimeout(r, 2500));
    if (mine().some((s) => (this.seen.get(s) ?? 0) >= asked)) return false;
    for (const s of mine()) {
      s.serializeAttachment({ memberId: null } satisfies Attachment);
      s.close(4000, 'altro dispositivo');
    }
    await this.save(setOnline(await this.load(''), memberId, false, Date.now(), rand));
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
    const att = ws.deserializeAttachment() as Attachment | null;
    if (!att?.memberId) return;
    const others = this.ctx.getWebSockets().filter((s) => s !== ws && s.readyState === WebSocket.OPEN && (s.deserializeAttachment() as Attachment | null)?.memberId === att.memberId);
    if (others.length) return;
    const room = await this.load('');
    await this.save(setOnline(room, att.memberId, false, Date.now(), rand));
    this.broadcast({});
  }

  async alarm() {
    const room = await this.load('');
    const now = Date.now();
    let next = tick(room, now, rand);
    if (next === room) next = sync(structuredClone(room), now, rand);
    await this.save(next);
    this.broadcast({});
  }

  /** Manda a ogni telefono la sua vista (e l'eventuale errore a chi ha sbagliato). */
  private broadcast(errors: Record<string, string | null>, ack?: { ws: WebSocket; action: ClientMsg['t'] }) {
    const room = this.room;
    if (!room) return;
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      const att = ws.deserializeAttachment() as Attachment | null;
      if (!att?.memberId || !room.members.some((m) => m.id === att.memberId)) continue;
      try {
        const view = viewFor(room, att.memberId, now, errors[att.memberId] ?? null);
        // Soltanto il mittente riceve la conferma, senza rivelare le azioni notturne agli altri.
        ws.send(JSON.stringify({ t: 'view', view, received: ack?.ws === ws ? ack.action : undefined } satisfies ServerMsg));
      } catch {
        /* connessione chiusa */
      }
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/nuova' && request.method === 'POST') {
      return Response.json({ code: newCode() });
    }
    const m = url.pathname.match(/^\/api\/stanza\/([A-Za-z0-9]+)$/);
    if (m) {
      const code = m[1].toUpperCase();
      if (!CODE_RE.test(code)) return new Response('Codice non valido.', { status: 400 });
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      const inner = new URL(request.url);
      inner.searchParams.set('code', code);
      return stub.fetch(new Request(inner.toString(), request));
    }
    if (url.pathname.startsWith('/api/')) return new Response('Non trovato.', { status: 404 });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
