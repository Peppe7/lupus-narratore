import { useModal } from './hooks';
import { RulesScreen, type GuideTab } from './screens/Info';

export function Guide({ onClose, ...guide }: { onClose: () => void; initial?: GuideTab; coins?: boolean; trail?: boolean }) {
  const dialog = useModal();
  return (
    <dialog className="guide" ref={dialog} onCancel={onClose} aria-label="Ruoli e regole">
      <div className="guide-bar">
        <strong>Ruoli e regole</strong>
        <button className="btn small" onClick={onClose}>Chiudi</button>
      </div>
      <div className="guide-body"><RulesScreen {...guide} /></div>
    </dialog>
  );
}
