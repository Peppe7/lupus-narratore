import { gameReducer } from './reducer';
import type { GameAction, GameState } from './types';

export const HISTORY_LIMIT = 300;

export interface GameHistory {
  past: GameState[];
  present: GameState;
  /** Mosse fatte fin qui: cresce anche quando la cronologia è piena. Se manca, sono quelle in `past`. */
  moves?: number;
}

export const movesOf = (h: GameHistory): number => h.moves ?? h.past.length;

export type HistoryAction = GameAction | { type: 'UNDO' } | { type: 'LOAD'; history: GameHistory };

export function initHistory(state: GameState): GameHistory {
  return { past: [], present: state };
}

/** Avvolge il reducer di gioco con la cronologia degli stati per "Annulla ultima azione". */
export function historyReducer(h: GameHistory, action: HistoryAction): GameHistory {
  if (action.type === 'LOAD') return action.history;
  if (action.type === 'UNDO') {
    if (!h.past.length) return h;
    return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], moves: movesOf(h) - 1 };
  }
  const next = gameReducer(h.present, action);
  if (next === h.present) return h;
  const past = [...h.past, h.present];
  if (past.length > HISTORY_LIMIT) past.splice(0, past.length - HISTORY_LIMIT);
  return { past, present: next, moves: movesOf(h) + 1 };
}
