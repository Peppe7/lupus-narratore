import { useEffect, useState } from 'react';
import type { ClientMsg, RoomView } from '../protocol';
import { Sheet } from '../../ui/Sheet';
import './room-controls.css';

type Props = { view: RoomView; send: (msg: ClientMsg) => boolean };

export function TimeSettings({ view, send }: Props) {
  const { config, me } = view;
  const factor = config.relaxed ? 2 : 1;
  return (
    <details className="time-settings">
      <summary>Tempi e recupero</summary>
      <label>
        <input type="checkbox" disabled={!me.manages} checked={!!config.relaxed}
          onChange={(e) => send({ t: 'config', config: { relaxed: e.target.checked } })} />
        Raddoppia i tempi di scelta
      </label>
      <p className="muted small">
        {30 * factor} s per le scelte notturne, {90 * factor} s per il branco, {45 * factor} s per ciascun voto.
        Alla scadenza chi non ha confermato una scelta si astiene. Per le mosse obbligatorie il gioco sorteggia un bersaglio valido.
        Se i lupi non confermano sceglie fra le vittime proposte, o fra quelle possibili se non ci sono proposte.
        I poteri facoltativi restano disponibili.
      </p>
      <label>
        <input type="checkbox" disabled={!me.manages} checked={!!config.antiStall}
          onChange={(e) => send({ t: 'config', config: { antiStall: e.target.checked } })} />
        Accelera in caso di stallo
      </label>
      <p className="muted small">
        Dopo due cicli senza eliminazioni, se nessuno muore di notte si vota entro un minuto.
        Il ballottaggio decisivo al terzo giorno senza morti né risurrezioni vale anche con questa opzione disattivata.
      </p>
    </details>
  );
}

/** Termina la partita, espelli una persona, chiudi la stanza: chi narra al tavolo, o l'host con il Narratore Automatico. */
export function SessionActions({ view, send }: Props) {
  const { me, game } = view;
  const [open, setOpen] = useState<'termina' | 'espelli' | 'chiudi' | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const table = view.config.mode === 'tavolo';
  const others = view.members.filter((m) => m.id !== me.id && (table || !m.bot));
  // Nel frattempo può non esserci più.
  const target = others.find((m) => m.id === picked);
  const close = () => {
    setOpen(null);
    setPicked(null);
  };
  const act = (msg: ClientMsg) => {
    close();
    send(msg);
  };
  if (!me.canStop && !me.canClose) return null;
  return (
    <div className="room-tools">
      {me.canStop && <button type="button" className="btn small" onClick={() => setOpen('termina')}>Termina partita</button>}
      {me.canStop && others.length > 0 && <button type="button" className="btn small" onClick={() => setOpen('espelli')}>Espelli un giocatore</button>}
      {me.canClose && <button type="button" className="btn ghost small" onClick={() => setOpen('chiudi')}>Chiudi stanza</button>}
      {me.canStop && open === 'termina' && (
        <Sheet title="Terminare la partita?" onClose={close}>
          <p className="muted">Si interrompe subito per tutti e tornate in sala d’attesa. Non c’è un vincitore e la partita non va nello storico.</p>
          <button className="btn primary wide" onClick={() => act({ t: 'restart', to: 'sala' })}>Termina per tutti</button>
          <button className="btn ghost wide" autoFocus onClick={close}>Continua la partita</button>
        </Sheet>
      )}
      {me.canStop && open === 'espelli' && !target && (
        <Sheet title="Chi vuoi espellere?" onClose={close}>
          <p className="muted">
            {table ? 'La persona lascia la partita e la stanza. Prima ti chiedo conferma.' : 'Un bot prende subito il suo posto. Prima ti chiedo conferma.'}
          </p>
          <div className="kick-list">
            {others.map((m) => (
              <button key={m.id} className="btn" onClick={() => setPicked(m.id)}>
                {m.name}
                {!m.online && <small className="muted"> · non collegato</small>}
              </button>
            ))}
          </div>
          <button className="btn ghost wide" autoFocus onClick={close}>Annulla</button>
        </Sheet>
      )}
      {me.canStop && open === 'espelli' && target && (
        <Sheet title={`Espellere ${target.name}?`} onClose={close}>
          <p className="muted">
            {table
              ? 'Esce subito dalla partita e la sua carta resta segreta. Non diventa un fantasma, non può tornare in vita e un eventuale legame di Cupido si scioglie. Non si può annullare.'
              : 'Un bot prende la sua carta e gioca al suo posto fino alla fine: la partita non si ferma. Non si può annullare.'}{' '}
            Finita la partita potrà rientrare con il codice della stanza.
          </p>
          <button className="btn primary wide" onClick={() => act({ t: 'kick', id: target.id })}>Espelli {target.name}</button>
          <button className="btn ghost wide" autoFocus onClick={() => setPicked(null)}>Scegli un’altra persona</button>
        </Sheet>
      )}
      {me.canClose && open === 'chiudi' && (
        <Sheet title="Chiudere la stanza per tutti?" onClose={close}>
          <p className="muted">Tutti usciranno e il codice non sarà più valido. {game && game.phase !== 'fine' && 'La partita in corso andrà persa.'}</p>
          <button className="btn primary wide" onClick={() => act({ t: 'closeRoom' })}>Chiudi per tutti</button>
          <button className="btn ghost wide" autoFocus onClick={close}>Annulla</button>
        </Sheet>
      )}
    </div>
  );
}

