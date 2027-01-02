import { useRef, useState } from 'react';
import { CAST, ROLES, ROLE_ORDER, UNIVERSES, UNIVERSE_IDS,
  coinsOn, inUniverse, listNames, nameOf, onCard, revivesLeft, roleInGame, roleInfo, trailOn,
  type GameState, type Role, type UniverseId } from '../../logic';
import { Chronicle } from '../Chronicle';
import { RoleCard } from '../art/RoleCard';
import { ZoomCard } from '../art/ZoomCard';
import { useUniverse } from '../art/universe';
import { RoleList } from './Game';
import { rulingsFor, type Ruling } from './faq';
import { ROLE_TEXT } from './shared';
import './manual.css';

import { matchGuide } from './matchGuide';
import { CoinIcon, MoonIcon, ScrollIcon, SunIcon } from '../art/icons';

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

export type GuideTab = 'regolamento' | 'ruoli' | 'faq';
const TABS: [GuideTab, string][] = [['regolamento', 'Regolamento'], ['ruoli', 'Ruoli'], ['faq', 'FAQ']];

/** Le carte per fazione. Il fantasma non è una carta, quindi sta a parte. */
const GROUPS: { title: string; text: string; has: (role: Role) => boolean }[] = [
  { title: 'Dalla parte del villaggio', text: 'Vincono quando non resta vivo nessun lupo.', has: (r) => r !== 'fantasma' && ROLES[r].team === 'villaggio' },
  { title: 'Dalla parte dei lupi', text: 'Vincono quando i lupi sono almeno tanti quanti gli altri vivi.', has: (r) => ROLES[r].team === 'lupi' },
  { title: 'Per conto loro', text: 'Hanno un obiettivo tutto loro.', has: (r) => ROLES[r].team === 'criceto' || ROLES[r].team === 'scemo' },
  { title: 'Per chi è già fuori', text: 'Non è una carta: ci si diventa uscendo dal gioco, se la scelta è attiva.', has: (r) => r === 'fantasma' },
];

function Questions({ items, id }: { items: Ruling[]; id: UniverseId }) {
  return items.map(({ question, answer }) => (
    <details className="ruling" key={question}>
      <summary>{inUniverse(id, question)}</summary>
      <p>{inUniverse(id, answer)}</p>
    </details>
  ));
}

function CardEntry({ role, id, coins, trail, related }: { role: Role; id: UniverseId; coins: boolean; trail: boolean; related: Ruling[] }) {
  const info = roleInfo(role, coins, id, trail);
  const character = UNIVERSES[id].characters?.[role];
  return (
    <details className="entry">
      <summary>
        <RoleCard role={role} width={45} universe={id} />
        <span>
          <strong>{onCard(id, role).name}</strong>
          {character && <small className="entry-as">{character.name}</small>}
          <span className="entry-text">{inUniverse(id, ROLE_TEXT[role])}</span>
          {info.optional && <small>Facoltativo</small>}
        </span>
      </summary>
      <div className="reading">
        <div className="card-intro">
          <ZoomCard role={role} width={124} universe={id} />
          <div><em>{inUniverse(id, character?.who ?? CAST[role].who)}</em><p>{info.power}</p></div>
        </div>
        {info.limits.length > 0 && <><h3>Limiti</h3><ul>{info.limits.map(t => <li key={t}>{t}</li>)}</ul></>}
        {info.special.length > 0 && <><h3>Da ricordare</h3><ul>{info.special.map(t => <li key={t}>{t}</li>)}</ul></>}
        {related.length > 0 && <><h3>FAQ sul ruolo</h3><Questions items={related} id={id} /></>}
      </div>
    </details>
  );
}

