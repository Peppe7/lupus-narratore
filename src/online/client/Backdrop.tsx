import { memo, useEffect } from 'react';
import { useUniverse } from '../../ui/art/universe';

const MOODS = ['notte', 'giorno', 'sangue'] as const;

/** Paesaggio a tutto schermo: tre immagini sovrapposte che sfumano l'una nell'altra. */
export const Backdrop = memo(function Backdrop({ mode }: { mode: (typeof MOODS)[number] }) {
  const { chronicle } = useUniverse();
  useEffect(() => { document.title = `LUPUS! – ${chronicle}`; }, [chronicle]);
  return (
    <div className="backdrop" aria-hidden="true">
      {MOODS.map((m) => (
        <div key={m} className={`bd bd-${m}${m === mode ? ' on' : ''}`} />
      ))}
      <div className="bd-mist" />
      {mode !== 'giorno' && <Embers />}
    </div>
  );
});

export const Embers = memo(function Embers() {
  return (
    <div className="embers" aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => (
        <i key={i} style={{ left: (i * 43) % 100 + '%', bottom: (i * 17) % 43 + '%', animationDuration: 7 + i % 9 + 's', animationDelay: -(i * 3.7 % 14) + 's' }} />
      ))}
    </div>
  );
});
