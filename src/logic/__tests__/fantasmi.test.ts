import { describe, expect, it } from 'vitest';
import {
  MAX_GHOSTS,
  actorsNow,
  boardTags,
  chronicle,
  compositionFor,
  createGame,
  cupidLeft,
  extrasError,
  ghostsOf,
  identifyRole,
  isWolf,
  manyGhosts,
  maxWolves,
  morningDeaths,
  nameOf,
  nightSteps,
  randomMove,
  reminders,
  roleCount,
  rolesToIdentify,
  suspectRolesText,
  teamOf,
  toRecord,
  validateAction,
  validateSetup,
  type ExtraRole,
  type GameState,
  type Role,
} from '..';
import { ALL_EXTRAS, act, nextMove } from './helpers';

/** Dodici giocatori: due lupi, i ruoli dati, il resto cittadini. */
function table(extras: ExtraRole[] = []) {
  const roles: Role[] = ['lupo', 'lupo', 'veggente', 'tenente', ...extras.filter((r) => r !== 'fantasma')];
  while (roles.length < 12) roles.push('cittadino');
  const g = createGame({ players: roles.map((role, i) => ({ name: `G${i + 1}`, role })), extras, wolves: 2, coins: false, seed: 3 });
  return { g, id: (role: Role, n = 0) => g.players.filter((p) => p.role === role)[n].id };
}

interface Plan {
  kill?: string;
  revive?: string;
  cupid?: [string, string];
  scare?: string;
}
/** Una notte fino al mattino: senza un piano i ruoli scelgono a caso, ma la guaritrice e Cupido aspettano. */
function night(state: GameState, { kill, revive, cupid, scare }: Plan): GameState {
  let s = act(state, { type: 'NEXT' });
  while (s.phase === 'notte') {
    if (s.nightStep === 'lupi') s = act(s, { type: 'WOLVES', choice: { kind: 'uccidi', target: kill! } });
    else if (s.nightStep === 'tenente') s = act(s, { type: 'PROTECT', target: s.players.find((p) => p.alive && p.id !== kill && p.id !== s.lastProtected)!.id });
    else if (s.nightStep === 'guaritrice' && s.night > 1) s = act(s, { type: 'REVIVE', target: revive ?? null });
    else if (s.nightStep === 'cupido' && cupidLeft(s)) s = act(cupid ? { ...s, cupidFirst: cupid[0] } : s, { type: 'CUPID', target: cupid?.[1] ?? null });
    else if (s.nightStep === 'fantasma' && scare) s = act(s, { type: 'SCARE', target: scare });
    else s = act(s, randomMove(s, () => 0.3) ?? { type: 'NEXT' });
  }
  return s;
}
/** Dal mattino alla notte dopo, con chi esce al voto. */
const day = (s: GameState, out: string | null) => act(vote(s, out), { type: 'NEXT' });
const vote = (s: GameState, out: string | null) => act(act(act(s, { type: 'NEXT' }), { type: 'NEXT' }), { type: 'DAY_ELIMINATE', target: out });
const ghosts = (s: GameState) => ghostsOf(s).map((p) => p.id);
const SECRET = 'Non annunciarlo a tutti: chi sta con i lupi non lo diventa.';

