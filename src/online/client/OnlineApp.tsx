import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  CAST,
  FOE,
  EXTRA_ROLES,
  capital,
  cleanName as tidyName,
  MAX_GHOSTS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  TEST_PLAYERS,
  ROLES,
  ROLE_ORDER,
  inUniverse,
  listNames,
  majorityNeeded,
  maxExtras,
  maxWolves,
  penanceLine,
  scaredLine,
  compositionFor,
  extraCards,
  suggestedComposition,
  suspectRolesText,
  testTable,
  toRecord,
  toggleExtra,
  onCard,
  universeOf,
  roleCall,
  roleInfo,
  wakeTitle,
} from '../../logic';
import type { ExtraRole, NightStep, Role } from '../../logic';
import { BookIcon, RoleIcon, MoonIcon, SunIcon, CoinIcon } from '../../ui/art/icons';
import { RoleCard, RoleScene } from '../../ui/art/RoleCard';
import { useScrollTop, useSettled, useWakeLock } from '../../ui/hooks';
import { local, usePersistent, withDefaults } from '../../ui/safeStorage';
import { loadSettings } from '../../ui/storage';
import { UniversePicker, useUniverse, useWords } from '../../ui/art/universe';
import { gameMusic, lobbyMusic, DAY_LEVEL, LOBBY_LEVEL, enableSounds, keepInBackground, onAudioBack, playSound, setAudioSession, setSoundsVolume, startMusic, stopMusic, unlockAudio } from '../../ui/sounds';
import { GameModePicker, EXTRA_TEXT, Option } from '../../ui/screens/shared';
import { fmt } from '../../ui/screens/Timer';
import { Sheet } from '../../ui/Sheet';
import { LOBBY_PAGES } from '../protocol';
import type { Choice, ClientMsg, CoinPower as Power, LobbyPage, NarratorMode, PlayerPublic, RoomView, Spoken, Task, TimerState } from '../protocol';
import { AudioMenu, type AudioPrefs } from '../../ui/AudioMenu';
import { NameList, namesOrCount } from '../../ui/NameList';
import { Notes } from '../../ui/Notes';
import { Recap, Winners } from '../../ui/Finale';
import { Entry } from '../../ui/Entry';
import { Guide } from '../../ui/Guide';
import { saveFinished } from '../../ui/storage';
import { Presence, ShareRoom } from './Presence';
import { RoomControls, SessionActions, TimeSettings } from './RoomControls';
import { CardBack, NightCard, TornCard } from './Cards';
import { Farewell, OutPlaque } from './Farewell';
import { RoleSheet, RolesInPlay } from './RolesInPlay';
import { SayPanel } from './SayPanel';
import { lineStarts, MUSIC_VOLUME, setVoiceVolume, speak, stopVoice } from './voice';
import { Shell, type SkyMode } from './Shell';
import { TableNarrator } from './TableNarrator';
import { createRoomCode, forgetRoom, GUEST, guestKey, lastRoom, openGuest, rememberRoom, pageUrl, saveName, savedName, useRoom } from './connection';

/** Falso se il messaggio non è partito. */
type Send = (msg: ClientMsg) => boolean;

/* ====================== Preferenze audio del telefono ====================== */

// L'interruttore del silenzioso vale anche qui, e la chiamata su Discord non si interrompe.
setAudioSession('ambient');
// Passando a Discord il narratore continua, dove il telefono lo permette.
keepInBackground();
const KEY_AUDIO = guestKey('lupus.online.audio');
/** Al tavolo i telefoni di chi gioca partono muti, o suonerebbero tutti insieme: chi vuole accende il suo, e la scelta si ricorda a parte. */
interface PhoneAudio extends AudioPrefs {
  cardMuted: boolean;
}
// Le schede in più partono mute: suona e parla solo la prima.
const AUDIO_ON: PhoneAudio = {
  music: !GUEST, musicVolume: MUSIC_VOLUME, sounds: !GUEST, soundsVolume: 1, voice: !GUEST, voiceVolume: 1, muted: false, cardMuted: true,
};
function loadAudio(): PhoneAudio {
  return withDefaults(AUDIO_ON, local.json(KEY_AUDIO));
}

/* ====================== App ====================== */

function codeFromUrl(): string | null {
  const s = new URLSearchParams(location.search).get('s');
  return s && /^[A-Z2-9]{4,8}$/i.test(s) ? s.toUpperCase() : null;
}

export function OnlineApp() {
  const [code, setCode] = useState<string | null>(codeFromUrl);
  const [name, setName] = useState(savedName);
  // Dopo un ricaricamento (es. aggiornamento del sito) si rientra da soli nella stessa stanza.
  const [audio, setAudio] = useState(loadAudio);
  useEffect(() => void local.set(KEY_AUDIO, JSON.stringify(audio)), [audio]);
  const [entered, setEntered] = useState(() => !!code && lastRoom() === code);

  const enter = (c: string, n: string) => {
    unlockAudio();
    // Sblocca anche la voce di riserva su iPhone: va avviata dentro un tocco.
    try {
      window.speechSynthesis?.speak(new SpeechSynthesisUtterance(''));
    } catch {
      /* niente voce */
    }
    saveName(n);
    setName(n);
    setCode(c);
    history.replaceState(null, '', pageUrl(c));
    rememberRoom(c);
    setEntered(true);
  };

  if (!code || !entered || !name) {
    return (
      <Shell
        sky="notte"
        universe={universeOf(loadSettings().universe).id}
        top={
          <header className="topbar">
            <span className="topbar-title">
              <MoonIcon size={20} /> LUPUS!
            </span>
            <span className="spacer" />
            <OnlineAudio audio={audio} setAudio={setAudio} />
          </header>
        }
      >
        <Home code={code} name={name} audio={audio} onEnter={enter} />
      </Shell>
    );
  }
  return (
    <Room
      code={code}
      name={name}
      audio={audio}
      setAudio={setAudio}
      onLeave={() => {
        forgetRoom();
        setEntered(false);
        setCode(null);
        history.replaceState(null, '', pageUrl(null));
      }}
    />
  );
}

/* ====================== Ingresso ====================== */

function Home({
  code,
  name,
  audio,
  onEnter,
}: {
  code: string | null;
  name: string;
  audio: PhoneAudio;
  onEnter: (code: string, name: string) => void;
}) {
  useGameAudio(null, audio, 0);
  const [n, setN] = useState(name);
  const [c, setC] = useState(code ?? '');
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cleanName = tidyName(n);
  const cleanCode = c.trim().toUpperCase();
  const last = code ? null : lastRoom();

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      onEnter(await createRoomCode(universeOf(loadSettings().universe).id), cleanName);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Entry title="Gioco online" text="Ognuno ha la sua carta sul proprio schermo. Da lontano aprite una chiamata di gruppo; dal vivo scegliete «Narratore al Tavolo».">
        <label className="field">
          <span>Il tuo nome</span>
          <input value={n} onChange={(e) => setN(e.target.value)} maxLength={24} autoComplete="nickname" placeholder="Come ti chiamano" />
        </label>
        {code ? (
          <>
            <p className="room-invite">
              Sei invitato nella stanza <strong>{code}</strong>
            </p>
            <button className="btn primary big wide" disabled={!cleanName} onClick={() => onEnter(code, cleanName)}>
              Entra
            </button>
          </>
        ) : (
          <>
            {last && (
              <button className="btn primary big wide" disabled={!cleanName} onClick={() => onEnter(last, cleanName)}>
                Torna nella stanza {last}
              </button>
            )}
            <button className={`btn big wide${last ? '' : ' primary'}`} disabled={!cleanName || busy} onClick={create}>
              Crea una stanza
            </button>
            <div className="or">oppure</div>
            <div className="add-row">
              <input
                value={c}
                onChange={(e) => setC(e.target.value)}
                placeholder="Codice stanza"
                autoCapitalize="characters"
                maxLength={12}
                aria-label="Codice stanza"
              />
              <button className="btn" disabled={!cleanName || !/^[A-Z2-9]{4,8}$/.test(cleanCode)} onClick={() => onEnter(cleanCode, cleanName)}>
                Entra
              </button>
            </div>
            {cleanCode.length >= 4 && !/^[A-Z2-9]{4,8}$/.test(cleanCode) &&
              <p className="hint">Controlla il codice. Usa da 4 a 8 lettere o cifre da 2 a 9.</p>}
          </>
        )}
        {err && <p className="blocked-inline">{err}</p>}
        <NotSaved />
        <div className="home-links">
          <button className="btn ghost" onClick={() => setGuide(true)}>
            Ruoli e regole
          </button>
          <a className="btn ghost" href="/">
            Cambia modalità
          </a>
        </div>
        {guide && createPortal(<Guide onClose={() => setGuide(false)} />, document.querySelector('.app')!)}
    </Entry>
  );
}

/* ====================== Stanza ====================== */

function Room({
  code,
  name,
  audio,
  setAudio,
  onLeave,
}: {
  code: string;
  name: string;
  audio: PhoneAudio;
  setAudio: (a: PhoneAudio) => void;
  onLeave: () => void;
}) {
  const conn = useRoom(code, name);
  const { view, status, joinError, send, out } = conn;
  // Finché si gioca la stanza resta fresca nella memoria del telefono.
  useEffect(() => {
    if (view && !out) rememberRoom(code);
  }, [code, view, out]);
  const talking = useGameAudio(out ? null : view, audio, conn.offset);
  // Con lo schermo spento il telefono si scollega e il turno scade. Al tavolo chi gioca lo usa solo come carta: resta acceso
  // se ha l'audio, o mentre corre il tempo della discussione, che deve veder scadere.
  const counting = !!view?.game?.timer && view.game.timer.left === undefined;
  useWakeLock(!out && !!view?.game && view.game.phase !== 'fine' && (!isCard(view) || !audio.cardMuted || counting));

  if (out) {
    return (
      <Shell sky="notte" scene="fuori">
        <div className="screen">
          <h1 className="title">Sei fuori dalla stanza</h1>
          <p>{out}</p>
          <button className="btn primary wide" onClick={() => onLeave()}>
            Torna all’inizio
          </button>
        </div>
      </Shell>
    );
  }
  if (joinError && conn.waiting) {
    return (
      <Shell sky="notte" scene="attesa">
        <div className="screen">
          <h1 className="title">Aspetta la conferma</h1>
          <p role="status">{joinError}</p>
          <button className="btn wide" onClick={() => onLeave()}>
            Annulla
          </button>
        </div>
      </Shell>
    );
  }
  if (joinError) {
    return (
      <Shell sky="notte" scene="errore">
        <div className="screen">
          <h1 className="title">{conn.canReturn ? 'Eri già al tavolo?' : 'Non riesci a entrare'}</h1>
          <p className="blocked-inline">{joinError}</p>
          {conn.canReturn && (
            <button className="btn primary wide" onClick={conn.takeSeat}>
              Sono {name}: riprendo il mio posto
            </button>
          )}
          <button className="btn wide" onClick={() => onLeave()}>
            Torna indietro
          </button>
        </div>
      </Shell>
    );
  }
  if (!view) {
    return (
      <Shell sky="notte">
        <div className="screen center">
          <MoonIcon size={56} />
          <p>{status === 'offline' ? 'Connessione persa, riprovo…' : 'Entro nella stanza…'}</p>
          <button className="btn ghost" onClick={() => onLeave()}>Torna indietro</button>
        </div>
      </Shell>
    );
  }

  const g = view.game;
  const table = view.config.mode === 'tavolo';
  const sky: SkyMode =
    view.stage !== 'gioco' || !g
      ? 'notte'
      : g.phase === 'notte'
        ? 'notte'
        : g.phase === 'fine' && g.winner === 'lupi'
          ? 'sangue'
          : 'giorno';
  const scene = !g ? view.stage : table && g.phase !== 'fine' ? g.id : `${g.id}|${g.night}|${g.phase}|${g.day?.step}|${g.day?.round}|${g.nightStep}`;

  const banners = (
    <>
      {status !== 'online' ? (
        <p className="notice toast" role="status">Riconnessione in corso. Attendi prima di scegliere.</p>
      ) : conn.feedback && <div className="receipt" role="status">{conn.feedback}</div>}
      {view.error && <p className="blocked-inline toast">{view.error}</p>}
      {/* In sala i comandi della stanza stanno con il gruppo. */}
      {g?.phase === 'fine' && <SessionActions view={view} send={send} />}
      <Notice view={view} />
      <Claims view={view} send={send} />
    </>
  );
  if (view.stage === 'gioco' && view.table && view.full) {
    return (
      <TableNarrator
        key={view.full.id}
        view={view}
        send={send}
        offset={conn.offset}
        online={status === 'online'}
        sky={sky}
        banners={banners}
        tools={<OnlineAudio audio={audio} setAudio={setAudio} voice={false} />}
      />
    );
  }

  return (
    <Shell
      sky={sky}
      scene={scene}
      universe={universeOf(view.config.universe).id}
      top={
        <>
          <RoomBar view={view} status={status} latency={conn.latency} audio={audio} setAudio={setAudio} />
          {g && g.phase !== 'fine' && !table && view.me.manages && <Presence view={view} offset={conn.offset} />}
        </>
      }
    >
      {banners}
      {view.stage === 'lobby' || !g ? (
        <Lobby view={view} send={send} />
      ) : (
        <>
          {g.phase !== 'fine' && <RoomControls key={g.id} view={view} send={send} offset={conn.offset} />}
          {!g.paused && <GameScreen key={g.id} view={view} send={send} offset={conn.offset} talking={talking} />}
        </>
      )}
    </Shell>
  );
}

