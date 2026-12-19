import { useMemo, useState } from 'react';
import type { Role, SetupPlayer } from '../../logic';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROLES,
  ROLE_ORDER,
  compositionFor,
  countRoles,
  maxWolves,
  suggestedComposition,
  validateSetup,
} from '../../logic';
import { RoleIcon } from '../art/icons';
import { RoleScene } from '../art/RoleCard';

interface Props {
  roster: string[];
  onRosterChange: (r: string[]) => void;
  draft: SetupPlayer[];
  onDraftChange: (d: SetupPlayer[]) => void;
  onStart: (players: SetupPlayer[], discover: boolean, wolves: number) => void;
  onCancel: () => void;
  /** Lupi scelti l'ultima volta (null = quelli suggeriti). */
  wolvesPref: number | null;
  onWolvesPrefChange: (w: number | null) => void;
}

export function Setup({ roster, onRosterChange, draft, onDraftChange, onStart, onCancel, wolvesPref, onWolvesPrefChange }: Props) {
  const [stage, setStage] = useState<'nomi' | 'modo' | 'ruoli'>('nomi');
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
            onClick={() => setStage('modo')}
          >
            Avanti →
          </button>
        </div>
      </div>
    );
  }

  const suggested = suggestedComposition(n).lupo;
  const wolves = Math.min(Math.max(wolvesPref ?? suggested, 1), maxWolves(n));

  if (stage === 'modo') {
    const want = compositionFor(n, wolves);
    const setWolves = (w: number) => onWolvesPrefChange(w === suggested ? null : w);
    return (
      <div className="screen">
        <h1 className="title">Distribuisci i ruoli</h1>
        <section className="wolf-pick card-panel">
          <div className="wolf-pick-row">
            <RoleScene role="lupo" width={56} />
            <div className="wolf-pick-text">
              <strong>Quanti lupi?</strong>
              <span className="muted small">
                Da 1 a {maxWolves(n)} con {n} giocatori · suggeriti {suggested}
              </span>
            </div>
            <div className="stepper" role="group" aria-label="Numero di lupi">
              <button className="btn small" aria-label="Un lupo in meno" disabled={wolves <= 1} onClick={() => setWolves(wolves - 1)}>
                −
              </button>
              <strong key={wolves} className="wolf-num">
                {wolves}
              </strong>
              <button
                className="btn small"
                aria-label="Un lupo in più"
                disabled={wolves >= maxWolves(n)}
                onClick={() => setWolves(wolves + 1)}
              >
                +
              </button>
            </div>
          </div>
        </section>
        <p className="muted">Carte da distribuire ({n} giocatori):</p>
        <ul className="deal-list">
          {ROLE_ORDER.map((r, i) => (
            <li key={r} className={`role-${r}`} style={{ animationDelay: `${i * 70}ms` }}>
              <RoleScene role={r} width={44} />
              <span className="deal-name">{want[r] > 1 ? ROLES[r].plural : ROLES[r].name}</span>
              <span className="deal-count" key={want[r]}>
                ×{want[r]}
              </span>
            </li>
          ))}
        </ul>

        <button
          className="mode-card recommended"
          onClick={() =>
            onStart(
              draft.map((p) => ({ name: p.name, role: null })),
              true,
              wolves,
            )
          }
        >
          <span className="mode-tag">Consigliato</span>
          <strong>Carte coperte: scopro i ruoli di notte</strong>
          <span>
            Dai le carte senza guardarle e comincia. Nella prima notte, quando chiami un ruolo, tocchi chi apre gli occhi.
            I sospetti li conta l’app a fine notte.
          </span>
          <span className="mode-go">Inizia la partita →</span>
        </button>

        <button className="mode-card" onClick={() => setStage('ruoli')}>
          <strong>Conosco già i ruoli</strong>
          <span>Li assegni adesso, giocatore per giocatore, prima di cominciare.</span>
          <span className="mode-go">Assegna i ruoli →</span>
        </button>

        <button className="btn ghost small" onClick={() => setStage('nomi')}>
          ← Torna ai nomi
        </button>
      </div>
    );
  }

  return (
    <AssignRoles
      draft={draft}
      wolves={wolves}
      onDraftChange={onDraftChange}
      onBack={() => setStage('modo')}
      onStart={(p) => onStart(p, false, wolves)}
    />
  );
}

