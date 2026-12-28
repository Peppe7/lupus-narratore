import { useState } from 'react';
import { NARRATOR_PATH, ONLINE_PATH } from '../links';
import { BookIcon } from '../ui/art/icons';
import { RoleCard } from '../ui/art/RoleCard';
import { lastRoom } from '../online/client/connection';
import { UniversePicker } from '../ui/art/universe';
import { loadSettings, saveSettings } from '../ui/storage';
import { universeOf } from '../logic';
import { Guide } from '../ui/Guide';
import { useOwner } from '../online/client/owner';
import { OfflineStatus } from '../ui/OfflineStatus';
import { Forest } from './Forest';
import { MaintenanceSwitch } from './Maintenance';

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

export function Landing() {
  const [guide, setGuide] = useState<'faq' | 'regole' | null>(null);
  const [book, setBook] = useState(() => universeOf(loadSettings().universe));
  const owner = useOwner();
  const room = lastRoom();
  return (
    <Forest universe={book.id} after={guide && <Guide initial={guide} onClose={() => setGuide(null)} />}>
      <UniversePicker value={book.id} onChange={(universe) => {
        setBook(universeOf(universe));
        saveSettings({ ...loadSettings(), universe });
      }} />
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
        <button onClick={() => setGuide('regole')}>
          <span aria-hidden="true" className="mini-deck">
            {(['veggente', 'tenente', 'lupo'] as const).map(role => <RoleCard key={role} role={role} width={34} />)}
          </span>
          Regole e ruoli
        </button>
        <button onClick={() => setGuide('faq')}><BookIcon size={28} /> FAQ</button>
      </div>
      <OfflineStatus />
      {owner && (
        <section className="owner-panel" aria-label="Solo per te">
          <MaintenanceSwitch />
          <p className="muted small">Puoi anche fermare o ricominciare le partite in corso con il tasto ↻.</p>
        </section>
      )}
    </Forest>
  );
}
