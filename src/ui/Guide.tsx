import { useModal } from './hooks';
import { RulesScreen } from './screens/Info';

type Tab = 'faq' | 'regole';

export function Guide({ onClose, initial = 'regole', coins }: { onClose: () => void; initial?: Tab; coins?: boolean }) {
  const dialog = useModal();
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
