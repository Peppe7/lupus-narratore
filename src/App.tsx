import { ONLINE_URL } from './links';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ExtraRole, GameHistory, HistoryAction, SetupPlayer, UniverseId } from './logic';
import { createGame, historyReducer, initHistory, normalizeExtras, toRecord, universeOf } from './logic';
import { BookIcon, CardsIcon, ChartIcon, GearIcon, MoonIcon, ScrollIcon } from './ui/art/icons';
import { RoleCard } from './ui/art/RoleCard';
import { UniverseContext } from './ui/art/universe';
import { Sky } from './ui/art/Scene';
import { Cover, TopBar } from './ui/components';
import { useWakeLock } from './ui/hooks';
import { enableSounds, startMusic, stopMusic, unlockAudio } from './ui/sounds';
import { Game } from './ui/screens/Game';
import { HistoryScreen } from './ui/screens/History';
import { RolesScreen, RulesScreen, SummaryScreen } from './ui/screens/Info';
import { SettingsScreen } from './ui/screens/Settings';
import { Setup } from './ui/screens/Setup';
import { PrefsContext } from './ui/screens/shared';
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

  // iOS sblocca l'audio solo dentro un gesto: lo facciamo al primo tocco.
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true, capture: true });
    window.addEventListener('touchend', unlock, { once: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', unlock, { capture: true });
      window.removeEventListener('touchend', unlock, { capture: true });
    };
  }, []);

  const game = history?.present ?? null;
  const active = !!game && game.phase !== 'fine';
  const wake = useWakeLock(active && settings.wakeLock && inGame);

  useEffect(() => enableSounds(settings.sounds), [settings.sounds]);

  // Musica notturna: suona per tutta la notte e sfuma all'alba.
  const night = inGame && game?.phase === 'notte';
  useEffect(() => {
    if (settings.music && night) void startMusic(settings.musicTrack, settings.musicVolume);
    else if (view !== 'impostazioni') stopMusic(night ? 0.5 : 3);
  }, [settings.music, settings.musicTrack, night, view, settings.musicVolume]);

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
  }, [stepKey, view]);

  const go = (v: View) => {
    setView(v);
  };

  const startNew = () => {
    if (active && !confirm('C’è una partita in corso: iniziandone una nuova verrà abbandonata. Continuare?')) return;
    setSetupDraft((d) => d.map((p) => ({ ...p, role: null })));
    setView('setup');
  };

  /** Ricomincia dalla notte 1 con gli stessi giocatori e ruoli (con le carte coperte, se i ruoli non erano ancora noti). */
  const restartSame = () => {
    if (!game) return;
    const covered = !!game.discovering;
    const question = covered
      ? 'Ricominciare da capo con gli stessi giocatori? I ruoli si scopriranno di nuovo nella prima notte. La partita in corso andrà persa.'
      : 'Ricominciare da capo con gli stessi giocatori e gli stessi ruoli? La partita in corso andrà persa.';
    if (!confirm(question)) return;
    onStart(
      game.players.map((p) => ({ name: p.name, role: covered ? null : p.role })),
      game.settings.silenceMode,
      covered,
      game.settings.wolves,
      game.settings.extras ?? [],
      game.settings.universe ?? 'classico',
    );
  };

  /** Abbandona la partita e torna alla preparazione (stessi nomi, ruoli da riassegnare). */
  const abandon = () => {
    if (!game) return;
    if (!confirm('Abbandonare la partita in corso e prepararne una nuova?')) return;
    setHistory(null);
    setInGame(false);
    setSetupDraft(game.players.map((p) => ({ name: p.name, role: null })));
    setView('setup');
  };

  const onStart = (
    players: SetupPlayer[],
    silenceMode = settings.silenceMode,
    discover = false,
    wolves?: number,
    extras: ExtraRole[] = [],
    universe: UniverseId = settings.universe,
  ) => {
    const g = createGame({
      players,
      silenceMode,
      discover,
      wolves,
      extras,
      universe,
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
          onStart={(players, discover, wolves, extras) => onStart(players, settings.silenceMode, discover, wolves, extras)}
          wolvesPref={settings.wolves}
          onWolvesPrefChange={(w) => setSettings((s) => ({ ...s, wolves: w }))}
          extras={normalizeExtras(settings.extras)}
          onExtrasChange={(e) => setSettings((s) => ({ ...s, extras: e }))}
          onUniverseChange={(universe) => setSettings((s) => ({ ...s, universe }))}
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
          gameInProgress={active}
          onRestart={restartSame}
          onAbandon={abandon}
          wakeStatus={{ attivo: 'attivo', 'non-supportato': 'non supportato da questo browser', inattivo: 'inattivo' }[wake]}
        />
      );
      break;
    default:
      screen =
        history && inGame ? (
          <PrefsContext.Provider
            value={{
              flavor: settings.flavor,
              timerMinutes: settings.timerMinutes,
              setTimerMinutes: (n) => setSettings((s) => ({ ...s, timerMinutes: n })),
            }}
          >
            <Game
              history={history}
              dispatch={dispatch}
              sounds={settings.sounds}
              onHome={() => setInGame(false)}
              onNewGame={startNew}
            />
          </PrefsContext.Provider>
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

  // In partita vale l'universo della partita; altrove quello scelto per la prossima.
  const universe = universeOf(view !== 'setup' && inGame && game ? game.settings.universe : settings.universe).id;

  const nav: [View, string, ReactNode][] = [
    ['partita', 'Partita', <MoonIcon size={24} />],
    ['ruoli', 'Ruoli', <CardsIcon size={24} />],
    ['riepilogo', 'Segreti', <ScrollIcon size={24} />],
    ['regole', 'Regole', <BookIcon size={24} />],
    ['storico', 'Storico', <ChartIcon size={24} />],
    ['impostazioni', 'Opzioni', <GearIcon size={24} />],
  ];

  return (
    <UniverseContext.Provider value={universe}>
      <div className={`app theme-${sky}`} data-universe={universe}>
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
    </UniverseContext.Provider>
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
          <RoleCard role="veggente" width={100} />
          <RoleCard role="lupo" width={100} />
          <RoleCard role="tenente" width={100} />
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
        <a className="version" href={ONLINE_URL}>
          <strong>Siete lontani? Gioca online</strong>
          <span className="small">Ognuno dal suo schermo, anche senza narratore</span>
        </a>
      </div>
    </div>
  );
}
