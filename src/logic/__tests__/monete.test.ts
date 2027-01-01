import { describe, expect, it } from 'vitest';
import {
  EXTRA_ROLES,
  ROLE_ORDER,
  ROLES,
  compositionFor,
  createGame,
  gameReducer,
  initHistory,
  historyReducer,
  identifyRole,
  inUniverse,
  morningLines,
  nightSteps,
  randomMove,
  randomVote,
  dayVoters,
  reminders,
  roleCount,
  roleInfo,
  validateAction,
  type GameState,
} from '..';
import { ROSTER, act, newGame } from './helpers';

const COINS = /monet|sospett|braccia|scudo|fiutat|diviso/i;

const seeded = (seed: number) => {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
};

/** Gioca a caso fino alla fine, controllando ogni stato. */
function playOut(g: GameState, seed: number, check: (g: GameState) => void): GameState {
  const rand = seeded(seed);
  for (let i = 0; i < 3000 && g.phase !== 'fine'; i++) {
    check(g);
    // A carte coperte apre gli occhi chi capita: conta solo il numero.
    const role = identifyRole(g);
    if (role) {
      g = act(g, { type: 'IDENTIFY', role, ids: g.players.filter((p) => p.hidden).slice(0, roleCount(g, role)).map((p) => p.id) });
      continue;
    }
    const votes = () => Object.fromEntries(dayVoters(g).map((p) => [p.id, randomVote(g, p.id, rand)]));
    g = act(g, g.phase === 'giorno' && g.day!.step === 'voto' ? { type: 'DAY_VOTES', votes: votes() } : randomMove({ ...g, discovering: false }, rand) ?? { type: 'NEXT' });
  }
  check(g);
  return g;
}

const withoutCoins = (seed = 42) =>
  createGame({ players: ROSTER.map(([name, role]) => ({ name, role })), extras: ['lupetto'], seed, coins: false });

describe('partita senza monete', () => {
  it('l’impostazione si salva solo da spenta: le partite di prima restano con le monete', () => {
    expect(newGame().settings).not.toHaveProperty('coins');
    expect(createGame({ players: ROSTER.map(([name, role]) => ({ name, role })), extras: ['lupetto'], coins: true }).settings).not.toHaveProperty('coins');
    expect(withoutCoins().settings.coins).toBe(false);
    expect(nightSteps(newGame())).toContain('sospetti');
  });

  it('la notte passa dal villaggio che dorme ai lupi', () => {
    const g = withoutCoins();
    expect(nightSteps(g).slice(0, 2)).toEqual(['intro', 'lupi']);
    const wolves = act(g, { type: 'NEXT' });
    expect(wolves.nightStep).toBe('lupi');
    expect(validateAction(wolves, { type: 'SUSPECT', target: 'p1' })).toBeTruthy();
    // Annullare riporta all'inizio della notte, non ai sospetti.
    const h = historyReducer(historyReducer(initHistory(g), { type: 'NEXT' }), { type: 'UNDO' });
    expect(h.present.nightStep).toBe('intro');
  });

  it('niente braccia incrociate, nemmeno con una moneta rimasta per errore', () => {
    const g = { ...act(withoutCoins(), { type: 'NEXT' }), coins: 2 };
    expect(validateAction(g, { type: 'WOLVES', choice: { kind: 'braccia' } })).toMatch(/senza monete/);
    expect(validateAction(g, { type: 'WOLVES', choice: { kind: 'uccidi', target: 'p6' }, falseTrail: 'p7' })).toBeNull();
  });

  it('con tutti i ruoli, scoperti o a carte coperte, non compare mai niente sulle monete', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const n = 16 + (seed % 6);
      const comp = compositionFor(n, null, EXTRA_ROLES);
      const roles = ROLE_ORDER.flatMap((r) => Array.from({ length: comp[r] }, () => r));
      const discover = seed % 2 === 0;
      const g = createGame({ players: roles.map((role, i) => ({ name: `G${i}`, role: discover ? null : role })), discover, extras: EXTRA_ROLES, coins: false, seed });
      const end = playOut(g, seed, (s) => {
        expect(s.nightStep).not.toBe('sospetti');
        expect([s.coins, s.doubleVote, s.shield, s.used.braccia]).toEqual([0, null, null, false]);
        expect(reminders(s).join(' ')).not.toMatch(COINS);
        expect(morningLines(s).join(' ')).not.toMatch(COINS);
        if (s.morning) expect(s.morning.outcome).toBe('nessuno');
      });
      expect(end.winner).toBeTruthy();
      expect(end.log.map((e) => e.text).join(' ')).not.toMatch(COINS);
    }
  });

  it('senza monete le notti restano uguali: cambia solo il passo dei sospetti', () => {
    const run = (g: GameState) => {
      let s = gameReducer(g, { type: 'NEXT' });
      while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
      s = act(s, { type: 'WOLVES', choice: { kind: 'uccidi', target: 'p6' } });
      s = act(s, { type: 'PROTECT', target: 'p7' });
      s = act(s, { type: 'NEXT' });
      s = act(s, { type: 'SEE', targets: ['p1'] });
      s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
      return { alive: s.players.filter((p) => p.alive).map((p) => p.id), say: morningLines(s), phase: s.phase };
    };
    expect(run(withoutCoins())).toEqual(run(newGame()));
  });

  it('le schede dei ruoli non parlano di monete, e con le monete non cambiano', () => {
    for (const role of ROLE_ORDER) {
      // Con le monete la scheda è quella di base: cambiano solo i nomi dell'universo.
      expect(roleInfo(role, true, 'pirati').limits).toEqual(ROLES[role].limits.map((line) => inUniverse('pirati', line)));
      const { power, limits, special } = roleInfo(role, false);
      expect([power, ...limits, ...special].join(' '), role).not.toMatch(COINS);
      expect(power && limits.length, role).toBeTruthy();
      // Si perdono solo le righe sulle monete.
      for (const line of [...ROLES[role].limits, ...ROLES[role].special])
        if (!COINS.test(line) && role !== 'cittadino') expect([...limits, ...special], role).toContain(line);
    }
  });
});
