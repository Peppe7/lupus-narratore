import { describe, expect, it } from 'vitest';
import {
  MAX_GHOSTS,
  actorsNow,
  boardTags,
  chronicle,
  compositionFor,
  createGame,
  extrasError,
  ghostsOf,
  maxWolves,
  morningDeaths,
  nameOf,
  nightSteps,
  randomMove,
  reminders,
  roleCount,
  rolesToIdentify,
  suspectRolesText,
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
    else if (s.nightStep === 'cupido' && !s.used.cupido) s = act(s, { type: 'CUPID', pair: cupid ?? null });
    else if (s.nightStep === 'fantasma' && scare) s = act(s, { type: 'SCARE', target: scare });
    else s = act(s, randomMove(s, () => 0.3) ?? { type: 'NEXT' });
  }
  return s;
}
/** Dal mattino alla notte dopo, con chi esce al voto. */
const day = (s: GameState, out: string | null) => act(vote(s, out), { type: 'NEXT' });
const vote = (s: GameState, out: string | null) => act(act(act(s, { type: 'NEXT' }), { type: 'NEXT' }), { type: 'DAY_ELIMINATE', target: out });
const ghosts = (s: GameState) => ghostsOf(s).map((p) => p.id);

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
    expect(reminders(s)).toContain(`${nameOf(s, a)} diventa un fantasma: dalla prossima notte apre gli occhi quando chiami il fantasma.`);
    s = vote(s, b);
    expect(ghosts(s)).toEqual([a, b]);
    expect(reminders(s)).toContain(`${nameOf(s, b)} diventa un fantasma: dalla prossima notte apre gli occhi quando chiami i fantasmi.`);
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
    const { g, id } = table(['fantasma']);
    const wolf = id('lupo');
    const s = vote(night(g, { kill: id('cittadino') }), wolf);
    expect(ghosts(s)).toContain(wolf);
    expect(s.players.find((p) => p.id === wolf)!.role).toBe('lupo');
    const end = vote(night(act(s, { type: 'NEXT' }), { kill: id('cittadino', 1) }), id('lupo', 1));
    expect(toRecord(end, '').players.find((p) => p.name === nameOf(s, wolf))).toMatchObject({ role: 'lupo', team: 'lupi' });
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
        expect(nightSteps(s).includes('fantasma')).toBe(now.length > 0);
        const fresh = dead.filter((x) => before.players.find((p) => p.id === x)!.alive);
        // Resta fuori dall'elenco solo chi è uscito a posti pieni.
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
  /** p1, p2 lupi · p3 tenente · p4 veggente · p5 guaritrice · p6–p8 cittadini. */
  const eight = () => {
    const roles: Role[] = ['lupo', 'lupo', 'tenente', 'veggente', 'guaritrice', 'cittadino', 'cittadino', 'cittadino'];
    return createGame({ players: roles.map((role, i) => ({ name: `G${i + 1}`, role })), extras: ['guaritrice', 'fantasma'], wolves: 2, coins: false, seed: 3 });
  };

  it('anche se la partita finisce proprio in quell’alba', () => {
    let s = day(night(eight(), { kill: 'p6' }), 'p2');
    expect(ghosts(s)).toEqual(['p6', 'p2']);
    s = day(night(s, { kill: 'p7' }), null);
    s = day(night(s, { kill: 'p8' }), null);
    expect(ghosts(s)).toEqual(['p6', 'p2', 'p7']);
    const end = night(s, { kill: 'p3', revive: 'p2' });
    expect(end).toMatchObject({ phase: 'fine', winner: 'lupi' });
    expect(end.players.find((p) => p.id === 'p2')!.alive).toBe(true);
    expect(ghosts(end)).toEqual(['p6', 'p7']);
    expect((boardTags(end).p2 ?? []).map((t) => t.text)).not.toContain('fantasma');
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