/** Il telefono non salva niente: finché la pagina è aperta si gioca come sempre, ma chi la chiude deve farsi riconoscere. */
function NotSaved() {
  return usePersistent() ? null : (
    <p className="hint" role="note">
      Questo browser non salva i dati (navigazione privata, cookie bloccati o spazio finito). Puoi giocare, ma tieni aperta la pagina: se la
      chiudi o la ricarichi, per riprendere il posto rientra con lo stesso nome e fatti confermare da chi narra o da chi gestisce la stanza.
    </p>
  );
}

/** Chi vuole riprendersi il posto da un altro dispositivo: decide chi narra o chi gestisce la stanza. */
function Claims({ view, send }: { view: RoomView; send: Send }) {
  return view.claims.map((c) => (
    <section key={c.id} className="claim card-panel" role="alertdialog" aria-label={`Rientro di ${c.name}`}>
      <strong>{c.name} chiede di rientrare da un altro dispositivo</strong>
      <p className="small">Conferma solo se sai che è davvero {c.name}: chi entra vede la sua carta.</p>
      <div className="row">
        <button className="btn primary" onClick={() => send({ t: 'admit', id: c.id, yes: true })}>
          Confermo
        </button>
        <button className="btn" onClick={() => send({ t: 'admit', id: c.id, yes: false })}>
          Rifiuta
        </button>
      </div>
    </section>
  ));
}

