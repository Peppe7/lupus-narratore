import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dayVoters, EXTRA_ROLES, playersWithRole, randomMove, randomVote, UNIVERSE_IDS } from '../../logic';
import type { ClientMsg, NarratorMode, RoomView, ServerMsg } from '../protocol';
import { applyPatch, diff, type Patch } from '../patch';
import { handle, newRoom, nextWake, tick, turnOf, viewFor, type Room } from '../room';

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    constructor(readonly ctx: unknown, readonly env: unknown) {}
  },
}));

const seeded = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const json = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

describe('differenze fra due viste', () => {
  /** Oggetti a caso, con voci che spariscono, elenchi che si accorciano, null e undefined. */
  function any(rand: () => number, depth = 0): unknown {
    const k = Math.floor(rand() * (depth > 3 ? 5 : 7));
    if (k === 0) return null;
    if (k === 1) return undefined;
    if (k === 2) return rand() < 0.5;
    if (k === 3) return Math.floor(rand() * 4);
    if (k === 4) return ['a', 'b', ''][Math.floor(rand() * 3)];
    const n = Math.floor(rand() * 5);
    if (k === 5) return Array.from({ length: n }, () => any(rand, depth + 1) ?? null);
    return Object.fromEntries(Array.from({ length: n }, () => [['x', 'y', 'z', '0', '1'][Math.floor(rand() * 5)], any(rand, depth + 1)]));
  }

  it('applicate alla vista di prima danno sempre quella nuova, come passano dalla rete', () => {
    for (let seed = 1; seed <= 4000; seed++) {
      const rand = seeded(seed);
      const [a, b] = [{ v: any(rand), w: any(rand) }, { v: any(rand), w: any(rand) }];
      const was = json(a);
      const frozen = JSON.stringify(was);
      const patch = json({ p: diff(a, b) }).p as Patch | undefined;
      expect(applyPatch(was, patch), `seme ${seed}`).toEqual(json(b));
      expect(JSON.stringify(was), 'la vista di prima non cambia').toBe(frozen);
      expect(diff(b, structuredClone(b)), 'niente di nuovo').toBeUndefined();
    }
  });

  it('le parti che non cambiano restano gli stessi oggetti: lo schermo non le ridisegna', () => {
    const a = { game: { players: [{ id: 'p1', voted: false }, { id: 'p2', voted: false }] }, notes: [{ night: 1 }] };
    const b = structuredClone(a);
    b.game.players[1].voted = true;
    const next = applyPatch(a, diff(a, b));
    expect(next).toEqual(b);
    expect(next.notes).toBe(a.notes);
    expect(next.game.players[0]).toBe(a.game.players[0]);
    expect(next.game.players[1]).not.toBe(a.game.players[1]);
  });

  it('per partite intere, in tutte le modalità e gli universi, ogni telefono ricostruisce la sua vista esatta', () => {
    const modes: NarratorMode[] = ['auto', 'tavolo'];
    for (const [i, universe] of UNIVERSE_IDS.entries())
      for (const mode of modes) {
        const rand = seeded(17 * (i + 1) + mode.length);
        let now = 1000;
        let room: Room = newRoom('PEZZI');
        const send = (msg: ClientMsg) => (room = handle(room, room.members[0]?.id ?? null, msg, now, rand).room);
        send({ t: 'join', name: 'Anna', token: 'token-anna-xx' });
        send({ t: 'config', config: { mode, universe, extras: [...EXTRA_ROLES, 'fantasma'] } });
        if (mode === 'tavolo') send({ t: 'narrator', id: room.members[0].id });
        send({ t: 'bots', fill: true });
        // Dopo la prima vista intera arrivano soltanto differenze.
        const sent = new Map<string, RoomView>();
        const phone = new Map<string, RoomView>();
        const check = () => {
          for (const m of room.members) {
            const view = viewFor(room, m.id, now);
            const last = sent.get(m.id);
            phone.set(m.id, last ? applyPatch(phone.get(m.id)!, json({ p: diff(last, view) }).p) : json(view));
            sent.set(m.id, view);
            expect(phone.get(m.id)).toEqual(json(view));
          }
        };
        check();
        if (mode === 'auto') room.members[0].bot = true;
        send({ t: 'start' });
        check();
        const over = () => room.game?.phase === 'fine';
        for (let k = 0; k < 400 && !over(); k++) {
          const wake = nextWake(room);
          if (mode === 'tavolo') {
            const g = room.game!;
            const seq = room.seq ?? 0;
            const votes = () => Object.fromEntries(dayVoters(g).map((p) => [p.id, randomVote(g, p.id, rand)]));
            send({ t: 'table', action: g.day?.step === 'voto' ? { type: 'DAY_VOTES', votes: votes() } : randomMove(g, rand) ?? { type: 'NEXT' }, seq });
            expect(room.seq).toBe(seq + 1);
          } else if (wake != null) {
            now = Math.max(now, wake);
            room = tick(room, now, rand);
          } else throw new Error('Partita ferma');
          if (k % 4 === 0 || over()) check();
        }
      }
  }, 30_000);
});

