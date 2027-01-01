import { useState } from 'react';
import { inUniverse, onCard, roleInfo, type Role, type RoleTally } from '../../logic';
import { Sheet } from '../../ui/Sheet';
import { RoleIcon } from '../../ui/art/icons';
import { ZoomCard } from '../../ui/art/ZoomCard';
import { useUniverse } from '../../ui/art/universe';
import { ROLE_TEXT } from '../../ui/screens/shared';
import type { RoomView } from '../protocol';

/** Limiti e casi particolari di un ruolo. */
export function RoleSheet({ role, coins, trail }: { role: Role; coins: boolean; trail: boolean }) {
  const { limits, special } = roleInfo(role, coins, useUniverse().id, trail);
  return (
    <div className="role-sheet small">
      {([['Limiti', limits], ['Casi particolari', special]] as const).map(([title, lines]) => lines.length > 0 && (
        <section key={title}>
          <h3>{title}</h3>
          <ul>{lines.map((t) => <li key={t}>{t}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}

function stateOf({ n, alive }: RoleTally): string {
  if (!n) return 'per chi esce';
  if (n === 1) return alive ? 'in gioco' : 'fuori';
  return alive === n ? `${n} in gioco` : alive ? `${alive} in gioco, ${n - alive} fuori` : `${n} fuori`;
}

/** I ruoli di questa partita: quali sono ancora in gioco, quali sono fuori e cosa fanno. Mai di chi sono. */
export function RolesInPlay({ view, open = false }: { view: RoomView; open?: boolean }) {
  const { roles } = view.game!;
  const { id } = useUniverse();
  const [shown, setShown] = useState<Role | null>(null);
  if (!roles?.length) return null;
  const { coins = true, falseTrail = true } = view.config;
  const alive = roles.reduce((n, r) => n + r.alive, 0);
  const all = roles.reduce((n, r) => n + r.n, 0);
  const tally = roles.find((r) => r.role === shown);
  return (
    <details className="roles-in-play" open={open}>
      <summary>Ruoli in partita ({alive === all ? `${all} in gioco` : `${alive} in gioco, ${all - alive} fuori`})</summary>
      <ul>
        {roles.map((r) => (
          <li key={r.role} className={r.n && !r.alive ? 'dead' : ''}>
            <button type="button" onClick={() => setShown(r.role)}>
              <RoleIcon role={r.role} size={22} />
              <span>
                <strong>{onCard(id, r.role).name}</strong>
                <small>{inUniverse(id, ROLE_TEXT[r.role])}</small>
              </span>
              <em>{stateOf(r)}</em>
            </button>
          </li>
        ))}
      </ul>
      <p className="muted small">Tocca un ruolo per leggere cosa fa. Chi si trasforma resta segnato con la carta che ha ricevuto.</p>
      {shown && (
        <Sheet title={onCard(id, shown).name} onClose={() => setShown(null)}>
          <div className="role-open">
            <ZoomCard role={shown} width={120} />
            <div>
              {tally && <p className="role-open-state">{stateOf(tally)}</p>}
              <p>{roleInfo(shown, coins, id, falseTrail).power}</p>
            </div>
          </div>
          <RoleSheet role={shown} coins={coins} trail={falseTrail} />
          <button className="btn wide" onClick={() => setShown(null)}>
            Chiudi
          </button>
        </Sheet>
      )}
    </details>
  );
}
