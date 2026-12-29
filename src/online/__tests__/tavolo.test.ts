import { serialize } from 'node:v8';
import { describe, expect, it } from 'vitest';
import {
  EXTRA_ROLES,
  alivePlayers,
  dayVoters,
  deadPlayers,
  historyReducer,
  initHistory,
  randomMove,
  randomVote,
  validateAction,
  type ExtraRole,
  type GameAction,
  type GameState,
  type HistoryAction,
} from '../../logic';
import type { ClientMsg } from '../protocol';
import { handle, newRoom, nextWake, playingMembers, setOnline, tick, upgradeRoom, viewFor, type Room } from '../room';

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

const ALL: ExtraRole[] = ['lupetto', 'medium', 'gufo', 'guaritrice', 'criceto', 'indemoniato', 'mitomane'];
/** Tutti i ruoli in più e i fantasmi: servono almeno 15 persone. */
const FULL: ExtraRole[] = [...EXTRA_ROLES, 'fantasma'];

/** Una stanza con chi gestisce al tavolo (m1) e un'altra persona che narra (m2). */
function table(players = 10, extras: ExtraRole[] = ['lupetto'], seed = 5) {
  const t = {
    room: newRoom('TAVOLO') as Room,
    now: 1_000_000,
    rand: seeded(seed),
    ids: [] as string[],
    host: '',
    narr: '',
    send(id: string | null, msg: ClientMsg) {
      const out = handle(t.room, id, msg, t.now, t.rand);
      t.room = out.room;
      if (msg.t === 'join' && out.memberId) t.ids.push(out.memberId);
      return out.error;
    },
    ok(id: string | null, msg: ClientMsg) {
      const err = t.send(id, msg);
      if (err) throw new Error(`${msg.t}: ${err}`);
    },
    move(action: GameAction | { type: 'UNDO' }) {
      t.ok(t.narr, { t: 'table', action, seq: t.view(t.narr).table!.seq });
    },
    view: (id: string) => viewFor(t.room, id, t.now),
    member: (pid: string) => Object.entries(t.room.seat).find(([, p]) => p === pid)![0],
    get g() {
      return t.room.game!;
    },
  };
  for (let i = 0; i <= players; i++) t.ok(null, { t: 'join', name: `Nome ${i}`, token: `token-${i}-xxxx` });
  [t.host, t.narr] = t.ids;
  t.ok(t.host, { t: 'config', config: { mode: 'tavolo', extras } });
  t.ok(t.host, { t: 'narrator', id: t.narr });
  t.ok(t.host, { t: 'start' });
  return t;
}

