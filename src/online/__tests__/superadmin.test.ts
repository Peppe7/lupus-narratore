import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MATCH_ID, PAGE, report, reportKey, ROOM_ID, type MatchPage, type RoomPage } from '../registry';
import type { ClientMsg, ServerMsg } from '../protocol';
import { ROLE_ORDER } from '../../logic';
import { handle, newRoom, type Room } from '../room';

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    constructor(readonly ctx: unknown, readonly env: unknown) {}
  },
}));

/** Percorso a parte: il server ha i suoi tipi (worker/tsconfig.json). */
const WORKER = '../../../worker/index.ts';
const HOST = 'https://lupus.test';
const USER = 'direttore';
const PASSWORD = 'una-password-lunga';

interface Socket {
  readyState: number;
  inbox: ServerMsg[];
  send(data: string): void;
  close(code?: number): void;
  serializeAttachment(x: unknown): void;
  deserializeAttachment(): unknown;
}
interface Room_ {
  create(code: string): Promise<boolean>;
  webSocketMessage(ws: Socket, data: string): Promise<void>;
  alarm(): Promise<void>;
  destroy(id: string): Promise<void>;
}

/** Il sito intero in memoria: il Worker, gli oggetti delle stanze e quello del sito, con un vero SQLite. */
async function open(secrets: Record<string, string | undefined> = { SUPERADMIN_USER: USER, SUPERADMIN_PASSWORD: PASSWORD }) {
  vi.resetModules();
  const worker = (await import(/* @vite-ignore */ WORKER)) as {
    default: { fetch(r: Request, env: unknown): Promise<Response> };
    RoomDO: new (ctx: unknown, env: unknown) => Room_;
    SiteDO: new (ctx: unknown, env: unknown) => Record<string, (...a: unknown[]) => Promise<unknown>>;
  };
  const storage = () => {
    const map = new Map<string, unknown>();
    const db = new DatabaseSync(':memory:');
    return {
      map,
      get: async (k: string) => structuredClone(map.get(k)),
      put: async (k: string, v: unknown) => void map.set(k, structuredClone(v)),
      setAlarm: async () => undefined,
      deleteAlarm: async () => undefined,
      deleteAll: async () => map.clear(),
      sql: {
        exec(query: string, ...args: SQLInputValue[]) {
          if (!args.length && /;\s*\S/.test(query)) return void db.exec(query);
          const rows = db.prepare(query).all(...args).map((r) => ({ ...r }));
          return { toArray: () => rows };
        },
      },
    };
  };
  const sockets = new Map<string, Socket[]>();
  const rooms = new Map<string, Room_>();
  const saved = new Map<string, Map<string, unknown>>();
  const env: Record<string, unknown> = { ...secrets, ASSETS: { fetch: async () => new Response('app') } };
  const site = new worker.SiteDO({ storage: storage() }, env);
  env.SITE = { idFromName: (n: string) => n, get: () => site };
  env.ROOMS = {
    idFromName: (n: string) => n,
    get(code: string) {
      if (!rooms.has(code)) {
        sockets.set(code, []);
        const store = storage();
        saved.set(code, store.map);
        rooms.set(code, new worker.RoomDO({ storage: store, getWebSockets: () => sockets.get(code)!.filter((s) => s.readyState === 1) }, env));
      }
      return rooms.get(code)!;
    },
  };
  let cookie = '';
  const ask = async (path: string, data?: unknown, opts: { origin?: string | null; ip?: string; cookie?: string } = {}) => {
    const headers: Record<string, string> = { 'cf-connecting-ip': opts.ip ?? '10.0.0.1' };
    const jar = opts.cookie ?? cookie;
    if (jar) headers.Cookie = `altro=1; ${jar}`;
    if (data !== undefined && opts.origin !== null) headers.Origin = opts.origin ?? HOST;
    return worker.default.fetch(new Request(HOST + path, data === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(data) }), env);
  };
  const admin = (path: string, data?: unknown, opts?: Parameters<typeof ask>[2]) => ask(`/api/superadmin/${path}`, data, opts);
  const signIn = async (user = USER, password = PASSWORD, ip?: string) => {
    const r = await admin('accesso', { user, password }, { ip });
    if (r.ok) cookie = r.headers.get('Set-Cookie')!.split(';')[0];
    return r;
  };
  const read = async <T,>(path: string) => (await (await admin(path)).json()) as T;
  const create = async () => ((await (await ask('/api/nuova', {})).json()) as { code: string }).code;
  const enter = async (code: string, name: string) => {
    let att: unknown = null;
    const s: Socket = {
      readyState: 1,
      inbox: [],
      send: (data) => void s.inbox.push(JSON.parse(data) as ServerMsg),
      close: () => void (s.readyState = 3),
      serializeAttachment: (x) => void (att = structuredClone(x)),
      deserializeAttachment: () => structuredClone(att),
    };
    (env.ROOMS as { get(c: string): Room_ }).get(code);
    sockets.get(code)!.push(s);
    await say(code, s, { t: 'join', name, token: `gettone-${name}` });
    return s;
  };
  const say = async (code: string, s: Socket, msg: ClientMsg) => {
    await rooms.get(code)!.webSocketMessage(s, JSON.stringify(msg));
    await settled();
  };
  /** Una stanza con tre persone e la partita avviata. */
  const playing = async () => {
    const code = await create();
    const people = [];
    for (const name of ['Anna', 'Bea', 'Carlo']) people.push(await enter(code, name));
    await say(code, people[0], { t: 'start' });
    return { code, people };
  };
  /** Se ne vanno tutti, e dopo dodici ore la stanza scade da sola. */
  const expire = async (code: string, people: Socket[]) => {
    for (const s of people) s.close();
    const later = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 13 * 3_600_000);
    await rooms.get(code)!.alarm();
    await settled();
    later.mockRestore();
  };
  /** Quante cose sono ancora salvate per una stanza. */
  const kept = (code: string) => saved.get(code)!.size;
  return { expire, kept, ask, admin, signIn, read, create, enter, say, playing, env, site, rooms, room: (code: string) => rooms.get(code)!, cookie: () => cookie, setCookie: (c: string) => void (cookie = c) };
}
/** Gli aggiornamenti del registro partono dopo la risposta. */
const settled = () => new Promise((r) => setTimeout(r, 0));
const last = (s: Socket) => s.inbox.at(-1)!;

