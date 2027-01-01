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
  for (let i = 0; i <= players; i++) {
    t.ok(null, { t: 'join', name: `Nome ${i}`, token: `token-${i}-xxxx` });
    if (!i) t.ok(t.ids[0], { t: 'config', config: { mode: 'tavolo', extras } });
  }
  [t.host, t.narr] = t.ids;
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
    ...(['PUPPET', 'GOSSIP', 'RIG', 'SCARE'] as const).flatMap((type) => alive.map((target): GameAction => ({ type, target }))),
    ...[...alive, null].map((target): GameAction => ({ type: 'CUPID', target })),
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

  it('chi gioca riceve solo la propria carta e i propri appunti, anche da fuori, finché la partita non finisce', () => {
    const t = table(18, FULL);
    const check = () => {
      for (const p of t.g.players) {
        const v = t.view(t.member(p.id));
        expect(v.me.role).toBe(p.role);
        expect(v).toMatchObject({ task: null, full: null, table: null, log: [], me: { seesAll: false, narrator: false } });
        expect(v.game!.waiting).toBeNull();
        expect(v.game!.players.filter((x) => x.role || x.wolf || x.became).map((x) => x.id)).toEqual([p.id]);
        expect(v.me.notes).toEqual(t.room.notes[p.id] ?? []);
      }
    };
    check();
    for (;;) {
      t.move(anyMove(t.g, t.rand));
      if (t.g.phase === 'fine') break;
      check();
    }
    expect(t.g.players.some((p) => !p.alive)).toBe(true);
    // Finita la partita il resoconto è di tutti: carte, registro e vincitore, ma i comandi restano a chi narra.
    for (const p of t.g.players) {
      const v = t.view(t.member(p.id));
      expect(v).toMatchObject({ task: null, table: null, me: { seesAll: true, narrator: false } });
      expect(v.full).toEqual(t.g);
      expect(v.log).toEqual(t.g.log);
      expect(v.game!.winner).toBe(t.g.winner);
      expect(v.game!.players.map((x) => x.role)).toEqual(t.g.players.map((x) => x.role));
    }
    // Se chi narra annulla l'ultima mossa si torna a giocare, e ognuno rivede solo la propria carta.
    t.move({ type: 'UNDO' });
    expect(t.g.phase).not.toBe('fine');
    check();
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
      { t: 'arrow', target },
      { t: 'ack' },
      { t: 'coinPower', power: 'scudo' },
      { t: 'coinTarget', target },
      { t: 'vote', target },
      { t: 'readyToVote' },
      // Le app di prima.
      { t: 'next' } as unknown as ClientMsg,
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
    // Con il narratore automatico la mossa del tavolo non esiste.
    const auto = table();
    auto.ok(auto.narr, { t: 'restart', to: 'sala' });
    auto.ok(auto.host, { t: 'config', config: { mode: 'auto' } });
    auto.ok(auto.host, { t: 'start' });
    expect(auto.send(auto.narr, { t: 'table', action: { type: 'NEXT' }, seq: 0 })).toBeTruthy();
    expect(auto.g.nightStep).toBe('intro');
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
    expect(notes('lupo')).toEqual(['Hai indicato come sospetto: nessuno', `Hai scelto come vittima: ${victim.name}`]);
    expect(notes('tenente')).toEqual(['Hai indicato come sospetto: nessuno', `Hai protetto: ${wolf.name}`]);
    expect(notes('lupetto')).toEqual(['Hai indicato come sospetto: nessuno', 'Risposta: NO, resti con il villaggio']);
    expect(notes('veggente')).toEqual(['Hai indicato come sospetto: nessuno', `Hai guardato: ${wolf.name} → SÌ, è un lupo`]);
    t.move({ type: 'UNDO' });
    expect(notes('veggente')).toEqual(['Hai indicato come sospetto: nessuno']);
    t.move({ type: 'UNDO' });
    expect(notes('lupetto')).toEqual(['Hai indicato come sospetto: nessuno']);
    expect(notes('tenente')).toHaveLength(2);
    expect(t.g.nightStep).toBe('lupetto');
  });

  it('niente va avanti da solo: il telefono di chi narra può spegnersi e rientrare', () => {
    const t = table();
    t.move({ type: 'NEXT' });
    const before = t.g;
    t.room = setOnline(t.room, t.narr, false, t.now, t.rand);
    expect(nextWake(t.room)).toBeNull();
    t.now += 3_600_000;
    t.room = tick(t.room, t.now, t.rand);
    t.ok(t.narr, { t: 'join', name: 'Nome 1', token: 'token-1-xxxx' });
    // Anche se si scollegano tutti: al rientro si riparte da lì.
    for (const id of t.ids) t.room = setOnline(t.room, id, false, t.now, t.rand);
    t.ok(t.narr, { t: 'join', name: 'Nome 1', token: 'token-1-xxxx' });
    expect(t.g).toEqual(before);
    t.move({ type: 'SUSPECT', target: null });
    expect(t.g.draft.suspectIndex).toBe(1);
  });

  it('il timer di chi narra arriva a tutti: parte, si ferma, si allunga e sparisce', () => {
    const t = table();
    const set = (left: number, running = true, total = 180_000): ClientMsg => ({ t: 'tableTimer', timer: { left, total, running } });
    const shown = () => {
      const views = t.ids.map((id) => t.view(id).game!.timer);
      for (const v of views) expect(v).toEqual(views[0]);
      return views[0];
    };
    // Di notte non c'è niente da contare.
    t.ok(t.narr, set(180_000));
    expect(shown()).toBeNull();
    while (t.g.phase !== 'giorno' || t.g.day?.step !== 'discussione') t.move(anyMove(t.g, t.rand));
    t.ok(t.narr, set(180_000));
    expect(shown()).toEqual({ endsAt: t.now + 180_000, total: 180_000 });
    for (const id of [t.host, t.ids[5]]) {
      expect(t.send(id, set(1000))).toMatch(/chi narra/);
      expect(t.send(id, { t: 'tableTimer', timer: null })).toMatch(/chi narra/);
    }
    t.now += 100_000;
    t.ok(t.narr, set(80_000, false));
    expect(shown()).toEqual({ endsAt: t.now + 80_000, total: 180_000, left: 80_000 });
    t.ok(t.narr, set(140_000, true, 240_000));
    expect(shown()).toEqual({ endsAt: t.now + 140_000, total: 240_000 });
    // Valori impossibili: si resta su quelli di prima.
    const before = t.room;
    for (const [left, total] of [[NaN, 60_000], [1000, 0], [1000, Infinity], [1000, 1e12]] as const)
      expect(t.send(t.narr, set(left, true, total))).toBe('Durata non valida.');
    expect(t.room).toEqual(before);
    t.ok(t.narr, set(-5, false));
    expect(shown()).toMatchObject({ left: 0 });
    // Il timer non fa avanzare la partita da solo.
    expect(nextWake(t.room)).toBeNull();
    t.ok(t.narr, { t: 'tableTimer', timer: null });
    expect(shown()).toBeNull();
    // Al voto sparisce, anche se il telefono di chi narra lo manda in ritardo.
    t.ok(t.narr, set(60_000));
    t.move({ type: 'NEXT' });
    expect(t.g.day!.step).toBe('voto');
    expect(shown()).toBeNull();
    t.ok(t.narr, set(50_000));
    expect(shown()).toBeNull();
  });

  it('il timer del tavolo continua anche se tutti i telefoni si spengono', () => {
    const t = table();
    while (t.g.phase !== 'giorno' || t.g.day?.step !== 'discussione') t.move(anyMove(t.g, t.rand));
    t.ok(t.narr, { t: 'tableTimer', timer: { left: 180_000, total: 180_000, running: true } });
    const end = t.now + 180_000;
    for (const id of t.ids) t.room = setOnline(t.room, id, false, t.now, t.rand);
    t.now += 60_000;
    t.ok(t.narr, { t: 'join', name: 'Nome 1', token: 'token-1-xxxx' });
    expect(t.view(t.narr).game!.timer).toEqual({ endsAt: end, total: 180_000 });
  });

  it('chi gioca e si scollega non passa il posto a un bot', () => {
    const t = table();
    const out = t.ids[4];
    t.room = setOnline(t.room, out, false, t.now, t.rand);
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

  it('ai due frecciati non lo dice nessun telefono, nemmeno con gli appunti di una partita già cominciata', () => {
    const t = table(12, ['cupido', 'truccavoti']);
    const cupid = t.g.players.find((p) => p.role === 'cupido')!;
    const pair = t.g.players.filter((p) => p.role === 'cittadino').slice(0, 2).map((p) => p.id) as [string, string];
    while (t.g.nightStep !== 'cupido') t.move(anyMove(t.g, t.rand));
    t.move({ type: 'CUPID', target: pair[0] });
    t.room.game = { ...t.g, nightStep: 'cupido' };
    t.move({ type: 'CUPID', target: pair[1] });
    t.room.notes[pair[0]] = [...(t.room.notes[pair[0]] ?? []), { k: 'notte', n: 1, mark: 'cupido', label: 'Frecciato', text: 'Cupido ti ha legato a qualcuno' }];
    for (const p of t.g.players) {
      const v = t.view(t.member(p.id));
      if (p.id !== cupid.id) expect(JSON.stringify([v.me, v.game, v.log])).not.toMatch(/legat|frecci|lovers|cupidFirst|colpi/i);
    }
    expect(t.view(t.narr).full!.lovers).toEqual(pair);
  });

  it('chi narra vede chi non è in linea e conferma lui chi rientra da un altro telefono', () => {
    const t = table(8, []);
    const lost = t.room.members.find((m) => m.id !== t.host && m.id !== t.narr)!;
    const other = t.room.members.find((m) => ![t.host, t.narr, lost.id].includes(m.id))!;
    t.room = setOnline(t.room, lost.id, false, 2000);
    expect(t.view(t.narr).members.find((m) => m.id === lost.id)).toMatchObject({ online: false, offlineSince: 2000 });
    const out = handle(t.room, null, { t: 'join', name: lost.name, token: 'telefono-nuovo-1', back: true }, 3000, t.rand);
    const narrator = t.room.members.find((m) => m.id === t.narr)!.name;
    expect(out).toMatchObject({ waiting: true, error: `${narrator} narra e deve confermare che sei tu. Appena lo fa, riprendi il tuo posto.` });
    t.room = out.room;
    expect(t.view(t.narr).claims).toEqual([{ id: lost.id, name: lost.name }]);
    expect(t.view(other.id).claims).toEqual([]);
    expect(t.send(other.id, { t: 'admit', id: lost.id, yes: true })).toMatch(/narra/);
    t.ok(t.narr, { t: 'admit', id: lost.id, yes: true });
    expect(t.room.members.find((m) => m.id === lost.id)!.token).toBe('telefono-nuovo-1');
    expect(t.view(t.narr).claims).toEqual([]);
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
  it('un universo che non c’è più diventa quello classico', () => {
    const now = newRoom('GRECIA');
    const old = { ...now, config: { ...now.config, universe: 'grecia' } } as unknown as Room;
    expect(upgradeRoom(old).config.universe).toBe('classico');
  });
});
