import { useMemo, useState } from 'react';
import type { Role, SetupPlayer } from '../../logic';
import { MAX_PLAYERS, MIN_PLAYERS, ROLES, ROLE_ORDER, countRoles, suggestedComposition, validateSetup } from '../../logic';
import { RoleIcon } from '../art/icons';

interface Props {
  roster: string[];
  onRosterChange: (r: string[]) => void;
  draft: SetupPlayer[];
  onDraftChange: (d: SetupPlayer[]) => void;
  onStart: (players: SetupPlayer[]) => void;
  onCancel: () => void;
}

export function Setup({ roster, onRosterChange, draft, onDraftChange, onStart, onCancel }: Props) {
  const [stage, setStage] = useState<'nomi' | 'ruoli'>('nomi');
  const [newName, setNewName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const selectedKeys = new Set(draft.map((p) => p.name.toLocaleLowerCase('it')));
  const n = draft.length;

  const toggle = (name: string) => {
    const key = name.toLocaleLowerCase('it');
    if (selectedKeys.has(key)) onDraftChange(draft.filter((p) => p.name.toLocaleLowerCase('it') !== key));
    else if (n >= MAX_PLAYERS) setMsg(`Massimo ${MAX_PLAYERS} giocatori.`);
    else onDraftChange([...draft, { name, role: null }]);
  };

  const addName = () => {
    const name = newName.trim().replace(/\s+/g, ' ');
    if (!name) return;
    const key = name.toLocaleLowerCase('it');
    if (!roster.some((r) => r.toLocaleLowerCase('it') === key)) {
      onRosterChange([...roster, name].sort((a, b) => a.localeCompare(b, 'it')));
    }
    if (!selectedKeys.has(key)) {
      if (n >= MAX_PLAYERS) setMsg(`Massimo ${MAX_PLAYERS} giocatori.`);
      else onDraftChange([...draft, { name, role: null }]);
    }
    setNewName('');
  };

  if (stage === 'nomi') {
    return (
      <div className="screen">
        <h1 className="title">Chi gioca stasera?</h1>
        <p className="muted">
          Tocca i nomi della rubrica o aggiungine di nuovi. Da {MIN_PLAYERS} a {MAX_PLAYERS} giocatori, narratore escluso.
        </p>
        <form
          className="add-row"
          onSubmit={(e) => {
            e.preventDefault();
            addName();
          }}
        >
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nuovo nome"
            autoCapitalize="words"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={24}
            aria-label="Nuovo nome"
          />
          <button className="btn" type="submit" disabled={!newName.trim()}>
            Aggiungi
          </button>
        </form>
        {msg && (
          <p className="blocked-inline" role="alert">
            {msg}
          </p>
        )}
        <div className="chips">
          {roster.map((name) => (
            <button
              key={name}
              className={`chip${selectedKeys.has(name.toLocaleLowerCase('it')) ? ' sel' : ''}`}
              aria-pressed={selectedKeys.has(name.toLocaleLowerCase('it'))}
              onClick={() => toggle(name)}
            >
              {name}
            </button>
          ))}
          {!roster.length && <p className="muted">La rubrica è vuota: i nomi che aggiungi verranno salvati qui.</p>}
        </div>
        <div className="actionbar">
          <button className="btn ghost" onClick={onCancel}>
            Annulla
          </button>
          <span className={`counter${n >= MIN_PLAYERS && n <= MAX_PLAYERS ? ' ok' : ''}`}>{n} giocatori</span>
          <button
            className="btn primary"
            disabled={n < MIN_PLAYERS || n > MAX_PLAYERS}
            onClick={() => setStage('ruoli')}
          >
            Ruoli →
          </button>
        </div>
      </div>
    );
  }

  return <AssignRoles draft={draft} onDraftChange={onDraftChange} onBack={() => setStage('nomi')} onStart={onStart} />;
}

function AssignRoles({
  draft,
  onDraftChange,
  onBack,
  onStart,
}: {
  draft: SetupPlayer[];
  onDraftChange: (d: SetupPlayer[]) => void;
  onBack: () => void;
  onStart: (p: SetupPlayer[]) => void;
}) {
  const n = draft.length;
  const want = suggestedComposition(n);
  const have = countRoles(draft.map((p) => p.role));
  const errors = useMemo(() => validateSetup(draft), [draft]);

  const setRole = (i: number, role: Role) => {
    const next = draft.slice();
    next[i] = { ...next[i], role: next[i].role === role ? null : role };
    onDraftChange(next);
  };

  const fillCitizens = () => onDraftChange(draft.map((p) => (p.role ? p : { ...p, role: 'cittadino' })));

  return (
    <div className="screen">
      <h1 className="title">Chi ha quale carta?</h1>
      <p className="muted">Assegna a ogni nome il ruolo della carta ricevuta. Composizione per {n} giocatori:</p>
      <div className="compo">
        {ROLE_ORDER.map((r) => (
          <span key={r} className={`compo-item${have[r] === want[r] ? ' ok' : have[r] > want[r] ? ' over' : ''}`}>
            <RoleIcon role={r} size={18} /> {ROLES[r].cardShort} · {have[r]}/{want[r]}
          </span>
        ))}
      </div>
      <ul className="assign">
        {draft.map((p, i) => (
          <li key={p.name}>
            <span className="assign-name">{p.name}</span>
            <span className="seg" role="group" aria-label={`Ruolo di ${p.name}`}>
              {ROLE_ORDER.map((r) => (
                <button
                  key={r}
                  className={`seg-btn role-${r}${p.role === r ? ' sel' : ''}`}
                  aria-pressed={p.role === r}
                  aria-label={ROLES[r].name}
                  onClick={() => setRole(i, r)}
                >
                  <RoleIcon role={r} size={20} />
                  <small>{ROLES[r].cardShort}</small>
                </button>
              ))}
            </span>
          </li>
        ))}
      </ul>
      {draft.some((p) => !p.role) && (
        <button className="btn ghost wide" onClick={fillCitizens}>
          Tutti i non assegnati sono cittadini
        </button>
      )}
      {errors.length > 0 && (
        <ul className="errors" role="alert">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <div className="actionbar">
        <button className="btn ghost" onClick={onBack}>
          ← Nomi
        </button>
        <button className="btn primary" disabled={errors.length > 0} onClick={() => onStart(draft)}>
          Inizia la partita
        </button>
      </div>
    </div>
  );
}
