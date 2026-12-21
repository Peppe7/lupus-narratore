import { memo } from 'react';

const MOODS = ['notte', 'giorno', 'sangue'] as const;

/** Paesaggio a tutto schermo: tre immagini sovrapposte che sfumano l'una nell'altra. */
export const Backdrop = memo(function Backdrop({ mode }: { mode: (typeof MOODS)[number] }) {
  return (
    <div className="backdrop" aria-hidden="true">
      {MOODS.map((m) => (
        <div key={m} className={`bd bd-${m}${m === mode ? ' on' : ''}`} />
      ))}
      <div className="bd-mist" />
    </div>
  );
});
