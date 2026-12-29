import { createContext, useContext } from 'react';
import type { UniverseId } from '../../logic';
import { UNIVERSES, UNIVERSE_IDS, inUniverse, universeOf } from '../../logic';

/** Universo attivo: quello della partita in corso, altrimenti quello scelto per la prossima. */
export const UniverseContext = createContext<UniverseId>('classico');
export const useUniverse = () => universeOf(useContext(UniverseContext));

/** I testi con i nomi che i ruoli hanno nell'universo attivo. Non va usato su frasi che contengono nomi di chi gioca. */
export const useWords = () => {
  const { id } = useUniverse();
  return (text: string) => inUniverse(id, text);
};

/** Scelta dell'universo, con un'anteprima dei personaggi. */
export function UniversePicker({
  value,
  onChange,
  disabled = false,
}: {
  value: UniverseId;
  onChange: (id: UniverseId) => void;
  disabled?: boolean;
}) {
  return (
    <div className="uni-row" role="group" aria-label="Scegli la cronaca">
      {UNIVERSE_IDS.map(id => {
        const u = UNIVERSES[id];
        return (
          <button type="button" key={id} aria-pressed={value === id}
            className={`uni-card uni-${id}${value === id ? ' on' : ''}`}
            disabled={disabled} onClick={() => onChange(id)}>
            <span>{id === 'classico' ? 'Gioco base' : 'Espansione'}</span>
            <strong>{u.name}</strong>
          </button>
        );
      })}
    </div>
  );
}
