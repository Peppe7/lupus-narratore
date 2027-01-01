import { describe, expect, it } from 'vitest';
import { aliveCounts, createGame, EXTRA_ROLES, gameReducer, maxWolves, MAX_PLAYERS, MIN_PLAYERS, roleCount, validateAction, validateSetup, wolvesOf } from '..';
import type { ExtraCard, ExtraRole, GameAction, GameState, Role } from '../types';

/** I ruoli che nella prima notte spostano l'equilibrio fra lupi e villaggio, più Cupido: con una freccia sola non lo sposta. */
const MOVERS: ExtraCard[] = ['lupetto', 'cupido', 'criceto', 'mitomane'];
const subsets = <T,>(list: T[]): T[][] => list.reduce<T[][]>((all, x) => [...all, ...all.map((s) => [...s, x])], [[]]);

/** Il tavolo con quel numero di lupi, anche oltre il massimo consentito. */
function deal(n: number, wolves: number, extras: ExtraCard[]): GameState {
  const roles: Role[] = ['lupo', 'veggente', 'tenente', ...extras];
  while (roles.length < n) roles.push('cittadino');
  const g = createGame({ players: roles.map((role, i) => ({ name: `G${i}`, role })), wolves: 1, extras, coins: false, seed: 1, id: 'alba', now: '2026-01-01T00:00:00Z' });
  let more = wolves - 1;
  return { ...g, settings: { ...g.settings, wolves }, players: g.players.map((p) => (p.role === 'cittadino' && more-- > 0 ? { ...p, role: 'lupo' } : p)) };
}

/**
 * Tutte le prime notti che contano, giocate dal motore: fra persone dello stesso ruolo non cambia niente, e bastano
 * due lupi e tre cittadini. Il tenente può sempre proteggere chi non è in pericolo.
 */
function dawns(g: GameState): Set<GameState['winner']> {
  const ends = new Set<GameState['winner']>();
  const seen = new Map<Role, number>();
  const few = g.players.filter((p) => {
    const k = (seen.get(p.role) ?? 0) + 1;
    seen.set(p.role, k);
    return k <= (p.role === 'cittadino' ? 3 : p.role === 'lupo' ? 2 : 1);
  });
  const ids = few.map((p) => p.id);
  const wolf = g.players[0].id;
  const one = [...new Map(few.map((p) => [p.role, p.id])).values()];
  const play = (s: GameState): void => {
    if (s.phase !== 'notte') return void ends.add(s.winner);
    const options: GameAction[] =
      s.nightStep === 'lupi' && !s.draft.wolves
        ? one.map((target) => ({ type: 'WOLVES', choice: { kind: 'uccidi', target } }))
        : s.nightStep === 'cupido' && !s.cupidFirst
          ? ids.map((target) => ({ type: 'CUPID', target }))
          : s.nightStep === 'veggente' && !s.draft.seer
            ? [few.find((p) => p.role === 'criceto')?.id ?? wolf, wolf].map((id) => ({ type: 'SEE', targets: [id] }))
            : s.nightStep === 'mitomane' && !s.draft.copy
              ? one.map((target) => ({ type: 'COPY', target }))
              : s.nightStep === 'tenente' && !s.draft.protect
                ? [{ type: 'PROTECT', target: wolf }]
                : [];
    const legal = options.filter((a) => validateAction(s, a) === null);
    if (legal.length) for (const a of legal) play(gameReducer(s, a));
    else {
      expect(validateAction(s, { type: 'NEXT' }), s.nightStep).toBeNull();
      play(gameReducer(s, { type: 'NEXT' }));
    }
  };
  play(g);
  return ends;
}

const label = (extras: ExtraCard[]) => extras.join(' + ') || 'senza ruoli in più';

