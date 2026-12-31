import { RoleCard } from '../../ui/art/RoleCard';
import type { NightStep } from '../../logic';
import { calledRole } from '../narration';
import './cards.css';

/** Il dorso di una carta, quello dell'universo in cui si gioca. */
export const CardBack = ({ className = '' }: { className?: string }) => (
  <span className={`card-back ${className}`}>
    <span>LUPUS!</span>
  </span>
);

/** La carta di chi è uscito: il dorso strappato in due. Coperta, perché il ruolo resta segreto fino alla fine. */
export const TornCard = () => (
  <span className="torn" aria-hidden="true">
    <CardBack />
    <CardBack />
  </span>
);

/**
 * La carta chiamata adesso, che segue la chiamata pubblica e non dice chi è vivo. Quando non tocca a un ruolo resta il dorso.
 * `turning`: si gira arrivando, mentre il narratore chiama.
 */
export function NightCard({ step, turning = false }: { step: NightStep; turning?: boolean }) {
  const role = calledRole(step);
  return (
    <div key={step} className={`night-card${turning ? ' turning' : ''}`} aria-hidden="true">
      <div className="orbit" />
      <div className="nc-float">
        {role ? (
          <div className="nc-turn">
            <div className="nc-face">
              <RoleCard role={role} width={190} />
            </div>
            <CardBack />
          </div>
        ) : (
          <CardBack />
        )}
      </div>
    </div>
  );
}
