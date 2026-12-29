import { useId, useRef, useState } from 'react';
import { CAST, ROLE_ORDER, UNIVERSES, UNIVERSE_IDS,
  coinsOn, inUniverse, listNames, nameOf, onCard, revivesLeft, roleInGame, roleInfo,
  type GameState, type Role, type UniverseId } from '../../logic';
import { Chronicle } from '../Chronicle';
import { RoleCard } from '../art/RoleCard';
import { useUniverse } from '../art/universe';
import { RoleList } from './Game';
import { rulings, type Ruling } from './faq';
import './manual.css';

import { matchGuide } from './matchGuide';
import { CoinIcon } from '../art/icons';

function jump(target: HTMLElement | null) {
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'start' });
}

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

function Questions({ items, id }: { items: Ruling[]; id: UniverseId }) {
  return items.map(({ question, answer }) => (
    <details className="ruling" key={question}>
      <summary>{inUniverse(id, question)}</summary>
      <p>{inUniverse(id, answer)}</p>
    </details>
  ));
}

function CardEntry({ role, id, coins, related }: { role: Role; id: UniverseId; coins: boolean; related: Ruling[] }) {
  const info = roleInfo(role, coins, id);
  const character = UNIVERSES[id].characters?.[role];
  // Chi diventa fantasma resta con la fazione della sua carta.
  const team = role === 'fantasma' ? 'Non è una carta' : info.team === 'lupi' ? 'Lupi' : info.team === 'villaggio' ? 'Villaggio' : 'Solitario';
  return (
    <details className="entry">
      <summary>
        <RoleCard role={role} width={45} universe={id} />
        <span><strong>{onCard(id, role).name}</strong>{character && <small>{character.name}</small>}
          <small>{team}{info.optional && ' · Facoltativo'}</small></span>
      </summary>
      <div className="reading">
        <div className="card-intro">
          <RoleCard role={role} width={124} universe={id} />
          <div><em>{inUniverse(id, character?.who ?? CAST[role].who)}</em><p>{info.power}</p></div>
        </div>
        {info.limits.length > 0 && <><h3>Limiti</h3><ul>{info.limits.map(t => <li key={t}>{t}</li>)}</ul></>}
        {info.special.length > 0 && <><h3>Da ricordare</h3><ul>{info.special.map(t => <li key={t}>{t}</li>)}</ul></>}
        {related.length > 0 && <><h3>FAQ sul ruolo</h3><Questions items={related} id={id} /></>}
      </div>
    </details>
  );
}

export function RulesScreen({ coins: activeCoins, initialFaq = false }: { coins?: boolean; initialFaq?: boolean }) {
  const coins = activeCoins ?? true;
  const [id, setId] = useState(useUniverse().id);
  const [faq, setFaq] = useState(initialFaq);
  const cards = useRef<HTMLHeadingElement>(null);
  const [query, setQuery] = useState('');
  const words = normalize(query).split(/[^a-z0-9]+/).filter(Boolean);
  const matches = (parts: string[]) => {
    const text = normalize(parts.join(' '));
    return words.every(w => text.includes(w));
  };
  const names = (r: Role) => [CAST[r].name, onCard(id, r).name, UNIVERSES[id].characters?.[r]?.name ?? ''];
  const available = rulings.filter(q => coins || !q.coins);
  const questions = available.filter(q => matches([...q.roles.flatMap(names), q.question, q.answer, inUniverse(id, q.question + ' ' + q.answer)]));
  const roles = ROLE_ORDER.filter(r => matches(names(r)));
  const prefix = useId();
  const index = useRef<HTMLElement>(null);
  const local = (text: string) => inUniverse(id, text);
  const sections = matchGuide(coins).map(({title, role, steps, example}, i) => ({
    number: String(i + 1).padStart(2, '0'), role, title: local(title), example: local(example),
    steps: steps.map(([heading, body]) => [local(heading), local(body)]),
  })).filter(c => matches([c.title, c.example, ...c.steps.flat()]));
  const searching = !!query.trim();
  return (
    <div className="screen manual">
      <div className="manual-title">
        <h1>Regole e ruoli</h1>
        <select aria-label="Cronaca della guida" value={id} onChange={e => setId(e.target.value as UniverseId)}>
          {UNIVERSE_IDS.map(u => <option key={u} value={u}>{UNIVERSES[u].name}</option>)}
        </select>
      </div>
      <div className="seg wide-seg" role="group" aria-label="Sezione della guida">
        {['Regolamento', 'FAQ e incroci'].map((label, i) =>
          <button key={label} aria-pressed={faq === !!i} className={'seg-btn' + (faq === !!i ? ' sel' : '')} onClick={() => setFaq(!!i)}>{label}</button>)}
      </div>
      <input type="search" aria-label="Cerca nella guida" placeholder="Cerca un ruolo o un incrocio…" value={query} onChange={e => setQuery(e.target.value)} />
      {activeCoins !== undefined && <p className="muted small">Modalità selezionata · {coins ? 'Party' : 'Classica'}</p>}
      {!faq && <>
        {!searching && <nav ref={index} tabIndex={-1} className="manual-index" aria-label="Indice del regolamento">
          <div className="folio-intro">
            <div>
              <small>Classica · una partita passo dopo passo</small>
              <h2>Chi si nasconde nel villaggio?</h2>
              <p>{local('I lupi attaccano di notte e cercano di raggiungere la parità. Il villaggio vince se li elimina tutti. Segui una partita in sette, dalla prima carta all’ultimo voto.')}</p>
              {coins && <p>Giocate in <strong>Party</strong>? All’ultimo capitolo trovate i passaggi da aggiungere.</p>}
            </div>
            <RoleCard role="lupo" width={94} universe={id} />
          </div>
          <div className="contents">
            {sections.map(c => <button key={c.number} onClick={() => jump(document.getElementById(prefix + c.number))}>
              <b>{c.number}</b>{c.title}
            </button>)}
            <button onClick={() => jump(cards.current)}><b>✦</b>Le carte dei ruoli</button>
          </div>
          <a className="btn ghost wide" href={`${import.meta.env.BASE_URL}regole-lupus.pdf`} download>Scarica le 9 regole per il gruppo (PDF)</a>
        </nav>}
        {sections.length > 0 && <div className="folio">
          {sections.map(c => <section key={c.number} className="chapter" id={prefix + c.number} tabIndex={-1}>
            <header><span>{c.number}</span><h2>{c.title}</h2>
              {c.role === 'monete' ? <CoinIcon size={42} /> : <RoleCard role={c.role} width={44} universe={id} />}
            </header>
            {c.steps.map(([heading, body]) => <p key={heading}><strong>{heading}</strong> {body}</p>)}
            <aside><b>{c.role === 'monete' ? 'Esempio · la prima notte in Party' : 'Al tavolo · partita in sette'}</b>{c.example}</aside>
            {!searching && <footer>
              <button onClick={() => jump(index.current)}>↑ Indice</button>
              <button onClick={() => jump(cards.current)}>Le carte ↓</button>
            </footer>}
          </section>)}
        </div>}
        {roles.length > 0 && <section><h2 ref={cards} tabIndex={-1}>Le carte <small>{roles.length}</small></h2>
          <div className="entries">{roles.map(role => <CardEntry key={role} role={role} coins={coins} id={id} related={available.filter(q => q.roles.includes(role))} />)}</div>
        </section>}
      </>}
      {(faq || searching) && questions.length > 0 && <section><h2>FAQ e incroci <small>{questions.length}</small></h2>
        {!searching && <p className="muted">Cerca anche due ruoli insieme, per esempio «Cupido Tenente».</p>}
        <Questions items={questions} id={id} />
      </section>}
      {!questions.length && (faq || (!roles.length && !sections.length)) && <p role="status">Nessun risultato. Prova con un solo nome.</p>}
      <button className="btn ghost wide" onClick={e => {
        setFaq(!faq);
        setQuery('');
        e.currentTarget.closest('.manual')?.scrollIntoView();
      }}>{faq ? 'Torna al regolamento' : 'Apri le FAQ sugli incroci'}</button>
    </div>
  );
}

