import { IN_SITE, SITE_URL } from './links';
import { Backdrop } from './online/client/Backdrop';
import { speak, stopVoice } from './online/client/voice';
import { tableLines } from './online/narration';
import { AudioMenu } from './ui/AudioMenu';
import { OfflineStatus } from './ui/OfflineStatus';
import { Entry } from './ui/Entry';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ExtraRole, GameHistory, HistoryAction, SetupPlayer, UniverseId } from './logic';
import { createGame, historyReducer, initHistory, normalizeExtras, toRecord, universeOf } from './logic';
import { BookIcon, CardsIcon, ChartIcon, GearIcon, MoonIcon, ScrollIcon } from './ui/art/icons';
import { UniverseContext } from './ui/art/universe';
import { Cover, TopBar } from './ui/components';
import { useScrollTop, useWakeLock } from './ui/hooks';
import { useOwnMusic } from './ui/ownMusic';
import { enableSounds, DAY_LEVEL, LOBBY_LEVEL, startMusic, stopMusic, trackFor, unlockAudio } from './ui/sounds';
import { Game } from './ui/screens/Game';
import { HistoryScreen } from './ui/screens/History';
import { RolesScreen, RulesScreen, SummaryScreen } from './ui/screens/Info';
import { SettingsScreen } from './ui/screens/Settings';
import { Setup, type SetupStage } from './ui/screens/Setup';
import { PrefsContext } from './ui/screens/shared';
import {
  loadGame,
  loadRoster,
  loadSettings,
  loadSetup,
  reopenFinished,
  saveFinished,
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
  /** Passo della preparazione aperta (null = nessuna): resta anche passando da un'altra scheda. */
  const [stage, setStage] = useState<SetupStage | null>(null);
  const [saved, setSaved] = useState(true);

  useEffect(() => void saveSettings(settings), [settings]);
  useEffect(() => void saveRoster(roster), [roster]);
  useEffect(() => void saveSetup(setupDraft), [setupDraft]);
  useEffect(() => setSaved(saveGame(history)), [history]);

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

  // In partita vale l'universo della partita; altrove quello scelto per la prossima.
  const universe = universeOf(view !== 'setup' && inGame && game ? game.settings.universe : settings.universe).id;

  // Musica: quella scelta di notte, una più tranquilla di giorno e fuori dalla partita. I brani personali hanno la precedenza.
  const own = useOwnMusic();
  const scene = !inGame || !game || game.phase === 'fine' ? 'attesa' : game.phase === 'notte' ? 'notte' : 'giorno';
  const musicOn = settings.music && !settings.muted;
  const musicWasOn = useRef(false);
  useEffect(() => {
    const inSettings = view === 'impostazioni';
    const v = settings.musicVolume;
    if (musicOn) {
      // Nelle opzioni si può ascoltare il brano della notte: non lo si copre con quello d'attesa.
      if (scene === 'notte') void startMusic(trackFor(own, universe, 'notte', settings.musicTrack), v);
      else if (!inSettings) void startMusic(scene === 'giorno' ? trackFor(own, universe, 'giorno') : scene, v * (scene === 'giorno' ? DAY_LEVEL : LOBBY_LEVEL));
    } else if (!inSettings || musicWasOn.current) stopMusic(0.5);
    musicWasOn.current = musicOn;
  }, [musicOn, settings.musicTrack, own, universe, scene, view, settings.musicVolume]);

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

  // Salva nello storico la partita conclusa; se si annulla la fine, la toglie.
  const finished = game?.phase === 'fine';
  const gameId = game?.id;
  useEffect(() => {
    if (!game || !gameId) return;
    if (finished) void saveFinished(toRecord(game, new Date().toISOString())).catch(() => undefined);
    else void reopenFinished(gameId).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, finished]);

  const dispatch = useCallback((a: HistoryAction) => {
    setHistory((h) => (h ? historyReducer(h, a) : h));
  }, []);

  // Torna in cima a ogni cambio di passo o schermata.
  const stepKey = game ? `${game.phase}-${game.nightStep}-${game.night}-${game.day?.step}-${game.day?.round}-${game.draft.suspectIndex}` : '';
  useScrollTop(`${view}|${stage}|${stepKey}`);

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
      game.players.map((p) => ({ name: p.name, role: covered ? null : p.role })),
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
    openSetup();
  };

  const onStart = (
    players: SetupPlayer[],
    discover = false,
    wolves?: number,
    extras: ExtraRole[] = [],
    universe: UniverseId = settings.universe,
  ) => {
    const g = createGame({
      players,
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
          onUniverseChange={(universe) => setSettings((s) => ({ ...s, universe }))}
          onCancel={() => {
            setStage(null);
            setView('partita');
          }}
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
        <main className="main" aria-hidden={covered}>
          {!saved && active && (
            <p className="blocked-inline" role="alert">
              Questo telefono non ha più spazio per salvare la partita: non chiudere l’app finché non finisce.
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
                history={history}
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
    <Entry title="Assistente narratore" text="Raduna da 10 a 15 giocatori. Tieni il telefono con te e guida il villaggio, una notte alla volta.">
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