/** Guida in tre schede: come si gioca, chi c'è, i dubbi più comuni. La ricerca le guarda tutte insieme. */
export function RulesScreen({ coins: activeCoins, trail = true, initial = 'regolamento' }: { coins?: boolean; trail?: boolean; initial?: GuideTab }) {
  const coins = activeCoins ?? true;
  const [id, setId] = useState(useUniverse().id);
  const [tab, setTab] = useState<GuideTab>(initial);
  const [query, setQuery] = useState('');
  const top = useRef<HTMLDivElement>(null);
  const words = normalize(query).split(/[^a-z0-9]+/).filter(Boolean);
  const searching = words.length > 0;
  const matches = (parts: string[]) => {
    const text = normalize(parts.join(' '));
    return words.every(w => text.includes(w));
  };
  const local = (text: string) => inUniverse(id, text);
  const names = (r: Role) => [CAST[r].name, onCard(id, r).name, UNIVERSES[id].characters?.[r]?.name ?? ''];
  const rulings = rulingsFor(coins, trail);
  const questions = rulings.filter(q => matches([...q.roles.flatMap(names), q.question, q.answer, local(q.question + ' ' + q.answer)]));
  const roles = ROLE_ORDER.filter(r => matches([...names(r), local(ROLE_TEXT[r])]));
  const chapters = matchGuide(coins, trail).map(({ title, role, brief, steps, example }, i) => ({
    number: i + 1, role, title: local(title), brief: brief.map(local), example: local(example),
    steps: steps.map(([heading, body]) => [local(heading), local(body)]),
  })).filter(c => matches([c.title, c.example, ...c.brief, ...c.steps.flat()]));
  const show = (t: GuideTab) => searching || tab === t;
  const open = (t: GuideTab) => {
    setTab(t);
    setQuery('');
    top.current?.scrollIntoView({ block: 'start' });
  };
  const list = (title: string, items: Ruling[]) => items.length > 0 && (
    <section>
      <h2>{title} <small>{items.length}</small></h2>
      <Questions items={items} id={id} />
    </section>
  );
  return (
    <div className="screen manual" ref={top}>
      <div className="manual-title">
        <h1>Come si gioca</h1>
        <select aria-label="Cronaca della guida" value={id} onChange={e => setId(e.target.value as UniverseId)}>
          {UNIVERSE_IDS.map(u => <option key={u} value={u}>{UNIVERSES[u].name}</option>)}
        </select>
      </div>
      <div className="seg wide-seg manual-tabs" role="group" aria-label="Sezione della guida">
        {TABS.map(([t, label]) => (
          <button key={t} aria-pressed={!searching && tab === t} className={'seg-btn' + (!searching && tab === t ? ' sel' : '')} onClick={() => open(t)}>{label}</button>
        ))}
      </div>
      <input type="search" aria-label="Cerca nella guida" placeholder="Cerca un ruolo, una regola, un dubbio…" value={query} onChange={e => setQuery(e.target.value)} />
      {activeCoins !== undefined && (
        <p className="muted small">Per la vostra partita · {coins ? 'Party' : 'Classica'}{trail ? '' : ', senza falsa traccia'}</p>
      )}

      {show('regolamento') && <>
        {!searching && (
          <section className="gist">
            <h2>In breve</h2>
            <p>{local('Fra voi si nascondono dei lupi. Di notte colpiscono in segreto, di giorno il villaggio discute e vota chi eliminare.')}</p>
            <ol className="loop" aria-label="Un giro di gioco">
              <li><MoonIcon size={22} /><strong>Notte</strong><span>agiscono i ruoli</span></li>
              <li><SunIcon size={22} /><strong>Risveglio</strong><span>si scopre chi è uscito</span></li>
              <li><ScrollIcon size={22} /><strong>Voto</strong><span>il villaggio decide</span></li>
            </ol>
            <p className="muted small">Si ripete finché una parte vince. Tocca «Nel dettaglio» per le regole complete di ogni fase.</p>
          </section>
        )}
        {chapters.length > 0 && <div className="folio">
          {chapters.map(c => <section key={c.number} className="chapter">
            <header><span>{c.number}</span><h2>{c.title}</h2>
              {c.role === 'monete' ? <CoinIcon size={42} /> : <RoleCard role={c.role} width={44} universe={id} />}
            </header>
            <ul>{c.brief.map(t => <li key={t}>{t}</li>)}</ul>
            <details key={String(searching)} open={searching}>
              <summary>Nel dettaglio</summary>
              {c.steps.map(([heading, body]) => <p key={heading}><strong>{heading}</strong> {body}</p>)}
              <aside><b>{c.role === 'monete' ? 'Esempio · la prima notte in Party' : 'Esempio · partita in sette'}</b>{c.example}</aside>
            </details>
          </section>)}
        </div>}
      </>}

      {show('ruoli') && GROUPS.map(({ title, text, has }) => {
        const cards = roles.filter(has);
        return cards.length > 0 && (
          <section key={title}>
            <h2>{local(title)} <small>{cards.length}</small></h2>
            <p className="muted small group-text">{local(text)}</p>
            <div className="entries">
              {cards.map(role => <CardEntry key={role} role={role} coins={coins} trail={trail} id={id} related={rulings.filter(q => q.roles.includes(role))} />)}
            </div>
          </section>
        );
      })}

      {show('faq') && <>
        {list('Le più comuni', questions.filter(q => q.common))}
        {list('Quando due ruoli si incrociano', questions.filter(q => !q.common))}
      </>}

      {searching && !questions.length && !roles.length && !chapters.length && <p role="status">Nessun risultato. Prova con una parola sola.</p>}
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
  const byGossip = inUniverse(g.settings.universe, 'dalla pettegola');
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
        {trailOn(g) && <li>Falsa traccia: {g.used.falsaTraccia ? 'usata' : 'disponibile'}</li>}
        {roleInGame(g, 'guaritrice') && <li>Risurrezioni rimaste: {revivesLeft(g)}</li>}
        {roleInGame(g, 'pettegola') && <li>Già indicati {byGossip}: {g.gossipNames?.length ? listNames(g.gossipNames.map((id) => nameOf(g, id))) : 'nessuno'}{g.lastGossip ? `. ${nameOf(g, g.lastGossip)} aspetta la seconda persona` : ''}</li>}
        {roleInGame(g, 'cupido') && <li>Legati da Cupido: {g.lovers ? listNames(g.lovers.map((id) => nameOf(g, id))) : g.cupidFirst ? `${nameOf(g, g.cupidFirst)}, manca la seconda freccia` : 'nessuno'}</li>}
        {roleInGame(g, 'truccavoti') && <li>Già indicati dal truccavoti: {g.rigNames?.length ? listNames(g.rigNames.map((id) => nameOf(g, id))) : 'nessuno'}</li>}
        {roleInGame(g, 'truccavoti') && <li>Coppia del truccavoti: {g.rigged ? listNames(g.rigged.map((id) => nameOf(g, id))) : g.rigFirst ? `${nameOf(g, g.rigFirst)}, manca la seconda persona` : 'nessuna'}</li>}
        {g.fool && <li>Scemo del villaggio: ha vinto</li>}
      </ul>
      <h2>Cronaca</h2>
      <Chronicle log={g.log} universe={g.settings.universe} />
    </div>
  );
}
