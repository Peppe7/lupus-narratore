import { useRef, useState } from 'react';
import { UNIVERSES, UNIVERSE_IDS } from '../logic';
import { useUniverse } from './art/universe';
import { MAX_BYTES, MAX_SECONDS, useOwnMusic, type Moment, type OwnTrack } from './ownMusic';
import { removeOwnTrack, saveOwnTrack, unlockAudio, type Ambience } from './sounds';

const MOMENTS: [Moment, string][] = [
  ['notte', 'Notte'],
  ['giorno', 'Giorno'],
];

/** Scelta dei brani personali per ogni universo, con ascolto di prova. */
export function OwnMusicPanel({
  musicOn,
  preview,
  onPreview,
}: {
  musicOn: boolean;
  preview: Ambience | null;
  onPreview: (track: OwnTrack | null) => void;
}) {
  const own = useOwnMusic();
  const [id, setId] = useState(useUniverse().id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const target = useRef<OwnTrack>('classico-notte');

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await job();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Non sono riuscito a salvare il brano.');
    }
    setBusy(false);
  };

  return (
    <section className="card-panel">
      <h2>Musiche personali</h2>
      <p className="hint">
        Un tuo brano di notte e uno di giorno per ogni universo. Restano solo su questo dispositivo e suonano anche senza rete. Massimo{' '}
        {MAX_SECONDS / 60} minuti e {MAX_BYTES / 1024 / 1024} MB: l’ideale è 90 secondi.
      </p>
      <div className="row" role="group" aria-label="Universo delle musiche">
        {UNIVERSE_IDS.map((u) => (
          <button key={u} className={`btn small${id === u ? ' sel' : ''}`} aria-pressed={id === u} onClick={() => setId(u)}>
            {UNIVERSES[u].name}
          </button>
        ))}
      </div>
      {MOMENTS.map(([m, label]) => {
        const track: OwnTrack = `${id}-${m}`;
        const name = own[track];
        return (
          <div key={m} className="own-track">
            <p>
              <strong>{label}</strong> <span className="muted small">{name ?? 'musica dell’app'}</span>
            </p>
            <div className="row">
              <button
                className="btn ghost small"
                disabled={busy}
                aria-label={`${name ? 'Cambia' : 'Scegli'} il brano: ${UNIVERSES[id].name}, ${label}`}
                onClick={() => {
                  unlockAudio();
                  target.current = track;
                  input.current?.click();
                }}
              >
                {name ? 'Cambia' : 'Scegli file'}
              </button>
              {name && (
                <>
                  <button className="btn ghost small" disabled={busy} onClick={() => onPreview(preview === track ? null : track)}>
                    {preview === track ? 'Ferma' : 'Ascolta'}
                  </button>
                  <button
                    className="btn ghost small danger"
                    disabled={busy}
                    onClick={() => {
                      if (preview === track) onPreview(null);
                      void run(() => removeOwnTrack(track));
                    }}
                  >
                    Togli
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })}
      <input
        ref={input}
        type="file"
        accept="audio/*,.mp3,.m4a"
        aria-label="File del brano"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          if (preview === target.current) onPreview(null);
          void run(() => saveOwnTrack(target.current, f));
        }}
      />
      {busy && <p className="muted small" role="status">Un momento…</p>}
      {error && <p className="blocked-inline" role="alert">{error}</p>}
      {!musicOn && <p className="hint">Per sentirle in partita attiva «Musica di sottofondo» qui sopra.</p>}
    </section>
  );
}
