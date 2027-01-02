import { createContext, useContext, type ReactNode } from 'react';
import type { ExtraCard, ExtraRole, GameAction, GameState, Role } from '../../logic';
import { MAX_GHOSTS, toggleExtra, validateAction } from '../../logic';
import { RoleScene } from '../art/RoleCard';
import { CoinIcon, MoonIcon } from '../art/icons';
import { useWords } from '../art/universe';
import { useSettled } from '../hooks';

export type Dispatch = (a: GameAction | { type: 'UNDO' }) => void;

export function ActionBar({ children }: { children: ReactNode }) {
  return <div className="actionbar">{children}</div>;
}

export function NextButton({ g, dispatch, label }: { g: GameState; dispatch: Dispatch; label: string }) {
  const err = validateAction(g, { type: 'NEXT' });
  const settled = useSettled([g.id, g.night, g.phase, g.nightStep, g.day?.step, g.day?.round].join('|'));
  return (
    <button className="btn primary" disabled={!!err} title={err ?? undefined} onClick={() => settled() && dispatch({ type: 'NEXT' })}>
      {label}
    </button>
  );
}

/** Una scelta senza nome («Nessuno», «Non stanotte»): si seleziona come le altre e parte solo con il pulsante di conferma. */
export function Option({ on, onPick, children }: { on: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <button className={`btn wide option${on ? ' sel' : ''}`} aria-pressed={on} onClick={onPick}>
      {children}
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

/** Cosa fa ogni carta facoltativa, in poche parole. */
export const EXTRA_TEXT: Record<ExtraCard, string> = {
  lupetto: 'Se i lupi lo mordono, diventa lupo',
  gufo: 'Manda qualcuno al ballottaggio',
  burattinaio: 'Dà una penitenza per il giorno dopo',
  pettegola: 'Un nome a notte: ogni due, svela se sono alleati',
  cupido: 'In due notti lega due persone: muoiono insieme',
  scemo: 'Se esce al voto, vince con il villaggio',
  truccavoti: 'Un nome a notte: ogni due si scambiano i voti',
  criceto: 'Se resta vivo, vince con i lupi',
  medium: 'Sa se chi esce al voto era un lupo',
  guaritrice: 'Riporta in vita, 2 volte a partita',
  indemoniato: 'Umano, ma vince con i lupi',
  mitomane: 'La prima notte imita qualcuno',
};

/** Ogni ruolo in una frase. */
export const ROLE_TEXT: Record<Role, string> = {
  ...EXTRA_TEXT,
  lupo: 'Di notte attacca insieme al branco',
  veggente: 'Ogni notte scopre se una persona è un lupo',
  tenente: 'Ogni notte protegge una persona dai lupi',
  cittadino: 'Discute e vota per trovare i lupi',
  fantasma: 'I primi tre usciti, lupi esclusi: di notte tolgono un voto',
};

export function GameModePicker({ coins, disabled = false, onChange }: {
  coins: boolean;
  disabled?: boolean;
  onChange: (coins: boolean) => void;
}) {
  return (
    <section className="game-mode">
      <h2>Modalità di gioco</h2>
      <div className="seg wide-seg" role="group" aria-label="Modalità di gioco">
        {([false, true] as const).map(party => (
          <button type="button" key={String(party)} disabled={disabled}
            className={`seg-btn${coins === party ? ' sel' : ''}`}
            aria-pressed={coins === party} onClick={() => onChange(party)}>
            {party ? <CoinIcon size={24} /> : <MoonIcon size={24} />}
            <span>{party ? 'Party' : 'Classica'}<small>{party ? 'Con monete' : 'Senza monete'}</small></span>
          </button>
        ))}
      </div>
      <p className="muted small" aria-live="polite">
        {coins
          ? 'Ogni notte indicate un sospettato. Con due monete il villaggio può scegliere il doppio voto o lo scudo. I lupi possono incrociare le braccia per azzerare le monete.'
          : 'La notte inizia con i lupi. Si gioca senza sospetti notturni, doppio voto, scudo o braccia incrociate.'}
        {' '}Tutti i ruoli sono disponibili in entrambe le modalità.
      </p>
    </section>
  );
}

/** Con pochi ruoli la falsa traccia pesa molto: si può giocare senza. */
export function TrailSwitch({ on, disabled = false, onChange }: { on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  const w = useWords();
  return (
    <section className="ghost-pick">
      <h2>{w('Falsa traccia dei lupi')}</h2>
      <button className={`extra-card role-lupo${on ? ' on' : ''}`} aria-pressed={on} disabled={disabled} onClick={() => onChange(!on)}>
        <RoleScene role="lupo" width={44} />
        <span>
          <strong>{w('I lupi possono ingannare il veggente')}</strong>
          <span className="extra-state">{on ? '✓ Attiva' : 'Disattivata'}</span>
        </span>
      </button>
      <p className="muted small">
        {w('Una volta a partita i lupi scelgono una persona che, per quella notte, al veggente sembrerà un lupo. Se siete in pochi o usate pochi ruoli, toglila per aiutare il villaggio.')}
      </p>
    </section>
  );
}

/** I fantasmi non occupano una carta: qui si decide soltanto se chi esce può diventarlo. */
export function GhostSwitch({ extras, disabled = false, onChange }: {
  extras: readonly ExtraRole[];
  disabled?: boolean;
  onChange: (extras: ExtraRole[]) => void;
}) {
  const on = extras.includes('fantasma');
  return (
    <section className="ghost-pick">
      <h2>Fantasmi</h2>
      <button className={`extra-card role-fantasma${on ? ' on' : ''}`} aria-pressed={on} disabled={disabled} onClick={() => onChange(toggleExtra(extras, 'fantasma'))}>
        <RoleScene role="fantasma" width={44} />
        <span>
          <strong>Chi esce diventa fantasma</strong>
          <span className="extra-state">{on ? '✓ In partita' : 'Toglie il voto a uno, ogni notte'}</span>
        </span>
      </button>
      <p className="muted small">
        Nessuno lo è all’inizio e non occupa una carta: lo diventano i primi {MAX_GHOSTS} che escono, tranne chi sta con i lupi. Se uno torna in vita, il suo posto va a chi esce dopo.
      </p>
    </section>
  );
}
