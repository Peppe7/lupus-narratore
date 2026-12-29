import { randomMove, randomVote } from '../bots';
import { ROLE_ORDER } from '../roles';
import { EXTRA_ROLES, compositionFor, createGame, makeDraft } from '../setup';
import { gameReducer, validateAction } from '../reducer';
import { currentSuspectCaller, dayVoters, roleAlive } from '../rules';
import type { ExtraRole, GameAction, GameState, Role, WolfChoice } from '../types';

/**
 * Tavolo di prova (10 giocatori):
 * p1 Lupo1, p2 Lupo2 (lupi) · p3 Vera (veggente) · p4 Leo (lupetto) · p5 Tina (tenente)
 * p6 Anna, p7 Marco, p8 Luca, p9 Sara, p10 Paolo (cittadini)
 */
export const ROSTER: [string, Role][] = [
  ['Lupo1', 'lupo'],
  ['Lupo2', 'lupo'],
  ['Vera', 'veggente'],
  ['Leo', 'lupetto'],
  ['Tina', 'tenente'],
  ['Anna', 'cittadino'],
  ['Marco', 'cittadino'],
  ['Luca', 'cittadino'],
  ['Sara', 'cittadino'],
  ['Paolo', 'cittadino'],
];

export function newGame(): GameState {
  return createGame({ players: ROSTER.map(([name, role]) => ({ name, role })), extras: ['lupetto'], seed: 42 });
}

/** Un tavolo grande con i lupi suggeriti: i ruoli seguono l'ordine della notte. */
export function bigGame(players: number, extras: readonly ExtraRole[], seed = 3): GameState {
  const comp = compositionFor(players, null, [...extras]);
  const roles = ROLE_ORDER.flatMap((r) => Array<Role>(comp[r]).fill(r));
  return createGame({ players: roles.map((role, i) => ({ name: `Nome lungo ${i + 1}`, role })), extras: [...extras], seed });
}

/** La prossima mossa, a caso: al voto un quinto si astiene. */
export function nextMove(g: GameState, rand: () => number): GameAction {
  const move = randomMove(g, rand);
  if (move) return move;
  if (g.phase !== 'giorno' || g.day?.step !== 'voto') return { type: 'NEXT' };
  return { type: 'DAY_VOTES', votes: Object.fromEntries(dayVoters(g).map((p) => [p.id, rand() < 0.2 ? null : randomVote(g, p.id, rand)])) };
}

/** Tutte le opzioni insieme: ogni carta facoltativa e i fantasmi. */
export const ALL_EXTRAS: ExtraRole[] = [...EXTRA_ROLES, 'fantasma'];
/** Una carta per tipo: il fantasma non si distribuisce. */
export const DECK: Role[] = ROLE_ORDER.filter((r) => r !== 'fantasma');

/** Nessun ruolo facoltativo in partita. */
export const NONE = Object.fromEntries(ALL_EXTRAS.map((r) => [r, 0])) as Record<ExtraRole, number>;

/** Applica un'azione e fallisce se non è valida. */
export function act(state: GameState, action: GameAction): GameState {
  const err = validateAction(state, action);
  if (err) throw new Error(`Azione ${action.type} rifiutata: ${err}`);
  return gameReducer(state, action);
}

export interface NightPlan {
  suspicions?: Record<string, string | null>;
  wolves: WolfChoice;
  falseTrail?: string | null;
  protect?: string | null;
  see?: string[];
}

/** Dall'inizio della notte fino al passo dei lupi incluso. */
export function playUntilTenente(state: GameState, plan: NightPlan): GameState {
  let s = act(state, { type: 'NEXT' });
  while (s.nightStep === 'sospetti') {
    const caller = currentSuspectCaller(s)!;
    s = act(s, { type: 'SUSPECT', target: plan.suspicions?.[caller.id] ?? null });
  }
  return act(s, { type: 'WOLVES', choice: plan.wolves, falseTrail: plan.falseTrail });
}

/** Gioca una notte completa e arriva al mattino (o alla fine). */
export function playNight(state: GameState, plan: NightPlan): GameState {
  let s = playUntilTenente(state, plan);
  s = plan.protect ? act(s, { type: 'PROTECT', target: plan.protect }) : act(s, { type: 'NEXT' });
  s = act(s, { type: 'NEXT' }); // lupetto
  if (roleAlive(s, 'veggente')) {
    const fallback = s.players.find((p) => p.alive && p.role !== 'veggente')!.id;
    s = act(s, { type: 'SEE', targets: plan.see ?? [fallback] });
  }
  if (s.nightStep === 'veggente') s = act(s, { type: 'NEXT' }); // veggente → giro
  return act(s, { type: 'NEXT' }); // risoluzione
}

/** Dal mattino alla notte successiva senza eliminazioni. */
export function skipDay(state: GameState): GameState {
  let s = act(state, { type: 'NEXT' });
  s = act(s, { type: 'NEXT' });
  s = act(s, { type: 'DAY_ELIMINATE', target: null });
  return act(s, { type: 'NEXT' });
}

export const citizensAccuse = (target: string): Record<string, string> => ({
  p6: target,
  p7: target,
  p8: target,
  p9: target,
  p10: target,
});

/** Segna come morti alcuni giocatori a inizio notte (scorciatoia per i test). */
export function killOff(state: GameState, ids: string[]): GameState {
  const players = state.players.map((p) => (ids.includes(p.id) ? { ...p, alive: false } : p));
  const [draft, rngSeed] = makeDraft(players, state.rngSeed);
  return { ...state, players, draft, rngSeed };
}
