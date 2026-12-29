import { validateAction } from './reducer';
import {
  alivePlayers,
  awakeWolves,
  coinTargetError,
  currentSuspectCaller,
  dayCandidates,
  deadPlayers,
  nobodyToPick,
  pairLeft,
  playersWithRole,
  victimError,
} from './rules';
import type { GameAction, GameState, Pair, Player } from './types';

/** Giocatori di prova: scelte a caso, sempre valide, per provare una partita da soli. */

export type Rand = () => number;

function shuffled<T>(items: readonly T[], rand: Rand): T[] {
  return items.map((x) => [rand(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
}

/** Chi deve scegliere in questo momento della notte (nessuno, se basta andare avanti). */
export function actorsNow(g: GameState): Player[] {
  if (g.phase !== 'notte' || g.discovering || nobodyToPick(g)) return [];
  switch (g.nightStep) {
    case 'intro':
    case 'giro':
      return [];
    case 'sospetti': {
      const caller = currentSuspectCaller(g);
      return caller ? [caller] : [];
    }
    case 'lupi':
      return awakeWolves(g);
    default:
      return validateAction(g, { type: 'NEXT' }) ? playersWithRole(g, g.nightStep) : [];
  }
}

/** Il voto a caso di un giocatore di prova. */
export function randomVote(g: GameState, voter: string, rand: Rand): string | null {
  return shuffled(dayCandidates(g), rand).find((p) => p.id !== voter)?.id ?? null;
}

/** Una mossa valida per la notte o per le monete del mattino (null = tocca a chi narra). */
export function randomMove(g: GameState, rand: Rand): GameAction | null {
  const alive = shuffled(alivePlayers(g), rand).map((p) => p.id);
  const first = (make: (id: string) => GameAction, from = alive) => from.map(make).find((a) => !validateAction(g, a)) ?? null;
  const pair = (type: 'CUPID' | 'RIG'): GameAction => {
    const wait: GameAction = { type, pair: null };
    if (rand() < 0.5) return wait;
    const pairs = alive.flatMap((a, i) => alive.slice(i + 1).map((b): Pair => [a, b]));
    return pairs.map((p): GameAction => ({ type, pair: p })).find((a) => !validateAction(g, a)) ?? wait;
  };
  if (g.phase === 'mattina') {
    const kind = (['doppioVoto', 'scudo', 'rimanda'] as const)[Math.floor(rand() * 3)];
    const target = kind !== 'rimanda' && alive.find((id) => !coinTargetError(g, kind, id));
    const a: GameAction = { type: 'COINS', decision: kind !== 'rimanda' && target ? { kind, target } : { kind: 'rimanda', reason: 'scelta' } };
    return validateAction(g, a) ? null : a;
  }
  if (!actorsNow(g).length) return null;
  switch (g.nightStep) {
    case 'sospetti':
      return first((target) => ({ type: 'SUSPECT', target })) ?? { type: 'SUSPECT', target: null };
    case 'lupi':
      return first((target) => ({ type: 'WOLVES', choice: { kind: 'uccidi', target } }), alive.filter((id) => !victimError(g, id)));
    case 'tenente':
      return first((target) => ({ type: 'PROTECT', target }));
    case 'veggente':
      return first((target) => ({ type: 'SEE', targets: [target] }));
    case 'gufo':
      return first((target) => ({ type: 'OWL', target })) ?? { type: 'OWL', target: null };
    case 'burattinaio':
      return first((target) => ({ type: 'PUPPET', target }));
    case 'pettegola':
      return first((target) => ({ type: 'GOSSIP', target }));
    case 'fantasma':
      return first((target) => ({ type: 'SCARE', target }));
    case 'guaritrice':
      return rand() < 0.6 ? first((target) => ({ type: 'REVIVE', target }), shuffled(deadPlayers(g), rand).map((p) => p.id)) : { type: 'REVIVE', target: null };
    case 'cupido':
      return pairLeft(g, 'cupido') ? pair('CUPID') : null;
    case 'truccavoti':
      return pairLeft(g, 'truccavoti') ? pair('RIG') : null;
    case 'mitomane':
      return first((target) => ({ type: 'COPY', target })) ?? first((target) => ({ type: 'SEE', targets: [target] }));
    default:
      return null;
  }
}
