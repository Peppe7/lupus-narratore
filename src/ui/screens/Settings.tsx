import { useEffect, useState } from 'react';
import { AUDIO_CREDITS, MUSIC_TRACKS, isMusicPlaying, unlockAudio, playSound, startMusic, stopMusic, type Ambience, type MusicTrack } from '../sounds';
import { OwnMusicPanel } from '../OwnMusicPanel';
import type { Settings } from '../storage';
import { cleanName } from '../../logic';
import { LA_PORTA } from '../../online/narration';
import { speak, stopVoice } from '../../online/client/voice';
import { ringBell } from '../timer';
import { viewportInfo } from '../viewport';

interface Props {
  settings: Settings;
  onChange: (s: Settings) => void;
  roster: string[];
  onRosterChange: (r: string[]) => void;
  wakeStatus: string;
  gameInProgress: boolean;
  onRestart: () => void;
  onAbandon: () => void;
}

export function SettingsScreen({
  settings,
  onChange,
  roster,
  onRosterChange,
  wakeStatus,
  gameInProgress,
  onRestart,
  onAbandon,
}: Props) {
  const [name, setName] = useState('');
  const [listening, setListening] = useState(false);
  useEffect(() => {
    if (!listening) return;
    if (settings.muted || gameInProgress) {
      setListening(false);
      return;
    }
    let active = true;
    void speak(LA_PORTA, [], {
      scene: { id: 'anteprima', step: 'intro', night: 1, universe: 'classico' },
    }).finally(() => {
      if (active) setListening(false);
    });
    return () => {
      active = false;
      stopVoice();
    };
  }, [listening, settings.muted, gameInProgress]);

  /** Brano in ascolto di prova: quello della notte o uno personale. */
  const [preview, setPreview] = useState<Ambience | null>(isMusicPlaying(settings.musicTrack) ? settings.musicTrack : null);
  const listen = (track: Ambience | null) => {
    if (track) void startMusic(track, settings.musicVolume);
    else stopMusic(1);
    setPreview(track);
  };
  const nightPreview = preview === settings.musicTrack;
  return (
    <div className="screen">
      <h1 className="title">Impostazioni</h1>

      {gameInProgress && (
        <section className="card-panel">
          <h2>Partita in corso</h2>
          <div className="stack">
            <button className="btn" onClick={onRestart}>
              Ricomincia da capo (stessi giocatori e ruoli)
            </button>
            <button className="btn ghost danger" onClick={onAbandon}>
              Abbandona e prepara una nuova partita
            </button>
          </div>
          <p className="hint">La partita interrotta non viene salvata nello storico.</p>
        </section>
      )}

      <section className="card-panel">
        <h2>Narrazione</h2>
        <label className="switch">
          <input type="checkbox" checked={settings.flavor} onChange={(e) => onChange({ ...settings, flavor: e.target.checked })} />
          <span>Racconti notturni e frasi a sorpresa durante la partita</span>
        </label>
        <label className="switch">
          <input type="checkbox" checked={settings.voice} onChange={(e) => onChange({ ...settings, voice: e.target.checked })} />
          <span>Voce del narratore</span>
        </label>
        {!gameInProgress && !settings.muted && (
          <>
            <button className="btn ghost wide" onClick={() => { unlockAudio(); setListening(!listening); }}>
              {listening ? 'Ferma il racconto' : 'Ascolta «La porta»'}
            </button>
            {!settings.sounds && <p className="hint">Attiva gli effetti sonori per sentire anche i colpi alla porta e i respiri.</p>}
          </>
        )}
        <p className="hint">Le frasi delle monete («Il villaggio ha fiutato qualcosa», ecc.) restano sempre le stesse: sono un segnale di gioco.</p>
        <div className="stepper-row">
          <span>Timer della discussione</span>
          <div className="stepper" role="group" aria-label="Durata del timer in minuti">
            <button
              className="btn small"
              aria-label="Un minuto in meno"
              disabled={settings.timerMinutes <= 1}
              onClick={() => onChange({ ...settings, timerMinutes: settings.timerMinutes - 1 })}
            >
              −
            </button>
            <span>
              <strong>{settings.timerMinutes}</strong> min
            </span>
            <button
              className="btn small"
              aria-label="Un minuto in più"
              disabled={settings.timerMinutes >= 20}
              onClick={() => onChange({ ...settings, timerMinutes: settings.timerMinutes + 1 })}
            >
              +
            </button>
          </div>
        </div>
        <button className="btn ghost small" onClick={() => ringBell(1, 1, true)}>
          Prova la campana
        </button>
      </section>

      <section className="card-panel">
        <h2>Musica</h2>
        <label className="switch">
          <input type="checkbox" checked={settings.music} onChange={(e) => onChange({ ...settings, music: e.target.checked })} />
          <span>Musica di sottofondo: inquietante di notte, tranquilla di giorno e prima della partita</span>
        </label>
        <p className="muted small">Brano della notte</p>
        <div className="radio-list" role="radiogroup" aria-label="Brano della notte">
          {(Object.keys(MUSIC_TRACKS) as MusicTrack[]).map((t) => (
            <label key={t} className={`radio${settings.musicTrack === t ? ' sel' : ''}`}>
              <input
                type="radio"
                name="track"
                checked={settings.musicTrack === t}
                onChange={() => {
                  onChange({ ...settings, musicTrack: t });
                  if (nightPreview) listen(t);
                }}
              />
              <span>
                <strong>{MUSIC_TRACKS[t].label}</strong>
              </span>
            </label>
          ))}
        </div>
        <label className="slider">
          <span>Volume</span>
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.05}
            value={settings.musicVolume}
            onChange={(e) => {
              const v = Number(e.target.value);
              onChange({ ...settings, musicVolume: v });
              if (preview) void startMusic(preview, v);
            }}
          />
        </label>
        <button className="btn ghost wide" onClick={() => listen(nightPreview ? null : settings.musicTrack)}>
          {nightPreview ? 'Ferma l’ascolto' : 'Ascolta il brano'}
        </button>
      </section>

      <OwnMusicPanel musicOn={settings.music} preview={preview} onPreview={listen} />

      <section className="card-panel">
        <h2>Effetti sonori</h2>
        <label className="switch">
          <input type="checkbox" checked={settings.sounds} onChange={(e) => onChange({ ...settings, sounds: e.target.checked })} />
          <span>Atmosfere diverse per ogni notte e ruolo, richiami degli animali e campana del timer</span>
        </label>
        <div className="row">
          <button className="btn ghost small" onClick={() => playSound('gufo', 1, true)}>Gufo</button>
          <button className="btn ghost small" onClick={() => playSound('ululato', 1, true)}>Ululato</button>
          <button className="btn ghost small" onClick={() => playSound('gallo', 1, true)}>Gallo</button>
        </div>
        <p className="hint">Prova i richiami degli animali e la campana.</p>
      </section>

      <section className="card-panel">
        <h2>Schermo sempre acceso</h2>
        <label className="switch">
          <input
            type="checkbox"
            checked={settings.wakeLock}
            onChange={(e) => onChange({ ...settings, wakeLock: e.target.checked })}
          />
          <span>Durante la partita (stato: {wakeStatus})</span>
        </label>
      </section>

      <section className="card-panel">
        <h2>Rubrica dei giocatori</h2>
        <form
          className="add-row"
          onSubmit={(e) => {
            e.preventDefault();
            const n = cleanName(name);
            if (n && !roster.some((r) => r.toLocaleLowerCase('it') === n.toLocaleLowerCase('it')))
              onRosterChange([...roster, n].sort((a, b) => a.localeCompare(b, 'it')));
            setName('');
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nuovo nome" maxLength={24} aria-label="Nuovo nome" />
          <button className="btn" type="submit" disabled={!cleanName(name)}>
            Aggiungi
          </button>
        </form>
        <ul className="roster">
          {roster.map((r) => (
            <li key={r}>
              <span>{r}</span>
              <button className="icon-btn danger" aria-label={`Rimuovi ${r}`} onClick={() => onRosterChange(roster.filter((x) => x !== r))}>
                ×
              </button>
            </li>
          ))}
          {!roster.length && <li className="muted">Nessun nome salvato.</li>}
        </ul>
      </section>

      <section className="card-panel">
        <h2>Crediti audio</h2>
        <ul className="credits">
          {AUDIO_CREDITS.map((c) => (
            <li key={c.what}>
              {c.what}: <strong>{c.author}</strong> · {c.source}
            </li>
          ))}
        </ul>
      </section>

      <p className="muted center small">
        Lupus · assistente del narratore. Funziona offline; i dati restano solo su questo telefono.
      </p>
      <VersionInfo />
    </div>
  );
}

function VersionInfo() {
  const v = viewportInfo();
  const date = new Date(__BUILD_DATE__);
  return (
    <p className="muted center small version">
      Versione {__APP_VERSION__} del{' '}
      {date.toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
      {v && (
        <>
          <br />
          Schermo {v.screenH} · pagina {v.innerH} · visibile {v.visualH} · {v.standalone ? 'app Home' : 'browser'}
          {v.gap > 0 ? ` · fascia ${v.gap}` : ''}
          <br />
          Documento {v.docH} · lvh {v.lvh}
          {v.fixed ? ' · correzione attiva' : ''}
        </>
      )}
    </p>
  );
}
