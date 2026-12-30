import type { Me, Note, TableNote } from '../online/protocol';
import { CoinIcon, MoonIcon, RoleIcon, SkullIcon, SunIcon, ThumbIcon } from './art/icons';
import { VoteList } from './Chronicle';
import { noteSections, type NoteRow } from './noteSections';

function Mark({ mark }: Pick<NoteRow, 'mark'>) {
  switch (mark) {
    case 'voto':
      return <ThumbIcon down size={20} />;
    case 'monete':
      return <CoinIcon size={20} />;
    case 'alba':
      return <SunIcon size={20} />;
    case 'esce':
      return <SkullIcon size={20} />;
    case 'riposo':
      return <MoonIcon size={20} />;
    default:
      return <RoleIcon role={mark} size={20} />;
  }
}

/** Appunti di un giocatore, a schede come la cronaca segreta: le sue mosse e le scelte del tavolo, per ogni notte e ogni giorno. */
export function Notes({ notes, choices, out, isOut, compact = false }: {
  notes: readonly Note[];
  choices: readonly TableNote[];
  /** Quando è uscito chi legge. */
  out?: Me['out'];
  isOut: (id: string) => boolean;
  compact?: boolean;
}) {
  return (
    <div className={`chronicle my-notes${compact ? ' compact' : ''}`}>
      {noteSections(notes, choices, out).map((s) => (
        <section key={`${s.k}${s.n}`} className={`cr-card cr-${s.k}`}>
          <h4>
            {s.k === 'notte' ? <MoonIcon size={18} /> : <SunIcon size={18} />}
            {s.k === 'notte' ? `Notte ${s.n}` : `Giorno ${s.n}`}
          </h4>
          <ul>
            {s.rows.map((r, i) => (
              <li key={i} className="cr-row">
                <span className="cr-mark" aria-hidden="true">
                  <Mark mark={r.mark} />
                </span>
                <div>
                  <p>
                    {/* Con i nomi di chi ha votato chi, i conti sarebbero un doppione. */}
                    {r.votes ? r.label : <>{r.label}: <strong>{r.text}</strong></>}
                    {r.target && isOut(r.target) && <span className="muted small"> · fuori</span>}
                  </p>
                  {r.votes && <VoteList votes={r.votes} count={false} />}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
