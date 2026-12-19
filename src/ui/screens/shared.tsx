import { createContext, useContext, type ReactNode } from 'react';
import type { GameAction, GameState } from '../../logic';
import { validateAction } from '../../logic';

export type Dispatch = (a: GameAction | { type: 'UNDO' }) => void;

export function ActionBar({ children }: { children: ReactNode }) {
  return <div className="actionbar">{children}</div>;
}

export function NextButton({ g, dispatch, label }: { g: GameState; dispatch: Dispatch; label: string }) {
  const err = validateAction(g, { type: 'NEXT' });
  return (
    <button className="btn primary" disabled={!!err} title={err ?? undefined} onClick={() => dispatch({ type: 'NEXT' })}>
      {label}
    </button>
  );
}

/** Frase da dire ad alta voce. */
export function Say({ children, small = false }: { children: ReactNode; small?: boolean }) {
  return (
    <div className={`say${small ? ' say-small' : ''}`}>
      <span className="say-tag">Di’ ad alta voce</span>
      <p className="say-text">{children}</p>
    </div>
  );
}

/** Cosa deve fare il narratore, in parole semplici. */
export function Todo({ children }: { children: ReactNode }) {
  return (
    <div className="todo">
      <span className="todo-tag">Tu</span>
      <p>{children}</p>
    </div>
  );
}

/** Preferenze che servono dentro la partita. */
export interface Prefs {
  flavor: boolean;
  timerMinutes: number;
  setTimerMinutes: (n: number) => void;
}

export const PrefsContext = createContext<Prefs>({ flavor: true, timerMinutes: 3, setTimerMinutes: () => {} });

export const usePrefs = () => useContext(PrefsContext);