describe('i fantasmi non sono carte', () => {
  it('attivarli non cambia il mazzo, i limiti né i ruoli da scoprire', () => {
    for (const n of [5, 10, 15, 30]) {
      expect(compositionFor(n, null, ['gufo', 'fantasma'])).toEqual(compositionFor(n, null, ['gufo']));
      expect(maxWolves(n, ['gufo', 'fantasma'])).toBe(maxWolves(n, ['gufo']));
    }
    expect(compositionFor(12, 2, ALL_EXTRAS).fantasma).toBe(0);
    expect(extrasError(5, ['lupetto', 'gufo', 'fantasma'])).toBeNull();
    const players = (['lupo', 'veggente', 'tenente', 'fantasma'] as const).map((role, i) => ({ name: `G${i}`, role }));
    expect(validateSetup(players, { wolves: 1, extras: ['fantasma'] }).join(' ')).toMatch(/servono 0 fantasmi/);
    const covered = createGame({ players: players.map((p) => ({ ...p, role: null })), wolves: 1, extras: ['fantasma'], discover: true });
    expect(rolesToIdentify(covered)).toEqual(['lupo', 'tenente', 'veggente']);
    expect(suspectRolesText((r) => roleCount(covered, r))).not.toMatch(/fantasm/);
  });

  it('la prima notte non ce ne sono e nessuno viene chiamato', () => {
    const { g } = table(['fantasma']);
    expect(g.ghosts).toEqual([]);
    expect(nightSteps(g)).not.toContain('fantasma');
  });

  it('senza attivarli chi esce non diventa niente', () => {
    const { g, id } = table();
    const s = day(night(g, { kill: id('cittadino') }), id('cittadino', 1));
    expect(s.ghosts).toBeUndefined();
    expect(nightSteps(s)).not.toContain('fantasma');
    expect(s.log.some((l) => /fantasma/.test(l.text))).toBe(false);
  });
});

