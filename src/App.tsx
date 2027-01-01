import { IN_SITE, SITE_URL } from './links';
import { Backdrop } from './online/client/Backdrop';
import { speak, stopVoice } from './online/client/voice';
import { tableLines } from './online/narration';
import { AudioMenu } from './ui/AudioMenu';
import { OfflineStatus } from './ui/OfflineStatus';
import { Entry } from './ui/Entry';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ExtraRole, GameHistory, HistoryAction, SetupPlayer, UniverseId } from './logic';
import { coinsOn, createGame, historyReducer, initHistory, movesOf, normalizeExtras, trailOn, universeOf, wolvesOf } from './logic';
import { BookIcon, ChartIcon, GearIcon, MoonIcon, ScrollIcon } from './ui/art/icons';
import { UniverseContext } from './ui/art/universe';
import { Cover, TopBar } from './ui/components';
import { useArchive, useScrollTop, useWakeLock } from './ui/hooks';
import { gameMusic, lobbyMusic, enableSounds, DAY_LEVEL, LOBBY_LEVEL, startMusic, stopMusic, unlockAudio } from './ui/sounds';
import { Game, sceneOf } from './ui/screens/Game';
import { HistoryScreen } from './ui/screens/History';
import { RulesScreen, SummaryScreen } from './ui/screens/Info';
import { session } from './ui/safeStorage';
import { SettingsScreen } from './ui/screens/Settings';
import { Setup, type SetupStage } from './ui/screens/Setup';
import { resetTimer } from './ui/timer';
import { PrefsContext } from './ui/screens/shared';
import {
  gameChangedElsewhere,
  loadPlayable,
  loadRoster,
  loadSettings,
  loadSetup,
  saveGame,
  saveRoster,
  saveSettings,
  saveSetup,
  type Settings,
} from './ui/storage';

