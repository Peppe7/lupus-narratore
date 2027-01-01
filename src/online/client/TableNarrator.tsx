import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { coinsOn, trailOn, universeOf } from '../../logic';
import { BookIcon, MoonIcon, ScrollIcon } from '../../ui/art/icons';
import { Cover, TopBar } from '../../ui/components';
import { useArchive } from '../../ui/hooks';
import { Game, sceneOf } from '../../ui/screens/Game';
import { RulesScreen, SummaryScreen } from '../../ui/screens/Info';
import { PrefsContext, type Dispatch, type Prefs } from '../../ui/screens/shared';
import { timerKeyOf } from '../../ui/screens/Timer';
import { adoptTimer, pauseTimer, remainingOf, useTimerState } from '../../ui/timer';
import type { ClientMsg, RoomView } from '../protocol';
import { GUEST } from './connection';
import { Presence } from './Presence';
import { RoomControls } from './RoomControls';
import { Shell, type SkyMode } from './Shell';

type Tab = 'partita' | 'riepilogo' | 'regole';

const NAV: [Tab, string, ReactNode][] = [
  ['partita', 'Partita', <MoonIcon size={24} />],
  ['riepilogo', 'Segreti', <ScrollIcon size={24} />],
  ['regole', 'Regole', <BookIcon size={24} />],
];

/**
 * Narratore al Tavolo: le stesse schermate dell'assistente, ma la partita sta nella stanza.
 * Ogni mossa parte da qui, il server la applica e aggiorna carta e appunti sui telefoni dei giocatori.
 */
export function TableNarrator({
  view,
  send,
  offset,
  online,
  sky,
  tools,
  banners,
}: {
  view: RoomView;
  send: (msg: ClientMsg) => boolean;
  offset: number;
  /** Il telefono è collegato alla stanza. */
  online: boolean;
  sky: SkyMode;
  /** Pulsanti della barra in alto. */
  tools: ReactNode;
  /** Avvisi della stanza. */
  banners: ReactNode;
}) {
  const g = view.full!;
  const { seq, undo } = view.table!;
  const [tab, setTab] = useState<Tab>('partita');
  const [covered, setCovered] = useState(false);
  const [timerMinutes, setTimerMinutes] = useState(view.config.minutes);
  const over = g.phase === 'fine';
  // I giocatori hanno lo stesso nome dei membri della stanza.
  const fake = view.members.filter((m) => m.bot && !m.standIn).map((m) => m.name).join('|');
  const bots = useMemo(() => new Set(g.players.filter((p) => fake.split('|').includes(p.name)).map((p) => p.id)), [g.players, fake]);
  // Una prova con giocatori finti non va nello storico.
  useArchive(g, !GUEST && !fake);

  // Lasciata la stanza, o con carte nuove, la campana non suona più; rientrando in questa partita il timer è in pausa.
  useEffect(() => pauseTimer, []);
  useSharedTimer(view, send, offset, online);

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
      top={
        <>
          <TopBar game={g} onCover={() => setCovered(true)}>
            {tools}
          </TopBar>
          {!over && <Presence view={view} offset={offset} />}
        </>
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
          onNewGame={() => send({ t: 'lobby' })}
        />
      </PrefsContext.Provider>
      {tab === 'partita' && !over && <RoomControls view={view} send={send} offset={offset} />}
      {tab === 'riepilogo' && <SummaryScreen game={g} />}
      {tab === 'regole' && <RulesScreen coins={coinsOn(g)} trail={trailOn(g)} />}
    </Shell>
  );
}

/** Il timer lo tiene questo telefono: a ogni comando, e quando ci si ricollega, la stanza lo ripete sui telefoni di chi gioca. */
function useSharedTimer(view: RoomView, send: (msg: ClientMsg) => boolean, offset: number, online: boolean) {
  const g = view.full!;
  const talking = g.phase === 'giorno' && g.day?.step === 'discussione';
  const key = timerKeyOf(g);
  const timer = useTimerState(key);
  /** L'ultima volta che si è parlato alla stanza c'era un timer. */
  const told = useRef(false);
  const { endAt, remainingMs, totalMs } = timer ?? {};
  useEffect(() => {
    if (!online || !talking) return;
    const room = view.game?.timer;
    if (timer) told.current = send({ t: 'tableTimer', timer: { left: remainingOf(timer), total: timer.totalMs, running: timer.endAt !== null } });
    else if (told.current) told.current = !send({ t: 'tableTimer', timer: null });
    // Pagina riaperta da capo: il timer c'è ancora sui telefoni degli altri, e si riprende da lì.
    else if (room) adoptTimer(key, room.total, room.left ?? Math.max(0, room.endsAt - Date.now() - offset), room.left === undefined);
    // Solo quando cambia qualcosa su questo telefono, non a ogni risposta della stanza.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [send, online, talking, key, endAt, remainingMs, totalMs]);
}
