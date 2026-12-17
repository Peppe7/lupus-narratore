import { useState } from 'react';
import type { SilenceMode } from '../../logic';
import { playSound } from '../sounds';
import type { Settings } from '../storage';

interface Props {
  settings: Settings;
  onChange: (s: Settings) => void;
  roster: string[];
  onRosterChange: (r: string[]) => void;
  currentGameMode: SilenceMode | null;
  wakeStatus: string;
}

const MODES: [SilenceMode, string, string][] = [
  ['dispari', 'Notti dispari', 'Predefinita: il silenzio si può usare nelle notti 1, 3, 5…'],
  ['ogni', 'Ogni notte', 'Aiuta i lupi: utile se il villaggio vince troppo.'],
  ['max2', 'Massimo 2 volte', 'Aiuta il villaggio: utile se i lupi vincono troppo.'],
];

export function SettingsScreen({ settings, onChange, roster, onRosterChange, currentGameMode, wakeStatus }: Props) {
  const [name, setName] = useState('');
  return (
    <div className="screen">
      <h1 className="title">Impostazioni</h1>

      <section className="card-panel">
        <h2>Silenzio dei lupi</h2>
        <div className="radio-list" role="radiogroup">
          {MODES.map(([m, label, hint]) => (
            <label key={m} className={`radio${settings.silenceMode === m ? ' sel' : ''}`}>
              <input
                type="radio"
                name="silence"
                checked={settings.silenceMode === m}
                onChange={() => onChange({ ...settings, silenceMode: m })}
              />
              <span>
                <strong>{label}</strong>
                <small>{hint}</small>
              </span>
            </label>
          ))}
        </div>
        {currentGameMode && currentGameMode !== settings.silenceMode && (
          <p className="hint">La partita in corso mantiene la regola con cui è iniziata; la nuova vale dalla prossima.</p>
        )}
      </section>

      <section className="card-panel">
        <h2>Suoni d’ambiente</h2>
        <label className="switch">
          <input type="checkbox" checked={settings.sounds} onChange={(e) => onChange({ ...settings, sounds: e.target.checked })} />
          <span>Gufo, ululato e gallo durante la partita</span>
        </label>
        <div className="row">
          <button className="btn ghost small" onClick={() => playSound('gufo')}>Gufo</button>
          <button className="btn ghost small" onClick={() => playSound('ululato')}>Ululato</button>
          <button className="btn ghost small" onClick={() => playSound('gallo')}>Gallo</button>
        </div>
        <p className="hint">Su iPhone i suoni non si sentono se l’interruttore laterale è su silenzioso.</p>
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
            const n = name.trim().replace(/\s+/g, ' ');
            if (n && !roster.some((r) => r.toLocaleLowerCase('it') === n.toLocaleLowerCase('it')))
              onRosterChange([...roster, n].sort((a, b) => a.localeCompare(b, 'it')));
            setName('');
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nuovo nome" maxLength={24} aria-label="Nuovo nome" />
          <button className="btn" type="submit" disabled={!name.trim()}>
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

      <p className="muted center small">
        Lupus · assistente del narratore. Funziona offline; i dati restano solo su questo telefono.
      </p>
    </div>
  );
}
