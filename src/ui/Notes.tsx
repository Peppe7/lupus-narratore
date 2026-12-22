import type { Note } from '../online/protocol';
import { MoonIcon, RoleIcon, SunIcon, ThumbIcon } from './art/icons';

/** Appunti di un giocatore, a schede come la cronaca segreta: una per ogni notte e ogni giorno. */
export function Notes({ notes, isOut, compact = false }: { notes: readonly Note[]; isOut: (id: string) => boolean; compact?: boolean }) {
  const sections: { k: Note['k']; n: number; rows: Note[] }[] = [];
  for (const x of notes) {
    const last = sections.find((s) => s.k === x.k && s.n === x.n);
    if (last) last.rows.push(x);
    else sections.push({ k: x.k, n: x.n, rows: [x] });
  }
  return (
    <div className={`chronicle my-notes${compact ? ' compact' : ''}`}>
      {sections.map((s) => (
        <section key={`${s.k}${s.n}`} className={`cr-card cr-${s.k}`}>
          <h4>
            {s.k === 'notte' ? <MoonIcon size={18} /> : <SunIcon size={18} />}
            {s.k === 'notte' ? `Notte ${s.n}` : `Giorno ${s.n}`}
          </h4>
          <ul>
            {s.rows.map((r, i) => (
              <li key={i} className="cr-row">
                <span className="cr-mark" aria-hidden="true">
                  {r.mark === 'voto' ? <ThumbIcon down size={20} /> : <RoleIcon role={r.mark} size={20} />}
                </span>
                <p>
                  {r.label}: <strong>{r.text}</strong>
                  {r.target && isOut(r.target) && <span className="muted small"> · fuori</span>}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
