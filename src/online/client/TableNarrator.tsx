import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { coinsOn, universeOf } from '../../logic';
import { BookIcon, MoonIcon, ScrollIcon } from '../../ui/art/icons';
import { Cover, TopBar } from '../../ui/components';
import { useArchive } from '../../ui/hooks';
import { Game, sceneOf } from '../../ui/screens/Game';
import { RulesScreen, SummaryScreen } from '../../ui/screens/Info';
import { PrefsContext, type Dispatch, type Prefs } from '../../ui/screens/shared';
import { pauseTimer } from '../../ui/timer';
import type { ClientMsg, RoomView } from '../protocol';
import { GUEST } from './connection';
import { RoomControls } from './RoomControls';
import { Shell, type SkyMode } from './Shell';

type Tab = 'partita' | 'riepilogo' | 'regole';

const NAV: [Tab, string, ReactNode][] = [
  ['partita', 'Partita', <MoonIcon size={24} />],
  ['riepilogo', 'Segreti', <ScrollIcon size={24} />],
  ['regole', 'Guida', <BookIcon size={24} />],
];

/**
 * Narratore al Tavolo: le stesse schermate dell'assistente, ma la partita sta nella stanza.
 * Ogni mossa parte da qui, il server la applica e aggiorna carta e appunti sui telefoni dei giocatori.
 */
export function TableNarrator({
  view,
  send,
  offset,
  sky,
  tools,
  banners,
  onLeave,
}: {
  view: RoomView;
  send: (msg: ClientMsg) => boolean;
  offset: number;
  sky: SkyMode;
  /** Pulsanti della barra in alto. */
  tools: ReactNode;
  /** Avvisi della stanza. */
  banners: ReactNode;
  onLeave: () => void;
}) {
  const g = view.full!;
  const { seq, undo } = view.table!;
  const [tab, setTab] = useState<Tab>('partita');
  const [covered, setCovered] = useState(false);
  const [timerMinutes, setTimerMinutes] = useState(view.config.minutes);
  const over = g.phase === 'fine';
  // I giocatori hanno lo stesso nome dei membri della stanza.
  const fake = view.members.filter((m) => m.bot).map((m) => m.name).join('|');
  const bots = useMemo(() => new Set(g.players.filter((p) => fake.split('|').includes(p.name)).map((p) => p.id)), [g.players, fake]);
  // Una prova con giocatori finti non va nello storico.
  useArchive(g, !GUEST && !fake);

  // Lasciata la stanza, o con carte nuove, la campana non suona più; rientrando in questa partita il timer è in pausa.
  useEffect(() => pauseTimer, []);

  const dispatch: Dispatch = useCallback((action) => send({ t: 'table', action, seq }), [send, seq]);
  // Le frasi le dice chi narra: qui la voce registrata non parla.
  const prefs = useMemo<Prefs>(
    () => ({ flavor: true, say: () => {}, timerMinutes, setTimerMinutes, phones: true, bots }),
    [timerMinutes, bots],
  );

  return (
    <Shell
      sky={sky}
      className="assistant at-table"
      universe={universeOf(view.config.universe).id}
      scene={`${tab}|${sceneOf(g)}`}
      covered={covered}
      top={
        <TopBar game={g} onCover={() => setCovered(true)}>
          {tools}
        </TopBar>
      }
      after={
        <>
          <nav className="bottomnav" aria-label="Sezioni">
            {NAV.map(([t, label, icon]) => (
              <button key={t} className={tab === t ? 'on' : ''} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}>
                {icon}
                <span>{label}</span>
              </button>
            ))}
          </nav>
          {covered && <Cover onUncover={() => setCovered(false)} />}
        </>
      }
    >
      {banners}
      {/* Resta aperta anche dietro alle altre schede: voti e scelte a metà non si perdono. */}
      <PrefsContext.Provider value={prefs}>
        <Game
          hidden={tab !== 'partita'}
          g={g}
          moves={undo}
          dispatch={dispatch}
          sounds={false}
          home="Esci"
          onHome={onLeave}
          onNewGame={() => send({ t: 'lobby' })}
        />
      </PrefsContext.Provider>
      {tab === 'partita' && !over && <RoomControls view={view} send={send} offset={offset} onLeave={onLeave} />}
      {tab === 'riepilogo' && <SummaryScreen game={g} />}
      {tab === 'regole' && <RulesScreen coins={coinsOn(g)} />}
    </Shell>
  );
}
