import { type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useModal } from '../../ui/hooks';

/**
 * Finestra con una domanda. Se non ci sta tutta (tanti nomi, telefono piccolo, testo ingrandito) scorre intera,
 * pulsanti compresi.
 */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useModal();
  return createPortal(
    <dialog
      ref={dialog}
      className="restart-back"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <section className="card-panel restart-sheet">
        <h2>{title}</h2>
        {children}
      </section>
    </dialog>,
    document.querySelector('.app')!,
  );
}