describe('chi diventa fantasma', () => {
  it('i primi tre che escono, di notte o al voto; il quarto no', () => {
    const { g, id } = table(['fantasma']);
    const [a, b, c, d] = [0, 1, 2, 3].map((n) => id('cittadino', n));
    let s = night(g, { kill: a });
    expect(ghosts(s)).toEqual([a]);
    expect(reminders(s)).toContain(`${nameOf(s, a)} diventa un fantasma: dalla prossima notte apre gli occhi quando chiami il fantasma. ${SECRET}`);
    s = vote(s, b);
    expect(ghosts(s)).toEqual([a, b]);
    expect(reminders(s)).toContain(`${nameOf(s, b)} diventa un fantasma: dalla prossima notte apre gli occhi quando chiami i fantasmi. ${SECRET}`);
    s = act(s, { type: 'NEXT' });
    // Già da questa notte scelgono insieme, e solo tra i vivi.
    expect(nightSteps(s)).toContain('fantasma');
    let f = act(s, { type: 'NEXT' });
    while (f.nightStep !== 'fantasma') f = act(f, randomMove(f, () => 0.4) ?? { type: 'NEXT' });
    expect(actorsNow(f).map((p) => p.id)).toEqual([a, b]);
    expect(validateAction(f, { type: 'NEXT' })).toBeTruthy();
    expect(validateAction(f, { type: 'SCARE', target: a })).toBeTruthy();
    expect(validateAction(f, { type: 'SCARE', target: id('lupo') })).toBeNull();
    s = night(s, { kill: c, scare: id('lupo') });
    expect(s.morning!.scared).toBe(id('lupo'));
    s = vote(s, d);
    expect(ghosts(s)).toEqual([a, b, c]);
    expect(reminders(s).join(' ')).not.toMatch(/diventa/);
    expect(boardTags(s)[c]).toContainEqual({ text: 'fantasma', tone: 'nota' });
    expect(boardTags(s)[d]).toBeUndefined();
    // La cronaca racconta ogni passaggio.
    const told = chronicle(s.log).flatMap((x) => [...x.rows, ...x.outcome]).filter((r) => r.text === 'diventa un fantasma').map((r) => r.who);
    expect(told).toEqual([a, b, c].map((x) => nameOf(s, x)));
  });

  it('conserva carta e fazione', () => {
    const { g, id } = table(['fantasma', 'criceto']);
    const hamster = id('criceto');
    const s = vote(night(g, { kill: id('cittadino') }), hamster);
    expect(ghosts(s)).toContain(hamster);
    expect(s.players.find((p) => p.id === hamster)!.role).toBe('criceto');
    const end = vote(night(day(night(act(s, { type: 'NEXT' }), { kill: id('cittadino', 1) }), id('lupo')), { kill: id('cittadino', 2) }), id('lupo', 1));
    expect(toRecord(end, '').players.find((p) => p.name === nameOf(s, hamster))).toMatchObject({ role: 'criceto', team: 'criceto' });
  });

  it('chi sta con i lupi non lo diventa e non occupa un posto', () => {
    const { g, id } = table(['fantasma', 'indemoniato', 'truccavoti', 'criceto', 'scemo']);
    const [a, b] = [0, 1].map((n) => id('cittadino', n));
    let s = night(g, { kill: a });
    for (const [out, kill, now] of [
      [id('lupo'), b, [a]],
      [id('indemoniato'), id('scemo'), [a, b]],
      [id('truccavoti'), id('veggente'), [a, b, id('scemo')]],
    ] as [string, string, string[]][]) {
      s = vote(s, out);
      expect(ghosts(s)).toEqual(now);
      expect(reminders(s).join(' ')).not.toMatch(/diventa/);
      if (s.phase !== 'fine') s = night(act(s, { type: 'NEXT' }), { kill });
    }
    expect(s.log.filter((l) => /diventa un fantasma/.test(l.text))).toHaveLength(3);
  });

  it('un mitomane o un lupetto diventati lupi no, finché sono del villaggio sì', () => {
    const { g, id } = table(['fantasma', 'mitomane', 'lupetto']);
    const start = act(g, { type: 'NEXT' });
    for (const role of ['mitomane', 'lupetto'] as const)
      for (const wolf of [false, true]) {
        const turned: GameState = { ...start, phase: 'giorno', day: { step: 'voto', round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false },
          ...(wolf && (role === 'mitomane' ? { mythoman: 'lupo' } : { lupettoTransformedNight: 1 })) };
        const s = act(turned, { type: 'DAY_ELIMINATE', target: id(role) });
        expect(isWolf(s, s.players.find((p) => p.id === id(role)))).toBe(wolf);
        expect(ghosts(s), `${role} ${wolf}`).toEqual(wolf ? [] : [id(role)]);
      }
  });

  it('a carte coperte conta il ruolo scoperto nella prima notte', () => {
    const covered = createGame({ players: Array.from({ length: 9 }, (_, i) => ({ name: `G${i}`, role: null })), wolves: 2, extras: ['fantasma'], discover: true, coins: false, seed: 5 });
    let s = act(covered, { type: 'NEXT' });
    const free = () => s.players.filter((p) => p.hidden).map((p) => p.id);
    const known: string[][] = [];
    while (s.phase === 'notte') {
      const role = identifyRole(s);
      if (role) { known.push(free().slice(0, roleCount(s, role))); s = act(s, { type: 'IDENTIFY', role, ids: known.at(-1)! }); }
      else if (s.nightStep === 'lupi') s = act(s, { type: 'WOLVES', choice: { kind: 'uccidi', target: 'p9' } });
      else if (s.nightStep === 'tenente') s = act(s, { type: 'PROTECT', target: 'p8' });
      else if (s.nightStep === 'veggente' && !s.draft.seer) s = act(s, { type: 'SEE', targets: ['p8'] });
      else s = act(s, { type: 'NEXT' });
    }
    expect(ghosts(s)).toEqual(['p9']);
    expect(ghosts(vote(s, known[0][0]))).toEqual(['p9']);
  });

  it('se è fuori solo chi stava con i lupi si chiamano lo stesso, senza scegliere', () => {
    const { g, id } = table(['fantasma', 'criceto']);
    // I lupi mordono il criceto: nessun morto, poi esce un lupo.
    const s = day(night(g, { kill: id('criceto') }), id('lupo'));
    expect([ghosts(s), nightSteps(s).includes('fantasma'), manyGhosts(s)]).toEqual([[], true, false]);
    let f = act(s, { type: 'NEXT' });
    while (f.nightStep !== 'fantasma') f = act(f, f.nightStep === 'lupi' ? { type: 'WOLVES', choice: { kind: 'uccidi', target: id('cittadino') } } : randomMove(f, () => 0.4) ?? { type: 'NEXT' });
    expect(actorsNow(f)).toEqual([]);
    expect(reminders(f).join(' ')).toMatch(/chiama comunque/);
    expect(validateAction(f, { type: 'SCARE', target: id('cittadino') })).toMatch(/Nessuno è un fantasma/);
    expect(act(f, { type: 'NEXT' }).nightStep).not.toBe('fantasma');
    // Con due persone fuori la chiamata è al plurale, anche se il fantasma è uno solo.
    const two = day(night(s, { kill: id('cittadino') }), null);
    expect([ghosts(two).length, manyGhosts(two)]).toEqual([1, true]);
  });

  it('chi risorge libera il posto per chi esce dopo, non per chi era già fuori', () => {
    const { g, id } = table(['fantasma', 'guaritrice']);
    const [a, b, c, d, e] = [0, 1, 2, 3, 4].map((n) => id('cittadino', n));
    let s = day(night(day(night(g, { kill: a }), b), { kill: c }), d);
    expect(ghosts(s)).toEqual([a, b, c]);
    const quiet = { ...s, shield: e };
    // Nessun morto nella notte della risurrezione: il posto resta libero.
    s = night(quiet, { kill: e, revive: b });
    expect(s.morning).toMatchObject({ dead: null, revived: b });
    expect(ghosts(s)).toEqual([a, c]);
    s = vote(s, e);
    expect(ghosts(s)).toEqual([a, c, e]);
    // Chi muore nella stessa notte della risurrezione prende il posto.
    s = night({ ...quiet, shield: null }, { kill: e, revive: a });
    expect(ghosts(s)).toEqual([b, c, e]);
    // Chi era tornato può ridiventarlo solo se c'è posto.
    expect(ghosts(vote(s, a))).toEqual([b, c, e]);
  });

  it('con un posto solo tra due morti insieme tocca al primo annunciato, qualunque sia la causa', () => {
    const { g, id } = table(['fantasma', 'cupido']);
    const [a, b, c, d] = [0, 1, 2, 3].map((n) => id('cittadino', n));
    const start = day(night(g, { kill: a, cupid: [c, d] }), b);
    for (const kill of [c, d]) {
      const s = night(start, { kill });
      expect(morningDeaths(s)).toEqual([c, d]);
      expect(ghosts(s)).toEqual([a, b, c]);
    }
    // Di giorno viene prima chi è uscito al voto.
    const dawn = night(start, { kill: d });
    expect(ghosts(dawn)).toHaveLength(MAX_GHOSTS);
    const voted = vote(night(day(night(g, { kill: a, cupid: [c, d] }), null), { kill: b }), d);
    expect(voted.day).toMatchObject({ eliminated: d, heartbroken: c });
    expect(ghosts(voted)).toEqual([a, b, d]);
  });

  it('in partite intere sono sempre morti, al massimo tre e mai un posto vuoto dopo un’uscita', () => {
    for (let seed = 1; seed <= 25; seed++) {
      let n = seed;
      const rand = () => (n = (n * 1664525 + 1013904223) >>> 0) / 2 ** 32;
      const comp = compositionFor(18, 3, ALL_EXTRAS);
      const roles = (Object.keys(comp) as Role[]).flatMap((r) => Array<Role>(comp[r]).fill(r));
      let s = createGame({ players: roles.map((role, i) => ({ name: `G${i}`, role })), extras: ALL_EXTRAS, wolves: 3, seed });
      for (let i = 0; i < 1500 && s.phase !== 'fine'; i++) {
        const before = s;
        s = act(s, nextMove(s, rand));
        if (s.phase === 'fine') break;
        const dead = s.players.filter((p) => !p.alive).map((p) => p.id);
        const now = ghosts(s);
        expect(new Set(now).size).toBe(now.length);
        expect(now.length).toBeLessThanOrEqual(MAX_GHOSTS);
        expect(now.every((x) => dead.includes(x))).toBe(true);
        expect(now.every((x) => teamOf(s, s.players.find((p) => p.id === x)!) !== 'lupi')).toBe(true);
        expect(nightSteps(s).includes('fantasma')).toBe(dead.length > 0);
        const fresh = dead.filter((x) => before.players.find((p) => p.id === x)!.alive && teamOf(s, s.players.find((p) => p.id === x)!) !== 'lupi');
        // Resta fuori dall'elenco solo chi sta con i lupi o è uscito a posti pieni.
        if (fresh.some((x) => !now.includes(x))) expect(now).toHaveLength(MAX_GHOSTS);
        // Chi era già fantasma e non è tornato in vita lo resta, nello stesso ordine.
        expect(now.slice(0, now.length - now.filter((x) => fresh.includes(x)).length)).toEqual(ghosts(before).filter((x) => dead.includes(x)));
      }
      expect(s.phase, `seme ${seed}`).toBe('fine');
    }
  }, 20_000);
});