export function RoomControls({ view, send, offset }: Props & { offset: number }) {
  const g = view.game!;
  const { me } = view;
  const { paused, endPoll, deadline } = g;
  const [proposing, setProposing] = useState(false);
  const [, refresh] = useState(0);
  const away = view.members.filter((m) => !m.online && m.offlineSince != null);
  const running = !!(endPoll || away.length || deadline);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => refresh((x) => x + 1), 500);
    return () => window.clearInterval(timer);
  }, [running]);

  const now = Date.now() + offset;
  const left = (end: number) => Math.max(0, Math.ceil((end - now) / 1000));
  // Al tavolo i telefoni si spengono di continuo e nessun bot subentra: chi è scollegato non conta.
  const table = view.config.mode === 'tavolo';
  const missing = table ? [] : away.filter((m) => m.offlineSince! + 15_000 <= now);
  const voting = g.phase === 'giorno' && g.day?.step === 'voto';
  const voted = g.players.filter((p) => p.voted);
  const hasTime = !paused && deadline && now >= (g.openAt ?? 0);
  // Al tavolo conduce chi narra: finché c'è, la gestione temporanea non serve.
  const manages = me.manages && (!table || me.narrator || !view.members.some((m) => m.narrator && m.online));
  const acting = manages && !me.host;
  return (
    <section className="room-tools" aria-label="Stato della partita">
      {paused && <strong role="status">Partita in pausa</strong>}
      {hasTime && (
        <strong className={left(deadline) <= 10 ? 'urgent' : ''} role="timer">
          Tempo rimasto · {left(deadline)} s
        </strong>
      )}
      {g.shortDiscussion && <span>Due cicli senza eliminazioni. Si vota entro un minuto.</span>}
      {(manages || me.canClose) && (
        <details onToggle={(e) => !e.currentTarget.open && setProposing(false)}>
          <summary>{acting ? 'Gestione temporanea' : 'Gestisci stanza'}</summary>
          <div className="control-actions">
            {manages && !proposing && (
              <>
                {!table && (
                  <button type="button" className="btn small" onClick={() => send({ t: 'pause', paused: !paused })}>
                    {paused ? 'Riprendi partita' : 'Pausa per tutti'}
                  </button>
                )}
                {!table && !paused && g.day?.step === 'discussione' && !g.shortDiscussion &&
                  <button className="btn small" onClick={() => send({ t: 'timer', action: 'add' })}>+1 min di discussione</button>}
                {!endPoll && !me.canStop && <button className="btn ghost small" onClick={() => setProposing(true)}>Proponi di interrompere</button>}
              </>
            )}
            {proposing && !endPoll && (
              <>
                <p>Se la maggioranza accetta, tornate in sala senza salvare questa partita. La tua proposta conta come un sì.</p>
                <button className="btn small" onClick={() => { setProposing(false); send({ t: 'endPoll' }); }}>Conferma proposta</button>
                <button className="btn ghost small" onClick={() => setProposing(false)}>Annulla</button>
              </>
            )}
          </div>
          <SessionActions view={view} send={send} />
        </details>
      )}
      {voting && voted.length > 0 && (
        <details>
          <summary>Voti ricevuti · {voted.length}</summary>
          <p>{voted.map((p) => p.name).join(', ')}</p>
        </details>
      )}
      {missing.map((m) => {
        const remaining = left(m.offlineSince! + 60_000);
        return (
          <span key={m.id}>
            {m.name} · {m.substitute ? 'bot fino al rientro' : 'disconnesso'}
            {!m.substitute && me.manages && (
              remaining === 0
                ? <button className="btn small" onClick={() => send({ t: 'substitute', id: m.id })}>Attiva bot fino al rientro</button>
                : remaining <= 30 && <span> · Bot disponibile tra {remaining} s</span>
            )}
          </span>
        );
      })}
      {endPoll && (
        <div className="control-actions card-panel">
          <strong>Interrompere senza salvare e tornare in sala?</strong>
          <span>Servono {endPoll.required} sì. Ricevuti {endPoll.yes} · {left(endPoll.expires)} s</span>
          {[true, false].map((yes) => (
            <button key={String(yes)} className={endPoll.mine === yes ? 'btn primary small' : 'btn small'} aria-pressed={endPoll.mine === yes}
              onClick={() => send({ t: 'endVote', yes })}>{yes ? 'Sì, interrompi' : 'No, continua'}</button>
          ))}
        </div>
      )}
    </section>
  );
}
