import { describe, expect, it } from 'vitest';
import {
  EXTRA_ROLES,
  FULL_TEST_PLAYERS,
  PENANCES,
  actorsNow,
  alivePlayers,
  awakeWolves,
  buildStory,
  computeStats,
  createGame,
  dayMajority,
  dayOutcomeLines,
  dayVoters,
  describeEntry,
  isStruck,
  isWolf,
  maxExtras,
  morningLines,
  mythoMustCopy,
  nameOf,
  nightSteps,
  nobodyToPick,
  normalizeExtras,
  pairLeft,
  parseBackup,
  randomMove,
  randomVote,
  reviveStillPossible,
  seerAnswer,
  storyText,
  testTable,
  toRecord,
  validateAction,
  victoryLines,
  withExtra,
  type ExtraRole,
  type GameAction,
  type GameState,
  type Pair,
  type Role,
} from '..';
import { act, killOff } from './helpers';

/** Un tavolo con i ruoli dati (più veggente, tenente, due lupi) e cittadini fino a 12. Gli id sono i nomi dei ruoli. */
function table(extras: ExtraRole[], seed = 3) {
  const base: Role[] = ['lupo', 'lupo', 'veggente', 'tenente', ...extras];
  const roles = [...base, ...Array.from({ length: Math.max(3, 12 - base.length) }, (): Role => 'cittadino')];
  const g = createGame({ players: roles.map((role, i) => ({ name: `G${i + 1}`, role })), extras, wolves: 2, seed });
  const id = (role: Role, n = 0) => g.players.filter((p) => p.role === role)[n].id;
  return { g, id };
}

type Plan = Partial<{
  kill: string;
  protect: string;
  see: string;
  puppet: string;
  gossip: string;
  scare: string;
  cupid: Pair;
  rig: Pair;
  revive: string;
  owl: string;
  copy: string;
}>;

