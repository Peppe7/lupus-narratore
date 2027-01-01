import { useEffect, useState } from 'react';
import { listNames } from '../../logic';
import { Sheet } from '../../ui/Sheet';
import type { MemberView, RoomView } from '../protocol';

/** Manda il link della stanza. Dove non si può né condividere né copiare, lo mostra da copiare a mano. */
export function ShareRoom({ code, label, text }: { code: string; label: string; text: string }) {
  const link = `${location.origin}/?s=${code}`;
  const [copied, setCopied] = useState(false);
  const [manualLink, setManualLink] = useState(false);
  const share = async () => {
    const message = `${text} Stanza ${code}: ${link}`;
    try {
      if (navigator.share) await navigator.share({ text: message });
      else {
        await navigator.clipboard.writeText(message);
        setCopied(true);
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setManualLink(true);
    }
  };
  return (
    <>
      <button className="btn wide" onClick={share}>
        {copied ? 'Link copiato ✓' : label}
      </button>
      {manualLink && <input aria-label="Link di invito da copiare" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />}
    </>
  );
}

const since = (m: MemberView, now: number) => {
  const minutes = Math.floor((now - (m.offlineSince ?? now)) / 60_000);
  return minutes < 1 ? 'non in linea' : minutes < 60 ? `non in linea da ${minutes} min` : 'non in linea da più di un’ora';
};

/**
 * A partita in corso, sotto la barra in alto e in ogni scheda: chi è in linea e il codice da dire a chi deve rientrare.
 * Lo vede chi narra al tavolo, o chi gestisce la stanza con il Narratore Automatico.
 */
export function Presence({ view, offset }: { view: RoomView; offset: number }) {
  const [open, setOpen] = useState(false);
  const people = view.members.filter((m) => !m.bot && m.id !== view.me.id);
  const away = people.filter((m) => !m.online);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!open || !away.length) return;
    const t = window.setInterval(() => tick((n) => n + 1), 10_000);
    return () => window.clearInterval(t);
  }, [open, away.length]);
  const now = Date.now() + offset;
  return (
    <>
      <button className={`presence${away.length ? ' missing' : ''}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className="dot" aria-hidden="true" />
        <span className="presence-who" role="status">
          {!people.length
            ? 'Nessun altro telefono'
            : !away.length
              ? 'Tutti in linea'
              : `Non in linea: ${listNames(away.map((m) => m.name))}`}
        </span>
        {people.length > 0 && <span className="presence-count" aria-label={`${people.length - away.length} in linea su ${people.length}`}>{people.length - away.length}/{people.length}</span>}
        <span className="presence-code">Codice <strong>{view.code}</strong></span>
      </button>
      {open && (
        <Sheet title="Chi è in linea" onClose={() => setOpen(false)}>
          <div className="room-code">
            <span className="muted small">Codice della stanza</span>
            <strong className="code">{view.code}</strong>
          </div>
          <p className="small">
            Chi è uscito apre <strong>{location.host}</strong>, tocca «Gioca online», scrive questo codice e lo stesso nome di prima: riprende
            il suo posto e la sua carta. Se usa un altro telefono, ti compare la richiesta da confermare.
          </p>
          <ShareRoom code={view.code} label="Manda il link per rientrare" text="Rientra in partita con lo stesso nome di prima." />
          <ul className="members">
            {[...away, ...people.filter((m) => m.online)].map((m) => (
              <li key={m.id} className={m.online ? '' : 'away'}>
                <span className={`dot${m.online ? ' on' : ''}`} />
                <span className="m-name">{m.name}</span>
                <span className="muted small">{m.online ? 'in linea' : since(m, now)}{m.substitute && ', gioca un bot'}</span>
              </li>
            ))}
          </ul>
          <button className="btn primary wide" autoFocus onClick={() => setOpen(false)}>Chiudi</button>
        </Sheet>
      )}
    </>
  );
}
