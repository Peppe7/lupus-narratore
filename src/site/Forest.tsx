import { useEffect, type ReactNode } from 'react';
import { UNIVERSES, type UniverseId } from '../logic';
import { Embers } from '../online/client/Backdrop';
import { UniverseContext } from '../ui/art/universe';
import './landing.css';

function MoonSeal() {
  return (
    <svg className="moon-seal" viewBox="0 0 210 42" fill="currentColor" aria-hidden="true">
      <path d="M0 21l61-1v2zM210 21l-61-1v2zM64 21l4-4 4 4-4 4zm74 0 4-4 4 4-4 4z" />
      <path d="M88 10a11 11 0 1 0 0 22 15 15 0 0 1 0-22m34 0a11 11 0 1 1 0 22 15 15 0 0 0 0-22" />
      <circle cx="105" cy="21" r="14" stroke="currentColor" fill="none" />
      <path d="M105 0l2 18 7 3-7 2-2 19-2-19-7-2 7-3z" />
    </svg>
  );
}

/** Cornice della pagina iniziale e di quella di manutenzione: bosco, luna e titolo. */
export function Forest({ after, children, universe = 'classico' }: { universe?: UniverseId; after?: ReactNode; children: ReactNode }) {
  const book = UNIVERSES[universe];
  useEffect(() => { document.title = `LUPUS! – ${book.chronicle}`; }, [book]);
  return (
    <UniverseContext.Provider value={universe}>
      <div className="app theme-notte forest" data-universe={universe}>
        <div className="forest-scene" aria-hidden="true"><div className="bd-mist" /><Embers /></div>
        <main className="gateway">
          <div className="portal">
            <div className="insignia">
              <MoonSeal />
              <h1>LUPUS!</h1>
              <p>{book.chronicle}</p>
            </div>
            {children}
          </div>
        </main>
        {after}
      </div>
    </UniverseContext.Provider>
  );
}