describe('i lupi non possono vincere alla prima alba', () => {
  // Da 13 in su il conto è lo stesso, spostato: ogni due persone in più ci sta un lupo in più.
  it.each(subsets(MOVERS).map((e) => [label(e), e] as const))('%s: il massimo è quello trovato giocando ogni prima notte', (_, extras) => {
    for (let n = MIN_PLAYERS + extras.length; n <= 12; n++) {
      const max = maxWolves(n, extras);
      const cards = n - 2 - extras.length;
      if (max > 1) expect(dawns(deal(n, max, extras)).has('lupi'), `${n} giocatori, ${max} lupi`).toBe(false);
      if (max < cards) expect(dawns(deal(n, max + 1, extras)).has('lupi'), `${n} giocatori, ${max + 1} lupi`).toBe(true);
    }
  });

  it('da 13 a 30 giocatori: due persone in più, un lupo in più', () => {
    for (const extras of subsets(MOVERS)) for (let n = 13; n <= MAX_PLAYERS; n++) expect(maxWolves(n, extras), `${n} ${label(extras)}`).toBe(maxWolves(n - 2, extras) + 1);
    // Agli estremi lo conferma il motore.
    for (const extras of [[], ['criceto'], MOVERS] as ExtraCard[][]) {
      expect(dawns(deal(MAX_PLAYERS, maxWolves(MAX_PLAYERS, extras), extras)).has('lupi')).toBe(false);
      expect(dawns(deal(MAX_PLAYERS, maxWolves(MAX_PLAYERS, extras) + 1, extras)).has('lupi')).toBe(true);
    }
  });

  it('gli altri ruoli non spostano niente nella prima notte', () => {
    for (const role of EXTRA_ROLES.filter((r) => !MOVERS.includes(r)))
      for (let n = 6; n <= MAX_PLAYERS; n++) expect(maxWolves(n, [role]), role).toBe(Math.min(maxWolves(n), n - 3));
  });

  it('6 giocatori, 2 lupi e il criceto: la partita dell’audit non si può più preparare', () => {
    expect(dawns(deal(6, 2, ['criceto']))).toContain('lupi');
    expect(maxWolves(6, ['criceto'])).toBe(1);
    const roles: Role[] = ['lupo', 'lupo', 'tenente', 'veggente', 'criceto', 'cittadino'];
    const players = roles.map((role, i) => ({ name: `G${i}`, role }));
    expect(validateSetup(players, { wolves: 2, extras: ['criceto'] })).toContain('Con 6 giocatori e questi ruoli i lupi possono essere da 1 a 1.');
    // Con un lupo solo si arriva sempre al primo giorno.
    expect(dawns(deal(6, 1, ['criceto'])).has('lupi')).toBe(false);
  });
});

it('11 giocatori, 4 lupi, lupetto e criceto: morso il lupetto e guardato il criceto, è già finita', () => {
  const g = deal(11, 4, ['lupetto', 'criceto', 'gufo']);
  const id = (role: Role) => g.players.find((p) => p.role === role)!.id;
  const moves: Partial<Record<GameState['nightStep'], GameAction>> = {
    lupi: { type: 'WOLVES', choice: { kind: 'uccidi', target: id('lupetto') } },
    tenente: { type: 'PROTECT', target: id('tenente') },
    veggente: { type: 'SEE', targets: [id('criceto')] },
  };
  let s = g;
  for (let i = 0; i < 20 && s.phase === 'notte'; i++) {
    const move = moves[s.nightStep];
    s = gameReducer(s, move && validateAction(s, move) === null ? move : s.nightStep === 'gufo' && !s.draft.owl ? { type: 'OWL', target: null } : { type: 'NEXT' });
  }
  expect(s).toMatchObject({ phase: 'fine', winner: 'lupi', night: 1 });
  expect(s.players.filter((p) => p.alive)).toHaveLength(10);
  expect(maxWolves(11, ['lupetto', 'criceto', 'gufo'])).toBe(3);
});

describe('le partite cominciate con il massimo di prima', () => {
  const roles: Role[] = ['lupo', 'lupo', 'veggente', 'tenente', 'lupetto', 'criceto', 'mitomane', 'cittadino', 'cittadino'];
  const extras: ExtraRole[] = ['lupetto', 'criceto', 'mitomane'];
  const players = roles.map((role, i) => ({ name: `G${i}`, role }));

  it('tengono i loro lupi anche se il numero non era salvato', () => {
    // In 9 il numero suggerito era 2; adesso con questi ruoli è 1.
    expect(maxWolves(9, extras)).toBe(1);
    const now = createGame({ players, extras, discover: true, wolves: 1, seed: 3 });
    const { wolves: _, ...settings } = now.settings;
    const old: GameState = { ...now, settings };
    expect(wolvesOf(old)).toBe(2);
    expect(roleCount(old, 'lupo')).toBe(2);
    expect(aliveCounts(old)).toEqual({ wolves: 2, village: 7 });
    expect(roleCount(now, 'lupo')).toBe(1);
  });

  it('si possono rifare uguali, ma non oltre', () => {
    expect(() => createGame({ players, extras, wolves: 2 })).toThrow(/da 1 a 1/);
    expect(createGame({ players, extras, wolves: 2, again: true }).players.filter((p) => p.role === 'lupo')).toHaveLength(2);
    expect(() => createGame({ players, extras, wolves: 3, again: true })).toThrow(/da 1 a 2/);
  });

  it('le nuove salvano sempre quanti sono i lupi', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const g = createGame({ players: Array.from({ length: n }, (_, i) => ({ name: `G${i}`, role: null })), discover: true });
      expect(g.settings.wolves).toBe(roleCount(g, 'lupo'));
    }
  });
});