/** Una mossa valida qualsiasi, come la registrerebbe chi narra. */
function anyMove(g: GameState, rand: () => number): GameAction {
  const mix = <T,>(xs: T[]) => xs.map((x) => [rand(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  const alive = mix(alivePlayers(g).map((p) => p.id));
  const votes = Object.fromEntries(dayVoters(g).map((p) => [p.id, (g.day?.candidates ?? alive).find((x) => x !== p.id) ?? null]));
  const options: GameAction[] = [
    ...alive.map((target): GameAction => ({ type: 'SUSPECT', target })),
    ...alive.map((target): GameAction => ({ type: 'WOLVES', choice: { kind: 'uccidi', target }, falseTrail: g.used.falsaTraccia ? null : alive[0] })),
    ...alive.map((target): GameAction => ({ type: 'WOLVES', choice: { kind: 'uccidi', target } })),
    ...alive.map((target): GameAction => ({ type: 'PROTECT', target })),
    ...alive.map((target): GameAction => ({ type: 'COPY', target })),
    ...alive.map((target): GameAction => ({ type: 'SEE', targets: [target] })),
    ...alive.map((target): GameAction => ({ type: 'OWL', target })),
    ...deadPlayers(g).map((p): GameAction => ({ type: 'REVIVE', target: p.id })),
    ...(['PUPPET', 'GOSSIP', 'SCARE'] as const).flatMap((type) => alive.map((target): GameAction => ({ type, target }))),
    ...(['CUPID', 'RIG'] as const).flatMap((type): GameAction[] => [{ type, pair: [alive[0], alive[1]] }, { type, pair: null }]),
    { type: 'COINS', decision: { kind: 'scudo', target: alive[0] } },
    { type: 'DAY_VOTES', votes },
    { type: 'NEXT' },
  ];
  return options.find((a) => !validateAction(g, a))!;
}

describe('Narratore al Tavolo', () => {
  it('la partita è la stessa dell’assistente: stesse mosse, stesso stato, annullamenti compresi', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const t = seed % 3 ? table(10, seed % 2 ? ALL : ['lupetto'], seed) : table(18, FULL, seed);
      let offline = initHistory(structuredClone(t.g));
      const both = (a: HistoryAction) => {
        t.move(a as GameAction);
        offline = historyReducer(offline, a);
        expect(t.g).toEqual(offline.present);
      };
      for (let i = 0; i < 400 && t.g.phase !== 'fine'; i++) {
        both(anyMove(t.g, t.rand));
        if (t.rand() < 0.15) both({ type: 'UNDO' });
      }
      expect(t.g.phase, `seme ${seed}`).toBe('fine');
      expect(t.view(t.narr).full).toEqual(t.g);
    }
  }, 60_000);

  it('chi gioca riceve solo la propria carta e i propri appunti, anche da fuori e a partita finita', () => {
    const t = table(18, FULL);
    const check = () => {
      for (const p of t.g.players) {
        const v = t.view(t.member(p.id));
        expect(v.me.role).toBe(p.role);
        expect(v).toMatchObject({ task: null, full: null, table: null, log: [], reminders: [], me: { seesAll: false, narrator: false } });
        expect(v.game!.waiting).toBeNull();
        expect(v.game!.players.filter((x) => x.role || x.wolf || x.became).map((x) => x.id)).toEqual([p.id]);
        expect(v.me.notes).toEqual(t.room.notes[p.id] ?? []);
      }
    };
    check();
    while (t.g.phase !== 'fine') {
      t.move(anyMove(t.g, t.rand));
      check();
    }
    expect(t.g.players.some((p) => !p.alive)).toBe(true);
  }, 60_000);

  it('dai telefoni di chi gioca non parte nessuna mossa', () => {
    const t = table();
    const target = t.g.players[0].id;
    const moves: ClientMsg[] = [
      { t: 'suspect', target },
      { t: 'wolfPick', pick: { kind: 'uccidi', target } },
      { t: 'wolfTrail', target },
      { t: 'wolfChat', text: 'ciao' },
      { t: 'wolfReady', ready: true },
      { t: 'protect', target },
      { t: 'see', targets: [target] },
      { t: 'revive', target },
      { t: 'copy', target },
      { t: 'owl', target },
      { t: 'puppet', target },
      { t: 'gossip', target },
      { t: 'scare', target },
      { t: 'pair', pair: null },
      { t: 'ack' },
      { t: 'coinPower', power: 'scudo' },
      { t: 'coinTarget', target },
      { t: 'vote', target },
      { t: 'readyToVote' },
      { t: 'next' },
      { t: 'timer', action: 'add' },
      { t: 'pause', paused: true },
      { t: 'table', action: { type: 'NEXT' }, seq: 0 },
      { t: 'table', action: { type: 'UNDO' }, seq: 0 },
    ];
    while (t.g.phase !== 'fine') {
      const before = t.g;
      for (const m of moves) expect(t.send(t.host, m), m.t).toBeTruthy();
      expect(t.g).toEqual(before);
      t.move(anyMove(t.g, t.rand));
    }
    // Nelle altre modalità la mossa del tavolo non esiste.
    const remote = table();
    remote.ok(remote.narr, { t: 'restart', to: 'sala' });
    remote.ok(remote.host, { t: 'config', config: { mode: 'remoto' } });
    remote.ok(remote.host, { t: 'start' });
    expect(remote.send(remote.narr, { t: 'table', action: { type: 'NEXT' }, seq: 0 })).toBeTruthy();
    expect(remote.g.nightStep).toBe('intro');
  });

  it('un doppio tocco vale una volta sola, una mossa sbagliata non cambia niente', () => {
    const t = table();
    t.move({ type: 'NEXT' });
    const caller = t.g.draft.suspectOrder[0];
    const target = t.g.players.find((p) => p.id !== caller)!.id;
    const tap: ClientMsg = { t: 'table', action: { type: 'SUSPECT', target }, seq: t.view(t.narr).table!.seq };
    t.ok(t.narr, tap);
    t.ok(t.narr, tap);
    expect(t.g.draft.suspectIndex).toBe(1);
    const before = t.room;
    const seq = t.view(t.narr).table!.seq;
    expect(t.send(t.narr, { t: 'table', action: { type: 'NEXT' }, seq })).toMatch(/sospettato/);
    expect(t.send(t.narr, { t: 'table', action: { type: 'LOAD' } as unknown as GameAction, seq })).toBe('Mossa sconosciuta.');
    expect(t.room).toEqual(before);
  });

  it('gli appunti seguono le mosse registrate, e un annullamento li riporta indietro', () => {
    const t = table(10, ['lupetto', 'medium']);
    const id = (role: string) => t.g.players.find((p) => p.role === role)!.id;
    const notes = (role: string) => t.view(t.member(id(role))).me.notes.map((n) => `${n.label}: ${n.text}`);
    const wolf = t.g.players.find((p) => p.role === 'lupo')!;
    const victim = t.g.players.find((p) => p.role === 'cittadino')!;
    t.move({ type: 'NEXT' });
    for (const _ of t.g.players) t.move({ type: 'SUSPECT', target: null });
    t.move({ type: 'WOLVES', choice: { kind: 'uccidi', target: victim.id } });
    t.move({ type: 'PROTECT', target: wolf.id });
    t.move({ type: 'NEXT' }); // lupetto
    t.move({ type: 'SEE', targets: [wolf.id] });
    expect(notes('lupo')).toEqual(['Sospetto: nessuno', `Vittima: ${victim.name}`]);
    expect(notes('tenente')).toEqual(['Sospetto: nessuno', `Hai protetto: ${wolf.name}`]);
    expect(notes('lupetto')).toEqual(['Sospetto: nessuno', 'Risposta: NO, resti con il villaggio']);
    expect(notes('veggente')).toEqual(['Sospetto: nessuno', `Hai guardato: ${wolf.name} → SÌ, è un lupo`]);
    t.move({ type: 'UNDO' });
    expect(notes('veggente')).toEqual(['Sospetto: nessuno']);
    t.move({ type: 'UNDO' });
    expect(notes('lupetto')).toEqual(['Sospetto: nessuno']);
    expect(notes('tenente')).toHaveLength(2);
    expect(t.g.nightStep).toBe('lupetto');
  });

  it('niente va avanti da solo: il telefono di chi narra può spegnersi, o uscire e rientrare', () => {
    const t = table();
    t.move({ type: 'NEXT' });
    const before = t.g;
    t.room = setOnline(t.room, t.narr, false, t.now, t.rand);
    expect(nextWake(t.room)).toBeNull();
    t.now += 3_600_000;
    t.room = tick(t.room, t.now, t.rand);
    t.ok(t.narr, { t: 'join', name: 'Nome 1', token: 'token-1-xxxx' });
    t.ok(t.narr, { t: 'leave' });
    expect(t.room.notice!.text).toBe('Nome 1 ha lasciato la partita: si riprende quando rientra.');
    expect(t.view(t.host).game!.autoNarrating).toBe(false);
    // Anche se si scollegano tutti: al rientro si riparte da lì.
    for (const id of t.ids) t.room = setOnline(t.room, id, false, t.now, t.rand);
    t.ok(t.narr, { t: 'join', name: 'Nome 1', token: 'token-1-xxxx' });
    expect(t.g).toEqual(before);
    t.move({ type: 'SUSPECT', target: null });
    expect(t.g.draft.suspectIndex).toBe(1);
  });

  it('chi gioca ed esce non passa il posto a un bot', () => {
    const t = table();
    const out = t.ids[4];
    t.ok(out, { t: 'leave' });
    expect(t.room.notice!.text).toBe('Nome 4 ha lasciato la partita.');
    expect(t.room.members.find((m) => m.id === out)!.substitute).toBeUndefined();
    t.now += 120_000;
    expect(t.send(t.host, { t: 'substitute', id: out })).toBeTruthy();
    expect(t.room.botMove).toBeFalsy();
  });

  it('in sala serve chi narra, che a fine partita riporta tutti in sala', () => {
    const t = table(3, []);
    while (t.g.phase !== 'fine') t.move(anyMove(t.g, t.rand));
    expect(t.view(t.narr).me.manages).toBe(false);
    t.ok(t.narr, { t: 'lobby' });
    expect(t.room).toMatchObject({ stage: 'lobby', game: null });
    expect(t.room.past).toBeUndefined();
    t.ok(t.host, { t: 'narrator', id: null });
    expect(t.view(t.host).startBlock).toBe('Scegli chi fa il narratore.');
  });

  it('da soli, con i giocatori finti: chi narra porta la partita dall’inizio alla fine da un telefono solo', () => {
    for (const extras of [[], FULL] as ExtraRole[][]) {
      for (let seed = 1; seed <= 3; seed++) {
        const rand = seeded(seed);
        let room = newRoom('PROVA');
        const send = (id: string | null, msg: ClientMsg) => {
          const out = handle(room, id, msg, 1000, rand);
          room = out.room;
          return out;
        };
        const me = send(null, { t: 'join', name: 'Anna', token: 'token-anna-xx' }).memberId!;
        send(me, { t: 'config', config: { mode: 'tavolo', extras } });
        send(me, { t: 'narrator', id: me });
        expect(send(me, { t: 'bots', fill: true }).error).toBeUndefined();
        // Il tavolo cresce se i ruoli scelti non ci stanno; i fantasmi non occupano un posto.
        expect(playingMembers(room)).toHaveLength(extras.length ? 3 + EXTRA_ROLES.length : 10);
        expect(send(me, { t: 'start' }).error).toBeUndefined();
        const move = (action: GameAction | { type: 'UNDO' }) =>
          expect(send(me, { t: 'table', action, seq: viewFor(room, me, 1000).table!.seq }).error).toBeUndefined();
        const bots = new Set(room.members.filter((m) => m.bot).map((m) => m.name));
        expect(room.game!.players.every((p) => bots.has(p.name))).toBe(true);
        for (let i = 0; i < 1500 && room.game!.phase !== 'fine'; i++) {
          const g = room.game!;
          // I bot non fanno niente finché chi narra non lo chiede.
          expect(nextWake(room)).toBeNull();
          move(
            g.phase === 'giorno' && g.day!.step === 'voto'
              ? { type: 'DAY_VOTES', votes: Object.fromEntries(dayVoters(g).map((p) => [p.id, randomVote(g, p.id, rand)])) }
              : randomMove(g, rand) ?? { type: 'NEXT' },
          );
          if (rand() < 0.05) move({ type: 'UNDO' });
        }
        expect(room.game!.phase, `seme ${seed}`).toBe('fine');
      }
    }
  }, 60_000);

  it('le persone vere prendono il posto dei giocatori finti, che restano anche cambiando modalità', () => {
    const t = table(3, []);
    t.ok(t.narr, { t: 'restart', to: 'sala' });
    t.ok(t.host, { t: 'bots', fill: true });
    const bots = () => t.room.members.filter((m) => m.bot).length;
    expect(bots()).toBe(7);
    t.ok(t.host, { t: 'config', config: { mode: 'auto' } });
    t.ok(t.host, { t: 'config', config: { mode: 'tavolo' } });
    expect(bots()).toBe(7);
    t.ok(null, { t: 'join', name: 'Nuova', token: 'token-nuova-x' });
    expect(bots()).toBe(6);
    expect(t.send(t.host, { t: 'narrator', id: t.room.members.find((m) => m.bot)!.id })).toBeTruthy();
    t.ok(t.host, { t: 'bots', fill: false });
    expect(bots()).toBe(0);
  });

  it('i due frecciati lo sanno, ma non con chi; nessun altro telefono lo dice', () => {
    const t = table(12, ['cupido', 'truccavoti']);
    const cupid = t.g.players.find((p) => p.role === 'cupido')!;
    const pair = t.g.players.filter((p) => p.role === 'cittadino').slice(0, 2).map((p) => p.id) as [string, string];
    while (t.g.nightStep !== 'cupido') t.move(anyMove(t.g, t.rand));
    t.move({ type: 'CUPID', pair });
    for (const p of t.g.players) {
      const v = t.view(t.member(p.id));
      expect(v.me.struck).toBe(pair.includes(p.id));
      expect(v.me.notes.some((n) => n.label === 'Frecciato')).toBe(pair.includes(p.id));
      const other = t.g.players.find((x) => x.id === pair.find((id) => id !== p.id))!.name;
      if (pair.includes(p.id)) expect(JSON.stringify(v.me)).not.toContain(other);
      if (p.id !== cupid.id) expect(JSON.stringify([v.me.notes, v.game])).not.toContain('Hai legato');
    }
    t.move({ type: 'UNDO' });
    expect(t.view(t.member(pair[0])).me).toMatchObject({ struck: false });
  });

  it('anche il tavolo più grande sta in un salvataggio (2 MB)', () => {
    const t = table(30, FULL);
    let most = 0;
    for (let i = 0; i < 1200 && t.g.phase !== 'fine'; i++) {
      t.move(anyMove(t.g, t.rand));
      // Ogni tanto il server si ferma e rilegge la stanza: i passi annullabili devono restare condivisi.
      if (i % 50 === 0) t.room = upgradeRoom(structuredClone(t.room));
      most = Math.max(most, serialize(t.room).length);
    }
    expect(t.room.past!.length).toBe(60);
    expect(most).toBeLessThan(1_000_000);
  }, 60_000);
});

describe('nomi di prima', () => {
  it('«umano» diventa «remoto», nelle stanze salvate e dai telefoni non aggiornati', () => {
    const old = { ...newRoom('VECCHIA'), config: { ...newRoom('VECCHIA').config, mode: 'umano' } } as unknown as Room;
    expect(upgradeRoom(old).config.mode).toBe('remoto');
    const now = newRoom('NUOVA');
    expect(upgradeRoom({ ...now, config: { ...now.config, mode: 'tavolo' } }).config.mode).toBe('tavolo');
    const t = table();
    t.ok(t.narr, { t: 'restart', to: 'sala' });
    t.ok(t.host, { t: 'config', config: { mode: 'umano' } as unknown as Partial<Room['config']> });
    expect(t.room.config.mode).toBe('remoto');
  });

  it('un universo che non c’è più diventa quello classico', () => {
    const now = newRoom('GRECIA');
    const old = { ...now, config: { ...now.config, universe: 'grecia' } } as unknown as Room;
    expect(upgradeRoom(old).config.universe).toBe('classico');
  });
});
