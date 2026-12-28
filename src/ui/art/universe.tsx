import { Children, cloneElement, createContext, isValidElement, useContext, useEffect, useRef, type ReactNode } from 'react';
import type { UniverseId } from '../../logic';
import { UNIVERSES, UNIVERSE_IDS, inUniverse, universeOf } from '../../logic';
import { RoleScene } from './RoleCard';

/** Universo attivo: quello della partita in corso, altrimenti quello scelto per la prossima. */
export const UniverseContext = createContext<UniverseId>('classico');
export const useUniverse = () => universeOf(useContext(UniverseContext));

/** I testi con i nomi che i ruoli hanno nell'universo attivo. Non va usato su frasi che contengono nomi di chi gioca. */
export const useWords = () => {
  const { id } = useUniverse();
  return (text: string) => inUniverse(id, text);
};

const reword = (node: ReactNode, w: (text: string) => string): ReactNode =>
  Children.map(node, (c) => {
    if (typeof c === 'string') return w(c);
    return isValidElement<{ children?: ReactNode }>(c) && c.props.children ? cloneElement(c, undefined, reword(c.props.children, w)) : c;
  });

/** Una pagina di testo con i nomi dell'universo attivo: cambia tutto quello che c'è scritto dentro. */
export function Worded({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={className}>{reword(children, useWords())}</div>;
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
