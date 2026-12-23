import { createContext, useContext, type ReactNode } from 'react';
import type { ExtraRole, GameAction, GameState } from '../../logic';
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
  /** Fa leggere una frase alla voce del narratore, se è accesa. */
  say: (lines: string[]) => void;
  timerMinutes: number;
  setTimerMinutes: (n: number) => void;
}

export const PrefsContext = createContext<Prefs>({ flavor: true, say: () => {}, timerMinutes: 3, setTimerMinutes: () => {} });

export const usePrefs = () => useContext(PrefsContext);

/** Cosa fa ogni ruolo facoltativo, in poche parole. */
export const EXTRA_TEXT: Record<ExtraRole, string> = {
  lupetto: 'Se i lupi lo mordono, diventa lupo',
  gufo: 'Manda qualcuno al ballottaggio',
  criceto: 'Gioca da solo, i lupi non lo uccidono',
  medium: 'Sa se chi esce al voto era un lupo',
  guaritrice: 'Riporta in vita, 2 volte a partita',
  indemoniato: 'Umano, ma vince con i lupi',
  mitomane: 'La prima notte imita qualcuno',
};
