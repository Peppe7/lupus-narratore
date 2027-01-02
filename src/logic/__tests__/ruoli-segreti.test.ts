import { describe, expect, it } from 'vitest';
import {
  EXTRA_ROLES,
  FULL_TEST_PLAYERS,
  PENANCES,
  ROLES,
  ROLE_ORDER,
  actorsNow,
  alivePlayers,
  awakeWolves,
  buildStory,
  computeStats,
  createGame,
  arrowLine,
  cupidLeft,
  dayOutcomeLines,
  dayVoters,
  describeEntry,
  extraCards,
  isWolf,
  maxExtras,
  morningLines,
  mythoMustCopy,
  nameOf,
  nightSteps,
  normalizeExtras,
  parseBackup,
  randomMove,
  randomVote,
  reminders,
  rigLine,
  seerAnswer,
  storyText,
  testTable,
  toRecord,
  validateAction,
  victoryLines,
  votedOutFool,
  toggleExtra,
  type ExtraRole,
  type GameAction,
  type GameState,
  type Pair,
  type Role,
} from '..';
import { ALL_EXTRAS, DECK, act, killOff } from './helpers';

/** Un tavolo con i ruoli dati (più veggente, tenente, due lupi) e cittadini fino a 12. Gli id sono i nomi dei ruoli. */
function table(extras: ExtraRole[], seed = 3) {
  const base: Role[] = ['lupo', 'lupo', 'veggente', 'tenente', ...extraCards(extras)];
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
  rig: string;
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
      if (s.nightStep === 'cupido' && plan.cupid) s = { ...s, cupidFirst: plan.cupid[0] };
      const moves: Partial<Record<GameState['nightStep'], () => GameAction>> = {
        tenente: () => free((target) => ({ type: 'PROTECT', target }), plan.protect),
        veggente: () => free((target) => ({ type: 'SEE', targets: [target] }), plan.see),
        gufo: () => ({ type: 'OWL', target: plan.owl ?? null }),
        burattinaio: () => free((target) => ({ type: 'PUPPET', target }), plan.puppet),
        pettegola: () => free((target) => ({ type: 'GOSSIP', target }), plan.gossip),
        fantasma: () => free((target) => ({ type: 'SCARE', target }), plan.scare),
        guaritrice: () => ({ type: 'REVIVE', target: plan.revive ?? null }),
        // La prima freccia è partita in un'altra notte.
        cupido: () => ({ type: 'CUPID', target: plan.cupid?.[1] ?? null }),
        truccavoti: () => free((target) => ({ type: 'RIG', target }), plan.rig),
        mitomane: () => mythoMustCopy(s)
          ? free((target) => ({ type: 'COPY', target }), plan.copy)
          : free((target) => ({ type: 'SEE', targets: [target] })),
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
  it('sono dodici carte, più i fantasmi che una carta non ce l’hanno', () => {
    expect(EXTRA_ROLES).toHaveLength(12);
    // Le stanze e i telefoni di prima possono avere ancora due o tre fantasmi tra i ruoli scelti.
    expect(normalizeExtras(['truccavoti', 'fantasma', 'fantasma', 'cupido', 'cupido', 'altro'])).toEqual(['cupido', 'truccavoti', 'fantasma']);
    expect(toggleExtra(['cupido'], 'fantasma')).toEqual(['cupido', 'fantasma']);
    expect(toggleExtra(['fantasma', 'fantasma', 'cupido'], 'fantasma')).toEqual(['cupido']);
    expect(testTable(ALL_EXTRAS)).toBe(testTable(EXTRA_ROLES));
    expect(testTable([])).toBe(10);
    expect(testTable([...EXTRA_ROLES])).toBe(FULL_TEST_PLAYERS);
    expect(maxExtras(FULL_TEST_PLAYERS)).toBeGreaterThanOrEqual(EXTRA_ROLES.length);
  });

  it('ognuno ha il suo passo; lo scemo solo per farsi riconoscere', () => {
    const { g } = table(['burattinaio', 'pettegola', 'fantasma', 'cupido', 'scemo', 'truccavoti']);
    expect(nightSteps(g)).toEqual(['intro', 'sospetti', 'lupi', 'tenente', 'veggente', 'burattinaio', 'pettegola', 'cupido', 'truccavoti', 'giro']);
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
  it('confronta ogni due nomi, dalla seconda notte', () => {
    const { g, id } = table(['pettegola', 'indemoniato', 'criceto']);
    let s = night(g, { kill: id('cittadino'), gossip: id('lupo') });
    expect(s.morning!.gossip ?? null).toBeNull();
    s = act(out(s, null), { type: 'NEXT' });
    s = night(s, { kill: id('cittadino', 1), gossip: id('indemoniato') });
    expect(s.morning!.gossip).toEqual({ pair: [id('lupo'), id('indemoniato')], same: true });
    expect(morningLines(s).at(-1)).toBe(`La pettegola ha confrontato ${nameOf(s, id('lupo'))} e ${nameOf(s, id('indemoniato'))}: stessa fazione.`);
    s = act(out(s, null), { type: 'NEXT' });
    s = night(s, { kill: id('cittadino', 2), gossip: id('criceto'), see: id('tenente') });
    expect(s.morning!.gossip).toBeNull();
    s = night(act(out(s, null), { type: 'NEXT' }), { kill: id('cittadino', 3), gossip: id('veggente'), see: id('tenente') });
    expect(s.morning!.gossip).toEqual({ pair: [id('criceto'), id('veggente')], same: false });
  });

  it('mai se stessa né la stessa persona due volte; vale anche se poi muore lei', () => {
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
    // Da quella dopo il lupetto è del branco: la coppia è nuova, quindi si guarda con l'altro lupo.
    s = act(out(s, null), { type: 'NEXT' });
    s = night({ ...s, lastGossip: id('lupetto') }, { gossip: id('lupo', 1), kill: id('cittadino', 1) });
    expect(s.morning!.gossip).toEqual({ pair: [id('lupetto'), id('lupo', 1)], same: true });
  });
});

describe('spavento', () => {
  /** Dalla seconda notte, con un cittadino già fuori e diventato fantasma. */
  const haunted = (extras: ExtraRole[] = ['fantasma']) => {
    const { g, id } = table(extras);
    const gone = id('cittadino', 8 - extras.length);
    return { id, g: { ...killOff(g, [gone]), night: 2, ghosts: [gone] } };
  };

  it('chi è spaventato non vota, ma può essere votato', () => {
    const { g, id } = haunted();
    const target = id('veggente');
    let s = night(g, { kill: id('cittadino'), scare: target });
    expect(morningLines(s).at(-1)).toBe(`${nameOf(s, target)} ha visto un fantasma: oggi non parla e non vota.`);
    s = toVote(s);
    expect(dayVoters(s).map((p) => p.id)).not.toContain(target);
    expect(dayVoters(s)).toHaveLength(alivePlayers(s).length - 1);
    const votes = Object.fromEntries(alivePlayers(s).map((p) => [p.id, null]));
    expect(validateAction(s, { type: 'DAY_VOTES', votes: { ...votes, [target]: id('lupo') } })).toBeTruthy();
    s = against(s, target);
    expect(s.day!.eliminated).toBe(target);
    // Il giorno dopo si vota di nuovo tutti.
    s = night(act(s, { type: 'NEXT' }), { scare: id('lupo') });
    expect(dayVoters(s).map((p) => p.id)).toContain(id('tenente'));
  });

  it('chi è spaventato non parla: la sua penitenza si perde, quella di un altro resta', () => {
    const { g, id } = haunted(['fantasma', 'burattinaio']);
    const penance = (target: string) => night(g, { kill: id('cittadino'), scare: id('veggente'), puppet: target }).morning!.penance;
    expect(penance(id('veggente'))).toBeNull();
    expect(penance(id('tenente'))).toMatchObject({ id: id('tenente') });
  });

  it('il doppio voto non va a chi è spaventato; se muore nella notte l’effetto si perde', () => {
    const { g, id } = haunted();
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
    const { g, pair } = setup();
    let s = night(g, { kill: pair[0], protect: pair[0], cupid: pair });
    expect(pair.map((p) => [alive(s, p), s.lovers!.includes(p)])).toEqual([[true, true], [true, true]]);
    s = out(s, pair[1]);
    expect(s.day!.heartbroken).toBe(pair[0]);
    expect(pair.map((p) => alive(s, p))).toEqual([false, false]);
    expect(dayOutcomeLines(s, false).at(-1)).toBe(`Il legame di Cupido si porta via anche ${nameOf(s, pair[0])}.`);
  });

  it('due frecce in due notti, quando vuole, mai su se stesso né due volte sulla stessa persona', () => {
    const { g, id, pair } = setup();
    let s = night(g, { kill: id('cittadino') });
    expect(s.cupidNames).toBeUndefined();
    s = act(act(out(s, null), { type: 'NEXT' }), { type: 'NEXT' });
    // I lupi uccidono sempre un cittadino: i due restano vivi.
    const toCupid = () => { while (s.nightStep !== 'cupido') s = act(s, calm(s)); };
    const calm = (x: GameState): GameAction =>
      x.nightStep === 'lupi' ? { type: 'WOLVES', choice: { kind: 'uccidi', target: alivePlayers(x).filter((p) => p.role === 'cittadino').at(-1)!.id } } : randomMove(x, () => 0.4) ?? { type: 'NEXT' };
    const nextNight = () => {
      while (s.phase === 'notte') s = act(s, calm(s));
      // Con due monete si rimanda.
      const coins = randomMove(s, () => 0.9);
      if (coins) s = act(s, coins);
      s = act(act(out(s, null), { type: 'NEXT' }), { type: 'NEXT' });
      toCupid();
    };
    toCupid();
    expect(validateAction(s, { type: 'NEXT' })).toBeTruthy();
    expect(validateAction(s, { type: 'CUPID', target: id('cupido') })).toBeTruthy();
    expect(validateAction(s, { type: 'CUPID', target: undefined as unknown as string })).toBeTruthy();
    expect(arrowLine(s)).toMatch(/prima freccia/);
    s = act(s, { type: 'CUPID', target: pair[0] });
    expect(s.nightStep).not.toBe('cupido');
    expect(s).toMatchObject({ cupidFirst: pair[0] });
    expect(cupidLeft(s)).toBe(true);
    nextNight();
    expect(arrowLine(s)).toContain(nameOf(s, pair[0]));
    expect(validateAction(s, { type: 'NEXT' })).toBeTruthy();
    expect(validateAction(s, { type: 'CUPID', target: pair[0] })).toMatch(/ha già colpito/);
    s = act(s, { type: 'CUPID', target: pair[1] });
    expect(s.lovers).toEqual(pair);
    expect(s.cupidNames).toEqual(pair);
    nextNight();
    expect(validateAction(s, { type: 'NEXT' })).toBeNull();
    expect(validateAction(s, { type: 'CUPID', target: id('tenente') })).toBeTruthy();
    expect(arrowLine(s)).toMatch(/La coppia c’è già/);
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

describe('chi esce', () => {
  it('il narratore dice solo il nome, qualunque ruolo avesse', () => {
    const { g, id } = table([...EXTRA_ROLES]);
    const secret = new RegExp(ROLE_ORDER.filter((r) => r !== 'lupo').map((r) => ROLES[r].name).join('|') + '|\\blup[oi]\\b', 'i');
    for (const role of DECK) {
      const s = out(night(g, { kill: id('cittadino', role === 'cittadino' ? 1 : 0), protect: id('tenente') }), id(role));
      expect(s.day!.eliminated, role).toBe(id(role));
      expect(dayOutcomeLines(s, false), role).toEqual([`Il villaggio ha eliminato ${nameOf(s, id(role))}.`]);
      expect(dayOutcomeLines(s, true).join(' '), role).not.toMatch(secret);
      expect(reminders(s), role).toContain('Chi esce tiene la carta segreta: non annunciare il suo ruolo, qualunque sia.');
    }
  });
});

describe('scemo del villaggio', () => {
  /** Lo scemo esce al voto e la partita continua. */
  const castOut = (extras: ExtraRole[] = []) => {
    const { g, id } = table(['scemo', ...extras]);
    return { id, s: against(toVote(night(killOff(g, [id('lupo', 1)]), { kill: id('cittadino') })), id('scemo')) };
  };

  it('uscito al voto, vince insieme al villaggio', () => {
    const { id, s: voted } = castOut();
    expect(voted).toMatchObject({ phase: 'giorno', winner: null, day: { step: 'esito', eliminated: id('scemo') } });
    expect(votedOutFool(voted)?.id).toBe(id('scemo'));
    // Il suo ruolo resta segreto e la partita va avanti.
    expect(dayOutcomeLines(voted, false)).toHaveLength(1);
    const dawn = night(act(voted, { type: 'NEXT' }), { kill: id('cittadino', 1) });
    expect(dawn).toMatchObject({ phase: 'mattina', winner: null });
    const s = out(dawn, id('lupo'));
    expect(s).toMatchObject({ phase: 'fine', winner: 'villaggio', fool: id('scemo') });
    expect(victoryLines(s, false).slice(1)).toEqual(['Ha vinto anche lo scemo del villaggio.']);
    expect(describeEntry(s.log.at(-1)!)).toMatchObject({ text: 'vincono il villaggio e lo scemo del villaggio' });
    const r = toRecord(s, '2026-01-01T00:00:00.000Z');
    expect(r.fool).toBe(nameOf(s, id('scemo')));
    expect(parseBackup([r])[0].fool).toBe(r.fool);
    expect(buildStory(r).ending).toMatch(/lo scemo del villaggio: aveva vinto pure lui/);
    const stats = computeStats([r]);
    expect(stats).toMatchObject({ foolWins: 1, foolSoloPct: 0, villageWins: 1 });
    const won = Object.fromEntries(stats.players.map((p) => [p.name, p.won]));
    expect([won[r.fool!], won[nameOf(s, id('veggente'))], won[nameOf(s, id('lupo'))]]).toEqual([1, 1, 0]);
  });

  it('se vincono i lupi perde, anche subito dopo il suo voto', () => {
    const { g, id } = table(['scemo']);
    const left = [id('lupo'), id('scemo'), id('veggente'), id('tenente')];
    const s = out(night(killOff(g, g.players.map((p) => p.id).filter((x) => !left.includes(x))), { kill: id('tenente'), protect: id('veggente') }), id('scemo'));
    // Uno contro uno: la parità vale subito, senza un’altra notte.
    expect(s).toMatchObject({ phase: 'fine', winner: 'lupi' });
    expect(s.fool ?? null).toBeNull();
    expect(victoryLines(s, false)).toHaveLength(1);
  });

  it('se è vivo quando vince il villaggio, perde', () => {
    const { g, id } = table(['scemo']);
    const s = out(night(killOff(g, [id('lupo', 1)]), { kill: id('cittadino') }), id('lupo'));
    expect(s.winner).toBe('villaggio');
    expect(s.fool ?? null).toBeNull();
    expect(s.log.at(-1)!.text).toBe('Vince il villaggio.');
  });

  it('se torna in vita deve farsi eliminare di nuovo', () => {
    const { id, s: voted } = castOut(['guaritrice']);
    const back = night(act(voted, { type: 'NEXT' }), { revive: id('scemo'), kill: id('cittadino', 1) });
    expect(alive(back, id('scemo'))).toBe(true);
    expect(votedOutFool(back)).toBeUndefined();
    const over = out(back, id('lupo'));
    expect(over.winner).toBe('villaggio');
    expect(over.fool ?? null).toBeNull();
    // Sbranato dopo il ritorno: non è uscito al voto.
    const eaten = night(act(out(back, null), { type: 'NEXT' }), { kill: id('scemo'), protect: id('tenente') });
    expect(alive(eaten, id('scemo'))).toBe(false);
    expect(votedOutFool(eaten)).toBeUndefined();
    expect(votedOutFool(out(back, id('scemo')))?.id).toBe(id('scemo'));
  });

  it('se il legame porta via con lui l’ultimo lupo, vincono subito insieme', () => {
    const { g, id } = table(['scemo', 'cupido']);
    const s = out(night(killOff(g, [id('lupo', 1)]), { kill: id('cittadino'), cupid: [id('scemo'), id('lupo')] }), id('scemo'));
    expect(s).toMatchObject({ phase: 'fine', winner: 'villaggio', fool: id('scemo') });
  });

  it('le partite vecchie vinte da solo restano sue', () => {
    const { id, s } = castOut();
    const r = toRecord({ ...s, phase: 'fine', winner: 'scemo', fool: id('scemo') }, '2026-01-01T00:00:00.000Z');
    expect(computeStats([r])).toMatchObject({ foolWins: 1, foolSoloPct: 100, villageWins: 0 });
  });

  it('di notte, o per il legame di Cupido, perde', () => {
    const { g, id } = table(['scemo', 'cupido']);
    expect(night(g, { kill: id('scemo'), protect: id('tenente') }).fool ?? null).toBeNull();
    const s = out(night(g, { kill: id('cittadino'), cupid: [id('scemo'), id('tenente')] }), id('tenente'));
    expect(alive(s, id('scemo'))).toBe(false);
    expect(votedOutFool(s)).toBeUndefined();
  });
});

describe('che ruolo ha chi risorge', () => {
  const isWolfNow = (s: GameState, id: string) => isWolf(s, s.players.find((p) => p.id === id)!);
  /** La notte dopo l'uscita al voto, la guaritrice lo riporta in vita. */
  const back = (s: GameState, target: string, kill: string) => night(act(out(s, target), { type: 'NEXT' }), { revive: target, kill });

  it('il lupetto trasformato rimane nel branco', () => {
    const { g, id } = table(['lupetto', 'guaritrice']);
    const cub = id('lupetto');
    let s = night(g, { kill: cub, protect: id('tenente') });
    expect(isWolfNow(s, cub)).toBe(true);
    s = back(s, cub, id('cittadino'));
    expect(alive(s, cub)).toBe(true);
    expect(isWolfNow(s, cub)).toBe(true);
    expect(awakeWolves(s).map((p) => p.id)).toContain(cub);
    // Il racconto ricorda che al voto era un lupo.
    expect(s.log.find((l) => l.ev?.k === 'eliminato')!.ev).toMatchObject({ turned: true });
    expect(storyText(buildStory(toRecord({ ...s, phase: 'fine', winner: 'villaggio' }, '2026-01-01T00:00:00.000Z')))).toMatch(/Era il lupetto, ormai diventato lupo\./);
    expect(s.lupettoTransformedNight).toBe(1);
  });

  it.each(['lupo', 'veggente', 'cittadino'] as const)('il mitomane che ha copiato %s torna senza poteri e sceglie di nuovo', (role) => {
    const { g, id } = table(['mitomane', 'guaritrice']);
    const m = id('mitomane');
    let s = night(g, { copy: id(role), kill: id('cittadino') });
    s = back(s, m, id('cittadino', 1));
    expect(s).toMatchObject({ mythoman: null, mythoAgain: true });
    expect(isWolfNow(s, m)).toBe(false);
    s = act(out(s, null), { type: 'NEXT' });
    expect(mythoMustCopy(s)).toBe(true);
    s = night(s, { kill: id('cittadino', 2), copy: id('veggente') });
    expect(s).toMatchObject({ mythoman: 'veggente', mythoAgain: false, draft: { mythoSeer: null } });
    s = night(act(out(s, null), { type: 'NEXT' }), { kill: id('cittadino', 3) });
    expect(s.draft.mythoSeer).toBeTruthy();
  });

  it('una traccia sul mitomane veggente si consuma senza ingannare il veggente', () => {
    const { g, id } = table(['mitomane']);
    const next = act(out(night(g, { copy: id('veggente') }), null), { type: 'NEXT' });
    const m = id('mitomane');
    const s = act({ ...next, nightStep: 'lupi' }, { type: 'WOLVES', choice: { kind: 'uccidi', target: id('tenente') }, falseTrail: m });
    expect(seerAnswer(s, m)).toBe(false);
    expect(s.draft.falseTrail).toBeNull();
    expect(s.used.falsaTraccia).toBe(true);
    expect(s.powers.tracceSprecate).toBe(1);
    expect(describeEntry(s.log.at(-1)!)?.text).toMatch(/sul mitomane già veggente \(/);
  });

  it('Cupido che torna in vita tiene la coppia già formata', () => {
    const { g, id } = table(['cupido', 'guaritrice']);
    const s = back(night(g, { cupid: [id('lupo'), id('cittadino', 4)], kill: id('cittadino') }), id('cupido'), id('cittadino', 1));
    expect(alive(s, id('cupido'))).toBe(true);
    expect(cupidLeft(s)).toBe(false);
  });
});

describe('truccavoti', () => {
  /** Il giorno in cui i due si scambiano i voti. */
  const rigged = (g: GameState, a: string, b: string, kill: string) => toVote(night({ ...g, rigFirst: a, rigNames: [a] }, { kill, rig: b }));

  it('i voti si scambiano: esce chi ne aveva uno solo, e fino all’esito non lo sa nessuno', () => {
    const { g, id } = table(['truccavoti']);
    const [a, b] = [id('veggente'), id('lupo')];
    let s = rigged(g, a, b, id('cittadino'));
    expect(JSON.stringify(s.day)).not.toContain('swap');
    expect(reminders(s).some((l) => /almeno un voto a testa, i loro voti si scambiano.*solo se te lo dice l’app/.test(l))).toBe(true);
    const all = dayVoters(s).length - 1;
    s = cast(s, Object.fromEntries(dayVoters(s).map((p) => [p.id, p.id === a ? b : a])));
    // Lo spoglio mostra i voti veri.
    expect(s.day!.lastTally).toEqual({ [a]: all, [b]: 1 });
    expect(s.day!.eliminated).toBe(b);
    expect(s.day!.swapped).toEqual([a, b]);
    expect(dayOutcomeLines(s, false)[0]).toBe(`Attenzione, voti truccati! Si scambiano quelli di ${nameOf(s, a)} e ${nameOf(s, b)}.`);
  });

  it('chi narra legge a che punto è la coppia', () => {
    const { g, id } = table(['truccavoti']);
    const at = (over: Partial<GameState>) => rigLine({ ...g, ...over });
    expect(at({})).toMatch(/È la prima persona della coppia/);
    expect(at({ rigFirst: id('lupo') })).toBe(`La persona di stanotte farà coppia con ${nameOf(g, id('lupo'))}.`);
    expect(at({ rigged: [id('lupo'), id('veggente')] })).toMatch(/La coppia è già pronta.*Stanotte non indica nessuno/);
    expect(at({ rigNames: g.players.map((p) => p.id) })).toMatch(/Ha già indicato tutti/);
  });

  it('anche con la conta a voce esce l’altro, e lo scemo scambiato vince', () => {
    const { g, id } = table(['truccavoti', 'scemo']);
    const [a, b] = [id('veggente'), id('scemo')];
    const s = act(rigged(g, a, b, id('cittadino')), { type: 'DAY_ELIMINATE', target: a, both: true });
    expect(s.day).toMatchObject({ eliminated: b, swapped: [a, b] });
    expect(s.winner).toBeNull();
    expect(votedOutFool(s)?.id).toBe(b);
  });
});

describe('tutti i ruoli insieme', () => {
  it('fra i sospetti e l’assistente non resta niente a metà: ogni partita finisce, si racconta e si salva', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      let n = seed;
      const rand = () => (n = (n * 1664525 + 1013904223) >>> 0) / 2 ** 32;
      const roles: Role[] = ['lupo', 'lupo', 'veggente', 'tenente', ...EXTRA_ROLES, 'cittadino', 'cittadino', 'cittadino'];
      let s = createGame({ players: roles.map((role, i) => ({ name: `G${i + 1}`, role })), extras: ALL_EXTRAS, wolves: 2, seed });
      for (let i = 0; i < 1500 && s.phase !== 'fine'; i++) {
        const votes = () => Object.fromEntries(dayVoters(s).map((p) => [p.id, randomVote(s, p.id, rand)]));
        const a: GameAction = s.phase === 'giorno' && s.day!.step === 'voto' ? { type: 'DAY_VOTES', votes: votes() } : randomMove(s, rand) ?? { type: 'NEXT' };
        s = act(s, a);
        // Chi è legato vive o muore insieme all'altro.
        if (s.lovers && s.phase !== 'notte') expect(new Set(s.lovers.map((x) => alive(s, x))).size).toBe(1);
        if (s.phase === 'giorno' && s.day!.step === 'esito') for (const l of dayOutcomeLines(s, true)) expect(l).not.toMatch(/undefined|[{}]/);
      }
      expect(s.phase, `seme ${seed}`).toBe('fine');
      for (const l of s.log) {
        expect(describeEntry(l), l.text).not.toBeUndefined();
        if (l.ev) seen.add(l.ev.k);
      }
      const r = toRecord(s, '2026-01-01T00:00:00.000Z');
      expect(storyText(buildStory(r))).not.toMatch(/undefined|[{}]/);
      expect(parseBackup([r])).toHaveLength(1);
    }
    for (const k of ['penitenza', 'pettegolezzo', 'spavento', 'frecce', 'cuore', 'trucco', 'scambio']) expect([...seen], k).toContain(k);
  });
});

describe('spavento e ballottaggio decisivo', () => {
  it('lo spavento dipende dai vivi dopo morti e risurrezioni', () => {
    const { g, id } = table(['fantasma', 'guaritrice']);
    const keep = [id('lupo'), id('guaritrice'), id('veggente'), id('cittadino')];
    const start = killOff({ ...g, night: 2, ghosts: [id('tenente')] }, g.players.filter((p) => !keep.includes(p.id)).map((p) => p.id));
    const plan = { kill: id('cittadino'), scare: id('lupo') };
    const three = night(start, plan);
    expect(three.morning?.scared).toBeNull();
    expect(dayVoters(three)).toHaveLength(3);
    const four = night(start, { ...plan, revive: id('cittadino', 1) });
    expect(four.morning?.scared).toBe(id('lupo'));
    expect(dayVoters(four)).toHaveLength(3);
  });

  function thirdDay() {
    const { g, id } = table(['criceto']);
    let s = g;
    for (let n = 1; n <= 3; n++) {
      s = toVote(night(s, { kill: id('criceto') }));
      expect(!!s.day?.decisive).toBe(n === 3);
      if (n < 3) s = act(cast(s, {}), { type: 'NEXT' });
    }
    return { s, id };
  }

  it('tre notti sul criceto e astensione totale portano al sorteggio tra tutti', () => {
    const { s } = thirdDay();
    const runoff = cast(s, {});
    expect(runoff.day?.candidates).toHaveLength(s.players.length);
    expect(validateAction(runoff, { type: 'DAY_ELIMINATE', target: null })).toMatch(/singoli voti/);
    const final = cast(runoff, {});
    expect(final.day?.drawn).toBe(true);
    expect(final.day?.eliminated).toBeTruthy();
    expect(cast(runoff, {}).day?.eliminated).toBe(final.day?.eliminated);
    expect(final.quietNights).toBe(0);
    expect(final.log.every((l) => !!describeEntry(l))).toBe(true);
  });

  it('scambia i totali pesati prima di decidere chi esce, anche al ballottaggio', () => {
    const { s, id } = thirdDay();
    const a = id('cittadino'), b = id('cittadino', 1);
    const x = id('tenente'), y = id('veggente');
    expect(against(s, a).day?.eliminated).toBe(a);
    const runoff = cast({ ...s, rigged: [a, b], doubleVote: x }, { [x]: a, [y]: b, [id('lupo')]: b });
    expect(runoff.day).toMatchObject({ round: 2, candidates: [a, b] });
    const final = cast(runoff, { [x]: a, [y]: b });
    expect(final.day).toMatchObject({ eliminated: b, swapped: [a, b] });
    expect(final.day?.drawn).toBeFalsy();
  });

  it('un voto isolato basta a eliminare, a meno che il gufo abbia indicato un altro', () => {
    const { s, id } = thirdDay();
    const a = id('cittadino');
    const b = id('cittadino', 1);
    for (const decisive of [true, false]) {
      const day = { ...s, day: { ...s.day!, decisive } };
      expect(cast(day, { [id('lupo')]: a }).day?.eliminated).toBe(a);
      expect(cast({ ...day, owlToday: a }, { [id('lupo')]: a }).day?.eliminated).toBe(a);
      expect(cast({ ...day, owlToday: b }, { [id('lupo')]: a }).day?.candidates).toEqual([a, b]);
    }
  });

  it('sorteggia solo tra i primi e rispetta il gufo anche in caso di astensione', () => {
    const { s, id } = thirdDay();
    const a = id('cittadino'), b = id('cittadino', 1);
    const votes = { [id('tenente')]: a, [id('veggente')]: b };
    const final = cast(cast(s, {}), votes);
    expect(final.day?.drawn).toBe(true);
    expect([a, b]).toContain(final.day?.eliminated);
    const single = cast({ ...s, owlToday: a }, {});
    expect(single.day?.candidates).toEqual([a]);
    expect(cast(single, {}).day?.eliminated).toBe(a);
  });

  it('una morte o un ritorno interrompe lo stallo, una trasformazione segreta no', () => {
    const { g, id } = table(['lupetto', 'guaritrice', 'criceto']);
    const start = { ...g, quietNights: 2, night: 3 };
    expect(night(start, { kill: id('cittadino') }).quietNights).toBe(0);
    const turned = night(start, { kill: id('lupetto') });
    expect(turned.morning?.victim?.fate).toBe('trasformato');
    expect(turned.quietNights).toBe(3);
    // Per il villaggio è una notte come un'altra: il giorno decisivo arriva lo stesso.
    expect(toVote(turned).day?.decisive).toBe(true);
    const { g: m, id: mid } = table(['mitomane', 'criceto']);
    expect(night(m, { copy: mid('lupo'), kill: mid('criceto') })).toMatchObject({ mythoman: 'lupo', quietNights: 1 });
    const dead = id('cittadino');
    expect(night(killOff(start, [dead]), { kill: id('criceto'), revive: dead }).quietNights).toBe(0);
  });
});
