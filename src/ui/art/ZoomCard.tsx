import { useState } from 'react';
import { onCard, universeOf, type Role, type UniverseId } from '../../logic';
import { useModal } from '../hooks';
import { RoleCard } from './RoleCard';
import { cardPhoto } from './photos';
import { useUniverse } from './universe';
import './zoom.css';

/** La carta di un ruolo: un tocco apre l'illustrazione a tutto schermo. */
export function ZoomCard({ role, width, universe }: { role: Role; width: number; universe?: UniverseId }) {
  const active = useUniverse();
  const id = universe ?? active.id;
  const [open, setOpen] = useState(false);
  const { name } = onCard(id, role);
  return (
    <>
      <button type="button" className="zoom-card" aria-label={`${name}: apri l’immagine a tutto schermo`} onClick={() => setOpen(true)}>
        <RoleCard role={role} width={width} universe={id} />
      </button>
      {open && <FullCard role={role} id={id} onClose={() => setOpen(false)} />}
    </>
  );
}

function FullCard({ role, id, onClose }: { role: Role; id: UniverseId; onClose: () => void }) {
  const dialog = useModal();
  const photo = cardPhoto(id, role);
  const { name } = onCard(id, role);
  const character = universeOf(id).characters?.[role]?.name;
  return (
    <dialog
      ref={dialog}
      className="zoom-full"
      aria-label={name}
      onCancel={(e) => {
        // La guida è una finestra anche lei: il tasto Esc chiude solo l'immagine.
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      onClick={onClose}
    >
      {photo ? <img src={photo} alt={character ? `${name}: ${character}` : name} /> : <RoleCard role={role} width={300} universe={id} />}
      <button type="button" className="btn small" onClick={onClose}>Chiudi</button>
    </dialog>
  );
}