describe('partite cominciate quando il fantasma era una carta', () => {
  const old = (discovering: boolean): GameState => {
    const { g } = table();
    const last = g.players.slice(-2).map((p) => p.id);
    return {
      ...g,
      settings: { wolves: 2, extras: ['fantasma', 'fantasma'] },
      players: g.players.map((p) => (discovering ? { ...p, role: 'cittadino', hidden: true } : last.includes(p.id) ? { ...p, role: 'fantasma' } : p)),
      ...(discovering ? { discovering: true } : {}),
    };
  };

  it('restano con le loro carte: agiscono da vivi e chi esce non lo diventa', () => {
    const g = old(false);
    const two = g.players.slice(-2).map((p) => p.id);
    expect(nightSteps(g)).toContain('fantasma');
    expect(ghosts(g)).toEqual(two);
    const s = vote(night(g, { kill: two[0], scare: g.players[0].id }), g.players[5].id);
    expect(ghosts(s)).toEqual(two);
    expect(validateAction({ ...s, phase: 'notte', nightStep: 'fantasma' }, { type: 'SCARE', target: two[1] })).toBeTruthy();
  });

  it('a carte coperte i fantasmi si indicano ancora, e i conti tornano', () => {
    const g = old(true);
    expect([roleCount(g, 'fantasma'), roleCount(g, 'cittadino'), roleCount(g, 'lupo')]).toEqual([2, 6, 2]);
    expect(rolesToIdentify(g)).toContain('fantasma');
  });
});