/** Avviso per tutti, che sparisce da solo. */
function Notice({ view }: { view: RoomView }) {
  const at = view.notice?.at ?? 0;
  const [gone, setGone] = useState(0);
  const left = at + 10_000 - view.serverNow;
  useEffect(() => {
    if (left <= 0) return;
    const t = window.setTimeout(() => setGone(at), left);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  return view.notice && left > 0 && gone !== at ? (
    <p className="notice toast" role="status">
      {view.notice.text}
    </p>
  ) : null;
}

/** `card`: il telefono di chi gioca con un Narratore al Tavolo, che si accende e si spegne per conto suo. */
function OnlineAudio({ audio, setAudio, voice, card = false }: { audio: PhoneAudio; setAudio: (a: PhoneAudio) => void; voice?: boolean; card?: boolean }) {
  const change = ({ muted, ...patch }: Partial<AudioPrefs>) => {
    // Sblocca l'audio solo quando si accende qualcosa.
    if (muted === false || patch.music || patch.sounds || patch.voice) unlockAudio();
    setAudio({ ...audio, ...patch, ...(muted !== undefined && { [card ? 'cardMuted' : 'muted']: muted }) });
  };
  const silent = 'Su iPhone conta anche l’interruttore laterale del silenzioso.';
  return (
    <AudioMenu
      prefs={card ? { ...audio, muted: audio.cardMuted } : audio}
      onChange={change}
      voice={voice}
      note={card ? `Vale solo per questo telefono: quello di chi narra suona per conto suo. ${silent}` : silent}
    />
  );
}

/** Prima di distribuire: qualcuno al tavolo risulta scollegato. */
function AwaySheet({ view, send, onClose }: { view: RoomView; send: Send; onClose: () => void }) {
  const away = view.members.filter((m) => !m.online && !m.bot);
  const many = away.length > 1;
  const names = away.map((m) => m.name);
  const go = (what: 'togli' | 'tieni') => {
    send({ t: 'start', away: what });
    onClose();
  };
  if (!away.length) return null;
  const bots = view.members.some((m) => m.bot);
  const left = view.members.filter((m) => !m.narrator && (m.online || m.bot)).length;
  const why = away.some((m) => m.narrator) ? 'Per iniziare senza chi narra, scegli prima un altro narratore.' : !bots && left < MIN_PLAYERS ? `Senza ${many ? 'di loro' : 'questa persona'} restate in ${left}: servono almeno ${MIN_PLAYERS} giocatori.` : null;
  return (
    <Sheet title={many ? 'Mancano alcune persone' : 'Manca una persona'} onClose={onClose}>
      <p>
        <strong>{namesOrCount(names, listNames)}</strong> {many ? 'non risultano in linea' : 'non risulta in linea'}. Forse {many ? 'hanno' : 'ha'} solo lo schermo spento.
      </p>
      <NameList names={names} label="Chi manca" />
      <button className="btn primary wide" autoFocus onClick={onClose}>
        Aspetta ancora
      </button>
      <button className="btn wide" disabled={!!why} onClick={() => go('togli')}>
        Inizia senza {many ? 'di loro' : 'questa persona'}
      </button>
      {why && <p className="muted small">{why}</p>}
      <button className="btn ghost wide" onClick={() => go('tieni')}>
        Dai la carta anche a chi manca
      </button>
    </Sheet>
  );
}

function Signal({ status, latency }: { status: string; latency: number | null }) {
  const online = status === 'online';
  const level = !online ? 0 : latency == null ? 1 : latency < 250 ? 3 : latency < 700 ? 2 : 1;
  const label = online && latency != null ? `Latenza ${latency} ms` : status;
  return (
    <span className={`signal net-${status}`} role="img" aria-label={label} title={label}>
      {[1, 2, 3].map(i => <i key={i} style={{ opacity: i <= level ? 1 : .24 }} />)}
      {online && latency != null && <small>{latency} ms</small>}
    </span>
  );
}

function RoomBar({
  view,
  status,
  latency,
  audio,
  setAudio,
}: {
  view: RoomView;
  status: string;
  latency: number | null;
  audio: PhoneAudio;
  setAudio: (a: PhoneAudio) => void;
}) {
  const g = view.game;
  const [guide, setGuide] = useState(false);
  // Al tavolo il telefono di chi gioca è solo la sua carta: a che punto siamo lo dice chi narra, fino alla fine.
  const card = isCard(view) && g?.phase !== 'fine';
  const label = !g || card ? `Stanza ${view.code}` : g.phase === 'fine' ? 'Fine' : g.phase === 'notte' ? `Notte ${g.night}` : `Giorno ${g.night}`;
  return (
    <header className="topbar">
      <span className="topbar-title">
        {g && g.phase !== 'notte' && !card ? <SunIcon size={20} /> : <MoonIcon size={20} />}
        {label}
      </span>
      {g && !card && withCoins(view) && (
        <span className="coins-mini" aria-label={`Monete: ${g.coins}`}>
          {Array.from({ length: g.coins }, (_, i) => (
            <CoinIcon key={i} size={20} />
          ))}
        </span>
      )}
      <span className="spacer" />
      <Signal status={status} latency={latency} />
      <button className="btn small rules-btn" aria-label="Ruoli e regole" onClick={() => setGuide(true)}>
        <BookIcon size={18} />
        Regole
      </button>
      <OnlineAudio audio={audio} setAudio={setAudio} voice={view.config.mode === 'tavolo' ? false : undefined} card={isCard(view)} />
      {guide && createPortal(<Guide coins={withCoins(view)} trail={withTrail(view)} onClose={() => setGuide(false)} />, document.querySelector('.app')!)}
    </header>
  );
}

/** Si gioca con le monete del villaggio? */
const withCoins = (view: RoomView) => view.config.coins !== false;
/** I lupi possono lasciare una falsa traccia? */
const withTrail = (view: RoomView) => view.config.falseTrail !== false;

/** Narratore al Tavolo, visto da chi gioca: il telefono fa solo da carta. */
const isCard = (view: RoomView) => view.config.mode === 'tavolo' && !view.me.narrator;

/** Musica, versi e voce, uguali su tutti i telefoni. Al tavolo chi gioca li sente solo se accende i suoi. */
function useGameAudio(view: RoomView | null, prefs: PhoneAudio, offset: number): boolean {
  const muted = view && isCard(view) ? prefs.cardMuted : prefs.muted;
  const audio = muted ? { music: false, sounds: false, voice: false } : prefs;
  const g = view?.game;
  const phase = g?.phase;
  const step = g?.nightStep;
  const sayKey = g ? `${g.id}|${g.night}|${g.phase}|${g.nightStep}|${g.day?.step}|${g.day?.round}|${g.say.join(' ')}` : '';
  const auto = !g?.paused && view?.config.mode === 'auto';
  // L'audio è ripartito dopo una pausa del telefono: si ripete la frase di adesso, che nessuno ha sentito.
  const [back, setBack] = useState(0);
  const [voice, setVoice] = useState<{ key: string; talking: boolean } | null>(null);
  useEffect(
    () =>
      onAudioBack(() => {
        setBack((n) => n + 1);
      }),
    [],
  );

  // Finché la stanza non risponde vale l'universo scelto su questo telefono, come all'ingresso.
  const universe = view ? view.config.universe : loadSettings().universe;
  const track = !phase ? lobbyMusic(universe) : phase === 'fine' ? 'attesa' : gameMusic(universe, phase === 'notte');
  const volume = prefs.musicVolume ?? MUSIC_VOLUME;
  useEffect(() => {
    if (!audio.music) stopMusic(0.2);
    else {
      const scale = !phase || phase === 'fine' ? LOBBY_LEVEL : phase === 'notte' ? 1 : DAY_LEVEL;
      const epoch = g?.musicSince != null && track.includes('-') ? g.musicSince - offset : undefined;
      void startMusic(track, volume * scale, epoch);
    }
  }, [phase, audio.music, track, volume, g?.musicSince, offset, back]);

  useEffect(() => enableSounds(audio.sounds), [audio.sounds]);
  useEffect(() => setSoundsVolume(prefs.soundsVolume ?? 1), [prefs.soundsVolume]);
  useEffect(() => setVoiceVolume(prefs.voiceVolume ?? 1), [prefs.voiceVolume]);

  useEffect(() => {
    if (!g || !audio.sounds) return;
    if (phase === 'notte' && step === 'intro' && g.night > 1) void playSound('gufo', .32);
    else if (phase === 'notte' && step === 'lupi') void playSound('ululato', .28);
    else if (phase === 'mattina') void playSound('gallo', 0.8);
    else if (phase === 'fine') void playSound(g.winner === 'lupi' ? 'ululato' : 'gallo');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, step, g?.night, g?.id]);

  useEffect(() => {
    if (!g || g.paused) return;
    const scene = g.phase === 'notte'
      ? { id: g.id, night: g.night, step: g.nightStep, universe: universeOf(view.config.universe).id }
      : undefined;
    void speak(g.say, g.players.map((p) => p.name), {
      scene,
      voice: auto && audio.voice,
      onTalk: (talking) => setVoice({ key: sayKey, talking }),
    });
    return stopVoice;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sayKey, auto, g?.paused, audio.voice, back]);

  // Si sceglie solo quando il narratore ha finito: fa fede la voce di questo telefono; se è spenta, la durata della frase.
  const openAt = g?.openAt ?? null;
  const said = auto && audio.voice && voice?.key === sayKey ? voice.talking : null;
  const until = openAt === null || said === false ? 0 : openAt + (said ? 6000 : 0);
  const [, wake] = useState(0);
  const left = until - (Date.now() + offset);
  useEffect(() => {
    if (left <= 0) return;
    const t = window.setTimeout(() => wake((n) => n + 1), left + 30);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [until, offset]);
  return left > 0;
}

/* ====================== Sala d'attesa ====================== */

const MODES: { mode: NarratorMode; label: string; text: string }[] = [
  {
    mode: 'auto',
    label: 'Narratore Automatico',
    text: 'L’app chiama i ruoli da sola, con voce, suoni e tempi. Giocano tutti, ognuno dal proprio telefono. Se siete lontani, restate in chiamata per discutere.',
  },
  {
    mode: 'tavolo',
    label: 'Narratore al Tavolo',
    text: 'Siete insieme, senza carte vere: una persona chiama i ruoli a voce e registra tutto dal suo telefono. Sugli altri ci sono la propria carta, gli appunti e il tempo della discussione; ognuno può accendere musica ed effetti dall’altoparlante in alto.',
  },
];

/** Le schermate della sala: brevi, una alla volta. Chi aspetta vede le stesse. */
const PAGE_LABEL: Record<LobbyPage, string> = { gruppo: 'Gruppo', narratore: 'Narra', gioco: 'Gioco', ruoli: 'Ruoli', avvio: 'Avvio' };

function Lobby({ view, send }: { view: RoomView; send: Send }) {
  const { me } = view;
  // Se chi ha creato la stanza non c'è, la gestisce il primo collegato.
  const host = me.manages;
  const boss = view.members.find((m) => m.host && m.online) ?? view.members.find((m) => !m.bot && m.online);
  const [asking, setAsking] = useState(false);
  const away = view.members.some((m) => !m.online && !m.bot);

  // Gli altri seguono la schermata di chi gestisce, finché non ne aprono una da soli.
  const led = view.lobbyPage ?? LOBBY_PAGES[0];
  const [own, setOwn] = useState<LobbyPage | null>(null);
  useEffect(() => setOwn(null), [host]);
  const page = own ?? led;
  const at = LOBBY_PAGES.indexOf(page);
  const go = (to: LobbyPage) => {
    // Chi gestisce la cambia subito sul suo telefono, senza aspettare la risposta della stanza.
    setOwn(host || to !== led ? to : null);
    if (host) send({ t: 'lobbyPage', page: to });
  };
  useScrollTop(page);
  // «Distribuisci le carte» compare dov'era «Avanti»: un doppio tocco non deve far partire la partita.
  const settled = useSettled(page);

  return (
    <div className="screen lobby" data-page={page}>
      {asking && away && <AwaySheet view={view} send={send} onClose={() => setAsking(false)} />}
      <nav className="lobby-steps" aria-label="Preparazione della partita">
        {LOBBY_PAGES.map((p, i) => (
          <button key={p} className={p === page ? 'on' : ''} aria-current={p === page ? 'step' : undefined} onClick={() => go(p)}>
            <span className="step-n">{i + 1}</span>
            {PAGE_LABEL[p]}
            {!host && p === led && p !== page && <span className="step-led" role="img" aria-label={`${boss?.name ?? 'Chi gestisce'} è qui`} />}
          </button>
        ))}
      </nav>
      {host && !me.host && (
        <p className="notice" role="status">
          Chi ha creato la stanza è scollegato: finché non torna la gestisci tu.
        </p>
      )}
      <LobbyGroup view={view} send={send} />
      <section className="card-panel settings-online">
        {page === 'narratore' && <LobbyNarrator view={view} send={send} />}
        {page === 'gioco' && <LobbyGame view={view} send={send} />}
        {page === 'ruoli' && <LobbyRoles view={view} send={send} />}
        {page === 'avvio' && <LobbyTimes view={view} send={send} />}
        {/* Sul telefono la prima schermata è solo il gruppo: il riepilogo le sta accanto dove c'è posto. */}
        {(page === 'avvio' || page === 'gruppo') && <LobbySummary view={view} minutes={page !== 'avvio'} />}
      </section>

      <div className="actionbar">
        {host ? (
          <>
            {at > 0 && (
              <button className="btn ghost" onClick={() => go(LOBBY_PAGES[at - 1])}>
                ← Indietro
              </button>
            )}
            {page !== 'avvio' ? (
              <button className="btn primary" onClick={() => settled() && go(LOBBY_PAGES[at + 1])}>
                Avanti →
              </button>
            ) : (
              <button
                className="btn primary"
                disabled={!!view.startBlock}
                onClick={() => {
                  if (!settled()) return;
                  if (away) setAsking(true);
                  else send({ t: 'start' });
                }}
              >
                {view.startBlock ?? 'Distribuisci le carte'}
              </button>
            )}
          </>
        ) : page === led ? (
          <span className="muted small">
            {boss ? <strong>{boss.name}</strong> : 'Chi gestisce la stanza'} prepara la partita: qui segui le sue scelte in diretta.
          </span>
        ) : (
          <button className="btn wide" onClick={() => setOwn(null)}>
            Torna a seguire {boss?.name ?? 'chi gestisce'}
          </button>
        )}
      </div>
    </div>
  );
}

/** I numeri della partita che si sta preparando. */
function planOf({ config, members }: RoomView) {
  const playing = members.filter((m) => !m.narrator).length;
  const n = Math.max(MIN_PLAYERS, playing);
  const suggested = Math.min(suggestedComposition(n).lupo, maxWolves(n, config.extras));
  const wolves = config.wolves ?? suggested;
  // Si prepara la partita mentre gli altri arrivano: se i conti non tornano lo dice il pulsante per iniziare.
  return { playing, n, suggested, wolves, maxW: maxWolves(Math.max(n, TEST_PLAYERS), config.extras), fits: maxExtras(n, wolves) };
}

/** Codice della stanza e chi c'è. Sugli schermi larghi resta sempre a sinistra. */
function LobbyGroup({ view, send }: { view: RoomView; send: Send }) {
  const { config, me } = view;
  const host = me.manages;
  const { playing } = planOf(view);
  const bots = view.members.filter((m) => m.bot).length;
  const hard = !!config.hardBots && config.mode !== 'tavolo';

  // Numero libero per il prossimo giocatore aperto da questo computer.
  const lastGuest = useRef(1);
  const addGuest = () => {
    let k = lastGuest.current + 1;
    while (view.members.some((m) => m.name === `Giocatore ${k}`)) k++;
    lastGuest.current = k;
    openGuest(view.code, k);
  };

  return (
    <div className="lobby-side">
      <section className="room-code card-panel">
        <span className="muted small">Codice della stanza</span>
        <strong className="code">{view.code}</strong>
        <ShareRoom code={view.code} label="Invita amici" text="Vieni a giocare a lupi e villaggio!" />
      </section>
      <NotSaved />

      <h2 className="seats-title">
        Al tavolo{' '}
        <span className="muted small">
          {playing === 1 ? '1 giocatore' : `${playing} giocatori`}{playing >= MAX_PLAYERS && ', il massimo'}
        </span>
      </h2>
      <ul className="members">
        {view.members.map((m) => (
          <li key={m.id} className={m.online ? '' : 'away'}>
            <span className={`dot${m.online ? ' on' : ''}`} />
            <span className="m-name">
              {m.name}
              {m.id === me.id && <span className="muted"> (tu)</span>}
            </span>
            {m.host && <span className="badge">host</span>}
            {m.narrator && <span className="badge narr">narratore</span>}
            {(host || me.narrator) && m.id !== me.id && (
              <button className="btn ghost small" aria-label={`Togli ${m.name}`} onClick={() => send({ t: 'kick', id: m.id })}>
                ✕
              </button>
            )}
          </li>
        ))}
      </ul>
      {!host && <p className="muted small">Se devi andare via, chiedi a chi gestisce la stanza di toglierti dal tavolo.</p>}

      {host && (playing < testTable(config.extras) || bots > 0) && (
        <section className="bots card-panel">
          <p>
            {bots > 0
              ? `Partita di prova: ${bots === 1 ? '1 giocatore finto sceglie' : `${bots} giocatori finti scelgono`} ${hard ? (bots === 1 ? 'ragionando, parla e può mentire' : 'ragionando, parlano e possono mentire') : 'a caso'}${config.mode === 'tavolo' ? ', quando glielo dice chi narra' : ''}. Se entra qualcuno, prende ${bots === 1 ? 'il suo posto' : 'il posto di uno di loro'}.${config.mode === 'tavolo' ? '' : hard ? ' Nella discussione puoi rispondergli con i pulsanti, anche bluffando.' : ' Da difficili parlano, e gli si risponde con i pulsanti.'}`
              : config.mode === 'tavolo'
                ? 'Vuoi provare senza altri telefoni? I posti liberi li occupano giocatori finti: nel loro turno chi narra tocca un pulsante e scelgono a caso.'
                : 'Siete in pochi? Fai un giro di prova: i posti liberi li occupano giocatori finti che scelgono da soli.'}
          </p>
          {bots > 0 && config.mode !== 'tavolo' && (
            <div className="seg wide-seg" role="group" aria-label="Difficoltà dei bot">
              {[false, true].map((x) => (
                <button key={`${x}`} className={`seg-btn${hard === x ? ' sel' : ''}`} aria-pressed={hard === x} onClick={() => send({ t: 'config', config: { hardBots: x } })}>
                  {x ? 'Bot difficili' : 'Bot facili'}
                </button>
              ))}
            </div>
          )}
          <div className="row">
            {playing < testTable(config.extras) && (
              <button className="btn" onClick={() => send({ t: 'bots', fill: true })}>
                Aggiungi giocatori di prova
              </button>
            )}
            {bots > 0 && (
              <button className="btn ghost" onClick={() => send({ t: 'bots', fill: false })}>
                Togli i giocatori di prova
              </button>
            )}
            <button className="btn ghost only-desktop" onClick={addGuest}>
              Apri un altro giocatore in una nuova scheda
            </button>
          </div>
        </section>
      )}
      <SessionActions view={view} send={send} />
    </div>
  );
}

/** Se narra l'app o una persona, e quale. */
function LobbyNarrator({ view, send }: { view: RoomView; send: Send }) {
  const { config, me } = view;
  const host = me.manages;
  const people = view.members.filter((m) => !m.bot);
  return (
    <>
      <h2>Chi narra?</h2>
      <div className="seg wide-seg" role="group" aria-label="Narratore">
        {MODES.map(({ mode, label }) => (
          <button
            key={mode}
            className={`seg-btn${config.mode === mode ? ' sel' : ''}`}
            aria-pressed={config.mode === mode}
            disabled={!host}
            onClick={() => send({ t: 'config', config: { mode } })}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="muted small">{MODES.find((m) => m.mode === config.mode)?.text}</p>
      {config.mode === 'tavolo' && (
        <>
          <h3>{people.some((m) => m.narrator) || !host ? 'Narra' : 'Tocca chi narra'}</h3>
          <div className="chips" role="group" aria-label="Chi narra al tavolo">
            {people.map((m) => (
              <button key={m.id} className={`chip${m.narrator ? ' sel' : ''}`} aria-pressed={m.narrator} disabled={!host} onClick={() => send({ t: 'narrator', id: m.id })}>
                {m.name}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

/** Con o senza monete, e in quale universo. */
function LobbyGame({ view, send }: { view: RoomView; send: Send }) {
  const host = view.me.manages;
  const u = useUniverse();
  return (
    <>
      <GameModePicker coins={withCoins(view)} disabled={!host} onChange={(coins) => send({ t: 'config', config: { coins } })} />
      <h2>Scegli la cronaca</h2>
      <UniversePicker value={u.id} disabled={!host} onChange={(universe) => send({ t: 'config', config: { universe } })} />
    </>
  );
}

function Stepper({ label, value, min, max, disabled, less, more, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  less: string;
  more: string;
  onChange: (n: number) => void;
}) {
  return (
    <div className="opt-row">
      <span>{label}</span>
      <div className="stepper" role="group" aria-label={label}>
        <button className="btn small" aria-label={less} disabled={disabled || value <= min} onClick={() => onChange(value - 1)}>
          −
        </button>
        <strong className="wolf-num">{value}</strong>
        <button className="btn small" aria-label={more} disabled={disabled || value >= max} onClick={() => onChange(value + 1)}>
          +
        </button>
      </div>
    </div>
  );
}

/** Lupi, ruoli in più e varianti: tessere piccole, e una riga sola che dice cosa fa l'ultima toccata. */
function LobbyRoles({ view, send }: { view: RoomView; send: Send }) {
  const { config, me } = view;
  const host = me.manages;
  const w = useWords();
  const { playing, n, suggested, wolves, maxW, fits } = planOf(view);
  const [about, setAbout] = useState<ExtraRole | 'traccia' | null>(null);
  const chosen = extraCards(config.extras).length;
  const trail = withTrail(view);
  const tiles: { id: ExtraRole | 'traccia'; role: Role; name: string; on: boolean; text: string; toggle: () => void }[] = [
    ...EXTRA_ROLES.map((r) => ({
      id: r,
      role: r,
      name: w(CAST[r].name),
      on: config.extras.includes(r),
      text: EXTRA_TEXT[r],
      toggle: () => send({ t: 'config', config: { extras: toggleExtra(config.extras, r) } }),
    })),
    {
      id: 'fantasma',
      role: 'fantasma',
      name: 'Fantasmi',
      on: config.extras.includes('fantasma'),
      text: `I primi ${MAX_GHOSTS} che escono, tranne chi sta con i lupi, ogni notte tolgono il voto a una persona. Non occupano una carta`,
      toggle: () => send({ t: 'config', config: { extras: toggleExtra(config.extras, 'fantasma') } }),
    },
    {
      id: 'traccia',
      role: 'lupo',
      name: 'Falsa traccia',
      on: trail,
      text: w('Una volta a partita i lupi fanno sembrare un lupo, agli occhi del veggente, la persona che vogliono. Se siete in pochi, toglila'),
      toggle: () => send({ t: 'config', config: { falseTrail: !trail } }),
    },
  ];
  const told = tiles.find((t) => t.id === about);
  const grid = (list: typeof tiles, label: string) => (
    <div className={`extra-grid tiles${list.length < 3 ? ' flat' : ''}`} role="group" aria-label={label}>
      {list.map((t) => (
        <button
          key={t.id}
          className={`extra-card tile role-${t.role}${t.on ? ' on' : ''}`}
          aria-pressed={t.on}
          title={t.text}
          onClick={() => {
            // Chi aspetta non cambia niente, ma toccando legge cosa fa il ruolo.
            setAbout(t.id);
            if (host) t.toggle();
          }}
        >
          <RoleScene role={t.role} width={36} />
          <strong>{t.name}</strong>
        </button>
      ))}
    </div>
  );
  return (
    <>
      <Stepper label={`Lupi · ${suggested === 1 ? 'suggerito 1' : `suggeriti ${suggested}`}`} value={wolves} min={1} max={maxW} disabled={!host} less="Un lupo in meno" more="Un lupo in più" onChange={(x) => send({ t: 'config', config: { wolves: x } })} />
      <h2 className="seats-title">
        Ruoli in più
        <span className={`muted small${playing >= MIN_PLAYERS && chosen > fits ? ' too-many' : ''}`}>
          {playing >= MIN_PLAYERS ? `${chosen} su ${fits} possibili in ${n}` : `${chosen} scelti`}
        </span>
      </h2>
      <p className="role-about small" role="status">
        {told ? (
          <>
            <strong>{told.name}</strong> · {told.text}.
          </>
        ) : (
          <span className="muted">
            Tocca un ruolo {host ? 'per aggiungerlo o toglierlo' : ''} e leggi qui cosa fa. Veggente e tenente ci sono sempre.
          </span>
        )}
      </p>
      {grid(tiles.slice(0, -2), 'Ruoli in più')}
      <h2>Varianti</h2>
      {grid(tiles.slice(-2), 'Varianti')}
    </>
  );
}

function LobbyTimes({ view, send }: { view: RoomView; send: Send }) {
  const { config, me } = view;
  return (
    <>
      <Stepper label="Minuti di discussione" value={config.minutes} min={1} max={20} disabled={!me.manages} less="Un minuto in meno" more="Un minuto in più" onChange={(minutes) => send({ t: 'config', config: { minutes } })} />
      {config.mode !== 'tavolo' && <TimeSettings view={view} send={send} />}
    </>
  );
}

/** Tutto quello che si è scelto, in poche righe: si controlla prima di distribuire le carte. */
function LobbySummary({ view, minutes }: { view: RoomView; minutes: boolean }) {
  const { config } = view;
  const u = useUniverse();
  const w = useWords();
  const { playing, wolves } = planOf(view);
  const narrator = view.members.find((m) => m.narrator);
  const deal = compositionFor(playing, wolves, config.extras);
  const ready = playing >= MIN_PLAYERS && deal.cittadino >= 0;
  const rows: [string, ReactNode][] = [
    ['Narra', config.mode === 'tavolo' ? narrator?.name ?? 'da scegliere' : 'l’app'],
    ['Modalità', withCoins(view) ? 'Party, con monete' : 'Classica, senza monete'],
    ['Cronaca', u.name],
    ['Giocatori', playing],
    ...(config.hardBots && config.mode !== 'tavolo' && view.members.some((m) => m.bot) ? [['Bot', 'difficili, possono mentire'] as [string, ReactNode]] : []),
    ...(minutes ? [['Discussione', config.minutes === 1 ? '1 minuto' : `${config.minutes} minuti`] as [string, ReactNode]] : []),
    ['Fantasmi', config.extras.includes('fantasma') ? 'sì' : 'no'],
    [w('Falsa traccia dei lupi'), withTrail(view) ? 'sì' : 'no'],
  ];
  return (
    <section className="lobby-summary" aria-label="Riepilogo della partita">
      <h2>La partita</h2>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h3>Carte da distribuire</h3>
      {ready ? (
        <ul className="deal-chips">
          {ROLE_ORDER.filter((r) => deal[r] > 0).map((r) => (
            <li key={r}>
              <RoleIcon role={r} size={18} />
              {w(deal[r] > 1 ? ROLES[r].plural : CAST[r].name)}
              {deal[r] > 1 && <strong> ×{deal[r]}</strong>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">{playing < MIN_PLAYERS ? `Si vedono da ${MIN_PLAYERS} giocatori in su.` : 'I ruoli scelti sono più dei posti: togline qualcuno.'}</p>
      )}
    </section>
  );
}

/* ====================== Partita ====================== */

/** Mentre il narratore parla: le sue parole, riga dopo riga, uguali per tutti. */
function Telling({ view }: { view: RoomView }) {
  const g = view.game!;
  const starts = lineStarts(g.say, g.players.map((p) => p.name));
  return (
    <section className="telling" aria-live="polite" key={g.say.join(' ')}>
      <NightCard step={g.nightStep} turning />
      {g.say.map((l, i) => (
        <p key={i} style={{ animationDelay: `${starts[i]}s` }}>
          {l}
        </p>
      ))}
      <Hush />
    </section>
  );
}

const Hush = () => (
  <div className="hush muted small">
    <span className="waves" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
    Parla il narratore: poi si sceglie.
  </div>
);

/**
 * Manda le mosse insieme al momento della partita che si ha davanti: se intanto è passato, il server non le usa per quello
 * dopo. Quelle di un doppio tocco, finite su una schermata appena arrivata, non partono nemmeno.
 */
function usePlay(view: RoomView, send: Send): Send {
  const { turn } = view.game!;
  const { task } = view;
  const settled = useSettled([turn, task?.k, !!task && 'result' in task && !!task.result].join('|'));
  return (msg) => (msg.t === 'wolfChat' || settled()) && send({ ...msg, turn });
}

function GameScreen({
  view,
  send,
  offset,
  talking: speaking,
}: {
  view: RoomView;
  send: Send;
  offset: number;
  talking: boolean;
}) {
  const g = view.game!;
  const { me, task } = view;
  const play = usePlay(view, send);
  // Di giorno si discute e si vota anche mentre il narratore parla: la domanda è già sullo schermo.
  const talking = speaking && g.phase !== 'giorno';

  // Vibra quando tocca a te.
  const taskKey = task && !talking ? `${task.k}|${g.night}|${g.phase}|${g.nightStep}|${g.day?.round}` : '';
  useEffect(() => {
    if (taskKey && !g.paused) navigator.vibrate?.(g.phase === 'notte' ? 200 : 80);
  }, [taskKey, g.phase, g.paused]);

  if (g.phase === 'fine') return <Victory view={view} send={send} />;
  if (isCard(view)) return <TableCard view={view} offset={offset} />;

  return (
    <div className={`screen play table phase-${g.phase}`}>
      <Farewell view={view} />
      <Fallen view={view} />
      <aside className="t-card">
        {me.alive === false && <OutPlaque view={view} table={false} />}
        <Haunted view={view} />
        <MyCard view={view} />
        {g.phase === 'notte' && <NightTalk view={view} />}
      </aside>
      <div className="t-main">
        {g.phase === 'notte' ? (
          talking ? (
            <Telling view={view} />
          ) : task ? (
            <TaskPanel view={view} task={task} send={play} />
          ) : (
            <Sleeping view={view} />
          )
        ) : (
          <DayArea view={view} send={play} offset={offset} talking={talking} />
        )}
      </div>
      <aside className="t-players">
        <Roster view={view} />
        <section className="t-roster card-panel"><RolesInPlay view={view} open /></section>
      </aside>
    </div>
  );
}

/** Chi ha visto un fantasma lo legge anche sul suo telefono, dal mattino fino a sera. */
function Haunted({ view }: { view: RoomView }) {
  const { scared } = view.game!;
  return scared && scared === myPid(view) && view.me.alive ? (
    <p className="haunted" role="status">
      <RoleIcon role="fantasma" size={22} />
      <span>
        <strong>Hai visto un fantasma.</strong> Fino a stasera non parli e non voti, ma gli altri possono votare te.
      </span>
    </p>
  ) : null;
}

/** Narratore al Tavolo, per chi gioca: la carta e gli appunti, finché la partita non finisce. */
function TableCard({ view, offset }: { view: RoomView; offset: number }) {
  const { timer } = view.game!;
  return (
    <div className="screen table-card">
      {timer && <TableTimer timer={timer} offset={offset} />}
      <Farewell view={view} />
      {view.me.alive === false && <OutPlaque view={view} table />}
      <Haunted view={view} />
      <MyCard view={view} />
      <section className="card-panel"><RolesInPlay view={view} open /></section>
    </div>
  );
}

/** La propria carta: un tocco la scopre, un altro la copre. */
function MyCard({ view }: { view: RoomView }) {
  const [tab, setTab] = useState<'carta' | 'appunti' | null>(null);
  useEffect(() => {
    const hide = () => { if (document.hidden) setTab(null); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  const open = tab === 'carta';
  const { notes } = view.me;
  const { choices = [] } = view.game!;
  const role = view.me.role;
  if (!role) return null;
  const { became, ghost } = view.me;
  const shown: Role = ghost ? 'fantasma' : became ?? role;
  const dealt = became ? `${CAST[role].the}, ormai ${became === 'lupo' ? FOE : 'veggente'}` : role === 'lupo' ? FOE : onCard(view.config.universe, role).the;
  const pack = view.game!.players.filter((p) => p.wolf && p.id !== myPid(view));
  return (
    <section className={`mycard card-panel${open ? ' open' : ''}`}>
      <button className={`mycard-toggle${tab === 'appunti' ? ' on' : ''}`} onClick={() => setTab(tab === 'appunti' ? null : 'appunti')} aria-expanded={tab === 'appunti'}>
        {tab === 'appunti' ? 'Chiudi gli appunti' : 'I tuoi appunti'}
      </button>
      {tab === 'appunti' ? (
        <div className="mycard-notes">
          {notes.length + choices.length > 0
            ? <Notes notes={notes} choices={choices} out={view.me.out} isOut={isOut(view)} />
            : <p className="muted small">Ancora niente: qui trovi le tue mosse di ogni notte e, dal mattino, le scelte del tavolo.</p>}
        </div>
      ) : (
        <button className="mycard-flip" aria-label={open ? 'Copri la tua carta' : 'Scopri la tua carta'} aria-expanded={open} onClick={() => setTab(open ? null : 'carta')}>
          {open ? <RoleCard role={shown} width={130} /> : view.me.alive === false && !ghost ? <TornCard /> : <CardBack />}
        </button>
      )}
      {tab === null && <p className="mycard-hint muted small">Tocca la carta per girarla.</p>}
      {open && (
        <div className="mycard-body">
          <div>
            <p className="mycard-role">Sei {ghost ? 'un fantasma' : dealt}</p>
            {ghost && <p className="small">In gioco eri {dealt}: vinci o perdi ancora con la fazione di quella carta.</p>}
            <p className="small">{roleInfo(shown, withCoins(view), view.config.universe).power}</p>
            {pack.length > 0 && <p className="small">Il tuo branco: {pack.map((p) => p.name).join(', ')}</p>}
          </div>
          {/* Al tavolo c'è spazio per tutto quello che c'è da sapere sul proprio ruolo. */}
          {isCard(view) && <RoleSheet role={shown} coins={withCoins(view)} trail={withTrail(view)} />}
        </div>
      )}
    </section>
  );
}

const myPid = (view: RoomView) => view.me.pid;

const STEP_LABEL: Record<NightStep, string> = {
  intro: 'Si dorme',
  sospetti: 'Sospetti',
  lupi: 'Lupi',
  tenente: 'Tenente',
  lupetto: 'Lupetto',
  veggente: 'Veggente',
  medium: 'Medium',
  gufo: 'Gufo',
  burattinaio: 'Burattinaio',
  pettegola: 'Pettegola',
  fantasma: 'Fantasma',
  guaritrice: 'Guaritrice',
  cupido: 'Cupido',
  criceto: 'Criceto',
  scemo: 'Scemo',
  indemoniato: 'Indemoniato',
  truccavoti: 'Truccavoti',
  mitomane: 'Mitomane',
  giro: 'Alba',
};

function NightTrail({ view }: { view: RoomView }) {
  const g = view.game!;
  const w = useWords();
  const idx = g.steps.indexOf(g.nightStep);
  return (
    <ol className="trail" aria-label={`Passo ${idx + 1} di ${g.steps.length}`}>
      {g.steps.map((s, i) => (
        <li key={s} className={i < idx ? 'done' : i === idx ? 'now' : ''}>
          {w(STEP_LABEL[s])}
        </li>
      ))}
    </ol>
  );
}

function Sleeping({ view }: { view: RoomView }) {
  const g = view.game!;
  return (
    <section className="sleep">
      <NightCard step={g.nightStep} />
      <p className="sleep-title">Chiudi gli occhi e dormi</p>
      <p className="muted">{g.awake}</p>
      {view.me.pair && (
        <p className="small">La tua coppia è pronta: {listNames(view.me.pair.map((id) => nameIn(view, id)))}. Finché lo scambio non viene annunciato non indichi nessun altro.</p>
      )}
      {g.waiting && <p className="muted small">{g.waiting}</p>}
      <NightTrail view={view} />
    </section>
  );
}

/* ---------- Griglia dei nomi ---------- */

function Grid({
  view,
  choices,
  selected,
  tags,
  onPick,
}: {
  view: RoomView;
  choices: Choice[];
  selected: (string | null | undefined)[];
  /** Scritta sotto un nome (chi lo propone). */
  tags?: Record<string, string>;
  onPick: (id: string) => void;
}) {
  const [why, setWhy] = useState<string | null>(null);
  const byId = useMemo(() => new Map(view.game!.players.map((p) => [p.id, p])), [view.game]);
  return (
    <>
      <div className="grid">
        {choices.map((c) => {
          const p = byId.get(c.id) as PlayerPublic;
          const sel = selected.includes(c.id);
          return (
            <button
              key={c.id}
              className={`pbtn${sel ? ' sel' : ''}${c.reason ? ' off' : ''}${p.wolf ? ' is-wolf' : ''}`}
              aria-pressed={sel}
              aria-disabled={!!c.reason}
              onClick={() => (c.reason ? setWhy(c.reason) : onPick(c.id))}
            >
              {p.role && (
                <span className="pbtn-role">
                  <RoleIcon role={p.wolf ? 'lupo' : p.role} size={18} />
                </span>
              )}
              <span className="pbtn-name">
                {p.name}
                {tags?.[c.id] && <small className="pbtn-tag">{tags[c.id]}</small>}
              </span>
            </button>
          );
        })}
      </div>
      {why && (
        <p className="blocked-inline" onClick={() => setWhy(null)}>
          {why}
        </p>
      )}
    </>
  );
}

/** Una scelta ancora da confermare: undefined = niente, null = nessuno. */
type Chosen = string | null | undefined;

/** Fa partire la scelta: finché non lo si tocca resta su questo telefono. `mine`: quella già arrivata, se si può cambiare. */
function ConfirmBar<T extends string | null>({ sel, mine, say, onConfirm }: { sel: T | undefined; mine?: T; say: (x: T) => string; onConfirm: (x: T) => void }) {
  const sent = sel !== undefined && sel === mine;
  return (
    <div className="actionbar">
      <button className="btn primary" disabled={sel === undefined || sent} onClick={() => sel !== undefined && onConfirm(sel)}>
        {sel === undefined ? 'Scegli, poi conferma' : sent ? `${capital(say(sel))} ✓` : `Conferma: ${say(sel)}`}
      </button>
    </div>
  );
}

const nameIn = (view: RoomView, id: string | null | undefined) => view.game!.players.find((p) => p.id === id)?.name ?? '—';

/* ---------- Compiti della notte ---------- */

function Wake({ role, title, children }: { role: Role; title: string; children: ReactNode }) {
  return (
    <section className={`wake accent-${role}`}>
      <div className="wake-head">
        <RoleScene role={role} width={72} />
        <strong>{title}</strong>
      </div>
      {children}
    </section>
  );
}

function TaskPanel({ view, task, send }: { view: RoomView; task: Task; send: Send }) {
  switch (task.k) {
    case 'suspect':
      return <SuspectTask view={view} task={task} send={send} />;
    case 'wolves':
      return <WolvesTask view={view} task={task} send={send} />;
    case 'protect':
      return (
        <PickOne
          view={view}
          role="tenente"
          title={`Tocca a te, ${roleCall('tenente')}`}
          text="Chi vuoi proteggere stanotte?"
          choices={task.choices}
          onConfirm={(id) => send({ t: 'protect', target: id })}
        />
      );
    case 'owl':
      return (
        <PickOne
          view={view}
          role="gufo"
          title={`Tocca a te, ${roleCall('gufo')}`}
          text="Chi vuoi mandare al ballottaggio domani?"
          choices={task.choices}
          onConfirm={(id) => send({ t: 'owl', target: id })}
          onNone={() => send({ t: 'owl', target: null })}
        />
      );
    case 'puppet':
      return (
        <PickOne
          view={view}
          role="burattinaio"
          title={`Tocca a te, ${roleCall('burattinaio')}`}
          text="Chi farà la penitenza domani? Quale penitenza lo decide il caso: la scoprite tutti al mattino."
          choices={task.choices}
          onConfirm={(id) => send({ t: 'puppet', target: id })}
        />
      );
    case 'gossip':
      return (
        <PickOne
          view={view}
          role="pettegola"
          title={inUniverse(view.config.universe, `Tocca a te, ${roleCall('pettegola')}`)}
          text={
            task.last
              ? `Con chi vuoi confrontare ${nameIn(view, task.last)}? Al mattino tutti sapranno se stanno nella stessa fazione.`
              : 'Chi vuoi indicare? È la prima persona della coppia: la prossima notte indicherai la seconda.'
          }
          choices={task.choices}
          onConfirm={(id) => send({ t: 'gossip', target: id })}
        />
      );
    case 'rig':
      return (
        <PickOne
          view={view}
          role="truccavoti"
          title={`Tocca a te, ${roleCall('truccavoti')}`}
          text={
            task.last
              ? `Chi vuoi abbinare a ${nameIn(view, task.last)}? Da domani, se ricevono almeno un voto a testa, i loro voti si scambiano.`
              : 'Chi vuoi indicare? È la prima persona della coppia: la prossima notte indicherai la seconda.'
          }
          choices={task.choices}
          onConfirm={(id) => send({ t: 'rig', target: id })}
        />
      );
    case 'scare':
      return <ScareTask view={view} task={task} send={send} />;
    case 'arrow':
      return (
        <PickOne
          view={view}
          role="cupido"
          title={`Tocca a te, ${roleCall('cupido')}`}
          text={
            task.last
              ? `Hai già colpito ${nameIn(view, task.last)}. Con chi vuoi legare il suo destino? Da stanotte, se muore una delle due persone, muore anche l’altra. Nessuno glielo dirà.`
              : 'Chi vuoi colpire con la prima freccia? Il legame parte con la seconda, in un’altra notte. Nessuno glielo dirà.'
          }
          choices={task.choices}
          verb={task.last ? 'Lego' : 'Colpisco'}
          none="Non stanotte"
          onConfirm={(id) => send({ t: 'arrow', target: id })}
          onNone={() => send({ t: 'arrow', target: null })}
        />
      );
    case 'lupetto':
      return (
        <Wake role="lupetto" title={`Tocca a te, ${roleCall('lupetto')}`}>
          <div className={`thumb-big ${task.signal === 'si' ? 'yes' : 'no'}`}>{task.signal === 'si' ? 'SÌ' : 'NO'}</div>
          <p>
            {task.signal === 'si'
              ? `${capital(CAST.lupo.the)} ti hanno preso con loro: da domani notte ti svegli con il branco.`
              : 'Per ora resti con il villaggio.'}
          </p>
          {!task.acked ? (
            <button className="btn primary wide" onClick={() => send({ t: 'ack' })}>
              Ho capito, torno a dormire
            </button>
          ) : (
            <p className="muted">Torna a dormire.</p>
          )}
        </Wake>
      );
    case 'see':
      return <SeeTask view={view} task={task} send={send} />;
    case 'medium':
      return (
        <Wake role="medium" title={`Tocca a te, ${roleCall('medium')}`}>
          {task.answer ? (
            <>
              <div className={`thumb-card flip ${task.answer.wolf ? 'yes' : 'no'}`}>
                <p className="sig-name">{nameIn(view, task.answer.id)}</p>
                <p className="thumb-word">{task.answer.wolf ? 'SÌ' : 'NO'}</p>
                <p className="small">{task.answer.wolf ? `era ${FOE}` : `non era ${FOE}`}</p>
              </div>
              {!task.acked ? (
                <button className="btn primary wide" onClick={() => send({ t: 'ack' })}>
                  Ho capito, torno a dormire
                </button>
              ) : (
                <p className="muted">Torna a dormire.</p>
              )}
            </>
          ) : (
            <p>Ieri non è uscito nessuno al voto: gli spiriti tacciono. Torna a dormire.</p>
          )}
        </Wake>
      );
    case 'revive':
      return task.left && task.choices.length ? (
        <PickOne
          view={view}
          role="guaritrice"
          title={`Tocca a te, ${roleCall('guaritrice')}`}
          text={`Chi vuoi riportare in vita? ${task.left === 1 ? 'Ti resta una sola risurrezione.' : `Te ne restano ${task.left} in tutta la partita.`}`}
          choices={task.choices}
          onConfirm={(id) => send({ t: 'revive', target: id })}
          onNone={() => send({ t: 'revive', target: null })}
        />
      ) : (
        <Wake role="guaritrice" title={`Tocca a te, ${roleCall('guaritrice')}`}>
          <p>{task.left ? 'Non c’è ancora nessuno da riportare in vita.' : 'Hai già usato tutte le risurrezioni.'} Torna a dormire.</p>
        </Wake>
      );
    case 'copy':
      return task.result ? (
        <Wake role="mitomane" title={`Hai imitato ${nameIn(view, task.result.id)}`}>
          <div className={`thumb-big ${task.result.becomes ? 'yes' : 'no'}`}>
            {task.result.becomes === 'lupo' ? 'LUPO' : task.result.becomes ? 'VEGGENTE' : 'NIENTE'}
          </div>
          <p>
            {task.result.becomes === 'lupo'
              ? `Era ${FOE}: ora lo sei anche tu. Da domani notte ti svegli con il branco.`
              : task.result.becomes
                ? 'Era il veggente: da domani notte guardi anche tu una persona a notte.'
                : 'Non cambia niente: resti con il villaggio, senza poteri.'}
          </p>
          {!task.acked ? (
            <button className="btn primary wide" onClick={() => send({ t: 'ack' })}>
              Ho capito, torno a dormire
            </button>
          ) : (
            <p className="muted">Torna a dormire.</p>
          )}
        </Wake>
      ) : (
        <PickOne
          view={view}
          role="mitomane"
          title={`Tocca a te, ${roleCall('mitomane')}`}
          text="Chi vuoi imitare? Se è un lupo diventi lupo, se è il veggente diventi veggente. Non puoi cambiare idea."
          choices={task.choices}
          onConfirm={(id) => send({ t: 'copy', target: id })}
        />
      );
    default:
      return null;
  }
}

const isOut = (view: RoomView) => (id: string) => !view.game!.players.find((p) => p.id === id)?.alive;

/** Cosa ho fatto finora e cosa ha deciso il tavolo: sotto i nomi da scegliere, che con il tempo che corre vengono prima. */
function PastChoices({ view }: { view: RoomView }) {
  const { choices = [] } = view.game!;
  if (!view.me.notes.length && !choices.length) return null;
  return (
    <details className="past">
      <summary>I tuoi appunti finora</summary>
      <Notes notes={view.me.notes} choices={choices} out={view.me.out} isOut={isOut(view)} compact />
    </details>
  );
}

function SuspectTask({ view, task, send }: { view: RoomView; task: Extract<Task, { k: 'suspect' }>; send: Send }) {
  const [sel, setSel] = useState<Chosen>(undefined);
  if (task.done) return <Sleeping view={view} />;
  return (
    <Wake role="cittadino" title="Indica un sospettato">
      <p className="muted small">
        Lo fanno tutti, ma per le monete contano solo {suspectRolesText((r) => view.config.extras.filter((x) => x === r).length, view.config.universe)}. Nessuno vede chi hai indicato.
      </p>
      <Grid view={view} choices={task.choices} selected={[sel]} onPick={setSel} />
      <Option on={sel === null} onPick={() => setSel(null)}>
        Nessuno
      </Option>
      <PastChoices view={view} />
      <ConfirmBar sel={sel} say={(id) => (id ? nameIn(view, id) : 'nessuno')} onConfirm={(target) => send({ t: 'suspect', target })} />
    </Wake>
  );
}

function WolvesTask({ view, task, send }: { view: RoomView; task: Extract<Task, { k: 'wolves' }>; send: Send }) {
  const d = task.draft;
  const myId = myPid(view)!;
  const ready = !!task.ready[myId];
  const alone = task.pack.length < 2;
  const mine = task.picks[myId];
  const tags: Record<string, string> = {};
  for (const w of task.pack) {
    const k = task.picks[w.id];
    if (alone || !k || k.kind !== 'uccidi') continue;
    tags[k.target] = [tags[k.target], w.id === myId ? 'tu' : w.name].filter(Boolean).join(', ');
  }
  const myTrail = task.trails[myId] ?? null;
  const trailTags: Record<string, string> = {};
  for (const w of task.pack) {
    const t = task.trails[w.id];
    if (!alone && t) trailTags[t] = [trailTags[t], w.id === myId ? 'tu' : w.name].filter(Boolean).join(', ');
  }
  const anyTrail = Object.values(task.trails).some(Boolean);
  const says = (id: string) => {
    const k = task.picks[id];
    const t = task.trails[id];
    const kill = !k ? 'sta scegliendo…' : k.kind === 'braccia' ? 'braccia incrociate' : nameIn(view, k.target);
    return anyTrail ? `${kill} · traccia: ${t ? nameIn(view, t) : 'nessuna'}` : kill;
  };
  const plan = d.pick ? `${d.pick.kind === 'braccia' ? 'braccia incrociate' : nameIn(view, d.pick.target)}${d.trail ? `, traccia su ${nameIn(view, d.trail)}` : ''}` : '';
  const missing = task.pack.filter((w) => w.id !== myId && !task.ready[w.id]).map((w) => w.name);
  return (
    <Wake role="lupo" title={wakeTitle('lupo')}>
      {!alone && (
        <>
          <ul className="pack-picks" aria-label="Le proposte del branco">
            {task.pack.map((w) => (
              <li key={w.id} className={task.ready[w.id] ? 'ready' : ''}>
                <span>{w.id === myId ? 'Tu' : w.name}</span>
                <strong>{says(w.id)}</strong>
                <span className="muted small">{task.ready[w.id] ? 'confermato ✓' : ''}</span>
              </li>
            ))}
          </ul>
          <WolfChat task={task} me={myId} send={send} />
        </>
      )}
      <h3>Vittima</h3>
      {!alone && <p className="muted small">Tocca un nome per proporlo: il branco lo vede subito. Quando proponete la stessa persona, confermate insieme.</p>}
      <Grid
        view={view}
        choices={task.victims}
        selected={[mine?.kind === 'uccidi' ? mine.target : null]}
        tags={tags}
        onPick={(id) => send({ t: 'wolfPick', pick: { kind: 'uccidi', target: id } })}
      />
      {task.braccia.ok ? (
        <button className={`btn wide option${mine?.kind === 'braccia' ? ' sel' : ''}`} onClick={() => send({ t: 'wolfPick', pick: { kind: 'braccia' } })}>
          Braccia incrociate (nessun morso, il villaggio perde le monete)
        </button>
      ) : null}
      {task.trail.ok && (
        <>
          <h3>Falsa traccia? (una volta a partita)</h3>
          <p className="muted small">
            Se stanotte il veggente guarda quella persona, gli sembrerà {FOE}. Sul veggente e sul mitomane già veggente la traccia si consuma senza effetto.
            {!alone && ' Anche qui dovete proporre la stessa persona; tocca di nuovo un nome per toglierlo.'}
          </p>
          <Grid
            view={view}
            choices={task.trail.choices}
            selected={[myTrail]}
            tags={trailTags}
            onPick={(id) => send({ t: 'wolfTrail', target: myTrail === id ? null : id })}
          />
        </>
      )}
      <PastChoices view={view} />
      {task.error && <p className="blocked-inline">{task.error}</p>}
      <div className="actionbar">
        <button className={`btn ${ready ? 'ghost' : 'primary'} wide`} disabled={!task.agreed} onClick={() => send({ t: 'wolfReady', ready: !ready })}>
          {ready
            ? `Manca la conferma di ${missing.join(', ')} (tocca per ripensarci)`
            : task.agreed
              ? `Confermo: ${plan}`
              : !mine
                ? 'Scegli una vittima'
                : d.pick
                  ? 'Non siete d’accordo sulla falsa traccia'
                  : 'Non siete ancora d’accordo'}
        </button>
      </div>
    </Wake>
  );
}

/** Chat del branco: solo durante il turno dei lupi, poi sparisce. */
/** Un elenco di messaggi che resta in fondo quando ne arriva uno, se non si stanno rileggendo quelli di prima. `newest`: l'ultimo messaggio. */
function useChatScroll(newest: string | undefined, mine = false) {
  const list = useRef<HTMLUListElement>(null);
  /** Il primo messaggio in vista e la sua altezza, se si stanno rileggendo quelli di prima. */
  const reading = useRef<{ li: Element; top: number } | null>(null);
  const top = (el: Element) => el.getBoundingClientRect().top;
  useLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    const held = mine ? null : reading.current;
    if (!held) box.scrollTop = box.scrollHeight;
    else if (held.li.isConnected) box.scrollTop += top(held.li) - top(box) - held.top;
  }, [newest]);
  const onScroll = () => {
    const box = list.current!;
    const li = box.scrollHeight - box.scrollTop - box.clientHeight > 40 && [...box.children].find((x) => x.getBoundingClientRect().bottom > top(box));
    reading.current = li ? { li, top: top(li) - top(box) } : null;
  };
  return { ref: list, onScroll };
}

/** Le frasi dette al tavolo: ognuno ha il suo colore, e chi parla più volte di fila ha un nome solo sopra le sue. */
function TalkList({ view, talk, live }: { view: RoomView; talk: Spoken[]; live?: boolean }) {
  const { players, night } = view.game!;
  const me = myPid(view);
  const last = talk.at(-1);
  const scroll = useChatScroll(last && `${last.id}`, last?.from === me);
  return (
    <ul {...scroll} {...(live && { 'aria-live': 'polite' })}>
      {talk.map((l, i) => {
        const before = talk[i - 1];
        const newDay = l.n !== before?.n;
        const first = newDay || l.from !== before.from;
        const mine = l.from === me;
        const name = mine ? 'Tu' : nameIn(view, l.from);
        // L'angolo aureo tiene lontani i colori di chi siede vicino, anche con trenta persone.
        const hue = (players.findIndex((p) => p.id === l.from) * 137.5) % 360;
        return (
          <Fragment key={l.id}>
            {live && newDay && <li className="day-mark">{l.n === night ? 'Oggi' : `Giorno ${l.n}`}</li>}
            <li className={`talk-line${mine ? ' mine' : ''}${first ? ' first' : ''}`} style={{ '--hue': hue } as CSSProperties}>
              {first && !mine && <span className="talk-face" aria-hidden="true">{[...name][0].toUpperCase()}</span>}
              <div className="talk-says">
                {first && <strong>{name}</strong>}
                {l.text}
              </div>
            </li>
          </Fragment>
        );
      })}
    </ul>
  );
}

/** Cosa si è detto al tavolo con i bot difficili, dal primo giorno. */
function BotTalk({ view }: { view: RoomView }) {
  const { talk = [] } = view.game!;
  if (!talk.length) return null;
  return (
    <section className="wolf-chat bot-talk" aria-label="Cosa si dice al tavolo">
      <p className="muted small">Qui parlano i bot e chi risponde con i pulsanti. Chiunque può mentire.</p>
      <TalkList view={view} talk={talk} live />
    </section>
  );
}

/** Di notte, sotto la carta: cosa si è detto il giorno prima. Sul telefono si chiude da sola quando tocca a te, perché i nomi da scegliere stanno sotto. */
function NightTalk({ view }: { view: RoomView }) {
  const [wanted, setWanted] = useState<boolean | null>(null);
  const { talk = [], night } = view.game!;
  const past = talk.filter((l) => l.n === night - 1);
  if (!past.length) return null;
  const open = wanted ?? (!view.task || matchMedia('(min-width: 960px)').matches);
  return (
    <section className="wolf-chat bot-talk night-talk card-panel" aria-label={`Cosa si è detto il giorno ${night - 1}`}>
      <button className="talk-toggle" aria-expanded={open} onClick={() => setWanted(!open)}>
        <span>La chat del giorno {night - 1}</span>
        <span className="muted small">{open ? 'Chiudi' : `Apri (${past.length})`}</span>
      </button>
      {open && <TalkList view={view} talk={past} />}
    </section>
  );
}

function WolfChat({ task, me, send }: { task: Extract<Task, { k: 'wolves' }>; me: string; send: Send }) {
  const [text, setText] = useState('');
  const last = task.chat.at(-1);
  // Il server tiene solo gli ultimi messaggi: conta quale è l'ultimo, non quanti sono.
  const scroll = useChatScroll(last && `${last.n ?? task.chat.length}`, last?.from === me);
  return (
    <section className="wolf-chat" aria-label="Chat del branco">
      <p className="muted small">Chat del branco: la leggete solo voi, e si cancella appena finisce il vostro turno.</p>
      {last && (
        <ul {...scroll} aria-live="polite">
          {task.chat.map((m, i) => (
            <li key={m.n ?? i} className={m.from === me ? 'mine' : ''}>
              {m.from !== me && <strong>{m.name}</strong>}
              <span>{m.text}</span>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          send({ t: 'wolfChat', text });
          setText('');
        }}
      >
        <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="Scrivi al branco" aria-label="Scrivi al branco" autoComplete="off" enterKeyHint="send" />
        {/* Il campo tiene il fuoco: perdendolo, la barra in basso tornerebbe al suo posto sotto il dito e il tocco andrebbe perso. */}
        <button className="btn" disabled={!text.trim()} onMouseDown={(e) => e.preventDefault()}>
          Invia
        </button>
      </form>
    </section>
  );
}

function PickOne({
  view,
  role,
  title,
  text,
  choices,
  tags,
  verb = 'Scelgo',
  none = 'Nessuno',
  onConfirm,
  onNone,
}: {
  view: RoomView;
  role: Role;
  title: string;
  text: ReactNode;
  choices: Choice[];
  tags?: Record<string, string>;
  verb?: string;
  /** Come si chiama il non scegliere, se è permesso. */
  none?: string;
  onConfirm: (id: string) => void;
  onNone?: () => void;
}) {
  const [sel, setSel] = useState<Chosen>(undefined);
  return (
    <Wake role={role} title={title}>
      <p>{text}</p>
      <Grid view={view} choices={choices} selected={[sel]} tags={tags} onPick={setSel} />
      {onNone && (
        <Option on={sel === null} onPick={() => setSel(null)}>
          {none}
        </Option>
      )}
      <div className="actionbar">
        <button className="btn primary" disabled={sel === undefined} onClick={() => (sel ? onConfirm(sel) : onNone?.())}>
          {sel ? `${verb} ${nameIn(view, sel)}` : sel === null ? `Conferma: ${none.toLowerCase()}` : 'Scegli un nome'}
        </button>
      </div>
    </Wake>
  );
}

/** Chi è diventato fantasma. Se sono di più, la scelta vale quando propongono tutti la stessa persona, senza sapere chi sono gli altri. */
function ScareTask({ view, task, send }: { view: RoomView; task: Extract<Task, { k: 'scare' }>; send: Send }) {
  const me = myPid(view)!;
  // Come nella chiamata del narratore: conta quanti sono fuori. Quanti sono davvero fantasmi direbbe chi stava con i lupi.
  const many = view.game!.players.filter((p) => !p.alive).length > 1;
  const mine = task.picks[me];
  const tags: Record<string, string> = {};
  for (const id of task.proposed ?? []) tags[id] = 'proposta';
  if (many && mine) tags[mine] = tags[mine] ? 'proposta, anche tua' : 'tua';
  return (
    <PickOne
      view={view}
      role="fantasma"
      title={many ? 'Tocca a voi, fantasmi' : `Tocca a te, ${roleCall('fantasma')}`}
      text={
        <>
          {many ? 'Chi volete' : 'Chi vuoi'} spaventare? Salta il voto di eliminazione solo se all’alba restano almeno quattro vivi.
          {many && ' Dovete proporre tutti la stessa persona: le proposte degli altri sono segnate sui nomi, ma non si dice chi sono i fantasmi.'}
          {many && mine && ` Hai proposto ${nameIn(view, mine)}: puoi aspettare o cambiare idea.`}
        </>
      }
      choices={task.choices}
      tags={tags}
      verb={many ? 'Propongo' : 'Spavento'}
      onConfirm={(id) => send({ t: 'scare', target: id })}
    />
  );
}

function SeeTask({ view, task, send }: { view: RoomView; task: Extract<Task, { k: 'see' }>; send: Send }) {
  const [sel, setSel] = useState<string | null>(null);
  const title = `Tocca a te, ${roleCall(task.role)}`;
  if (task.result) {
    return (
      <Wake role={task.role} title="Ecco la risposta">
        <div className="seer-results">
          {task.result.map((r) => (
            <div key={r.id} className={`thumb-card flip ${r.yes ? 'yes' : 'no'}`}>
              <p className="sig-name">{nameIn(view, r.id)}</p>
              <p className="thumb-word">{r.yes ? 'SÌ' : 'NO'}</p>
              <p className="small">{r.yes ? `è ${FOE}` : `non è ${FOE}`}</p>
            </div>
          ))}
        </div>
        {!task.acked ? (
          <button className="btn primary wide" onClick={() => send({ t: 'ack' })}>
            Ho visto, buonanotte
          </button>
        ) : (
          <p className="muted">Torna a dormire.</p>
        )}
      </Wake>
    );
  }
  return (
    <Wake role={task.role} title={title}>
      <p>Di chi vuoi sapere se è {FOE}?</p>
      <Grid view={view} choices={task.choices} selected={[sel]} onPick={(id) => setSel(sel === id ? null : id)} />
      <div className="actionbar">
        <button className="btn primary" disabled={!sel} onClick={() => sel && send({ t: 'see', targets: [sel] })}>
          Mostrami la risposta
        </button>
      </div>
    </Wake>
  );
}

/* ---------- Mattina e giorno ---------- */

function SayBox({ lines, step }: { lines: string[]; step?: string }) {
  return (
    <section className="phrase card-panel">
      {step && <div className="phrase-step">{step}</div>}
      <p className="phrase-say">
        {lines.map((l, i) => (
          <span key={i} className="line">
            {l}
          </span>
        ))}
      </p>
    </section>
  );
}

function DayArea({ view, send, offset, talking = false }: { view: RoomView; send: Send; offset: number; talking?: boolean }) {
  const g = view.game!;
  const task = talking ? null : view.task;
  const day = g.day;
  const step =
    g.phase === 'mattina'
      ? `Mattina del giorno ${g.night}`
      : day?.step === 'discussione'
        ? `Giorno ${g.night} · Discussione`
        : day?.step === 'voto'
          ? `Giorno ${g.night} · ${day.round === 2 ? 'Ballottaggio' : 'Votazione'}`
          : `Giorno ${g.night} · Esito`;
  return (
    <>
      <SayBox key={step} lines={g.say} step={step} />
      {day?.decisive && day.step !== 'esito' && <p className="callout">Terzo giorno senza morti né risurrezioni: oggi esce qualcuno, con un sorteggio se il ballottaggio finisce in parità.</p>}
      {day?.drawn && <p className="callout">Parità risolta con un sorteggio tra i primi.</p>}
      {talking && view.task && <Hush />}
      {g.coinResult && <p className="callout">{g.coinResult}</p>}
      {g.owlToday && day?.step !== 'esito' && day?.round === 1 && (
        <p className="muted small">Il gufo ha indicato {nameIn(view, g.owlToday)}. Va al ballottaggio, a meno che abbia già più voti di tutti.</p>
      )}
      {g.doubleVote && <p className="muted small">{nameIn(view, g.doubleVote)} oggi ha il doppio voto.</p>}
      {/* Al mattino lo dice già la frase del narratore. */}
      {g.phase === 'giorno' && day?.step !== 'esito' && (
        <>
          {g.penance && <p className="callout">{penanceLine(nameIn(view, g.penance.id), g.penance.what)}</p>}
          {g.scared && g.scared !== view.me.pid && <p className="callout">{scaredLine(nameIn(view, g.scared))}</p>}
        </>
      )}
      {day?.step === 'discussione' && g.timer && <TimerView timer={g.timer} offset={offset} />}
      {day?.step === 'discussione' && <BotTalk view={view} />}
      {task?.k === 'discuss' && task.say !== undefined && <SayPanel key={g.night} view={view} left={task.say} send={send} />}
      {task?.k === 'discuss' && (
        <button className={`btn wide ${task.ready ? 'sel' : ''}`} onClick={() => send({ t: 'readyToVote', ready: !task.ready })}>
          {task.ready ? 'Sei pronto a votare ✓' : 'Sono pronto a votare'}
        </button>
      )}
      {/* A ogni scrutinio si riparte senza una scelta. */}
      {task?.k === 'vote' && <VoteTask key={g.turn} view={view} task={task} send={send} />}
      {task?.k === 'coinPower' && <CoinPower key={g.turn} task={task} send={send} />}
      {task?.k === 'coinTarget' && <CoinTarget key={g.turn} view={view} task={task} send={send} />}
      <Outcome view={view} />
      {g.waiting && <p className="muted small center">{g.waiting}</p>}
    </>
  );
}

function CoinPower({ task, send }: { task: Extract<Task, { k: 'coinPower' }>; send: Send }) {
  const [sel, setSel] = useState((task.mine ?? undefined) as Power | undefined);
  const opts: [Power, string, string][] = [
    ['doppioVoto', 'Doppio voto a qualcuno oggi', 'doppio voto'],
    ['scudo', 'Scudo a qualcuno per stanotte', 'scudo'],
    ['rimanda', 'Rimandiamo a domani', 'rimandiamo'],
  ];
  return (
    <section className="card-panel">
      <h3>
        <CoinIcon size={22} /> {task.runoff ? 'Ballottaggio · Come usiamo le monete?' : 'Il villaggio ha 2 monete. Come le usiamo?'}
      </h3>
      {opts.filter(([k]) => !task.runoff || task.runoff.includes(k)).map(([k, label]) => (
        <Option key={k} on={sel === k} onPick={() => setSel(k)}>
          {label}
        </Option>
      ))}
      <p className="muted small">
        Hanno votato {task.votes} di {task.voters}. Servono {majorityNeeded(task.voters)} voti per la stessa scelta, altrimenti {task.runoff ? 'si rimanda' : 'si va al ballottaggio'}.
      </p>
      <ConfirmBar sel={sel} mine={(task.mine ?? undefined) as Power | undefined} say={(k) => opts.find(([x]) => x === k)![2]} onConfirm={(power) => send({ t: 'coinPower', power })} />
    </section>
  );
}

function CoinTarget({ view, task, send }: { view: RoomView; task: Extract<Task, { k: 'coinTarget' }>; send: Send }) {
  const [sel, setSel] = useState<string | undefined>(task.mine ?? undefined);
  return (
    <section>
      <h3>{task.runoff && 'Ballottaggio · '}{task.power === 'doppioVoto' ? 'A chi il doppio voto?' : 'A chi lo scudo per stanotte?'}</h3>
      <Grid view={view} choices={task.choices} selected={[sel]} onPick={setSel} />
      <p className="muted small">
        Hanno scelto {task.votes} di {task.voters}. Servono {majorityNeeded(task.voters)} voti per la stessa persona, altrimenti {task.runoff ? 'si rimanda' : 'si va al ballottaggio'}.
      </p>
      <ConfirmBar sel={sel} mine={task.mine ?? undefined} say={(id) => nameIn(view, id)} onConfirm={(target) => send({ t: 'coinTarget', target })} />
    </section>
  );
}

function VoteTask({ view, task, send }: { view: RoomView; task: Extract<Task, { k: 'vote' }>; send: Send }) {
  const [sel, setSel] = useState<Chosen>(task.mine);
  const say = (id: string | null) => (id ? `voto a ${nameIn(view, id)}` : 'mi astengo');
  return (
    <section>
      <h3>
        {task.round === 1
          ? 'Chi vuoi eliminare?'
          : task.choices.length === 1
            ? `Vuoi eliminare ${nameIn(view, task.choices[0].id)}?`
            : `Ballottaggio${task.choices.length > 2 ? ` tra ${task.choices.length} persone` : ''}: chi esce?`}
        {task.double && <span className="badge">doppio voto</span>}
      </h3>
      <p className="hint">
        {view.game?.day?.decisive
          ? task.round === 1
            ? 'Esce chi ha più voti di tutti: ne basta uno in più. In parità si va al ballottaggio, anche con zero voti.'
            : task.choices.length === 1
              ? 'È l’unico nome, indicato dal gufo: esce anche se vi astenete tutti.'
              : 'Conta il totale dopo gli eventuali scambi. Anche con zero voti si sorteggia tra i candidati alla pari.'
          : task.round === 1
            ? 'Esce chi ha più voti di tutti: ne basta uno in più. In parità si rivota tra i pari.'
            : task.choices.length === 1
              ? 'Esce se i voti sono più delle astensioni: per salvarlo, astieniti.'
              : 'Basta un voto in più degli altri. Se resta la parità non esce nessuno.'}
      </p>
      <Grid view={view} choices={task.choices} selected={[sel]} onPick={setSel} />
      <Option on={sel === null} onPick={() => setSel(null)}>
        Mi astengo
      </Option>
      <p className="muted small">
        {task.mine === undefined
          ? 'Non hai ancora votato: il voto parte solo quando lo confermi.'
          : sel === task.mine
            ? 'Puoi cambiare idea finché non votano tutti.'
            : `Per ora vale ${task.mine ? `il voto a ${nameIn(view, task.mine)}` : 'la tua astensione'}: per cambiare, conferma.`}
      </p>
      <BotTalk view={view} />
      <PastChoices view={view} />
      <ConfirmBar sel={sel} mine={task.mine} say={say} onConfirm={(target) => send({ t: 'vote', target })} />
    </section>
  );
}

/** I voti del giorno, come sono stati dati. */
function Outcome({ view }: { view: RoomView }) {
  const day = view.game!.day;
  if (day?.step !== 'esito' || !day.lastTally) return null;
  return (
    <>
      <Tally view={view} tally={day.lastTally} />
      {day.swapped && (
        <p className="hint">Questi sono i voti veri, prima dello scambio fra {listNames(day.swapped.map((id) => nameIn(view, id)))}.</p>
      )}
    </>
  );
}

function Tally({ view, tally }: { view: RoomView; tally: Record<string, number> }) {
  const rows = Object.entries(tally).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return <p className="muted">Nessun voto.</p>;
  const max = rows[0][1];
  return (
    <ul className="tally">
      {rows.map(([id, v]) => (
        <li key={id} className={v === max ? 'top' : ''}>
          <span>{nameIn(view, id)}</span>
          <span className="bar" style={{ width: `${(v / max) * 100}%` }} />
          <strong>{v}</strong>
        </li>
      ))}
    </ul>
  );
}

/** Il tavolo sempre in vista, solo sugli schermi larghi (sul telefono c'è Fallen). */
function Roster({ view }: { view: RoomView }) {
  const g = view.game!;
  return (
    <section className="t-roster card-panel">
      <h3>
        Al tavolo <span className="muted small">{g.players.filter((p) => p.alive).length} vivi</span>
      </h3>
      <ul>
        {g.players.map((p) => (
          <li key={p.id} className={p.alive ? '' : 'dead'}>
            <span className="ro-name">{p.name}</span>
            {p.id === myPid(view) && <span className="muted small">tu</span>}
            {p.ghost && <span className="muted small">fantasma</span>}
            {!p.alive && <span aria-label="fuori dal gioco">†</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Sul telefono: chi è fuori e chi è ancora in gioco, in cima e in ogni momento della partita. */
function Fallen({ view }: { view: RoomView }) {
  const { players } = view.game!;
  const out = players.filter((p) => !p.alive);
  const alive = players.filter((p) => p.alive);
  const names = out.map((p) => (
    <span key={p.id} className="chip-out">
      † {p.name}
      {p.id === myPid(view) && ' (tu)'}
      {p.ghost && ' · fantasma'}
    </span>
  ));
  return (
    <section className="fallen card-panel" aria-label="Chi è fuori dal gioco">
      {/* Quando sono tanti l'elenco si chiude: spingerebbe i nomi da scegliere fuori dallo schermo. */}
      {out.length > 6 ? (
        <details>
          <summary>Eliminati ({out.length})</summary>
          <p className="fallen-row">{names}</p>
        </details>
      ) : (
        <p className="fallen-row">
          <strong>Eliminati ({out.length})</strong>
          {out.length === 0 && <span className="muted">ancora nessuno</span>}
          {names}
        </p>
      )}
      <details>
        <summary>In gioco ({alive.length})</summary>
        <p className="small">{alive.map((p) => p.name).join(', ')}</p>
      </details>
      <RolesInPlay view={view} />
    </section>
  );
}

/** Quanto manca (ms), aggiornato due volte al secondo mentre il tempo scorre. */
function useTimeLeft(timer: TimerState, offset: number): number {
  const [, force] = useState(0);
  const running = timer.left === undefined;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => force((x) => x + 1), 500);
    return () => window.clearInterval(id);
  }, [running]);
  return timer.left ?? Math.max(0, Math.min(timer.total, timer.endsAt - (Date.now() + offset)));
}

/** Da qui il tempo sta per scadere: lo stesso avviso che ha chi narra. */
const LAST_MS = 60_000;

/** Narratore al Tavolo, sui telefoni di chi gioca: il timer che tiene chi narra. */
function TableTimer({ timer, offset }: { timer: TimerState; offset: number }) {
  const left = useTimeLeft(timer, offset);
  const running = timer.left === undefined;
  const now = left === 0 ? 'fine' : running && left <= LAST_MS ? 'ultimo' : '';
  // Un cenno quando il tempo sta per scadere e uno alla fine; non a chi riapre la carta a cose già fatte.
  const before = useRef(now);
  useEffect(() => {
    if (now === before.current) return;
    before.current = now;
    if (now) navigator.vibrate?.(now === 'fine' ? [400, 200, 400] : 200);
    if (now === 'fine') void playSound('campana');
  }, [now]);
  return (
    <section className={`table-timer${now && ` ${now}`}`} aria-label="Tempo della discussione">
      <div className="table-timer-row">
        <span role="status">{now === 'fine' ? 'Tempo scaduto' : now ? 'Il tempo sta per scadere' : running ? 'Discussione' : 'Discussione in pausa'}</span>
        <strong role="timer" aria-live="off">{fmt(left)}</strong>
      </div>
      <div className="timer-bar">
        <span style={{ width: `${(left / timer.total) * 100}%` }} />
      </div>
    </section>
  );
}

function TimerView({ timer, offset }: { timer: TimerState; offset: number }) {
  const rang = useRef(false);
  const left = useTimeLeft(timer, offset);
  if (left === 0 && !rang.current) {
    rang.current = true;
    void playSound('campana');
  }
  if (left > 0) rang.current = false;
  const s = Math.ceil(left / 1000);
  const pct = timer.total ? left / timer.total : 0;
  return (
    <div className={`timer-online${left === 0 ? ' over' : ''}`}>
      <div className="timer-bar">
        <span style={{ width: `${pct * 100}%` }} />
      </div>
      <strong>
        {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
      </strong>
    </div>
  );
}

/* ---------- Vittoria ---------- */

/** Chi ha vinto e il resoconto, per tutti: anche al tavolo, dove fino a qui ognuno vedeva solo la propria carta. */
function Victory({ view, send }: { view: RoomView; send: Send }) {
  const g = view.game!;
  const { full, me } = view;
  const gameId = full?.id;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const record = useMemo(() => (full ? toRecord(full, new Date().toISOString()) : null), [gameId, g.winner]);
  // La partita finita va nello storico di questo dispositivo, lo stesso dell'assistente (non le prove con i giocatori finti).
  // Al tavolo la tiene chi narra, che può ancora annullare l'ultima mossa.
  const real = !!record && !isCard(view) && !GUEST && !view.members.some((m) => m.bot && !m.standIn);
  useEffect(() => {
    if (real) void saveFinished(record).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [real, record?.id]);
  const { choices = [] } = g;
  return (
    <div className="screen">
      <Winners winner={g.winner!} lines={g.say} />
      {g.day?.drawn && <p className="callout">Parità risolta con un sorteggio tra i primi.</p>}
      {full && (
        <Recap
          g={full}
          me={me.pid}
          notes={isCard(view) && me.notes.length + choices.length > 0 && <Notes notes={me.notes} choices={choices} out={me.out} isOut={isOut(view)} />}
        />
      )}
      {me.manages ? (
        <div className="actionbar">
          <button className="btn primary wide" onClick={() => send({ t: 'lobby' })}>
            Nuova partita
          </button>
        </div>
      ) : (
        <p className="muted small">Per la prossima partita, aspetta che si torni in sala d’attesa.</p>
      )}
    </div>
  );
}
