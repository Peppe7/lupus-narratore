import { useState } from 'react';
import { NARRATOR_PATH, ONLINE_PATH } from '../links';
import { RoleScene } from '../ui/art/RoleCard';
import { MoonIcon } from '../ui/art/icons';
import { UniverseContext } from '../ui/art/universe';
import { lastRoom } from '../online/client/connection';
import { Backdrop } from '../online/client/Backdrop';
import { Entry } from '../ui/Entry';
import { Guide } from '../ui/Guide';

/** Prima pagina: come giocate? */
export function Landing({ owner }: { owner: boolean }) {
  const [guide, setGuide] = useState(false);
  const room = lastRoom();
  return (
    <UniverseContext.Provider value="classico">
      <div className="app online theme-notte" data-universe="classico">
        <Backdrop mode="notte" />
        <header className="topbar">
          <span className="topbar-title">
            <MoonIcon size={20} /> Lupus
          </span>
        </header>
        <main className="main">
          <Entry title="Lupi e villaggio" text="Stesse regole, stessi ruoli, stessi universi: cambia solo dove siete.">
            {owner && <p className="muted small">Dispositivo riconosciuto: qui puoi ricominciare le partite online in corso con il narratore automatico (pulsante ↻).</p>}
            {room && (
              <a className="btn primary big wide return-room" href={`/?s=${room}`}>
                Torna nella stanza {room}
              </a>
            )}
            <h2 className="choice-title">Come giocate?</h2>
            <nav className="choices" aria-label="Come giocate">
              <a className="choice" href={NARRATOR_PATH}>
                <RoleScene role="tenente" width={64} />
                <span>
                  <strong>Siamo insieme</strong>
                  <span className="choice-name">Assistente narratore</span>
                  <span className="small">Un solo telefono, a chi narra: guida la notte passo per passo. Funziona anche senza rete.</span>
                </span>
              </a>
              <a className="choice" href={ONLINE_PATH}>
                <RoleScene role="lupo" width={64} />
                <span>
                  <strong>Siamo lontani</strong>
                  <span className="choice-name">Gioco online</span>
                  <span className="small">Ognuno dal suo schermo, con narratore vero o automatico. La voce resta su Discord.</span>
                </span>
              </a>
            </nav>
            <button className="btn ghost wide" onClick={() => setGuide(true)}>
              Ruoli e regole
            </button>
          </Entry>
        </main>
        {guide && <Guide onClose={() => setGuide(false)} />}
      </div>
    </UniverseContext.Provider>
  );
}
