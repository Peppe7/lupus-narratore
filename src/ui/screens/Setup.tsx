import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { ExtraRole, Role, SetupPlayer, UniverseId } from '../../logic';
import {
  CAST,
  EXTRA_ROLES,
  FULL_TEST_PLAYERS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROLES,
  ROLE_ORDER,
  TEST_PLAYERS,
  cleanName,
  compositionFor,
  countRoles,
  extraCards,
  extrasError,
  maxExtras,
  onCard,
  maxWolves,
  suggestedComposition,
  toggleExtra,
  validateSetup,
} from '../../logic';
import { RoleIcon } from '../art/icons';
import { RoleScene } from '../art/RoleCard';
import { GameModePicker, EXTRA_TEXT, GhostSwitch, TrailSwitch } from './shared';
import { UniversePicker, useUniverse, useWords } from '../art/universe';

/** Passo della preparazione. */
export type SetupStage = 'nomi' | 'modo' | 'ruoli';

interface Props {
  stage: SetupStage;
  onStageChange: (s: SetupStage) => void;
  roster: string[];
  onRosterChange: (r: string[]) => void;
  draft: SetupPlayer[];
  onDraftChange: (d: SetupPlayer[]) => void;
  onStart: (players: SetupPlayer[], discover: boolean, wolves: number, extras: ExtraRole[]) => void;
  onCancel: () => void;
  /** Lupi scelti l'ultima volta (null = quelli suggeriti). */
  wolvesPref: number | null;
  onWolvesPrefChange: (w: number | null) => void;
  /** Ruoli facoltativi scelti l'ultima volta. */
  extras: ExtraRole[];
  onExtrasChange: (e: ExtraRole[]) => void;
  /** Si gioca con le monete del villaggio. */
  coins: boolean;
  onCoinsChange: (on: boolean) => void;
  /** I lupi possono lasciare una falsa traccia. */
  falseTrail: boolean;
  onFalseTrailChange: (on: boolean) => void;
  onUniverseChange: (u: UniverseId) => void;
}

/** Nome corto per le tessere piccole. */
function shortName(r: Role, plural = false): string {
  if (r === 'criceto') return plural ? 'Criceti' : 'Criceto';
  if (r === 'scemo') return 'Scemo';
  return plural ? ROLES[r].plural : ROLES[r].name;
}

const TEST_NAMES = Array.from({ length: FULL_TEST_PLAYERS }, (_, i) => `Prova ${i + 1}`);

