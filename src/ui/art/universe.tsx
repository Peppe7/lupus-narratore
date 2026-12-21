import { createContext, useContext, useEffect, useRef } from 'react';
import type { Role, UniverseId } from '../../logic';
import { ROLES, UNIVERSES, UNIVERSE_IDS, universeOf } from '../../logic';
import { RoleScene } from './RoleCard';

/** Universo attivo: quello della partita in corso, altrimenti quello scelto per la prossima. */
export const UniverseContext = createContext<UniverseId>('classico');
export const useUniverse = () => universeOf(useContext(UniverseContext));

/** Sottotitolo con il ruolo di gioco: serve solo dove il personaggio ha un altro nome. */
export function RoleHint({ role }: { role: Role }) {
  const u = useUniverse();
  if (u.id === 'classico') return null;
  return <span className="role-hint">{role === 'lupo' ? ROLES.lupo.plural : ROLES[role].name}</span>;
}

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
  const row = useRef<HTMLDivElement>(null);
  // Porta in vista la scelta attuale, senza muovere la pagina.
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('.uni-card.on');
    if (row.current && on) row.current.scrollLeft = on.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
  }, [value]);
  return (
    <div className="uni-row" ref={row} role="radiogroup" aria-label="Universo">
      {UNIVERSE_IDS.map((id) => {
        const u = UNIVERSES[id];
        return (
          <button
            key={id}
            role="radio"
            aria-checked={value === id}
            className={`uni-card uni-${id}${value === id ? ' on' : ''}`}
            disabled={disabled}
            onClick={() => onChange(id)}
          >
            <span className="uni-fan">
              {(['veggente', 'lupo', 'criceto'] as const).map((r) => (
                <RoleScene key={r} role={r} width={54} universe={id} />
              ))}
            </span>
            <strong>{u.name}</strong>
            <span className="uni-tag">{u.tagline}</span>
          </button>
        );
      })}
    </div>
  );
}
