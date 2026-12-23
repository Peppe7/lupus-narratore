import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Finestra con una domanda, sopra tutto il resto. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="restart-back" onClick={onClose}>
      <section className="card-panel restart-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        {children}
      </section>
    </div>,
    document.querySelector('.app')!,
  );
}
