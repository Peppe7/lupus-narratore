import { useState } from 'react';
import { inUniverse, onCard, roleInfo, type Role } from '../../logic';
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

/** I ruoli distribuiti in questa partita e cosa fanno. Mai di chi sono, né quali sono già usciti. */
export function RolesInPlay({ view, open = false }: { view: RoomView; open?: boolean }) {
  const { roles } = view.game!;
  const { id } = useUniverse();
  const [shown, setShown] = useState<Role | null>(null);
  if (!roles?.length) return null;
  const { coins = true, falseTrail = true } = view.config;
  return (
    <details className="roles-in-play" open={open}>
      <summary>Ruoli in partita ({roles.length})</summary>
      <ul>
        {roles.map((r) => (
          <li key={r.role}>
            <button type="button" onClick={() => setShown(r.role)}>
              <RoleIcon role={r.role} size={22} />
              <span>
                <strong>{onCard(id, r.role).name}</strong>
                <small>{inUniverse(id, ROLE_TEXT[r.role])}</small>
              </span>
              <em>{r.n ? `×${r.n}` : 'per chi esce'}</em>
            </button>
          </li>
        ))}
      </ul>
      <p className="muted small">Tocca un ruolo per leggere cosa fa. L’elenco non cambia quando qualcuno esce.</p>
      {shown && (
        <Sheet title={onCard(id, shown).name} onClose={() => setShown(null)}>
          <div className="role-open">
            <ZoomCard role={shown} width={120} />
            <p>{roleInfo(shown, coins, id, falseTrail).power}</p>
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
