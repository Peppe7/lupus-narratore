import type { GameState } from '../../logic';
import { addMinute, pauseTimer, resetTimer, resumeTimer, ringBell, startTimer, useTimer } from '../timer';
import { usePrefs } from './shared';

const MIN = 1;
const MAX = 20;

/** La partita e il giorno a cui appartiene il timer. */
export const timerKeyOf = (g: GameState) => `${g.id}-${g.night}`;

export function fmt(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Timer della discussione con rintocco di campana alla fine (e uno più leggero all'ultimo minuto). */
export function DiscussionTimer({ timerKey }: { timerKey: string }) {
  const { timerMinutes, setTimerMinutes, phones } = usePrefs();
  const { timer, left } = useTimer(timerKey);
  const total = timer?.totalMs ?? timerMinutes * 60_000;
  const shown = timer ? left : total;
  const running = timer?.endAt != null;
  const done = !!timer && left <= 0;
  const frac = Math.max(0, Math.min(1, shown / total));
  const R = 52;
  const C = 2 * Math.PI * R;
  const lastMinute = running && left <= 60_000;

  return (
    <section className={`dtimer${running ? ' running' : ''}${done ? ' done' : ''}${lastMinute ? ' last' : ''}`} aria-label="Timer della discussione">
      <div className="dtimer-face">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r={R} className="dt-track" />
          <circle
            cx="60"
            cy="60"
            r={R}
            className="dt-fill"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - frac)}
            transform="rotate(-90 60 60)"
          />
        </svg>
        <div className="dtimer-text" role="timer" aria-live="off">
          {done ? <span className="dt-done">Tempo!</span> : <span className="dt-time">{fmt(shown)}</span>}
          <span className="dt-sub">{done ? 'si vota' : running ? 'discussione' : timer ? 'in pausa' : 'pronto'}</span>
        </div>
      </div>

      {!timer ? (
        <div className="dtimer-controls">
          <div className="stepper" role="group" aria-label="Durata in minuti">
            <button
              className="btn small"
              aria-label="Un minuto in meno"
              disabled={timerMinutes <= MIN}
              onClick={() => setTimerMinutes(Math.max(MIN, timerMinutes - 1))}
            >
              −
            </button>
            <span>
              <strong>{timerMinutes}</strong> min
            </span>
            <button
              className="btn small"
              aria-label="Un minuto in più"
              disabled={timerMinutes >= MAX}
              onClick={() => setTimerMinutes(Math.min(MAX, timerMinutes + 1))}
            >
              +
            </button>
          </div>
          <button className="btn wide" onClick={() => startTimer(timerKey, timerMinutes)}>
            Avvia il timer
          </button>
        </div>
      ) : (
        <div className="row dtimer-row">
          {done ? (
            <button className="btn small" onClick={() => ringBell(1, 1, true)}>
              Suona
            </button>
          ) : running ? (
            <button className="btn small" onClick={pauseTimer}>
              Pausa
            </button>
          ) : (
            <button className="btn small" onClick={resumeTimer}>
              Riprendi
            </button>
          )}
          <button className="btn small" onClick={addMinute}>
            +1 min
          </button>
          <button className="btn small ghost" onClick={resetTimer}>
            Azzera
          </button>
        </div>
      )}
      {phones && <p className="muted small dtimer-note">Il tempo compare anche sui telefoni di chi gioca, in evidenza quando sta per scadere.</p>}
    </section>
  );
}
