import { useEffect, useRef } from 'react';
import { RulesScreen } from './screens/Info';

type Tab = 'faq' | 'regole';

/** Il dialogo nativo tiene il focus nella guida e lo restituisce al pulsante di apertura. */
export function Guide({ onClose, initial = 'regole', coins }: { onClose: () => void; initial?: Tab; coins?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog className="guide" ref={dialog} onCancel={onClose} aria-label="Ruoli e regole">
      <div className="guide-bar">
        <strong>Guida al gioco</strong>
        <button className="btn small" onClick={onClose}>Chiudi</button>
      </div>
      <div className="guide-body"><RulesScreen coins={coins} initialFaq={initial === 'faq'} /></div>
    </dialog>
  );
}