/** Una notte intera fino al mattino: dove il piano non dice niente vale la prima scelta innocua. */
function night(state: GameState, plan: Plan = {}): GameState {
  let s = act(state, { type: 'NEXT' });
  const free = (make: (id: string) => GameAction, wanted?: string): GameAction => {
    if (wanted) return make(wanted);
    // Dal fondo ci sono i cittadini.
    return alivePlayers(s).reverse().map((p) => make(p.id)).find((a) => !validateAction(s, a))!;
  };
  while (s.phase === 'notte') {
    if (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    else if (s.nightStep === 'lupi') s = act(s, plan.kill ? { type: 'WOLVES', choice: { kind: 'uccidi', target: plan.kill } } : free((target) => ({ type: 'WOLVES', choice: { kind: 'uccidi', target } })));
    else if (!actorsNow(s).length) s = act(s, { type: 'NEXT' });
    else {
      const moves: Partial<Record<GameState['nightStep'], () => GameAction>> = {
        tenente: () => free((target) => ({ type: 'PROTECT', target }), plan.protect),
        veggente: () => free((target) => ({ type: 'SEE', targets: [target] }), plan.see),
        gufo: () => ({ type: 'OWL', target: plan.owl ?? null }),
        burattinaio: () => free((target) => ({ type: 'PUPPET', target }), plan.puppet),
        pettegola: () => free((target) => ({ type: 'GOSSIP', target }), plan.gossip),
        fantasma: () => free((target) => ({ type: 'SCARE', target }), plan.scare),
        guaritrice: () => ({ type: 'REVIVE', target: plan.revive ?? null }),
        cupido: () => ({ type: 'CUPID', pair: plan.cupid ?? null }),
        truccavoti: () => ({ type: 'RIG', pair: plan.rig ?? null }),
        mitomane: () => free((target) => ({ type: 'COPY', target }), plan.copy),
      };
      s = act(s, moves[s.nightStep]!());
    }
  }
  return s;
}
const toVote = (s: GameState) => act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
/** Un voto intero: chi non è nell'elenco si astiene. */
const cast = (s: GameState, votes: Record<string, string>) =>
  act(s, { type: 'DAY_VOTES', votes: Object.fromEntries(dayVoters(s).map((p) => [p.id, votes[p.id] ?? null])) });
/** Tutti contro uno, che si astiene. */
const against = (s: GameState, target: string) => cast(s, Object.fromEntries(dayVoters(s).filter((p) => p.id !== target).map((p) => [p.id, target])));
const out = (s: GameState, target: string | null) => act(toVote(s), { type: 'DAY_ELIMINATE', target });
const alive = (s: GameState, id: string) => s.players.find((p) => p.id === id)!.alive;

describe('ruoli facoltativi: quanti e dove', () => {
  it('sono tredici, il fantasma fino a tre volte', () => {
    expect(EXTRA_ROLES).toHaveLength(13);
    expect(normalizeExtras(['truccavoti', 'fantasma', 'fantasma', 'fantasma', 'fantasma', 'cupido', 'cupido', 'altro'])).toEqual(['fantasma', 'fantasma', 'fantasma', 'cupido', 'truccavoti']);
    expect(withExtra(['cupido'], 'fantasma', 2)).toEqual(['fantasma', 'fantasma', 'cupido']);
    expect(withExtra(['fantasma', 'fantasma', 'cupido'], 'fantasma', 0)).toEqual(['cupido']);
    expect(testTable([])).toBe(10);
    expect(testTable([...EXTRA_ROLES])).toBe(FULL_TEST_PLAYERS);
    expect(maxExtras(FULL_TEST_PLAYERS)).toBeGreaterThanOrEqual(EXTRA_ROLES.length);
  });

  it('ognuno ha il suo passo; lo scemo solo per farsi riconoscere', () => {
    const { g } = table(['burattinaio', 'pettegola', 'fantasma', 'cupido', 'scemo', 'truccavoti']);
    expect(nightSteps(g)).toEqual(['intro', 'sospetti', 'lupi', 'tenente', 'veggente', 'burattinaio', 'pettegola', 'fantasma', 'cupido', 'truccavoti', 'giro']);
    const covered = createGame({ players: g.players.map((p) => ({ name: p.name, role: null })), extras: ['scemo'], discover: true, seed: 4 });
    expect(nightSteps(covered)).toContain('scemo');
  });

  it('per il veggente scemo e truccavoti non sono lupi', () => {
    const { g, id } = table(['scemo', 'truccavoti']);
    for (const r of ['scemo', 'truccavoti'] as const) expect(seerAnswer(g, id(r))).toBe(false);
  });
});

describe('burattinaio', () => {
  it('estrae una penitenza, annunciata a tutti senza dire chi l’ha scelta', () => {
    const { g, id } = table(['burattinaio']);
    const seen = new Set<string>();
    let s = g;
    let last = '';
    for (let i = 0; i < 4; i++) {
      s = night(s, { kill: id('cittadino', i), puppet: id('veggente') });
      const { penance } = s.morning!;
      expect(PENANCES).toContain(penance!.what);
      expect(penance!.what).not.toBe(last);
      last = penance!.what;
      seen.add(last);
      const line = morningLines(s).at(-1)!;
      expect(line).toBe(`${nameOf(s, id('veggente'))} oggi deve ${last}.`);
      expect(line).not.toContain(nameOf(s, id('burattinaio')));
      if (i < 3) s = act(out(s, null), { type: 'NEXT' });
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('non su se stesso, e si perde se la persona scelta muore', () => {
    const { g, id } = table(['burattinaio']);
    const me = id('burattinaio');
    let s = act(g, { type: 'NEXT' });
    while (s.nightStep !== 'burattinaio') s = act(s, randomMove(s, () => 0.4) ?? { type: 'NEXT' });
    expect(validateAction(s, { type: 'PUPPET', target: me })).toBeTruthy();
    const victim = id('cittadino');
    s = night(g, { kill: victim, puppet: victim });
    expect(s.morning!.penance ?? null).toBeNull();
    expect(morningLines(s)).toHaveLength(1);
  });
});

describe('pettegola', () => {
  it('confronta con la notte prima, dalla seconda notte', () => {
    const { g, id } = table(['pettegola', 'indemoniato', 'criceto']);
    let s = night(g, { kill: id('cittadino'), gossip: id('lupo') });
    expect(s.morning!.gossip ?? null).toBeNull();
    s = act(out(s, null), { type: 'NEXT' });
    s = night(s, { kill: id('cittadino', 1), gossip: id('indemoniato') });
    expect(s.morning!.gossip).toEqual({ pair: [id('lupo'), id('indemoniato')], same: true });
    expect(morningLines(s).at(-1)).toBe(`La pettegola ha confrontato ${nameOf(s, id('lupo'))} e ${nameOf(s, id('indemoniato'))}: stessa fazione.`);
    s = act(out(s, null), { type: 'NEXT' });
    s = night(s, { kill: id('cittadino', 2), gossip: id('criceto'), see: id('tenente') });
    expect(s.morning!.gossip).toEqual({ pair: [id('indemoniato'), id('criceto')], same: false });
  });

  it('mai se stessa né la stessa persona di fila; vale anche se poi muore lei', () => {
    const { g, id } = table(['pettegola']);
    let s = night(g, { kill: id('cittadino'), gossip: id('tenente') });
    s = act(act(out(s, null), { type: 'NEXT' }), { type: 'NEXT' });
    while (s.nightStep !== 'pettegola') s = act(s, randomMove(s, () => 0.4) ?? { type: 'NEXT' });
    expect(validateAction(s, { type: 'GOSSIP', target: id('tenente') })).toBeTruthy();
    expect(validateAction(s, { type: 'GOSSIP', target: id('pettegola') })).toBeTruthy();
    let t = act(out(night(g, { kill: id('cittadino'), gossip: id('tenente') }), null), { type: 'NEXT' });
    t = night(t, { kill: id('pettegola'), gossip: id('veggente'), protect: id('lupo') });
    expect(alive(t, id('pettegola'))).toBe(false);
    expect(t.morning!.gossip).toEqual({ pair: [id('tenente'), id('veggente')], same: true });
    // Da morta non confronta più.
    t = night(act(out(t, null), { type: 'NEXT' }));
    expect(t.morning!.gossip ?? null).toBeNull();
  });

  it('la pettegola vede la trasformazione dalla notte seguente', () => {
    const { g, id } = table(['pettegola', 'lupetto']);
    let s = night(g, { kill: id('cittadino'), gossip: id('lupo') });
    s = night(act(out(s, null), { type: 'NEXT' }), { kill: id('lupetto'), gossip: id('lupetto'), protect: id('tenente') });
    expect(s.lupettoTransformedNight).toBe(2);
    expect(s.morning!.gossip!.same).toBe(false);
    s = night(act(out(s, null), { type: 'NEXT' }), { gossip: id('lupo'), kill: id('cittadino', 1) });
    expect(s.morning!.gossip!.same).toBe(true);
  });
});

describe('fantasma', () => {
  it('chi è spaventato non vota e non conta nella maggioranza, ma può essere votato', () => {
    const { g, id } = table(['fantasma']);
    const target = id('veggente');
    let s = night(g, { kill: id('cittadino'), scare: target });
    expect(morningLines(s).at(-1)).toBe(`${nameOf(s, target)} ha visto un fantasma: oggi non vota.`);
    s = toVote(s);
    expect(dayVoters(s).map((p) => p.id)).not.toContain(target);
    expect(dayVoters(s)).toHaveLength(alivePlayers(s).length - 1);
    expect(dayMajority(s)).toBe(Math.floor(dayVoters(s).length / 2) + 1);
    const votes = Object.fromEntries(alivePlayers(s).map((p) => [p.id, null]));
    expect(validateAction(s, { type: 'DAY_VOTES', votes: { ...votes, [target]: id('lupo') } })).toBeTruthy();
    s = against(s, target);
    expect(s.day!.eliminated).toBe(target);
    // Il giorno dopo si vota di nuovo tutti.
    s = night(act(s, { type: 'NEXT' }), { scare: id('lupo') });
    expect(dayVoters(s).map((p) => p.id)).toContain(id('tenente'));
  });

  it('continua anche da morto, e non può spaventare un altro fantasma', () => {
    const { g, id } = table(['fantasma', 'fantasma']);
    const [a, b] = [id('fantasma'), id('fantasma', 1)];
    let s = out(night(g, { kill: a, protect: id('tenente') }), b);
    expect([alive(s, a), alive(s, b)]).toEqual([false, false]);
    s = act(s, { type: 'NEXT' });
    s = act(s, { type: 'NEXT' });
    while (s.nightStep !== 'fantasma') s = act(s, randomMove(s, () => 0.4) ?? { type: 'NEXT' });
    expect(actorsNow(s).map((p) => p.id)).toEqual([a, b]);
    expect(validateAction(s, { type: 'NEXT' })).toBeTruthy();
    expect(validateAction(s, { type: 'SCARE', target: a })).toBeTruthy();
    expect(validateAction(s, { type: 'SCARE', target: id('lupo') })).toBeNull();
  });

  it('il doppio voto non va a chi è spaventato; se muore nella notte l’effetto si perde', () => {
    const { g, id } = table(['fantasma']);
    const target = id('veggente');
    const s = night({ ...g, coins: 2 }, { kill: id('cittadino'), scare: target });
    expect(validateAction(s, { type: 'COINS', decision: { kind: 'doppioVoto', target } })).toBeTruthy();
    expect(validateAction(s, { type: 'COINS', decision: { kind: 'scudo', target } })).toBeNull();
    const lost = night(g, { kill: target, scare: target, protect: id('tenente') });
    expect(lost.morning!.scared ?? null).toBeNull();
    expect(dayVoters(lost)).toHaveLength(alivePlayers(lost).length);
  });
});

describe('Cupido', () => {
  const setup = (extras: ExtraRole[] = ['cupido']) => {
    const { g, id } = table(extras);
    return { g, id, pair: [id('veggente'), id('lupo')] as Pair };
  };

  it('di notte muoiono entrambi, già dalla notte in cui lega', () => {
    const { g, id, pair } = setup();
    const s = night(g, { kill: pair[0], protect: id('tenente'), cupid: pair });
    expect(s.morning!.dead).toBe(pair[0]);
    expect(s.morning!.heartbroken).toBe(pair[1]);
    expect(pair.map((p) => alive(s, p))).toEqual([false, false]);
    expect(morningLines(s)[0]).toContain('ci hanno lasciato');
    expect(s.lovers ?? null).toBeNull();
  });

  it('al voto muore anche l’altro, e chi salva il primo salva entrambi', () => {
    const { g, id, pair } = setup();
    let s = night(g, { kill: pair[0], protect: pair[0], cupid: pair });
    expect(pair.map((p) => [alive(s, p), isStruck(s, p)])).toEqual([[true, true], [true, true]]);
    expect(isStruck(s, id('cupido'))).toBe(false);
    s = out(s, pair[1]);
    expect(s.day!.heartbroken).toBe(pair[0]);
    expect(pair.map((p) => alive(s, p))).toEqual([false, false]);
    expect(dayOutcomeLines(s, false).at(-1)).toBe(`Il legame di Cupido si porta via anche ${nameOf(s, pair[0])}.`);
  });

  it('una volta sola, quando vuole, e mai su se stesso', () => {
    const { g, id, pair } = setup();
    let s = night(g, { kill: id('cittadino') });
    expect(s.used.cupido ?? false).toBe(false);
    s = act(act(out(s, null), { type: 'NEXT' }), { type: 'NEXT' });
    while (s.nightStep !== 'cupido') s = act(s, randomMove(s, () => 0.4) ?? { type: 'NEXT' });
    expect(validateAction(s, { type: 'NEXT' })).toBeTruthy();
    expect(validateAction(s, { type: 'CUPID', pair: [id('cupido'), pair[0]] })).toBeTruthy();
    expect(validateAction(s, { type: 'CUPID', pair: [pair[0], pair[0]] })).toBeTruthy();
    s = act(s, { type: 'CUPID', pair });
    expect(s.used.cupido).toBe(true);
    while (s.phase === 'notte') s = act(s, randomMove(s, () => 0.4) ?? { type: 'NEXT' });
    s = act(act(out(s, null), { type: 'NEXT' }), { type: 'NEXT' });
    while (s.nightStep !== 'cupido') s = act(s, randomMove(s, () => 0.4) ?? { type: 'NEXT' });
    expect(validateAction(s, { type: 'NEXT' })).toBeNull();
    expect(validateAction(s, { type: 'CUPID', pair })).toBeTruthy();
  });

  it('il criceto visto dal veggente porta con sé chi è legato a lui', () => {
    const { g, id } = setup(['cupido', 'criceto']);
    const s = night(g, { kill: id('cittadino'), see: id('criceto'), cupid: [id('criceto'), id('tenente')] });
    expect(s.morning).toMatchObject({ dead: id('cittadino'), seerDead: id('criceto'), heartbroken: id('tenente') });
    expect(alivePlayers(s)).toHaveLength(g.players.length - 3);
  });

  it('se muore l’ultimo lupo per il legame, vince il villaggio', () => {
    const { g, id } = setup();
    const s = night(killOff(g, [id('lupo', 1)]), { kill: id('veggente'), protect: id('tenente'), cupid: [id('veggente'), id('lupo')] });
    expect(s).toMatchObject({ phase: 'fine', winner: 'villaggio' });
  });
});

describe('scemo del villaggio', () => {
  it('se resuscitato perde la vittoria, ma può riprovare al voto successivo', () => {
    const { g, id } = table(['scemo', 'guaritrice', 'criceto']);
    const target = id('scemo');
    let s = out(night(g, { kill: id('cittadino'), see: id('tenente') }), target);
    s = night(act(s, { type: 'NEXT' }), { revive: target, kill: id('guaritrice'), see: id('tenente') });
    expect(s.phase).toBe('mattina');
    expect(alive(s, target)).toBe(true);
    expect(s.fool).toBeFalsy();
    s = night(act(out(s, target), { type: 'NEXT' }), { see: id('tenente') });
    expect(alive(s, id('criceto'))).toBe(true);
    expect(s.winner).toBe('scemo');
  });

  it('se il legame porta via l’ultimo lupo, attende comunque la notte senza attacco', () => {
    const { g, id } = table(['scemo', 'cupido']);
    const start = killOff(g, [id('lupo', 1)]);
    const s = out(night(start, { kill: id('cittadino'), cupid: [id('scemo'), id('lupo')] }), id('scemo'));
    expect(s.winner).toBeNull();
    const next = act(s, { type: 'NEXT' });
    expect(nightSteps(next)).not.toContain('lupi');
    expect(night(next).winner).toBe('scemo');
  });

  it('vince da solo alla prossima alba', () => {
    const { g, id } = table(['scemo']);
    let s = against(toVote(night(g, { kill: id('cittadino') })), id('scemo'));
    expect(s.day).toMatchObject({ eliminated: id('scemo'), fool: true });
    expect(s.phase).toBe('giorno');
    expect(dayOutcomeLines(s, false).join(' ')).toContain('fino all’alba');
    expect(s.winner).toBeNull();
    s = night(act(s, { type: 'NEXT' }));
    expect(s).toMatchObject({ phase: 'fine', winner: 'scemo', fool: id('scemo') });
    expect(victoryLines(s, false)).toEqual(['Vince lo scemo del villaggio.']);
    const r = toRecord(s, '2026-01-01T00:00:00.000Z');
    expect(r.fool).toBe(nameOf(s, id('scemo')));
    expect(parseBackup([r])[0].fool).toBe(r.fool);
    const stats = computeStats([r]);
    expect(stats.foolWins).toBe(1);
    expect(stats.foolSoloPct).toBe(100);
    const won = Object.fromEntries(stats.players.map((p) => [p.name, p.won]));
    expect(won[r.fool!]).toBe(1);
    expect(won[nameOf(s, id('lupo'))]).toBe(0);
  });

  it('di notte, o per il legame di Cupido, perde', () => {
    const { g, id } = table(['scemo', 'cupido']);
    expect(night(g, { kill: id('scemo'), protect: id('tenente') }).fool ?? null).toBeNull();
    const s = out(night(g, { kill: id('cittadino'), cupid: [id('scemo'), id('tenente')] }), id('tenente'));
    expect(alive(s, id('scemo'))).toBe(false);
    expect(s.fool ?? null).toBeNull();
  });
});

describe('notte dopo lo scemo: chi non può indicare nessuno passa', () => {
  /** Restano vivi solo i ruoli dati; lo scemo è uscito al voto ieri. */
  const after = (extras: ExtraRole[], roles: Role[], patch: (id: (role: Role) => string) => Partial<GameState> = () => ({})) => {
    const { g, id } = table(['scemo', ...extras]);
    const left = roles.map((r) => id(r));
    const s = killOff(g, g.players.map((p) => p.id).filter((x) => !left.includes(x)));
    return { id, s: { ...s, night: 4, lastVoted: id('scemo'), ...patch(id) } };
  };
  const cases: [string, ExtraRole[], Role[], string, Parameters<typeof after>[2]?][] = [
    ['lupo solo', [], ['lupo'], 'I lupi non hanno nessuno da attaccare.'],
    ['pettegola con il solo lupo già indicato', ['pettegola'], ['lupo', 'pettegola'], 'La pettegola non ha nessuno da indicare.', (id) => ({ lastGossip: id('lupo') })],
    ['burattinaio solo', ['burattinaio'], ['burattinaio'], 'Il burattinaio non ha nessuno da scegliere.'],
    ['fantasma solo', ['fantasma'], ['fantasma'], 'Il fantasma non ha nessuno da spaventare.'],
    ['veggente solo', [], ['veggente'], 'Il veggente non ha nessuno da interrogare.'],
    ['tenente solo, protetto ieri', [], ['tenente'], 'Il tenente non ha nessuno da proteggere.', (id) => ({ lastProtected: id('tenente') })],
    ['mitomane veggente solo', ['mitomane'], ['mitomane'], 'Il mitomane non ha nessuno da indicare.', () => ({ mythoman: 'veggente' })],
    ['mitomane risorto solo', ['mitomane'], ['mitomane'], 'Il mitomane non ha nessuno da indicare.', () => ({ mythoReborn: true })],
  ];
  it.each(cases)('%s', (_, extras, roles, text, patch) => {
    let s = act(after(extras, roles, patch).s, { type: 'NEXT' });
    while (s.phase === 'notte') {
      s = act(s, randomMove(s, () => 0) ?? { type: 'NEXT' });
    }
    expect(s.log.filter((l) => l.text === text)).toHaveLength(1);
    expect(describeEntry(s.log.find((l) => l.text === text)!)?.text).toMatch(/^non (ha|hanno) nessuno/);
    expect(s).toMatchObject({ phase: 'fine', winner: 'scemo' });
  });

  it('chi ha ancora qualcuno da indicare non può passare', () => {
    let s = act(after(['burattinaio'], ['lupo', 'burattinaio']).s, { type: 'NEXT' });
    while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    expect(s.nightStep).toBe('lupi');
    expect(nobodyToPick(s)).toBe(false);
    expect(validateAction(s, { type: 'NEXT' })).toBeTruthy();
  });
});

describe('chi risorge torna al ruolo della sua carta', () => {
  const isWolfNow = (s: GameState, id: string) => isWolf(s, s.players.find((p) => p.id === id)!);
  /** La notte dopo l'uscita al voto, la guaritrice lo riporta in vita. */
  const back = (s: GameState, target: string, kill: string) => night(act(out(s, target), { type: 'NEXT' }), { revive: target, kill });

  it('il lupetto trasformato torna lupetto e può essere trasformato di nuovo', () => {
    const { g, id } = table(['lupetto', 'guaritrice']);
    const cub = id('lupetto');
    let s = night(g, { kill: cub, protect: id('tenente') });
    expect(isWolfNow(s, cub)).toBe(true);
    s = back(s, cub, id('cittadino'));
    expect(alive(s, cub)).toBe(true);
    expect(isWolfNow(s, cub)).toBe(false);
    expect(awakeWolves(s).map((p) => p.id)).not.toContain(cub);
    // Il racconto ricorda che al voto era un lupo.
    expect(s.log.find((l) => l.ev?.k === 'eliminato')!.ev).toMatchObject({ turned: true });
    expect(storyText(buildStory(toRecord({ ...s, phase: 'fine', winner: 'villaggio' }, '2026-01-01T00:00:00.000Z')))).toMatch(/Era il lupetto, ormai diventato lupo\./);
    s = night(act(out(s, null), { type: 'NEXT' }), { kill: cub, protect: id('lupo') });
    expect(isWolfNow(s, cub)).toBe(true);
  });

  it('il mitomane torna mitomane e la notte dopo sceglie di nuovo, una volta sola', () => {
    const { g, id } = table(['mitomane', 'guaritrice']);
    const m = id('mitomane');
    let s = night(g, { copy: id('lupo'), kill: id('cittadino') });
    expect(isWolfNow(s, m)).toBe(true);
    s = back(s, m, id('cittadino', 1));
    expect(s).toMatchObject({ mythoman: null, mythoReborn: true });
    expect(isWolfNow(s, m)).toBe(false);
    s = night(act(out(s, null), { type: 'NEXT' }), { copy: id('veggente'), kill: id('cittadino', 2) });
    expect(s).toMatchObject({ mythoman: 'veggente', mythoReborn: false });
    s = act(out(s, null), { type: 'NEXT' });
    expect(mythoMustCopy(s)).toBe(false);
  });

  it('i poteri già usati non si ricaricano', () => {
    const { g, id } = table(['cupido', 'guaritrice']);
    const s = back(night(g, { cupid: [id('lupo'), id('cittadino', 4)], kill: id('cittadino') }), id('cupido'), id('cittadino', 1));
    expect(alive(s, id('cupido'))).toBe(true);
    expect(pairLeft(s, 'cupido')).toBe(false);
  });
});

describe('truccavoti', () => {
  /** Arriva al ballottaggio fra due persone, con `n` voti ciascuna. */
  const runoff = (s: GameState, a: string, b: string) => {
    const [x, y, ...rest] = dayVoters(s).filter((p) => p.id !== a && p.id !== b);
    const votes: Record<string, string> = { [x.id]: a, [y.id]: b };
    expect(rest.length).toBeGreaterThan(0);
    return cast(s, votes);
  };

  it('la risurrezione conserva la coppia del truccavoti', () => {
    const { g, id } = table(['truccavoti', 'guaritrice']);
    const a = id('tenente'), b = id('veggente');
    let s = out(night(g, { kill: id('cittadino'), rig: [a,b] }), a);
    s = night(act(s, { type: 'NEXT' }), { revive: a });
    expect(against(runoff(toVote(s), a, b), a).day!.eliminated).toBe(b);
  });

  it('al ballottaggio i voti si scambiano: esce chi ne aveva zero', () => {
    const { g, id } = table(['truccavoti']);
    const [a, b] = [id('veggente'), id('lupo')];
    let s = runoff(toVote(night(g, { kill: id('cittadino'), rig: [a, b] })), a, b);
    expect(s.day).toMatchObject({ round: 2, candidates: expect.arrayContaining([a, b]) });
    expect(s.day!.swapped ?? null).toBeNull();
    // Prima del voto non lo sa nessuno.
    expect(JSON.stringify(s.day)).not.toContain('swap');
    const all = dayVoters(s).length - 1;
    s = against(s, a);
    // Lo spoglio mostra i voti veri.
    expect(s.day!.lastTally).toEqual({ [a]: all });
    expect(s.day!.eliminated).toBe(b);
    expect(s.day!.swapped).toEqual([a, b]);
    expect(dayOutcomeLines(s, false)[0]).toBe(`Attenzione, voti truccati! Si scambiano quelli di ${nameOf(s, a)} e ${nameOf(s, b)}.`);
    expect(s.rigged ?? null).toBeNull();
  });

  it('resta segreto finché i due non si incontrano, anche per più giorni; al primo voto non vale', () => {
    const { g, id } = table(['truccavoti']);
    const [a, b] = [id('veggente'), id('lupo')];
    let s = against(toVote(night(g, { kill: id('cittadino'), rig: [a, b] })), id('cittadino', 1));
    expect(s.day!.swapped ?? null).toBeNull();
    expect(s.rigged).toEqual([a, b]);
    s = toVote(night(act(s, { type: 'NEXT' })));
    // Ballottaggio con uno solo dei due: niente scambio.
    const c = id('tenente');
    let other = runoff(s, a, c);
    other = against(other, a);
    expect(other.day).toMatchObject({ eliminated: a });
    // Maggioranza al primo turno: niente scambio.
    expect(against(s, a).day!.eliminated).toBe(a);
    // Insieme: scambio.
    expect(against(runoff(s, a, b), b).day!.eliminated).toBe(a);
  });

  it('anche con la conta a voce esce l’altro, e lo scemo scambiato vince', () => {
    const { g, id } = table(['truccavoti', 'scemo']);
    const [a, b] = [id('veggente'), id('scemo')];
    let s = runoff(toVote(night(g, { kill: id('cittadino'), rig: [a, b] })), a, b);
    s = act(s, { type: 'DAY_ELIMINATE', target: a });
    expect(s.day).toMatchObject({ eliminated: b, fool: true, swapped: [a, b] });
    expect(s.winner).toBeNull();
    expect(night(act(s, { type: 'NEXT' })).winner).toBe('scemo');
  });
});

describe('tutti i ruoli insieme', () => {
  it('fra i sospetti e l’assistente non resta niente a metà: ogni partita finisce, si racconta e si salva', () => {
    const seen = new Set<string>();
    const FULL: ExtraRole[] = [...EXTRA_ROLES, 'fantasma', 'fantasma'];
    for (let seed = 1; seed <= 60; seed++) {
      let n = seed;
      const rand = () => (n = (n * 1664525 + 1013904223) >>> 0) / 2 ** 32;
      const roles: Role[] = ['lupo', 'lupo', 'veggente', 'tenente', ...FULL, 'cittadino', 'cittadino', 'cittadino'];
      let s = createGame({ players: roles.map((role, i) => ({ name: `G${i + 1}`, role })), extras: FULL, wolves: 2, seed });
      for (let i = 0; i < 1500 && s.phase !== 'fine'; i++) {
        const votes = () => Object.fromEntries(dayVoters(s).map((p) => [p.id, randomVote(s, p.id, rand)]));
        const a: GameAction = s.phase === 'giorno' && s.day!.step === 'voto' ? { type: 'DAY_VOTES', votes: votes() } : randomMove(s, rand) ?? { type: 'NEXT' };
        s = act(s, a);
        // Chi è legato vive o muore insieme all'altro.
        if (s.lovers && s.phase !== 'notte') expect(new Set(s.lovers.map((x) => alive(s, x))).size).toBe(1);
        if (s.phase === 'giorno' && s.day!.step === 'esito') for (const l of dayOutcomeLines(s, true)) expect(l).not.toMatch(/undefined|[{}]/);
      }
      expect(s.phase, `seme ${seed}`).toBe('fine');
      expect(reviveStillPossible(s)).toBe(false);
      for (const l of s.log) {
        expect(describeEntry(l), l.text).not.toBeUndefined();
        if (l.ev) seen.add(l.ev.k);
      }
      const r = toRecord(s, '2026-01-01T00:00:00.000Z');
      expect(storyText(buildStory(r))).not.toMatch(/undefined|[{}]/);
      expect(parseBackup([r])).toHaveLength(1);
    }
    for (const k of ['penitenza', 'pettegolezzo', 'spavento', 'frecce', 'cuore', 'trucco', 'scambio', 'scemo']) expect([...seen], k).toContain(k);
  });
});