/** Percorso a parte: il server ha i suoi tipi (worker/tsconfig.json). */
const WORKER = '../../../worker/index.ts';

/** Il server vero della stanza, con connessioni e memoria finte. */
describe('server della stanza', () => {
  type Socket = ReturnType<typeof socket>;
  type Server = { webSocketMessage(ws: unknown, data: string): Promise<void>; webSocketClose(ws: unknown): Promise<void>; create(code: string): Promise<boolean> };
  let room: Room | undefined;
  let server: Server;
  let sockets: Socket[];

  function socket() {
    let att: unknown = null;
    const s = {
      readyState: 1,
      inbox: [] as ServerMsg[],
      view: null as RoomView | null,
      rev: 0,
      send(data: string) {
        const msg = JSON.parse(data) as ServerMsg;
        s.inbox.push(msg);
        if (msg.t === 'view') [s.view, s.rev] = [msg.view, msg.rev ?? 0];
        if (msg.t === 'patch') {
          expect(msg.base, 'nessun pezzo perso').toBe(s.rev);
          [s.view, s.rev] = [applyPatch(s.view!, msg.patch), msg.rev];
        }
      },
      close() {
        s.readyState = 3;
      },
      serializeAttachment: (x: unknown) => void (att = structuredClone(x)),
      deserializeAttachment: () => structuredClone(att),
    };
    return s;
  }
  const say = (s: Socket, msg: ClientMsg) => server.webSocketMessage(s, JSON.stringify(msg));
  const enter = async (i: number, patch = true) => {
    const s = socket();
    sockets.push(s);
    await say(s, { t: 'join', name: `Nome ${i}`, token: `token-${i}-xxxx`, ...(patch && { patch }) });
    return s;
  };
  const seatOf = (s: Socket) => s.view!.me.pid!;
  /** Tutto quello che ogni telefono ha davanti è la sua vista, e solo la sua. */
  const exact = (list: Socket[]) => {
    const now = Date.now();
    for (const s of list) {
      const { serverNow: _, error: __, ...mine } = s.view!;
      const { serverNow: ___, error: ____, ...right } = json(viewFor(room!, s.view!.me.id, now));
      expect(mine).toEqual(right);
    }
  };

  beforeEach(async () => {
    vi.useFakeTimers({ now: 1_000_000 });
    vi.stubGlobal('WebSocket', { OPEN: 1 });
    room = undefined;
    sockets = [];
    const ctx = {
      storage: {
        get: () => Promise.resolve(structuredClone(room)),
        put: (_: string, r: Room) => Promise.resolve(void (room = structuredClone(r))),
        setAlarm: () => Promise.resolve(),
        deleteAlarm: () => Promise.resolve(),
        deleteAll: () => Promise.resolve(void (room = undefined)),
      },
      getWebSockets: () => sockets.filter((s) => s.readyState === 1),
      acceptWebSocket: () => undefined,
    };
    const env = { SITE: { idFromName: () => 'x', get: () => ({ maintenance: () => Promise.resolve(false) }) } };
    const { RoomDO } = (await import(WORKER)) as { RoomDO: new (ctx: unknown, env: unknown) => Server };
    server = new RoomDO(ctx, env);
    await server.create('SERVER');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** Votano in `n`; il primo della lista è un cittadino già fuori, che guarda soltanto. */
  async function voting(n: number) {
    const all: Socket[] = [];
    for (let i = 0; i <= n; i++) all.push(await enter(i));
    await say(all[0], { t: 'start' });
    const out = room!.seat[all[0].view!.me.id];
    const { role } = room!.game!.players.find((p) => p.id === out)!;
    const citizen = room!.game!.players.find((p) => p.role === 'cittadino')!.id;
    const players = room!.game!.players.map((p) => (p.id === out ? { ...p, role: 'cittadino' as const, alive: false } : p.id === citizen ? { ...p, role } : p));
    room!.game = { ...room!.game!, players, phase: 'giorno', day: { step: 'voto', round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false } };
    // Il server si riaddormenta e riparte da quello che ha salvato.
    const again = server as unknown as { room: Room | null };
    again.room = null;
    for (const s of all) await say(s, { t: 'sync' });
    exact(all);
    return all;
  }

  it('chi entra riceve la vista intera, poi solo differenze; le app di prima sempre la vista intera', async () => {
    const host = await enter(0);
    const old = await enter(1, false);
    await enter(2);
    expect(host.inbox.map((m) => m.t)).toEqual(['view', 'patch', 'patch']);
    expect(old.inbox.map((m) => m.t)).toEqual(['view', 'view']);
    exact([host, old]);
    // Una vista persa si richiede intera.
    host.rev = -1;
    await say(host, { t: 'sync' });
    expect(host.inbox.at(-1)!.t).toBe('view');
    exact([host]);
  });

  it('chi vota ha subito la conferma; gli altri un solo aggiornamento per tutti i voti arrivati insieme', async () => {
    const all = await voting(12);
    const players = all.slice(1);
    const [a, b] = players.map(seatOf);
    for (const s of all) s.inbox = [];
    // Tutti meno l'ultimo.
    for (const [i, s] of players.slice(0, -1).entries()) {
      await say(s, { t: 'vote', target: i === 0 ? b : i === 1 ? a : i % 2 ? a : b, turn: s.view!.game!.turn });
      expect(s.inbox.at(-1)).toMatchObject({ t: 'patch', received: 'vote' });
    }
    expect(all[0].inbox).toEqual([]);
    expect(players.at(-1)!.inbox).toEqual([]);
    await vi.advanceTimersByTimeAsync(100);
    expect(all[0].inbox).toHaveLength(1);
    expect(all[0].view!.game!.players.filter((p) => p.voted)).toHaveLength(11);
    exact(all);
    // L'ultimo voto chiude lo scrutinio: il passaggio arriva a tutti subito, senza aspettare il gruppo.
    const last = players.at(-1)!;
    const msg: ClientMsg = { t: 'vote', target: a, turn: last.view!.game!.turn };
    await say(last, msg);
    expect(all.map((s) => s.view!.game!.day!.round)).toEqual(all.map(() => 2));
    exact(all);
    // Il suo doppione non cambia niente e nessun altro riceve nulla.
    for (const s of all) s.inbox = [];
    await say(last, msg);
    expect(room!.pending.votes).toEqual({});
    expect(last.inbox).toHaveLength(1);
    expect(last.view!.error).toBeNull();
    expect(all.slice(0, -1).every((s) => !s.inbox.length)).toBe(true);
  });

  it('le conferme non dicono agli altri chi ha scelto cosa', async () => {
    const all = await voting(8);
    const [me, ...others] = all.slice(1);
    const target = seatOf(others[0]);
    for (const s of all) s.inbox = [];
    await say(me, { t: 'vote', target, turn: me.view!.game!.turn });
    await vi.advanceTimersByTimeAsync(100);
    for (const s of others) {
      const text = JSON.stringify(s.inbox);
      expect(text).not.toContain('received');
      expect(text).not.toContain(`"mine":"${target}"`);
    }
    exact(all);
  });

  it('chi si ricollega riparte dalla sua vista intera; una connessione non può diventare un’altra persona', async () => {
    const all = await voting(6);
    const wolf = all.find((s) => s.view!.me.role === 'lupo')!;
    const { id } = wolf.view!.me;
    const mine = room!.members.find((m) => m.id === id)!;
    const other = room!.members.find((m) => m.id === all.find((s) => s.view!.me.role === 'cittadino')!.view!.me.id)!;
    await say(wolf, { t: 'join', name: other.name, token: other.token, patch: true });
    expect(wolf.view!.me.id).toBe(id);
    exact(all);
    wolf.close();
    await server.webSocketClose(wolf);
    expect(room!.members.find((m) => m.id === id)!.online).toBe(false);
    const back = socket();
    sockets.push(back);
    await say(back, { t: 'join', name: mine.name, token: mine.token, patch: true });
    expect(back.inbox[0].t).toBe('view');
    exact([...all.filter((s) => s !== wolf), back]);
  });

  it('un errore lo vede solo chi ha sbagliato', async () => {
    const all = await voting(6);
    const me = all[1];
    for (const s of all) s.inbox = [];
    await say(me, { t: 'vote', target: seatOf(me), turn: me.view!.game!.turn });
    expect(me.view!.error).toBe('Non puoi votare te stesso.');
    expect(all.filter((s) => s !== me).every((s) => !s.inbox.length)).toBe(true);
    // Alla risposta seguente l'errore sparisce.
    await say(me, { t: 'vote', target: null, turn: me.view!.game!.turn });
    expect(me.view!.error).toBeNull();
  });

  it('la stessa pagina che si ricollega fa tacere la connessione di prima; un’altra scheda resta', async () => {
    const all = await voting(6);
    const me = all[2];
    const { id, name } = room!.members.find((m) => m.id === me.view!.me.id)!;
    const { token } = room!.members.find((m) => m.id === id)!;
    const join: ClientMsg = { t: 'join', name, token, patch: true, page: 'pagina-1' };
    const connect = async (msg: ClientMsg) => {
      const s = socket();
      sockets.push(s);
      await say(s, msg);
      return s;
    };
    const first = await connect(join);
    // La stessa pagina si ricollega: la connessione di prima si chiude e non parla più per lui.
    const second = await connect(join);
    expect(first.readyState).toBe(3);
    const before = room;
    await say(first, { t: 'vote', target: null, turn: turnOf(room!) });
    await server.webSocketClose(first);
    expect(room!.pending).toEqual(before!.pending);
    expect(room!.members.find((m) => m.id === id)).toMatchObject({ online: true });
    // Un'altra scheda, o un altro telefono, resta collegata.
    const other = await connect({ ...join, page: 'pagina-2' });
    expect(second.readyState).toBe(1);
    expect(other.view!.me.id).toBe(id);
  });

  it('chi viene espulso lo sa subito su tutte le sue schede, e gli altri vedono il bot', async () => {
    const all = await voting(6);
    const [host, , me, witness] = all;
    const mine = room!.members.find((m) => m.id === me.view!.me.id)!;
    const two = socket();
    sockets.push(two);
    await say(two, { t: 'join', name: mine.name, token: mine.token, patch: true });
    await say(host, { t: 'kick', id: mine.id });
    for (const s of [me, two]) {
      expect(s.inbox.at(-1)).toEqual({ t: 'out', message: 'Chi gestisce la stanza ti ha tolto dal tavolo.' });
      expect(s.readyState).toBe(3);
    }
    expect(witness.view!.members.filter((m) => m.standIn).map((m) => m.name)).toEqual([`${mine.name} (bot)`]);
    exact(all.filter((s) => s !== me));
  });

  it('da soli non si esce: chi ci prova resta al suo posto', async () => {
    const only = await enter(0);
    await say(only, { t: 'leave' });
    expect(only.view!.error).toMatch(/non si esce da soli/);
    expect(only.readyState).toBe(1);
    expect(room!.members).toHaveLength(1);
  });

  it('chiusa la stanza, chi c’è viene salutato e il codice torna libero', async () => {
    const only = await enter(0);
    await say(only, { t: 'closeRoom' });
    expect(only.inbox.at(-1)).toEqual({ t: 'out', message: 'La stanza è stata chiusa. Il codice non è più valido.' });
    expect(room).toBeUndefined();
    expect((await enter(0)).inbox).toEqual([{ t: 'error', message: expect.any(String) }]);
  });

  it('due schede della stessa persona vedono la stessa cosa, e la seconda conferma non fa danni', async () => {
    const all = await voting(6);
    const wolfSeat = playersWithRole(room!.game!, 'lupo')[0].id;
    const one = all.find((s) => s.view!.me.pid === wolfSeat)!;
    const token = room!.members.find((m) => m.id === one.view!.me.id)!.token;
    const two = socket();
    sockets.push(two);
    await say(two, { t: 'join', name: 'x', token, patch: true });
    const msg: ClientMsg = { t: 'vote', target: null, turn: turnOf(room!) };
    await say(one, msg);
    await say(two, msg);
    await vi.advanceTimersByTimeAsync(100);
    exact([one, two]);
    expect(Object.keys(room!.pending.votes)).toEqual([wolfSeat]);
  });
});
