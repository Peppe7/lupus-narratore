import { createContext, useContext, type ReactNode } from 'react';
import type { ExtraRole, GameAction, GameState } from '../../logic';
import { MAX_GHOSTS, ghostCount, validateAction, withExtra } from '../../logic';
import { CoinIcon } from '../art/icons';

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
  /** Narratore al Tavolo: ognuno ha la sua carta sul telefono. */
  phones?: boolean;
  /** Narratore al Tavolo: i giocatori di prova, che possono scegliere da soli. */
  bots?: ReadonlySet<string>;
}

export const PrefsContext = createContext<Prefs>({ flavor: true, say: () => {}, timerMinutes: 3, setTimerMinutes: () => {} });

export const usePrefs = () => useContext(PrefsContext);

/** Cosa fa ogni ruolo facoltativo, in poche parole. */
export const EXTRA_TEXT: Record<ExtraRole, string> = {
  lupetto: 'Se i lupi lo mordono, diventa lupo',
  gufo: 'Manda qualcuno al ballottaggio',
  burattinaio: 'Dà una penitenza per il giorno dopo',
  pettegola: 'Svela se due persone sono alleate',
  fantasma: 'Toglie il voto a uno, anche da morto',
  cupido: 'Lega due persone: muoiono insieme',
  scemo: 'Vince se resta morto fino all’alba dopo il voto',
  truccavoti: 'Scambia i voti di due al ballottaggio',
  criceto: 'Gioca da solo, i lupi non lo uccidono',
  medium: 'Sa se chi esce al voto era un lupo',
  guaritrice: 'Riporta in vita, 2 volte a partita',
  indemoniato: 'Umano, ma vince con i lupi',
  mitomane: 'La prima notte imita qualcuno',
};

/** Si gioca con le monete del villaggio? */
export function CoinsSwitch({ on, disabled = false, onChange }: { on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className={`switch-row${on ? ' on' : ''}`}>
      <CoinIcon size={34} />
      <span>
        <strong>Monete del villaggio</strong>
        <span className="muted small">
          {on
            ? 'Ogni notte tutti indicano un sospettato: se il più indicato è un lupo si guadagna una moneta. Con due si compra un doppio voto o uno scudo.'
            : 'Spente: niente sospetti di notte, niente doppio voto né scudo, e i lupi non possono incrociare le braccia.'}
        </span>
      </span>
      <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

/** Quanti fantasmi mettere in partita: è l'unico ruolo facoltativo che può esserci più volte. */
export function GhostCount({
  extras,
  room,
  disabled = false,
  onChange,
}: {
  extras: readonly ExtraRole[];
  /** Ruoli in più che ci stanno ancora. */
  room: number;
  disabled?: boolean;
  onChange: (extras: ExtraRole[]) => void;
}) {
  const n = ghostCount(extras);
  if (!n) return null;
  const set = (x: number) => onChange(withExtra(extras, 'fantasma', x));
  return (
    <div className="ghost-count">
      <span>
        <strong>Quanti fantasmi?</strong>
        <span className="muted small">Insieme spaventano una persona sola a notte.</span>
      </span>
      <div className="stepper" role="group" aria-label="Numero di fantasmi">
        <button className="btn small" aria-label="Un fantasma in meno" disabled={disabled || n <= 1} onClick={() => set(n - 1)}>
          −
        </button>
        <strong key={n} className="wolf-num">
          {n}
        </strong>
        <button className="btn small" aria-label="Un fantasma in più" disabled={disabled || n >= MAX_GHOSTS || room <= 0} onClick={() => set(n + 1)}>
          +
        </button>
      </div>
    </div>
  );
}
