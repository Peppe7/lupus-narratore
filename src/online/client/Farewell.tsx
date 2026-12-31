import { useState } from 'react';
import { createPortal } from 'react-dom';
import { pick, type UniverseId } from '../../logic';
import { RoleIcon, SkullIcon } from '../../ui/art/icons';
import { useModal } from '../../ui/hooks';
import { local } from '../../ui/safeStorage';
import type { Me, RoomView } from '../protocol';
import { Embers } from './Backdrop';
import { GhostCard, TornCard } from './Cards';
import { guestKey } from './connection';

type Out = NonNullable<Me['out']>;

/** L'addio a chi esce, di notte o di giorno. Di notte non dice mai come: non lo sa nessuno. */
const WORDS: Record<UniverseId, Record<Out['phase'], readonly string[]>> = {
  classico: {
    notte: ['All’alba la tua finestra è rimasta chiusa.', 'Il gallo ha cantato, ma non per te.', 'A colazione la tua sedia è vuota.'],
    giorno: ['La piazza ha fatto il tuo nome.', 'Le torce si sono girate verso di te.', 'Valigia pronta, porta chiusa. Il villaggio va avanti.'],
  },
  harrypotter: {
    notte: ['La tua candela si è spenta senza vento.', 'All’appello il tuo mantello è rimasto appeso.', 'Il tuo ritratto è già sulla parete del castello.'],
    giorno: ['Le bacchette puntavano tutte verso di te.', 'Il cancello del castello si chiude alle tue spalle.', 'Hai riconsegnato la bacchetta.'],
  },
  pirati: {
    notte: ['All’alba la tua amaca dondola vuota.', 'Il mare si è preso un’altra storia: la tua.', 'All’appello, dal tuo posto non risponde nessuno.'],
    giorno: ['Un giro sull’asse, e buon bagno.', 'La ciurma ha fatto il tuo nome.', 'La nave riparte. Tu no.'],
  },
};

const when = (out: Out) => (out.phase === 'notte' ? `Notte ${out.n}` : `Giorno ${out.n}${out.vote ? ' · al voto' : ''}`);
/** Le notti passate restando in gioco. */
const lasted = (out: Out) => {
  const n = out.phase === 'notte' ? out.n - 1 : out.n;
  return n === 0 ? 'Fuori già dalla prima notte' : n === 1 ? 'Hai resistito una notte' : `Hai resistito ${n} notti`;
};

/** Da fuori, in ogni momento della partita: una riga che dice com'è andata, e al fantasma cosa gli resta da fare. */
export function OutPlaque({ view, table }: { view: RoomView; table: boolean }) {
  const { ghost, out } = view.me;
  return (
    <section className="out-plaque" aria-label="Sei fuori dal gioco">
      {ghost ? <RoleIcon role="fantasma" size={30} /> : <SkullIcon size={30} />}
      <div>
        <strong>{ghost ? 'Sei un fantasma' : 'Sei fuori'}</strong>
        {out && <span>{when(out)} · {lasted(out).toLowerCase()}</span>}
        {ghost && <span>{table ? 'Apri gli occhi quando chi narra chiama i fantasmi, e indica chi spaventare.' : 'Ogni notte scegli chi spaventare.'}</span>}
      </div>
    </section>
  );
}

const KEY_SEEN = guestKey('lupus.online.addio');

/** Il momento in cui si esce, a tutto schermo. Una volta sola: chi ricarica la pagina non lo rivede, chi torna in vita ed esce di nuovo sì. */
export function Farewell({ view }: { view: RoomView }) {
  const { out } = view.me;
  const { id } = view.game!;
  const key = out ? `${id}|${out.phase}|${out.n}` : null;
  const [seen, setSeen] = useState(() => local.get(KEY_SEEN));
  if (!out || seen === key) return null;
  return (
    <FarewellScene
      key={key}
      view={view}
      out={out}
      onClose={() => {
        local.set(KEY_SEEN, key!);
        setSeen(key);
      }}
    />
  );
}

function FarewellScene({ view, out, onClose }: { view: RoomView; out: Out; onClose: () => void }) {
  const dialog = useModal();
  const { ghost } = view.me;
  const left = view.game!.players.filter((p) => p.alive).length;
  return createPortal(
    <dialog
      ref={dialog}
      className={`farewell fw-${out.phase}`}
      aria-label={ghost ? 'Sei un fantasma' : 'Sei fuori'}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <Embers />
      <div className="fw-body">
        {ghost ? <GhostCard /> : <TornCard />}
        <p className="fw-when">{when(out)}</p>
        <h2>{ghost ? 'Sei un fantasma' : 'Sei fuori'}</h2>
        <p className="fw-words">{pick(`addio|${view.game!.id}|${out.phase}${out.n}`, WORDS[view.config.universe][out.phase])}</p>
        <p className="fw-facts">
          {lasted(out)}. {left === 1 ? 'Ne resta uno in gioco.' : `Restano in ${left}.`}
        </p>
        <button className="btn primary" onClick={onClose}>
          {ghost ? 'Vai a spaventare qualcuno' : 'Guarda come va a finire'}
        </button>
      </div>
    </dialog>,
    document.querySelector('.app')!,
  );
}