function AssignRoles({
  draft,
  wolves,
  onDraftChange,
  onBack,
  onStart,
}: {
  draft: SetupPlayer[];
  wolves: number;
  onDraftChange: (d: SetupPlayer[]) => void;
  onBack: () => void;
  onStart: (p: SetupPlayer[]) => void;
}) {
  const n = draft.length;
  const want = compositionFor(n, wolves);
  const have = countRoles(draft.map((p) => p.role));
  const errors = useMemo(() => validateSetup(draft, { wolves }), [draft, wolves]);
  const firstMissing = (h: Record<Role, number>) => ROLE_ORDER.find((r) => h[r] < want[r]) ?? null;
  const [active, setActive] = useState<Role | null>(() => firstMissing(have) ?? 'lupo');
  const assigned = draft.filter((p) => p.role).length;

  const tap = (i: number) => {
    if (!active) return;
    const next = draft.slice();
    const was = next[i].role;
    next[i] = { ...next[i], role: was === active ? null : active };
    onDraftChange(next);
    // Ruolo completo: passa da solo al prossimo che manca.
    const h = countRoles(next.map((p) => p.role));
    if (was !== active && h[active] >= want[active]) {
      const nextRole = firstMissing(h);
      if (nextRole) setActive(nextRole);
    }
  };

  const fillCitizens = () => onDraftChange(draft.map((p) => (p.role ? p : { ...p, role: 'cittadino' })));
  const clearAll = () => {
    onDraftChange(draft.map((p) => ({ ...p, role: null })));
    setActive('lupo');
  };

  return (
    <div className="screen assign-screen">
      <h1 className="title">Chi è chi?</h1>
      <p className="muted">
        Scegli un ruolo, poi tocca chi l’ha ricevuto. Quando un ruolo è completo si passa da soli al successivo.
      </p>

      <div className="role-palette" role="radiogroup" aria-label="Ruolo da assegnare">
        {ROLE_ORDER.map((r) => {
          const state = have[r] === want[r] ? 'ok' : have[r] > want[r] ? 'over' : 'todo';
          return (
            <button
              key={r}
              role="radio"
              aria-checked={active === r}
              aria-label={`${ROLES[r].name}: ${have[r]} su ${want[r]}`}
              className={`rp-tile role-${r} ${state}${active === r ? ' active' : ''}`}
              onClick={() => setActive(r)}
            >
              <span className="rp-art">
                <RoleScene role={r} width={50} />
              </span>
              <span className="rp-name">{ROLES[r].name}</span>
              <span className="rp-count">
                {state === 'ok' ? '✓ ' : ''}
                {have[r]}/{want[r]}
              </span>
            </button>
          );
        })}
      </div>

      {active && (
        <p className={`assign-hint role-${active}`} key={active}>
          <RoleIcon role={active} size={20} />
          <span>
            {want[active] - have[active] > 0 ? (
              <>
                Tocca {want[active] - have[active] > 1 ? `i ${want[active] - have[active]} giocatori` : 'il giocatore'} con il
                ruolo <strong>{ROLES[active].name}</strong>
              </>
            ) : (
              <>
                <strong>{ROLES[active].name}</strong>: completo. Tocca un nome per toglierlo.
              </>
            )}
          </span>
        </p>
      )}

      <div className="assign-progress" aria-label={`${assigned} giocatori su ${n} con un ruolo`}>
        <span style={{ width: `${(assigned / n) * 100}%` }} />
      </div>

      <ul className="assign-grid">
        {draft.map((p, i) => (
          <li key={p.name}>
            <button
              className={`pcard${p.role ? ` has role-${p.role}` : ''}`}
              aria-label={`${p.name}: ${p.role ? ROLES[p.role].name : 'nessun ruolo'}`}
              onClick={() => tap(i)}
            >
              <span className="pcard-badge" key={p.role ?? 'none'}>
                {p.role ? <RoleIcon role={p.role} size={26} /> : '?'}
              </span>
              <span className="pcard-text">
                <span className="pcard-name">{p.name}</span>
                <span className="pcard-role">{p.role ? ROLES[p.role].name : 'da assegnare'}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="row">
        {draft.some((p) => !p.role) && (
          <button className="btn ghost" onClick={fillCitizens}>
            Gli altri sono cittadini
          </button>
        )}
        {assigned > 0 && (
          <button className="btn ghost small" onClick={clearAll}>
            Ricomincia
          </button>
        )}
      </div>
      {errors.length > 0 && assigned === n && (
        <ul className="errors" role="alert">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <div className="actionbar">
        <button className="btn ghost" onClick={onBack}>
          ← Indietro
        </button>
        <button className="btn primary" disabled={errors.length > 0} onClick={() => onStart(draft)}>
          {errors.length === 0 ? 'Inizia la partita' : n > assigned ? `Mancano ${n - assigned}` : 'Controlla i ruoli'}
        </button>
      </div>
    </div>
  );
}