export function SummaryScreen({ game }: { game: GameState | null }) {
  if (!game) {
    return (
      <div className="screen">
        <h1 className="title">Riepilogo</h1>
        <p className="muted">Nessuna partita in corso.</p>
      </div>
    );
  }
  const g = game;
  const coins = coinsOn(g);
  const lastGossip = inUniverse(g.settings.universe, 'Ultima persona indicata dalla pettegola');
  return (
    <div className="screen">
      <h1 className="title">Riepilogo segreto</h1>
      <p className="warn">Contiene tutti i segreti: usa «copri schermo» se qualcuno guarda.</p>
      <h2>Giocatori</h2>
      <RoleList g={g} />
      <h2>Stato</h2>
      <ul className="facts">
        <li>Monete: {coins ? `${g.coins}${g.coinsHeld ? ' (rimandate)' : ''}` : 'non si usano'}</li>
        {roleInGame(g, 'lupetto') && (
          <li>
            Lupetto:{' '}
            {g.lupettoTransformedNight !== null ? `trasformato nella notte ${g.lupettoTransformedNight}` : 'non trasformato'}
          </li>
        )}
        <li>Ultimo protetto dal tenente: {g.lastProtected ? nameOf(g, g.lastProtected) : 'nessuno'}</li>
        {coins && (
          <>
            <li>Doppio voto: {g.doubleVote ? nameOf(g, g.doubleVote) : 'nessuno'}</li>
            <li>Scudo: {g.shield ? nameOf(g, g.shield) : 'nessuno'}</li>
            <li>Braccia incrociate: {g.used.braccia ? 'usate' : 'disponibili'}</li>
          </>
        )}
        <li>Falsa traccia: {g.used.falsaTraccia ? 'usata' : 'disponibile'}</li>
        {roleInGame(g, 'guaritrice') && <li>Risurrezioni rimaste: {revivesLeft(g)}</li>}
        {roleInGame(g, 'pettegola') && <li>{lastGossip}: {g.lastGossip ? nameOf(g, g.lastGossip) : 'nessuna'}</li>}
        {roleInGame(g, 'cupido') && <li>Legati da Cupido: {g.lovers ? listNames(g.lovers.map((id) => nameOf(g, id))) : g.used.cupido ? 'nessuno, legame finito' : 'nessuno'}</li>}
        {roleInGame(g, 'truccavoti') && <li>Scelti dal truccavoti: {g.rigged ? listNames(g.rigged.map((id) => nameOf(g, id))) : g.used.truccavoti ? 'nessuno, trucco finito' : 'nessuno'}</li>}
        {g.fool && <li>Scemo del villaggio: ha vinto</li>}
      </ul>
      <h2>Cronaca</h2>
      <Chronicle log={g.log} universe={g.settings.universe} />
    </div>
  );
}
