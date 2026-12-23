import { useState } from 'react';
import { NARRATOR_PATH, ONLINE_PATH } from '../links';
import { BookIcon } from '../ui/art/icons';
import { RoleCard } from '../ui/art/RoleCard';
import { UniverseContext } from '../ui/art/universe';
import { lastRoom } from '../online/client/connection';
import { Guide } from '../ui/Guide';
import { Embers } from '../online/client/Backdrop';
import { OfflineStatus } from '../ui/OfflineStatus';
import './landing.css';

function ModeIcon({ online }: { online?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {online ? (
        <>
          <circle cx="16" cy="16" r="13" />
          <ellipse cx="16" cy="16" rx="6" ry="13" />
          <path d="M3 16h26M6 8q10 6 20 0M6 24q10-6 20 0" />
        </>
      ) : (
        <>
          <circle cx="16" cy="11" r="5" />
          <path d="M7 27a9 8 0 0 1 18 0ZM7 7a4 4 0 0 0 0 8M7 18q-5 1-5 6h2M25 7a4 4 0 0 1 0 8M25 18q5 1 5 6h-2" />
        </>
      )}
    </svg>
  );
}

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

export function Landing({ owner }: { owner: boolean }) {
  const [guide, setGuide] = useState<'ruoli' | 'regole' | null>(null);
  const room = lastRoom();
  return (
    <UniverseContext.Provider value="classico">
      <div className="app theme-notte forest" data-universe="classico">
        <div className="forest-scene" aria-hidden="true"><div className="bd-mist" /><Embers /></div>
        <main className="gateway">
          <div className="portal">
            <div className="insignia">
              <MoonSeal />
              <h1>Lupus</h1>
              <p>Lupi e villaggio</p>
            </div>
            <nav className="paths" aria-label="Scegli come giocare">
              {room && <a className="rejoin" href={`/?s=${room}`}>Riprendi la stanza {room} →</a>}
              <a className="path online-path" href={ONLINE_PATH}>
                <ModeIcon online />
                <span><strong>Gioca online</strong><small>Crea una stanza o usa un codice</small></span>
              </a>
              <a className="path" href={NARRATOR_PATH}>
                <ModeIcon />
                <span><strong>Gioca al tavolo</strong><small>Un telefono per chi narra</small></span>
              </a>
            </nav>
            <div className="library">
              <button aria-label="I ruoli" onClick={() => setGuide('ruoli')}>
                <span aria-hidden="true" className="mini-deck">
                  {(['veggente', 'tenente', 'lupo'] as const).map(role => <RoleCard key={role} role={role} width={34} />)}
                </span>
                I ruoli
              </button>
              <button onClick={() => setGuide('regole')}><BookIcon size={28} /> Come si gioca</button>
            </div>
            <OfflineStatus />
            {owner && <p className="muted small">Puoi fermare o ricominciare le partite in corso con il tasto ↻.</p>}
          </div>
        </main>
        {guide && <Guide initial={guide} onClose={() => setGuide(null)} />}
      </div>
    </UniverseContext.Provider>
  );
}
