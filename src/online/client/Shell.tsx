import type { ReactNode } from 'react';
import type { UniverseId } from '../../logic';
import { MoonIcon } from '../../ui/art/icons';
import { UniverseContext } from '../../ui/art/universe';
import { useScrollTop } from '../../ui/hooks';
import { Backdrop } from './Backdrop';

export type SkyMode = 'notte' | 'giorno' | 'sangue';

/** Cornice di ogni pagina online: sfondo, barra in alto, contenuto. */
export function Shell({
  sky,
  top,
  universe = 'classico',
  scene = '',
  className = '',
  covered = false,
  after,
  children,
}: {
  sky: SkyMode;
  top?: ReactNode;
  universe?: UniverseId;
  /** Quando cambia, la pagina torna in cima. */
  scene?: string;
  className?: string;
  /** Lo schermo è coperto: il contenuto non va letto. */
  covered?: boolean;
  /** Sotto il contenuto, fuori dallo scorrimento. */
  after?: ReactNode;
  children: ReactNode;
}) {
  useScrollTop(scene);
  return (
    <UniverseContext.Provider value={universe}>
      <div className={`app online${className && ` ${className}`} theme-${sky}`} data-universe={universe}>
        <Backdrop mode={sky} />
        {top ?? (
          <header className="topbar">
            <span className="topbar-title">
              <MoonIcon size={20} /> LUPUS!
            </span>
          </header>
        )}
        <main className="main" aria-hidden={covered || undefined}>
          {children}
        </main>
        {after}
      </div>
    </UniverseContext.Provider>
  );
}
