import { useEffect, useState } from 'react';
import { RolesScreen, RulesScreen } from './screens/Info';

/** Ruoli e regolamento sopra la schermata in cui si è, senza perderla. */
export function Guide({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<'ruoli' | 'regole'>('ruoli');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="guide" role="dialog" aria-modal="true" aria-label="Ruoli e regole">
      <div className="guide-bar">
        <div className="seg" role="radiogroup" aria-label="Sezione">
          {(['ruoli', 'regole'] as const).map((t) => (
            <button key={t} className={`seg-btn${tab === t ? ' sel' : ''}`} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t === 'ruoli' ? 'Ruoli' : 'Regole'}
            </button>
          ))}
        </div>
        <button className="btn small" onClick={onClose}>
          Chiudi
        </button>
      </div>
      <div className="guide-body">{tab === 'ruoli' ? <RolesScreen /> : <RulesScreen />}</div>
    </div>
  );
}
