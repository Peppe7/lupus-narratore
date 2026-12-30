import { useState } from 'react';
import { VOICE_TITLE } from './sounds';

/** Cosa si sente: le stesse scelte nel gioco online e nell'assistente. */
export interface AudioPrefs {
  music: boolean;
  musicVolume?: number;
  sounds: boolean;
  soundsVolume?: number;
  voice: boolean;
  voiceVolume?: number;
  /** Tutto spento con un tocco, senza perdere le scelte qui sopra. */
  muted: boolean;
}

export function AudioMenu({
  prefs,
  onChange,
  voice = true,
  note,
}: {
  prefs: AudioPrefs;
  onChange: (patch: Partial<AudioPrefs>) => void;
  /** Falso dove la voce registrata non è disponibile. */
  voice?: boolean;
  note?: string;
}) {
  const [open, setOpen] = useState(false);
  const check = (k: 'music' | 'sounds' | 'voice', label: string, volumeLabel: string) => {
    const volume = prefs[`${k}Volume`];
    return (
      <>
        <label>
          <input type="checkbox" checked={prefs[k]} onChange={() => onChange({ [k]: !prefs[k] })} /> {label}
        </label>
        {prefs[k] && volume != null && (
          <label>
            {volumeLabel}
            <input type="range" min="0" max="1" step="0.05" value={volume}
              onChange={(e) => onChange({ [`${k}Volume`]: Number(e.target.value) })} />
          </label>
        )}
      </>
    );
  };
  return (
    <>
      <button
        className={`icon-btn mute${prefs.muted ? ' off' : ''}`}
        aria-pressed={prefs.muted}
        aria-label={prefs.muted ? 'Riattiva l’audio' : 'Silenzia tutto'}
        onClick={() => onChange({ muted: !prefs.muted })}
      >
        <SpeakerIcon muted={prefs.muted} />
      </button>
      <button className="icon-btn" aria-label="Scegli i suoni" aria-expanded={open} onClick={() => setOpen(!open)}>
        ♪
      </button>
      {open && (
        <div className="audio-menu card-panel">
          {check('music', 'Musica di sottofondo', 'Volume musica')}
          {check('sounds', 'Effetti sonori', 'Volume effetti')}
          {voice && check('voice', VOICE_TITLE, 'Volume voce')}
          {prefs.muted && <p className="muted small">Ora è tutto silenziato: tocca l’altoparlante per riattivare.</p>}
          {note && <p className="muted small">{note}</p>}
        </div>
      )}
    </>
  );
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
      {muted ? <path d="M16 9.5l5 5m0-5l-5 5" /> : <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />}
    </svg>
  );
}