export function Setup({
  stage,
  onStageChange: setStage,
  roster,
  onRosterChange,
  draft,
  onDraftChange,
  onStart,
  onCancel,
  wolvesPref,
  onWolvesPrefChange,
  extras,
  onExtrasChange,
  coins,
  onCoinsChange,
  falseTrail,
  onFalseTrailChange,
  onUniverseChange,
}: Props) {
  const u = useUniverse();
  const w = useWords();
  const [newName, setNewName] = useState('');

  const selectedKeys = new Set(draft.map((p) => p.name.toLocaleLowerCase('it')));
  const n = draft.length;
  const full = n >= MAX_PLAYERS;

  const toggle = (name: string) => {
    const key = name.toLocaleLowerCase('it');
    if (selectedKeys.has(key)) onDraftChange(draft.filter((p) => p.name.toLocaleLowerCase('it') !== key));
    else onDraftChange([...draft, { name, role: null }]);
  };

  const addName = () => {
    const name = cleanName(newName);
    if (!name || full) return;
    const key = name.toLocaleLowerCase('it');
    if (!roster.some((r) => r.toLocaleLowerCase('it') === key)) {
      onRosterChange([...roster, name].sort((a, b) => a.localeCompare(b, 'it')));
    }
    if (!selectedKeys.has(key)) onDraftChange([...draft, { name, role: null }]);
    setNewName('');
  };

  // Nomi finti per provare l'app: non finiscono nella rubrica.
  const rosterKeys = new Set(roster.map((r) => r.toLocaleLowerCase('it')));
  const guests = draft.map((p) => p.name).filter((x) => !rosterKeys.has(x.toLocaleLowerCase('it')));
  // Prima un tavolo piccolo, poi uno in cui ci stanno tutti i ruoli in più.
  const testSize = n < TEST_PLAYERS ? TEST_PLAYERS : FULL_TEST_PLAYERS;
  const fillTest = () => {
    const free = TEST_NAMES.filter((x) => !selectedKeys.has(x.toLocaleLowerCase('it')));
    onDraftChange([...draft, ...free.slice(0, testSize - n).map((name) => ({ name, role: null }))]);
  };

  if (stage === 'nomi') {
    return (
      <div className="screen">
        <h1 className="title">Chi gioca stasera?</h1>
        <p className="muted">
          Tocca i nomi della rubrica o aggiungine di nuovi, narratore escluso. Si gioca da {MIN_PLAYERS} a {MAX_PLAYERS}.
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
          <button className="btn" type="submit" disabled={full || !cleanName(newName)}>
            Aggiungi
          </button>
        </form>
        {full && <p className="muted small" role="status">Siete in {n}, il massimo: per aggiungere una persona togli prima un nome.</p>}
        <div className="chips">
          {[...roster, ...guests].map((name) => (
            <button
              key={name}
              className={`chip${selectedKeys.has(name.toLocaleLowerCase('it')) ? ' sel' : ''}`}
              aria-pressed={selectedKeys.has(name.toLocaleLowerCase('it'))}
              disabled={full && !selectedKeys.has(name.toLocaleLowerCase('it'))}
              onClick={() => toggle(name)}
            >
              {name}
            </button>
          ))}
          {!roster.length && !guests.length && <p className="muted">La rubrica è vuota: i nomi che aggiungi verranno salvati qui.</p>}
        </div>
        {(n < TEST_PLAYERS || (guests.length > 0 && n < FULL_TEST_PLAYERS)) && (
          <button className="btn ghost wide" onClick={fillTest}>
            {n < TEST_PLAYERS ? 'Solo una prova? Riempi con nomi finti' : `Aggiungi nomi finti fino a ${FULL_TEST_PLAYERS}, per provare tutti i ruoli`}
          </button>
        )}
        <div className="actionbar">
          <button className="btn ghost" onClick={onCancel}>
            Annulla
          </button>
          <span className={`counter${n >= MIN_PLAYERS ? ' ok' : ''}`}>{n === 1 ? '1 giocatore' : `${n} giocatori`}</span>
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

  const maxW = maxWolves(n, extras);
  const suggested = Math.min(suggestedComposition(n).lupo, maxW);
  const wolves = Math.min(Math.max(wolvesPref ?? suggested, 1), maxW);

  if (stage === 'modo') {
    const want = compositionFor(n, wolves, extras);
    const tooMany = extrasError(n, extras);
    const shown = ROLE_ORDER.filter((r) => want[r] > 0);
    const setWolves = (w: number) => onWolvesPrefChange(w === suggested ? null : w);
    return (
      <div className="screen">
        <h1 className="title">Distribuisci i ruoli</h1>
        <GameModePicker coins={coins} onChange={onCoinsChange} />
        <section className="uni-pick">
          <h2>Scegli la cronaca</h2>
          <UniversePicker value={u.id} onChange={onUniverseChange} />
        </section>
        <section className="wolf-pick card-panel">
          <div className="wolf-pick-row">
            <RoleScene role="lupo" width={56} />
            <div className="wolf-pick-text">
              <strong>Quanti lupi?</strong>
              <span className="muted small">
                {maxW > 1 ? `Da 1 a ${maxW} con ${n} giocatori · suggeriti ${suggested}` : `Con ${n} giocatori e questi ruoli solo 1`}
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
                disabled={wolves >= maxW}
                onClick={() => setWolves(wolves + 1)}
              >
                +
              </button>
            </div>
          </div>
        </section>
        <section className="extra-pick">
          <h2>Ruoli in più</h2>
          <div className="extra-grid">
            {EXTRA_ROLES.map((r) => {
              const on = extras.includes(r);
              return (
                <button
                  key={r}
                  className={`extra-card role-${r}${on ? ' on' : ''}`}
                  aria-pressed={on}
                  disabled={!on && extraCards(extras).length >= maxExtras(n, wolves)}
                  onClick={() => onExtrasChange(toggleExtra(extras, r))}
                >
                  <RoleScene role={r} width={44} />
                  <span>
                    <strong>{w(CAST[r].name)}</strong>
                    <span className="extra-state">{on ? '✓ In partita' : EXTRA_TEXT[r]}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {tooMany && <p className="blocked-inline">{tooMany}</p>}
          <p className="muted small">Ogni ruolo in più prende il posto di {onCard(u.id, 'cittadino').the}: con {n} giocatori e {wolves === 1 ? '1 lupo' : `${wolves} lupi`} al massimo {maxExtras(n, wolves)}. Trovi le schede dei ruoli nella Guida.</p>
        </section>
        <GhostSwitch extras={extras} onChange={onExtrasChange} />
        <TrailSwitch on={falseTrail} onChange={onFalseTrailChange} />
        <p className="muted">Carte da distribuire ({n} giocatori):</p>
        <ul className={`deal-list${u.id === 'classico' && shown.length <= 6 ? '' : ' long'}`} style={{ '--cols': shown.length } as CSSProperties}>
          {shown.map((r, i) => (
            <li key={r} className={`role-${r}`} style={{ animationDelay: `${i * 70}ms` }}>
              <RoleScene role={r} width={44} />
              <span className="deal-name">{w(shortName(r, want[r] > 1))}</span>
              <span className="deal-count" key={want[r]}>
                ×{want[r]}
              </span>
            </li>
          ))}
        </ul>

        <button
          className="mode-card recommended"
          disabled={!!tooMany}
          onClick={() =>
            onStart(
              draft.map((p) => ({ name: p.name, role: null })),
              true,
              wolves,
              extras,
            )
          }
        >
          <span className="mode-tag">Consigliato</span>
          <strong>Carte coperte: scopro i ruoli di notte</strong>
          <span>
            Dai le carte senza guardarle e comincia. Nella prima notte, quando chiami un ruolo, tocchi chi apre gli occhi.
            {coins && ' I sospetti li conta l’app a fine notte.'}
          </span>
          <span className="mode-go">Inizia la partita →</span>
        </button>

        <button className="mode-card" disabled={!!tooMany} onClick={() => setStage('ruoli')}>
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
      extras={extras}
      onDraftChange={onDraftChange}
      onBack={() => setStage('modo')}
      onStart={(p) => onStart(p, false, wolves, extras)}
    />
  );
}

function AssignRoles({
  draft,
  wolves,
  extras,
  onDraftChange,
  onBack,
  onStart,
}: {
  draft: SetupPlayer[];
  wolves: number;
  extras: ExtraRole[];
  onDraftChange: (d: SetupPlayer[]) => void;
  onBack: () => void;
  onStart: (p: SetupPlayer[]) => void;
}) {
  const n = draft.length;
  const want = compositionFor(n, wolves, extras);
  const have = countRoles(draft.map((p) => p.role));
  const { id: universe } = useUniverse();
  const w = useWords();
  const errors = useMemo(() => validateSetup(draft, { wolves, extras, universe }), [draft, wolves, extras, universe]);
  const firstMissing = (h: Record<Role, number>) => ROLE_ORDER.find((r) => h[r] < want[r]) ?? null;
  const palette = ROLE_ORDER.filter((r) => want[r] > 0 || have[r] > 0);
  const [active, setActive] = useState<Role | null>(() => firstMissing(have) ?? 'lupo');
  const assigned = draft.filter((p) => p.role).length;

  // Con tanti ruoli la tavolozza scorre di lato: quello da assegnare resta sempre in vista.
  const paletteRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = paletteRef.current;
    const tile = box?.querySelector<HTMLElement>('.active');
    if (box && tile) box.scrollTo({ left: tile.offsetLeft - (box.clientWidth - tile.clientWidth) / 2 });
  }, [active]);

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

      <div
        ref={paletteRef}
        className={`role-palette${palette.length > 5 ? ' many' : ''}`}
        role="radiogroup"
        aria-label="Ruolo da assegnare"
        style={{ '--cols': palette.length } as CSSProperties}
      >
        {palette.map((r) => {
          const state = have[r] === want[r] ? 'ok' : have[r] > want[r] ? 'over' : 'missing';
          return (
            <button
              key={r}
              role="radio"
              aria-checked={active === r}
              aria-label={`${w(CAST[r].name)}: ${have[r]} su ${want[r]}`}
              className={`rp-tile role-${r} ${state}${active === r ? ' active' : ''}`}
              onClick={() => setActive(r)}
            >
              <span className="rp-art">
                <RoleScene role={r} width={50} />
              </span>
              <span className="rp-name">{w(shortName(r))}</span>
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
                ruolo <strong>{w(CAST[active].name)}</strong>
              </>
            ) : (
              <>
                <strong>{w(CAST[active].name)}</strong>: completo. Tocca un nome per toglierlo.
              </>
            )}
          </span>
        </p>
      )}

      <div className="assign-progress" aria-label={`Ruoli assegnati: ${assigned} su ${n}`}>
        <span style={{ width: `${(assigned / n) * 100}%` }} />
      </div>

      <ul className="assign-grid">
        {draft.map((p, i) => (
          <li key={p.name}>
            <button
              className={`pcard${p.role ? ` has role-${p.role}` : ''}`}
              aria-label={`${p.name}: ${p.role ? w(CAST[p.role].name) : 'nessun ruolo'}`}
              onClick={() => tap(i)}
            >
              <span className="pcard-badge" key={p.role ?? 'none'}>
                {p.role ? <RoleIcon role={p.role} size={26} /> : '?'}
              </span>
              <span className="pcard-text">
                <span className="pcard-name">{p.name}</span>
                <span className="pcard-role">{p.role ? w(CAST[p.role].name) : 'da assegnare'}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="row">
        {draft.some((p) => !p.role) && (
          <button className="btn ghost" onClick={fillCitizens}>
            {w('Gli altri sono cittadini')}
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