type View = 'partita' | 'setup' | 'riepilogo' | 'regole' | 'storico' | 'impostazioni';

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
  const [history, setHistory] = useState<GameHistory | null>(loadPlayable);
  const [view, setView] = useState<View>('partita');
  // In sessionStorage: un ricaricamento (es. aggiornamento dell'app) resta nella partita,
  // un nuovo avvio mostra la home con «Riprendi partita».
  const [inGame, setInGameState] = useState(() => session.get('lupus.inGame') === '1');
  const setInGame = (v: boolean) => {
    session.set('lupus.inGame', v ? '1' : '0');
    setInGameState(v);
  };
  const [covered, setCovered] = useState(false);
  /** Passo della preparazione aperta (null = nessuna): resta anche passando da un'altra scheda. */
  const [stage, setStage] = useState<SetupStage | null>(null);
  const [saved, setSaved] = useState(true);

  useEffect(() => void saveSettings(settings), [settings]);
  useEffect(() => void saveRoster(roster), [roster]);
  useEffect(() => void saveSetup(setupDraft), [setupDraft]);
  /** La partita letta da un'altra scheda: è già salvata, riscriverla la rimanderebbe indietro. */
  const elsewhere = useRef<GameHistory | null>(null);
  useEffect(() => {
    if (!history || history !== elsewhere.current) setSaved(saveGame(history));
  }, [history]);
  // Con l'app aperta in due schede si va avanti da una sola: l'altra la segue, invece di riscrivere la partita com'era.
  useEffect(() => {
    const follow = () => {
      if (!gameChangedElsewhere()) return;
      const h = loadPlayable();
      elsewhere.current = h;
      if (h?.present.day?.step !== 'discussione') resetTimer();
      setHistory(h);
    };
    window.addEventListener('storage', follow);
    document.addEventListener('visibilitychange', follow);
    return () => {
      window.removeEventListener('storage', follow);
      document.removeEventListener('visibilitychange', follow);
    };
  }, []);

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

  useEffect(() => enableSounds(settings.sounds && !settings.muted), [settings.sounds, settings.muted]);

  // Musica: quella scelta di notte, una più tranquilla di giorno e fuori dalla partita.
  const scene = !inGame || !game || game.phase === 'fine' ? 'attesa' : game.phase === 'notte' ? 'notte' : 'giorno';
  const world = game?.settings.universe;
  const waiting = inGame && view !== 'setup' ? 'attesa' : lobbyMusic(settings.universe);
  const musicOn = settings.music && !settings.muted;
  const musicWasOn = useRef(false);
  useEffect(() => {
    const inSettings = view === 'impostazioni';
    const v = settings.musicVolume;
    if (musicOn) {
      // Nelle opzioni si può ascoltare il brano della notte: non lo si copre con quello d'attesa.
      if (scene === 'notte') void startMusic(gameMusic(world, true, settings.musicTrack), v);
      else if (!inSettings) void startMusic(scene === 'giorno' ? gameMusic(world, false) : waiting, v * (scene === 'giorno' ? DAY_LEVEL : LOBBY_LEVEL));
    } else if (!inSettings || musicWasOn.current) stopMusic(0.5);
    musicWasOn.current = musicOn;
  }, [musicOn, world, waiting, settings.musicTrack, scene, view, settings.musicVolume]);

  // Voce del narratore: legge la frase di ogni passo, una volta sola.
  const voiceOn = settings.voice && !settings.muted && inGame;
  const names = game?.players.map((p) => p.name) ?? [];
  const say = useCallback(
    (lines: string[]) => {
      if (voiceOn) void speak(lines, names);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [voiceOn, names.join('|')],
  );
  const lines = game && inGame ? tableLines(game, settings.flavor) : [];
  const linesKey = lines.length ? `${game!.id}|${game!.night}|${game!.phase}|${game!.nightStep}|${lines.join(' ')}` : '';
  useEffect(() => {
    if (!game || !inGame) return;
    const playScene = game.phase === 'notte' && (game.nightStep !== 'sospetti' || game.draft.suspectIndex === 0);
    void speak(lines, names, {
      voice: voiceOn,
      scene: playScene
        ? { id: game.id, night: game.night, step: game.nightStep, universe: universeOf(game.settings.universe).id }
        : undefined,
    });
    return stopVoice;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linesKey, voiceOn]);

  useArchive(game);

  const dispatch = useCallback((a: HistoryAction) => {
    setHistory((h) => (h ? historyReducer(h, a) : h));
  }, []);

  // Torna in cima a ogni cambio di passo o schermata.
  useScrollTop(`${view}|${stage}|${game ? sceneOf(game) : ''}`);

  // Da un'altra scheda «Partita» riporta alla preparazione lasciata a metà.
  const go = (v: View) => {
    if (v !== 'partita') return setView(v);
    if (view === 'setup') setStage(null);
    setView(stage && view !== 'setup' ? 'setup' : 'partita');
  };
  const openSetup = () => {
    setStage('nomi');
    setView('setup');
  };

  const startNew = () => {
    if (active && !confirm('C’è una partita in corso: iniziandone una nuova verrà abbandonata. Continuare?')) return;
    setSetupDraft((d) => d.map((p) => ({ ...p, role: null })));
    openSetup();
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
      // Nelle partite più vecchie il fantasma era una carta: adesso è un cittadino, come chiunque altro.
      game.players.map((p) => ({ name: p.name, role: covered ? null : p.role === 'fantasma' ? 'cittadino' : p.role })),
      covered,
      wolvesOf(game),
      game.settings.extras ?? [],
      game.settings.universe ?? 'classico',
      coinsOn(game),
      trailOn(game),
      true,
    );
  };

  /** Abbandona la partita e torna alla preparazione (stessi nomi, ruoli da riassegnare). */
  const abandon = () => {
    if (!game) return;
    if (!confirm('Abbandonare la partita in corso e prepararne una nuova?')) return;
    resetTimer();
    setHistory(null);
    setInGame(false);
    setSetupDraft(game.players.map((p) => ({ name: p.name, role: null })));
    openSetup();
  };

  const onStart = (
    players: SetupPlayer[],
    discover = false,
    wolves?: number,
    extras: ExtraRole[] = [],
    universe: UniverseId = universeOf(settings.universe).id,
    coins = settings.coins,
    falseTrail = settings.falseTrail,
    again = false,
  ) => {
    const g = createGame({
      players,
      discover,
      wolves,
      extras,
      universe,
      coins,
      falseTrail,
      again,
      seed: randomSeed(),
      id: newId(),
      now: new Date().toISOString(),
    });
    // Il timer della partita di prima non deve suonare in questa.
    resetTimer();
    setHistory(initHistory(g));
    setInGame(true);
    setStage(null);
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

  // Schede e regole seguono la partita aperta; altrimenti quella che si sta per preparare.
  const withCoins = inGame && game ? coinsOn(game) : settings.coins;
  const withTrail = inGame && game ? trailOn(game) : settings.falseTrail;
  let screen: ReactNode;
  switch (view) {
    case 'setup':
      screen = (
        <Setup
          stage={stage ?? 'nomi'}
          onStageChange={setStage}
          roster={roster}
          onRosterChange={setRoster}
          draft={setupDraft}
          onDraftChange={setSetupDraft}
          onStart={(players, discover, wolves, extras) => onStart(players, discover, wolves, extras)}
          wolvesPref={settings.wolves}
          onWolvesPrefChange={(w) => setSettings((s) => ({ ...s, wolves: w }))}
          extras={normalizeExtras(settings.extras)}
          onExtrasChange={(e) => setSettings((s) => ({ ...s, extras: e }))}
          coins={settings.coins}
          onCoinsChange={(coins) => setSettings((s) => ({ ...s, coins }))}
          falseTrail={settings.falseTrail}
          onFalseTrailChange={(falseTrail) => setSettings((s) => ({ ...s, falseTrail }))}
          onUniverseChange={(universe) => setSettings((s) => ({ ...s, universe }))}
          onCancel={() => {
            setStage(null);
            setView('partita');
          }}
        />
      );
      break;
    case 'regole':
      screen = <RulesScreen coins={withCoins} trail={withTrail} />;
      break;
    case 'riepilogo':
      screen = <SummaryScreen game={game} />;
      break;
    case 'storico':
      screen = (
        <HistoryScreen
          onRoster={(names) =>
            setRoster((r) => {
              const known = new Set(r.map((x) => x.toLocaleLowerCase('it')));
              return [...r, ...names.filter((x) => !known.has(x.toLocaleLowerCase('it')))].sort((a, b) => a.localeCompare(b, 'it'));
            })
          }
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
          gameInProgress={active}
          onRestart={restartSame}
          onAbandon={abandon}
          wakeStatus={{ attivo: 'attivo', 'non-supportato': 'non supportato da questo browser', inattivo: 'inattivo' }[wake]}
        />
      );
      break;
    default:
      screen = !(history && inGame) && (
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
    ['riepilogo', 'Segreti', <ScrollIcon size={24} />],
    ['regole', 'Regole', <BookIcon size={24} />],
    ['storico', 'Storico', <ChartIcon size={24} />],
    ['impostazioni', 'Opzioni', <GearIcon size={24} />],
  ];

  return (
    <UniverseContext.Provider value={universe}>
      <div className={`app online assistant theme-${sky}`} data-universe={universe}>
        <Backdrop mode={sky} />
        <TopBar game={inGame || view === 'riepilogo' ? game : null} onCover={() => setCovered(true)}>
          <AudioMenu
            prefs={settings}
            voice
            onChange={(patch) => {
              if (patch.muted === false || patch.music || patch.sounds || patch.voice) unlockAudio();
              setSettings((s) => ({ ...s, ...patch }));
            }}
          />
        </TopBar>
        <main className="main">
          {!saved && active && (
            <p className="blocked-inline" role="alert">
              Il telefono non riesce a salvare la partita: lo spazio è finito o il browser non lo permette (navigazione privata, cookie bloccati). Non chiudere e non ricaricare l’app finché non finisce.
            </p>
          )}
          {/* La partita resta aperta anche dietro alle altre schede: voti e scelte a metà non si perdono. */}
          {history && inGame && (
            <PrefsContext.Provider
              value={{
                flavor: settings.flavor,
                say,
                timerMinutes: settings.timerMinutes,
                setTimerMinutes: (n) => setSettings((s) => ({ ...s, timerMinutes: n })),
              }}
            >
              <Game
                hidden={view !== 'partita'}
                g={history.present}
                moves={history.past.length}
                turn={movesOf(history)}
                dispatch={dispatch}
                sounds={settings.sounds && !settings.muted}
                onHome={() => setInGame(false)}
                onNewGame={startNew}
              />
            </PrefsContext.Provider>
          )}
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
    <Entry title="Assistente narratore" text="Raduna i giocatori. Tieni il telefono con te e guida il villaggio, una notte alla volta.">
      <div className="stack">
        {!IN_SITE && (
          <a className="version" href={SITE_URL}>
            <strong>L’app ha una nuova casa</strong>
            <span className="small">
              Assistente e gioco online ora stanno in un solo sito. Per portarti lo storico: Storico → esporta, poi importa di là.
            </span>
          </a>
        )}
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
      </div>
      <div className="home-links">
        <button className="btn ghost" onClick={onRules}>
          Leggi le regole
        </button>
        {IN_SITE && (
          <a className="btn ghost" href="/">
            Cambia modalità
          </a>
        )}
      </div>
      <OfflineStatus />
    </Entry>
  );
}
