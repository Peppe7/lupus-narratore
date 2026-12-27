import { useEffect, useRef, useState } from 'react';
import { RolesScreen, RulesScreen } from './screens/Info';

type Tab = 'ruoli' | 'regole';

/** Il dialogo nativo tiene il focus nella guida e lo restituisce al pulsante di apertura. */
export function Guide({ onClose, initial = 'ruoli', coins }: { onClose: () => void; initial?: Tab; coins?: boolean }) {
  const [tab, setTab] = useState<Tab>(initial);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog className="guide" ref={dialog} onCancel={onClose} aria-label="Ruoli e regole">
      <div className="guide-bar">
        <div className="seg" role="group" aria-label="Sezione">
          {(['ruoli', 'regole'] as const).map((t) => (
            <button key={t} className={`seg-btn${tab === t ? ' sel' : ''}`} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t === 'ruoli' ? 'Ruoli' : 'Regole'}
            </button>
          ))}
        </div>
        <button className="btn small" onClick={onClose}>Chiudi</button>
      </div>
      <div key={tab} className="guide-body">{tab === 'ruoli' ? <RolesScreen coins={coins} /> : <RulesScreen coins={coins} />}</div>
    </dialog>
  );
}
