import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Finestra con una domanda, sopra tutto il resto. Il dialogo nativo tiene il fuoco al suo interno e lo restituisce
 * chiudendosi; se non ci sta tutta (tanti nomi, telefono piccolo, testo ingrandito) scorre intera, pulsanti compresi.
 */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    // Il pulsante che la finestra vuole già scelto (autoFocus): aprendosi il dialogo sceglierebbe il primo.
    const first = document.activeElement;
    node.showModal();
    if (first instanceof HTMLElement && node.contains(first)) first.focus();
    return () => node.close();
  }, []);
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
