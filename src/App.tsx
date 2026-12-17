import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { GameHistory, HistoryAction, SetupPlayer } from './logic';
import { createGame, historyReducer, initHistory, toRecord } from './logic';
import { BookIcon, CardsIcon, ChartIcon, GearIcon, MoonIcon, ScrollIcon } from './ui/art/icons';
import { NapCard } from './ui/art/NapCard';
import { Sky } from './ui/art/Scene';
import { Cover, TopBar } from './ui/components';
import { useWakeLock } from './ui/hooks';
import { Game } from './ui/screens/Game';
import { HistoryScreen } from './ui/screens/History';
import { RolesScreen, RulesScreen, SummaryScreen } from './ui/screens/Info';
import { SettingsScreen } from './ui/screens/Settings';
import { Setup } from './ui/screens/Setup';
import {
  deleteRecord,
  loadGame,
  loadRoster,
  loadSettings,
  loadSetup,
  putRecord,
  saveGame,
  saveRoster,
  saveSettings,
  saveSetup,
  type Settings,
} from './ui/storage';

type View = 'partita' | 'setup' | 'ruoli' | 'riepilogo' | 'regole' | 'storico' | 'impostazioni';

function randomSeed(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
}

function newId(): string {
  return typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `g-${Date.now().toString(36)}-${randomSeed().toString(36)}`;
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [roster, setRoster] = useState<string[]>(loadRoster);
  const [setupDraft, setSetupDraft] = useState<SetupPlayer[]>(loadSetup);
  const [history, setHistory] = useState<GameHistory | null>(loadGame);
  const [view, setView] = useState<View>('partita');
  // In sessionStorage: un ricaricamento (es. aggiornamento dell'app) resta nella partita,
  // un nuovo avvio mostra la home con «Riprendi partita».
  const [inGame, setInGameState] = useState(() => sessionStorage.getItem('lupus.inGame') === '1');
  const setInGame = (v: boolean) => {
    sessionStorage.setItem('lupus.inGame', v ? '1' : '0');
    setInGameState(v);
  };
  const [covered, setCovered] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => saveRoster(roster), [roster]);
  useEffect(() => saveSetup(setupDraft), [setupDraft]);
  useEffect(() => saveGame(history), [history]);

  const game = history?.present ?? null;
  const active = !!game && game.phase !== 'fine';
  const wake = useWakeLock(active && settings.wakeLock && inGame);

  // Salva nello storico la partita conclusa; se si annulla la fine, la toglie.
  const finished = game?.phase === 'fine';
  const gameId = game?.id;
  useEffect(() => {
    if (!game || !gameId) return;
    if (finished) void putRecord(toRecord(game, new Date().toISOString())).catch(() => undefined);
    else void deleteRecord(gameId).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, finished]);

  const dispatch = useCallback((a: HistoryAction) => {
    setHistory((h) => (h ? historyReducer(h, a) : h));
  }, []);

  // Torna in cima a ogni cambio di passo o schermata.
  const stepKey = game ? `${game.phase}-${game.nightStep}-${game.night}-${game.day?.step}-${game.day?.round}-${game.draft.suspectIndex}` : '';
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }, [stepKey, view]);

  const go = (v: View) => {
    setView(v);
  };

  const startNew = () => {
    if (active && !confirm('C’è una partita in corso: iniziandone una nuova verrà abbandonata. Continuare?')) return;
    setSetupDraft((d) => d.map((p) => ({ ...p, role: null })));
    setView('setup');
  };

  const onStart = (players: SetupPlayer[]) => {
    const g = createGame({
      players,
      silenceMode: settings.silenceMode,
      seed: randomSeed(),
      id: newId(),
      now: new Date().toISOString(),
    });
    setHistory(initHistory(g));
    setInGame(true);
    setView('partita');
  };

  const sky = !game || !inGame
    ? 'notte'
    : game.phase === 'notte'
      ? 'notte'
      : game.phase === 'fine'
        ? game.winner === 'lupi'
          ? 'sangue'
          : 'giorno'
        : 'giorno';

  let screen: ReactNode;
  switch (view) {
    case 'setup':
      screen = (
        <Setup
          roster={roster}
          onRosterChange={setRoster}
          draft={setupDraft}
          onDraftChange={setSetupDraft}
          onStart={onStart}
          onCancel={() => setView('partita')}
        />
      );
      break;
    case 'ruoli':
      screen = <RolesScreen />;
      break;
    case 'regole':
      screen = <RulesScreen />;
      break;
    case 'riepilogo':
      screen = <SummaryScreen game={game} />;
      break;
    case 'storico':
      screen = (
        <HistoryScreen
          onApplySilence={(m) => {
            setSettings((s) => ({ ...s, silenceMode: m }));
            setView('impostazioni');
          }}
        />
      );
      break;
    case 'impostazioni':
      screen = (
        <SettingsScreen
          settings={settings}
          onChange={setSettings}
          roster={roster}
          onRosterChange={setRoster}
          currentGameMode={active ? game!.settings.silenceMode : null}
          wakeStatus={{ attivo: 'attivo', 'non-supportato': 'non supportato da questo browser', inattivo: 'inattivo' }[wake]}
        />
      );
      break;
    default:
      screen =
        history && inGame ? (
          <Game
            history={history}
            dispatch={dispatch}
            sounds={settings.sounds}
            onHome={() => setInGame(false)}
            onNewGame={startNew}
          />
        ) : (
          <Home
            canResume={active}
            hasFinished={!!game && game.phase === 'fine'}
            onResume={() => setInGame(true)}
            onNew={startNew}
            onRules={() => go('regole')}
          />
        );
  }

  const nav: [View, string, ReactNode][] = [
    ['partita', 'Partita', <MoonIcon size={24} />],
    ['ruoli', 'Ruoli', <CardsIcon size={24} />],
    ['riepilogo', 'Segreti', <ScrollIcon size={24} />],
    ['regole', 'Regole', <BookIcon size={24} />],
    ['storico', 'Storico', <ChartIcon size={24} />],
    ['impostazioni', 'Opzioni', <GearIcon size={24} />],
  ];

  return (
    <div className={`app theme-${sky}`}>
      <Sky mode={sky} />
      <TopBar game={inGame || view === 'riepilogo' ? game : null} onCover={() => setCovered(true)} />
      <main ref={mainRef} className="main" aria-hidden={covered}>
        {screen}
      </main>
      <nav className="bottomnav" aria-label="Sezioni">
        {nav
          .filter(([v]) => v !== 'riepilogo' || !!game)
          .map(([v, label, icon]) => (
            <button
              key={v}
              className={view === v || (v === 'partita' && view === 'setup') ? 'on' : ''}
              aria-current={view === v ? 'page' : undefined}
              onClick={() => go(v)}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
      </nav>
      {covered && <Cover onUncover={() => setCovered(false)} />}
      <div className="rotate-hint" aria-hidden="true">
        <p>Ruota il telefono in verticale</p>
      </div>
    </div>
  );
}

function Home({
  canResume,
  hasFinished,
  onResume,
  onNew,
  onRules,
}: {
  canResume: boolean;
  hasFinished: boolean;
  onResume: () => void;
  onNew: () => void;
  onRules: () => void;
}) {
  return (
    <div className="screen home">
      <div className="home-hero">
        <div className="home-fan" aria-hidden="true">
          <NapCard role="veggente" width={100} label={false} />
          <NapCard role="lupo" width={100} label={false} />
          <NapCard role="tenente" width={100} label={false} />
        </div>
        <h1 className="home-title">Lupus</h1>
        <p className="home-sub">L’assistente del narratore</p>
      </div>
      <div className="home-actions">
        {canResume && (
          <button className="btn primary big" onClick={onResume}>
            Riprendi partita
          </button>
        )}
        <button className={`btn big${canResume ? '' : ' primary'}`} onClick={onNew}>
          Nuova partita
        </button>
        {hasFinished && (
          <button className="btn ghost" onClick={onResume}>
            Rivedi l’ultima partita
          </button>
        )}
        <button className="btn ghost" onClick={onRules}>
          Leggi le regole
        </button>
      </div>
    </div>
  );
}