describe('chi risorge smette di essere un fantasma', () => {
  /** p1, p2 lupi · p3 tenente · p4 veggente · p5 guaritrice · p6 il ruolo dato · p7, p8 cittadini. */
  const eight = (sixth: Role = 'cittadino') => {
    const roles: Role[] = ['lupo', 'lupo', 'tenente', 'veggente', 'guaritrice', sixth, 'cittadino', 'cittadino'];
    const extras: ExtraRole[] = ['guaritrice', 'fantasma', ...(sixth === 'cupido' ? (['cupido'] as const) : [])];
    return createGame({ players: roles.map((role, i) => ({ name: `G${i + 1}`, role })), extras, wolves: 2, coins: false, seed: 3 });
  };

  it('anche se la partita finisce proprio in quell’alba', () => {
    let s = day(night(eight('cupido'), { kill: 'p7', cupid: ['p3', 'p4'] }), null);
    s = day(night(s, { kill: 'p8' }), null);
    s = day(night(s, { kill: 'p6' }), null);
    expect(ghosts(s)).toEqual(['p7', 'p8', 'p6']);
    // Muore anche l'altra metà della coppia: due lupi contro due.
    const end = night(s, { kill: 'p3', revive: 'p7' });
    expect(end).toMatchObject({ phase: 'fine', winner: 'lupi' });
    expect(end.players.find((p) => p.id === 'p7')!.alive).toBe(true);
    expect(ghosts(end)).toEqual(['p8', 'p6']);
    expect((boardTags(end).p7 ?? []).map((t) => t.text)).not.toContain('fantasma');
    // A partita finita non diventa fantasma nessun altro e nessuno agisce più.
    expect(end.log.filter((e) => /diventa un fantasma/.test(e.text))).toHaveLength(3);
    expect(actorsNow(end)).toEqual([]);
    expect(validateAction(end, { type: 'NEXT' })).toBe('La partita è finita.');
  });

  it('il posto liberato va a chi muore nella stessa notte', () => {
    let s = day(night(eight(), { kill: 'p6' }), null);
    s = day(night(s, { kill: 'p7' }), null);
    s = night(s, { kill: 'p8', revive: 'p6' });
    expect(s.phase).toBe('mattina');
    expect(ghosts(s)).toEqual(['p7', 'p8']);
  });
});