beforeEach(() => {
  vi.stubGlobal('WebSocket', { OPEN: 1 });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('accesso del Superadmin', () => {
  it('serve per ogni comando, e il cookie non si può leggere né mandare da altri siti', async () => {
    const t = await open();
    for (const path of ['sessione', 'stanze', 'partite', 'inesistente']) expect((await t.admin(path)).status, path).toBe(401);
    for (const path of ['stanze/elimina', 'partite/elimina', 'manutenzione', 'uscita']) expect((await t.admin(path, { ids: ['AAAA-1'], maintenance: true })).status, path).toBe(401);
    expect(await t.site.maintenance()).toBe(false);
    const r = await t.signIn();
    expect(r.status).toBe(200);
    expect(r.headers.get('Set-Cookie')).toMatch(/^lupus_admin=[0-9a-f]{64}; Path=\/api; Max-Age=43200; HttpOnly; SameSite=Strict; Secure$/);
    expect(await r.text()).not.toContain(t.cookie().split('=')[1]);
    expect((await t.admin('sessione')).status).toBe(200);
    expect((await t.admin('sessione', undefined, { cookie: `lupus_admin=${'0'.repeat(64)}` })).status).toBe(401);
  });

  it('nome o password sbagliati: la stessa risposta, e dopo cinque errori si aspetta', async () => {
    const t = await open();
    const texts = new Set<string>();
    for (const [u, p] of [[USER, 'sbagliata'], ['altro', PASSWORD], ['', ''], [PASSWORD, USER]]) texts.add(await (await t.signIn(u, p)).text());
    expect(texts.size).toBe(1);
    // Un accesso riuscito azzera il conto.
    expect((await t.signIn()).status).toBe(200);
    // Anche tante richieste insieme non passano sotto al limite.
    const many = await Promise.all(Array.from({ length: 12 }, () => t.signIn(USER, 'a caso')));
    expect(many.map((r) => r.status).sort()).toEqual([...Array(5).fill(401), ...Array(7).fill(429)]);
    expect((await t.signIn()).status).toBe(429);
    // Un altro indirizzo non ne paga le conseguenze; la stessa rete IPv6 sì.
    expect((await t.signIn(USER, PASSWORD, '10.0.0.2')).status).toBe(200);
    for (let i = 0; i < 5; i++) await t.signIn(USER, 'no', `2001:db8:1:2::${i + 1}`);
    expect((await t.signIn(USER, PASSWORD, '2001:db8:1:2:ffff::9')).status).toBe(429);
    expect((await t.signIn(USER, PASSWORD, '2001:db8:1:3::1')).status).toBe(200);
    vi.useFakeTimers({ now: Date.now() + 16 * 60_000 });
    expect((await t.signIn()).status).toBe(200);
    vi.useRealTimers();
  });

  it('senza credenziali, o con una password corta, resta chiuso', async () => {
    for (const secrets of [{}, { SUPERADMIN_USER: USER }, { SUPERADMIN_PASSWORD: PASSWORD }, { SUPERADMIN_USER: '', SUPERADMIN_PASSWORD: '' }, { SUPERADMIN_USER: USER, SUPERADMIN_PASSWORD: 'corta' }]) {
      const t = await open(secrets);
      expect((await t.signIn(secrets.SUPERADMIN_USER ?? '', secrets.SUPERADMIN_PASSWORD ?? '')).status).toBe(503);
      expect((await t.admin('stanze')).status).toBe(401);
    }
  });

  it('uscendo, dopo dodici ore o cambiando le credenziali la sessione non vale più', async () => {
    const t = await open();
    await t.signIn();
    const old = t.cookie();
    await t.admin('uscita', {});
    expect((await t.admin('sessione', undefined, { cookie: old })).status).toBe(401);
    await t.signIn();
    vi.useFakeTimers({ now: Date.now() + 12 * 3_600_000 + 1000 });
    expect((await t.admin('sessione')).status).toBe(401);
    vi.useRealTimers();
    await t.signIn();
    expect((await t.admin('sessione')).status).toBe(200);
    t.env.SUPERADMIN_PASSWORD = 'una-password-nuova';
    expect((await t.admin('sessione')).status).toBe(401);
  });

  it('i comandi arrivati da un’altra pagina, o malfatti, non fanno niente', async () => {
    const t = await open();
    await t.signIn();
    const { code } = await t.playing();
    const [{ id }] = (await t.read<RoomPage>('stanze')).rows;
    for (const origin of [null, 'https://altro.test', 'null']) expect((await t.admin('stanze/elimina', { ids: [id] }, { origin })).status).toBe(403);
    for (const ids of [undefined, [], 'tutte', [7], ['../x'], [`${code}`], Array(PAGE + 1).fill(id)]) expect((await t.admin('stanze/elimina', { ids })).status).toBe(400);
    expect((await t.admin('manutenzione', { maintenance: 'sì' })).status).toBe(400);
    expect((await t.read<RoomPage>('stanze')).rows).toHaveLength(1);
  });

  it('il vecchio interruttore della manutenzione non risponde più', async () => {
    const t = await open();
    expect((await t.ask('/api/stato', { key: 'CAPO-AAAA-AAAA-AAAA-AAAA', maintenance: true })).status).toBe(405);
    expect(await (await t.ask('/api/stato')).json()).toEqual({ maintenance: false });
  });

  it('in manutenzione crea stanze solo il Superadmin', async () => {
    const t = await open();
    await t.signIn();
    expect(await (await t.admin('manutenzione', { maintenance: true })).json()).toEqual({ maintenance: true });
    expect((await t.ask('/api/nuova', {}, { cookie: 'x=1' })).status).toBe(423);
    const code = await t.create();
    expect(code).toMatch(/^[A-Z2-9]{5}$/);
    // Entrando nella stanza vale la verifica fatta alla connessione.
    const guest = await t.enter(code, 'Dora');
    expect(last(guest)).toEqual({ t: 'maintenance' });
  });
});

describe('registro di stanze e partite', () => {
  it('segue la stanza dalla sala alla fine, anche se la partita non si conclude', async () => {
    const t = await open();
    await t.signIn();
    const waiting = await t.create();
    const { code, people } = await t.playing();
    let rooms = await t.read<RoomPage>('stanze');
    expect(rooms.counts).toEqual({ sala: 1, gioco: 1 });
    expect(rooms.rows.find((r) => r.code === waiting)).toMatchObject({ state: 'sala', people: 0, host: null });
    expect(rooms.rows.find((r) => r.code === code)).toMatchObject({ state: 'gioco', people: 3, online: 3, host: 'Anna', mode: 'auto' });
    let games = await t.read<MatchPage>('partite');
    expect(games.rows).toMatchObject([{ code, state: 'corso', players: 3, bots: 0, night: 1, winner: null, ended: null }]);
    await t.say(code, people[0], { t: 'pause', paused: true });
    expect((await t.read<MatchPage>('partite')).counts).toEqual({ pausa: 1 });
    // Interrotta e ricominciata: la prima resta fra quelle mai concluse.
    await t.say(code, people[0], { t: 'restart', to: 'sala' });
    expect((await t.read<MatchPage>('partite')).counts).toEqual({ interrotta: 1 });
    await t.say(code, people[0], { t: 'start' });
    games = await t.read<MatchPage>('partite');
    expect(games.counts).toEqual({ interrotta: 1, corso: 1 });
    expect((await t.read<MatchPage>('partite?stato=corso')).rows).toHaveLength(1);
    await t.expire(code, people);
    rooms = await t.read<RoomPage>('stanze?stato=chiusa');
    expect(rooms.rows).toMatchObject([{ code, state: 'chiusa', online: 0, closed: expect.any(Number) }]);
    expect((await t.read<MatchPage>('partite')).counts).toEqual({ interrotta: 2 });
  });

  it('chiusa da chi la gestisce, della stanza e delle sue partite non resta niente', async () => {
    const t = await open();
    await t.signIn();
    const { code, people } = await t.playing();
    const other = await t.playing();
    await t.say(code, people[1], { t: 'closeRoom' });
    expect((await t.read<RoomPage>('stanze')).rows).toHaveLength(2);
    await t.say(code, people[0], { t: 'closeRoom' });
    for (const s of people) expect([last(s).t, s.readyState]).toEqual(['out', 3]);
    expect(t.kept(code)).toBe(0);
    expect((await t.read<RoomPage>('stanze')).rows.map((r) => r.code)).toEqual([other.code]);
    expect((await t.read<MatchPage>('partite')).rows.map((r) => r.code)).toEqual([other.code]);
    // Una connessione rimasta indietro non la fa ricomparire.
    expect(last(await t.enter(code, 'Bea'))).toMatchObject({ t: 'error' });
    expect((await t.read<RoomPage>('stanze')).rows).toHaveLength(1);
  });

  it('non contiene ruoli né scelte, e cambia solo quando serve', () => {
    let room: Room = { ...newRoom('SEGR'), createdAt: 5, usedAt: 10 };
    const rand = () => 0.4;
    const send = (id: string | null, msg: ClientMsg) => (room = handle(room, id, msg, 1000, rand).room);
    for (const n of ['Anna', 'Bea', 'Carlo', 'Dino']) send(null, { t: 'join', name: n, token: `gettone-${n}` });
    send(room.members[0].id, { t: 'start' });
    const seen = report(room);
    expect(seen.room.id).toMatch(ROOM_ID);
    expect(seen.match!.id).toMatch(MATCH_ID);
    const text = JSON.stringify(seen);
    for (const r of ROLE_ORDER) expect(text).not.toContain(r);
    expect(text).not.toMatch(/gettone|seed/);
    const key = reportKey(seen);
    expect(reportKey(report({ ...room, usedAt: 20 }))).toBe(key);
    expect(reportKey(report({ ...room, usedAt: 700_000 }))).not.toBe(key);
    expect(reportKey(report({ ...room, pausedAt: 5 }))).not.toBe(key);
  });

  it('se non risponde, la stanza va avanti lo stesso e si aggiorna alla mossa dopo', async () => {
    const t = await open();
    await t.signIn();
    const real = t.site.report;
    t.site.report = () => Promise.reject(new Error('fuori servizio'));
    const { code, people } = await t.playing();
    expect(people[1].inbox.some((m) => m.t === 'view' && m.view.stage === 'gioco')).toBe(true);
    expect((await t.read<RoomPage>('stanze')).rows).toEqual([]);
    t.site.report = real;
    await t.say(code, people[0], { t: 'pause', paused: true });
    expect((await t.read<RoomPage>('stanze')).rows).toHaveLength(1);
  });

  it('si legge a pagine', async () => {
    const t = await open();
    await t.signIn();
    for (let i = 0; i < PAGE + 3; i++) await t.create();
    await settled();
    const first = await t.read<RoomPage>('stanze?pagina=0');
    const second = await t.read<RoomPage>('stanze?pagina=1');
    expect([first.rows.length, first.more, second.rows.length, second.more]).toEqual([PAGE, true, 3, false]);
    expect(new Set([...first.rows, ...second.rows].map((r) => r.id)).size).toBe(PAGE + 3);
    for (const p of ['-1', 'x', '1e99', '']) expect((await t.admin(`stanze?pagina=${p}&stato=boh`)).status).toBe(200);
  });
});

describe('eliminazione definitiva', () => {
  it('di una stanza in gioco: chi c’è viene salutato, il codice non vale più e spariscono anche le partite', async () => {
    const t = await open();
    await t.signIn();
    const { code, people } = await t.playing();
    const other = await t.playing();
    const { id } = (await t.read<RoomPage>('stanze')).rows.find((r) => r.code === code)!;
    expect(await (await t.admin('stanze/elimina', { ids: [id] })).json()).toEqual({ deleted: 1, failed: 0 });
    for (const s of people) expect([last(s).t, s.readyState]).toEqual(['out', 3]);
    expect(last(await t.enter(code, 'Anna'))).toMatchObject({ t: 'error' });
    await settled();
    expect((await t.read<RoomPage>('stanze')).rows.map((r) => r.code)).toEqual([other.code]);
    expect((await t.read<MatchPage>('partite')).rows.map((r) => r.code)).toEqual([other.code]);
    expect(other.people.every((s) => s.readyState === 1)).toBe(true);
  });

  it('di una stanza scaduta il cui codice è stato riusato: quella nuova non si tocca', async () => {
    const t = await open();
    await t.signIn();
    const { code, people } = await t.playing();
    await t.expire(code, people);
    const [old] = (await t.read<RoomPage>('stanze')).rows;
    await new Promise((r) => setTimeout(r, 3));
    expect(await t.room(code).create(code)).toBe(true);
    const again = await t.enter(code, 'Elia');
    await t.admin('stanze/elimina', { ids: [old.id] });
    expect(again.readyState).toBe(1);
    const { rows } = await t.read<RoomPage>('stanze');
    expect(rows).toMatchObject([{ code, state: 'sala', host: 'Elia' }]);
    expect(rows[0].id).not.toBe(old.id);
  });

  it('di una partita in corso: si torna in sala e non ricompare', async () => {
    const t = await open();
    await t.signIn();
    const { code, people } = await t.playing();
    const [game] = (await t.read<MatchPage>('partite')).rows;
    expect(await (await t.admin('partite/elimina', { ids: [game.id] })).json()).toEqual({ deleted: 1, failed: 0 });
    for (const s of people) expect(last(s)).toMatchObject({ t: 'view', view: { stage: 'lobby', game: null } });
    await t.say(code, people[0], { t: 'config', config: { minutes: 5 } });
    expect((await t.read<MatchPage>('partite')).rows).toEqual([]);
    expect((await t.read<RoomPage>('stanze')).rows).toMatchObject([{ code, state: 'sala', people: 3 }]);
    // Una partita di prima si toglie senza toccare quella di adesso.
    await t.say(code, people[0], { t: 'start' });
    await t.say(code, people[0], { t: 'restart', to: 'sala' });
    await new Promise((r) => setTimeout(r, 3));
    await t.say(code, people[0], { t: 'start' });
    const stopped = (await t.read<MatchPage>('partite?stato=interrotta')).rows;
    await t.admin('partite/elimina', { ids: stopped.map((g) => g.id) });
    expect(last(people[1])).toMatchObject({ view: { stage: 'gioco' } });
    expect((await t.read<MatchPage>('partite')).counts).toEqual({ corso: 1 });
  });

  it('se una stanza non risponde la sua riga resta, le altre si eliminano', async () => {
    const t = await open();
    await t.signIn();
    const [a, b] = [await t.create(), await t.create()];
    await settled();
    t.room(a).destroy = () => Promise.reject(new Error('non risponde'));
    const { rows } = await t.read<RoomPage>('stanze');
    expect(await (await t.admin('stanze/elimina', { ids: rows.map((r) => r.id) })).json()).toEqual({ deleted: 1, failed: 1 });
    expect((await t.read<RoomPage>('stanze')).rows.map((r) => r.code)).toEqual([a]);
    expect(a).not.toBe(b);
  });
});
