import { chronicle, type GameRecord } from '../logic';
import { MoonIcon, RoleIcon, SunIcon } from './art/icons';
import './night-recap.css';

/** Solo dai record conclusi. La cronaca completa, inclusi i singoli voti, rimane a parte. */
export function NightRecap({ record }: { record: GameRecord }) {
  const sections = chronicle(record.log);
  if (!sections.some((s) => s.kind === 'notte')) return null;
  return (
    <section className="night-recap">
      <h2>Notte per notte</h2>
      {sections.map((night, i) => {
        if (night.kind !== 'notte') return null;
        const day = sections[i + 1];
        const dawn = night.outcome.filter((r) => r.mark === 'alba');
        const vote = day?.kind === 'giorno' && day.n === night.n && day.outcome.find((r) => r.mark === 'voto');
        return (
          <details key={night.n} open={i === 0}>
            <summary>
              <span className="nr-number"><MoonIcon size={16} /> {night.n}</span>
              <span>
                {dawn.length ? dawn.map((r, j) => (
                  <span className={r.tone} key={j}><b>{r.who}</b> {r.text}</span>
                )) : 'Nessuna vittima'}
              </span>
            </summary>
            <div className="nr-decisions">
              {night.rows.map(({ mark, who, text }, j) =>
                mark === 'cittadino' || mark === 'monete' || mark === 'alba' || mark === 'fine' || mark === 'voto' ? null : (
                  <div key={j}>
                    <RoleIcon role={mark} size={20} />
                    <span><b>{who}</b> {text}</span>
                  </div>
                )
              )}
              {vote && (
                <div className="nr-vote">
                  <SunIcon size={20} />
                  <span><b>Al voto</b> · {vote.tone === 'morte' ? `${vote.who} lascia il gioco` : vote.text}</span>
                </div>
              )}
            </div>
          </details>
        );
      })}
    </section>
  );
}
