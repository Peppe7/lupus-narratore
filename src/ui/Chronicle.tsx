import { chronicle, type ChronicleMark, type ChronicleRow, type ChronicleSection, type LogEntry, type UniverseId } from '../logic';
import { CoinIcon, MoonIcon, RoleIcon, ScrollIcon, SkullIcon, SunIcon, ThumbIcon } from './art/icons';

function Mark({ mark }: { mark: ChronicleMark }) {
  switch (mark) {
    case 'monete':
      return <CoinIcon size={20} />;
    case 'alba':
      return <SunIcon size={20} />;
    case 'voto':
      return <ThumbIcon down size={20} />;
    case 'fine':
      return <ScrollIcon size={20} />;
    default:
      return <RoleIcon role={mark} size={20} />;
  }
}

/** Titoli, non persone: vogliono i due punti. */
const LABELS = new Set(['Sospetti', 'Votazione', 'Ballottaggio', 'Al ballottaggio', 'Parità', 'Voti truccati', 'Esito', 'Monete', 'Fine']);

/** Chi ha votato o indicato chi. `count`: quante persone per nome, da togliere dove i voti sono già contati (con il doppio voto non è lo stesso numero). */
export function VoteList({ votes, count = true }: { votes: NonNullable<LogEntry['votes']>; count?: boolean }) {
  return (
    <ul className="cr-votes">
      {votes.map((v) => (
        <li key={v.target ?? ''}>
          {v.target ? (
            <>
              <strong>{v.target}</strong>{count && ` (${v.by.length})`}: {v.by.join(', ')}
            </>
          ) : (
            <span className="muted">Nessun nome: {v.by.join(', ')}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function Row({ r }: { r: ChronicleRow }) {
  return (
    <li className={`cr-row${r.tone ? ` cr-${r.tone}` : ''}`}>
      <span className="cr-mark" aria-hidden="true">
        {r.tone === 'morte' ? <SkullIcon size={20} /> : <Mark mark={r.mark} />}
      </span>
      <div>
        <p>
          <strong>
            {r.who}
            {LABELS.has(r.who) && !r.votes && ':'}
          </strong>{' '}
          {r.votes ? <span className="muted small">{r.mark === 'voto' ? 'nome votato: da chi' : 'nome indicato: da chi'}</span> : r.text}
        </p>
        {r.votes && <VoteList votes={r.votes} />}
      </div>
    </li>
  );
}

/** Una notte o un giorno: prima le scelte, poi com'è finita. */
export function ChronicleCard({ section: s }: { section: ChronicleSection }) {
  return (
    <section className={`cr-card cr-${s.kind}`}>
      <h4>
        {s.kind === 'notte' ? <MoonIcon size={18} /> : <SunIcon size={18} />}
        {s.kind === 'notte' ? `Notte ${s.n}` : `Giorno ${s.n}`}
      </h4>
      {s.rows.length > 0 && (
        <ul>
          {s.rows.map((r, i) => (
            <Row key={i} r={r} />
          ))}
        </ul>
      )}
      {s.outcome.length > 0 && (
        <ul className="cr-outcome" aria-label="Com’è finita">
          {s.outcome.map((r, i) => (
            <Row key={i} r={r} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Cronaca segreta: una scheda per ogni notte e ogni giorno. */
export function Chronicle({ log, universe }: { log: readonly LogEntry[]; universe?: UniverseId }) {
  const sections = chronicle(log, universe);
  if (!sections.length) return <p className="muted small">Ancora niente da raccontare.</p>;
  return (
    <div className="chronicle">
      {sections.map((s) => (
        <ChronicleCard key={`${s.kind}${s.n}`} section={s} />
      ))}
    </div>
  );
}
