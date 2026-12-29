import { useEffect, useState } from 'react';
import type { ClientMsg, RoomView } from '../protocol';
import { Sheet } from './Sheet';
import './room-controls.css';

/** Tutti gli altri sono usciti: se esce anche questa persona la stanza si cancella. */
export const isLastHere = (view: RoomView) => !view.members.some((m) => !m.bot && !m.left && m.id !== view.me.id);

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
        Alla scadenza chi tace si astiene. Per le mosse obbligatorie il gioco sorteggia un bersaglio valido.
        Se i lupi non confermano sceglie fra le vittime proposte, o fra quelle possibili se non ci sono proposte.
        I poteri facoltativi restano disponibili.
      </p>
      <label>
        <input type="checkbox" disabled={!me.manages} checked={!!config.antiStall}
          onChange={(e) => send({ t: 'config', config: { antiStall: e.target.checked } })} />
        Accelera in caso di stallo
      </label>
      <p className="muted small">
        Dopo due cicli senza eliminazioni, se nessuno muore di notte si vota entro un minuto anche con il Narratore Remoto.
        Il ballottaggio decisivo al terzo giorno senza morti né risurrezioni vale anche con questa opzione disattivata.
      </p>
    </details>
  );
}

export function SessionActions({ view, send }: Props) {
  const { me, game } = view;
  const [closing, setClosing] = useState(false);
  const [stopping, setStopping] = useState(false);
  const canStop = me.narrator && game && game.phase !== 'fine';
  if (!me.host && !canStop) return null;
  return (
    <div className="room-tools">
      {canStop && <button type="button" className="btn small" onClick={() => setStopping(true)}>Termina partita</button>}
      {canStop && stopping && (
        <Sheet title="Terminare la partita?" onClose={() => setStopping(false)}>
          <p className="muted">Si interrompe subito per tutti e tornate in sala d’attesa. Non c’è un vincitore e la partita non va nello storico.</p>
          <button className="btn primary wide" onClick={() => { setStopping(false); send({ t: 'restart', to: 'sala' }); }}>Termina per tutti</button>
          <button className="btn ghost wide" autoFocus onClick={() => setStopping(false)}>Continua la partita</button>
        </Sheet>
      )}
      {me.host && <button type="button" className="btn ghost small" onClick={() => setClosing(true)}>Chiudi stanza</button>}
      {me.host && closing && (
        <Sheet title="Chiudere la stanza per tutti?" onClose={() => setClosing(false)}>
          <p className="muted">Tutti usciranno e il codice non sarà più valido. {game && game.phase !== 'fine' && 'La partita in corso andrà persa.'}</p>
          <button className="btn primary wide" onClick={() => { setClosing(false); send({ t: 'closeRoom' }); }}>Chiudi per tutti</button>
          <button className="btn ghost wide" autoFocus onClick={() => setClosing(false)}>Annulla</button>
        </Sheet>
      )}
    </div>
  );
}

export function RoomControls({ view, send, offset, onLeave }: Props & { offset: number; onLeave: () => void }) {
  const g = view.game!;
  const { me } = view;
  const { paused, endPoll, deadline } = g;
  const [confirm, setConfirm] = useState<'interrompi' | 'esci' | null>(null);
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
  // Al tavolo conduce chi narra: finché c'è, sugli altri telefoni resta solo l'uscita.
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
      {view.config.mode === 'remoto' && g.autoNarrating && <span>Narratore automatico fino al rientro di chi narra.</span>}
      <details onToggle={(e) => !e.currentTarget.open && setConfirm(null)}>
        <summary>{!manages ? 'Esci' : acting ? 'Gestione temporanea' : 'Gestisci stanza'}</summary>
        <div className="control-actions">
          {manages && !confirm && (
            <>
              {!table && (
                <button type="button" className="btn small" onClick={() => send({ t: 'pause', paused: !paused })}>
                  {paused ? 'Riprendi partita' : 'Pausa per tutti'}
                </button>
              )}
              {!table && !paused && g.day?.step === 'discussione' && !g.shortDiscussion && !me.narrator &&
                <button className="btn small" onClick={() => send({ t: 'timer', action: 'add' })}>+1 min di discussione</button>}
              {!endPoll && !me.narrator && <button className="btn ghost small" onClick={() => setConfirm('interrompi')}>Proponi di interrompere</button>}
              <button className="btn ghost small" onClick={() => setConfirm('esci')}>Esci dalla partita</button>
            </>
          )}
          {confirm === 'interrompi' && !endPoll && (
            <>
              <p>Se la maggioranza accetta, tornate in sala senza salvare questa partita. La tua proposta conta come un sì.</p>
              <button className="btn small" onClick={() => { setConfirm(null); send({ t: 'endPoll' }); }}>Conferma proposta</button>
              <button className="btn ghost small" onClick={() => setConfirm(null)}>Annulla</button>
            </>
          )}
          {(confirm === 'esci' || !manages) && (
            <>
              {isLastHere(view) ? (
                <p>Al tavolo non c’è nessun’altra persona: se esci, la stanza e la partita si cancellano.</p>
              ) : (
                <p>
                  {table
                    ? me.narrator ? 'Senza di te la partita resta ferma.' : 'La partita continua: il tuo posto resta tuo.'
                    : me.narrator ? 'Da qui continua il narratore automatico.' : me.alive ? 'Un bot gioca al tuo posto.' : 'La partita continua senza di te.'}{' '}
                  Finché si gioca puoi rientrare da questo dispositivo.
                </p>
              )}
              <button className="btn small" onClick={onLeave}>Esci dalla partita</button>
              {manages && <button className="btn ghost small" onClick={() => setConfirm(null)}>Annulla</button>}
            </>
          )}
        </div>
      </details>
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
            {m.name} · {m.left ? 'ha lasciato la partita' : m.substitute ? 'bot fino al rientro' : 'disconnesso'}
            {!m.substitute && !m.narrator && me.manages && (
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
