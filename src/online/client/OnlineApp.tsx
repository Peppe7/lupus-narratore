import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  CAST,
  FOE,
  WIN,
  hamsterWinner,
  EXTRA_ROLES,
  capital,
  cleanName as tidyName,
  MAX_PLAYERS,
  MIN_PLAYERS,
  TEST_PLAYERS,
  ROLES,
  inUniverse,
  listNames,
  majorityNeeded,
  maxExtras,
  maxWolves,
  penanceLine,
  scaredLine,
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
import type { NightStep, Role } from '../../logic';
import { RoleIcon, MoonIcon, SunIcon, CoinIcon, ScrollIcon } from '../../ui/art/icons';
import { RoleCard, RoleScene } from '../../ui/art/RoleCard';
import { useSettled, useWakeLock } from '../../ui/hooks';
import { local, usePersistent, withDefaults } from '../../ui/safeStorage';
import { loadSettings } from '../../ui/storage';
import { UniversePicker, useUniverse, useWords } from '../../ui/art/universe';
import { HowlingWolf, Village } from '../../ui/art/Scene';
import { gameMusic, lobbyMusic, DAY_LEVEL, LOBBY_LEVEL, enableSounds, keepInBackground, onAudioBack, playSound, setAudioSession, setSoundsVolume, startMusic, stopMusic, unlockAudio } from '../../ui/sounds';
import { GameModePicker, EXTRA_TEXT, GhostSwitch } from '../../ui/screens/shared';
import { StorySheet } from '../../ui/screens/Story';
import { hasNarrator, type Choice, type ClientMsg, type NarratorMode, type PlayerPublic, type RoomView, type Task } from '../protocol';
import { AudioMenu, type AudioPrefs } from '../../ui/AudioMenu';
import { NameList, namesOrCount } from '../../ui/NameList';
import { Notes } from '../../ui/Notes';
import { Chronicle } from '../../ui/Chronicle';
import { NightRecap } from '../../ui/NightRecap';
import { Entry } from '../../ui/Entry';
import { Guide } from '../../ui/Guide';
import { saveFinished } from '../../ui/storage';
import { isLastHere, RoomControls, SessionActions, TimeSettings } from './RoomControls';
import { calledRole } from '../narration';
import { lineStarts, MUSIC_VOLUME, setVoiceVolume, speak, stopVoice } from './voice';
import { activateOwner, looksLikeOwnerKey } from './owner';
import { Sheet } from './Sheet';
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
      onLeave={(keep) => {
        // Chi esce può ancora tornarci dalla schermata iniziale.
        if (!keep) forgetRoom();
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
  const [owner, setOwner] = useState(false);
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
                maxLength={24}
                aria-label="Codice stanza"
              />
              {looksLikeOwnerKey(c) ? (
                <button
                  className="btn"
                  onClick={async () => {
                    const ok = await activateOwner(c);
                    setOwner(ok);
                    setErr(ok ? null : 'Codice non valido.');
                    if (ok) setC('');
                  }}
                >
                  Attiva
                </button>
              ) : (
                <button className="btn" disabled={!cleanName || !/^[A-Z2-9]{4,8}$/.test(cleanCode)} onClick={() => onEnter(cleanCode, cleanName)}>
                  Entra
                </button>
              )}
            </div>
            {cleanCode.length >= 4 && !looksLikeOwnerKey(c) && !/^[A-Z2-9]{4,8}$/.test(cleanCode) &&
              <p className="hint">Controlla il codice. Usa da 4 a 8 lettere o cifre da 2 a 9.</p>}
            {owner && <p className="muted small">Fatto: da questo dispositivo puoi fermare o ricominciare le partite in corso con il tasto ↻ e, dalla pagina iniziale, mettere l’app in manutenzione.</p>}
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
  onLeave: (keep?: boolean) => void;
}) {
  const conn = useRoom(code, name);
  const { view, status, joinError, send, out } = conn;
  // Finché si gioca la stanza resta fresca nella memoria del telefono.
  useEffect(() => {
    if (view && !out) rememberRoom(code);
  }, [code, view, out]);
  const talking = useGameAudio(out ? null : view, audio, conn.offset);
  // Con lo schermo spento il telefono si scollega e il turno scade. Al tavolo chi gioca lo usa solo come carta, se non ha acceso l'audio.
  useWakeLock(!out && !!view?.game && view.game.phase !== 'fine' && (!isCard(view) || !audio.cardMuted));

  // Uscita l'ultima persona la stanza non c'è più: inutile proporre di tornarci.
  const last = useRef(false);
  const leave = () => {
    last.current = !!view && isLastHere(view);
    conn.leave();
  };
  /** Uscire libera il posto (o lo passa a un bot), e gli altri non restano ad aspettare: si va via quando il server conferma. */
  const gone = !!out && !!conn.leaving;
  useEffect(() => {
    if (gone) onLeave(!last.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gone]);
  if (gone) return null;
  if (conn.leaving === 'senza-risposta') {
    return (
      <Shell sky="notte" scene="uscita">
        <div className="screen">
          <h1 className="title">Uscita non confermata</h1>
          <p role="alert">
            {status === 'online' ? 'Il server non ha ancora risposto.' : 'Manca la connessione.'} Per gli altri potresti risultare ancora al tavolo. Appena la
            connessione torna si esce da soli.
          </p>
          <button className="btn primary wide" onClick={conn.leave}>
            Riprova adesso
          </button>
          <button className="btn wide" onClick={conn.stay}>
            Resta nella stanza
          </button>
          <button className="btn ghost wide" onClick={() => onLeave(!last.current)}>
            Chiudi senza aspettare
          </button>
        </div>
      </Shell>
    );
  }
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
        : g.phase === 'fine' && g.winner === 'lupi' && !(table && !view.me.narrator)
          ? 'sangue'
          : 'giorno';
  const scene = !g ? view.stage : table ? g.id : `${g.id}|${g.night}|${g.phase}|${g.day?.step}|${g.day?.round}|${g.nightStep}`;

  const banners = (
    <>
      {status !== 'online' ? (
        <p className="notice toast" role="status">Riconnessione in corso. Attendi prima di scegliere.</p>
      ) : conn.leaving ? (
        <p className="notice toast" role="status">Esco dalla stanza…</p>
      ) : conn.feedback && <div className="receipt" role="status">{conn.feedback}</div>}
      {view.error && <p className="blocked-inline toast">{view.error}</p>}
      <SessionActions key={g?.id} view={view} send={send} />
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
        sky={sky}
        banners={banners}
        tools={
          <>
            {view.me.canRestart && <RestartButton send={send} />}
            <OnlineAudio audio={audio} setAudio={setAudio} voice={false} />
          </>
        }
        onLeave={leave}
      />
    );
  }

  return (
    <Shell
      sky={sky}
      scene={scene}
      universe={universeOf(view.config.universe).id}
      top={<RoomBar view={view} send={send} status={status} latency={conn.latency} audio={audio} setAudio={setAudio} />}
    >
      {banners}
      {view.stage === 'lobby' || !g ? (
        <Lobby view={view} send={send} onLeave={leave} />
      ) : (
        <>
          {g.phase !== 'fine' && <RoomControls view={view} send={send} offset={conn.offset} onLeave={leave} />}
          {g.restarted && g.night === 1 && g.phase === 'notte' && (
            <p className="restart-note" role="status">La partita è ricominciata: {view.me.narrator ? 'le carte sono cambiate' : 'hai una carta nuova'}.</p>
          )}
          {!g.paused && <GameScreen key={g.id} view={view} send={send} offset={conn.offset} talking={talking} onLeave={leave} />}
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
      chiudi o la ricarichi, per riprendere il posto rientra con lo stesso nome e fatti confermare da chi gestisce la stanza.
    </p>
  );
}

/** Chi vuole riprendersi il posto da un altro dispositivo: decide chi gestisce la stanza. */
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

/** Solo per chi ha creato l'app: ferma la partita o ricomincia. */
function RestartButton({ send }: { send: Send }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="icon-btn" aria-label="Ferma o ricomincia la partita" onClick={() => setOpen(true)}>
        ↻
      </button>
      {open && <RestartSheet send={send} onClose={() => setOpen(false)} />}
    </>
  );
}

function RestartSheet({ send, onClose }: { send: Send; onClose: () => void }) {
  const go = (to: 'carte' | 'sala') => {
    send({ t: 'restart', to });
    onClose();
  };
  return (
    <Sheet title="Fermare o ricominciare?" onClose={onClose}>
      <p className="muted">Quella in corso si interrompe per tutti e non va nello storico.</p>
      <button className="btn primary wide" onClick={() => go('carte')}>
        Ricomincia con nuove carte
      </button>
      <button className="btn wide" onClick={() => go('sala')}>
        Ferma e torna in sala d’attesa
      </button>
      <button className="btn ghost wide" autoFocus onClick={onClose}>
        Continua questa partita
      </button>
    </Sheet>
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
  send,
  status,
  latency,
  audio,
  setAudio,
}: {
  view: RoomView;
  send: Send;
  status: string;
  latency: number | null;
  audio: PhoneAudio;
  setAudio: (a: PhoneAudio) => void;
}) {
  const g = view.game;
  const [guide, setGuide] = useState(false);
  // Al tavolo il telefono di chi gioca è solo la sua carta: a che punto siamo lo dice chi narra.
  const label = !g || isCard(view) ? `Stanza ${view.code}` : g.phase === 'fine' ? 'Fine' : g.phase === 'notte' ? `Notte ${g.night}` : `Giorno ${g.night}`;
  return (
    <header className="topbar">
      <span className="topbar-title">
        {g && g.phase !== 'notte' && !isCard(view) ? <SunIcon size={20} /> : <MoonIcon size={20} />}
        {label}
      </span>
      {g && !isCard(view) && withCoins(view) && (
        <span className="coins-mini" aria-label={`Monete: ${g.coins}`}>
          {Array.from({ length: g.coins }, (_, i) => (
            <CoinIcon key={i} size={20} />
          ))}
        </span>
      )}
      <span className="spacer" />
      <Signal status={status} latency={latency} />
      <button className="icon-btn" aria-label="Ruoli e regole" onClick={() => setGuide(true)}>
        ?
      </button>
      {view.me.canRestart && <RestartButton send={send} />}
      <OnlineAudio audio={audio} setAudio={setAudio} voice={view.config.mode === 'tavolo' ? false : undefined} card={isCard(view)} />
      {guide && createPortal(<Guide coins={withCoins(view)} onClose={() => setGuide(false)} />, document.querySelector('.app')!)}
    </header>
  );
}

/** Si gioca con le monete del villaggio? */
const withCoins = (view: RoomView) => view.config.coins !== false;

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
  const auto = !g?.paused && (g?.autoNarrating ?? view?.config.mode === 'auto');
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
    mode: 'remoto',
    label: 'Narratore Remoto',
    text: 'Siete lontani: una persona conduce in chiamata, ognuno sceglie dal proprio telefono. Indica dall’elenco chi narra: vede tutte le carte e non gioca.',
  },
  {
    mode: 'auto',
    label: 'Narratore Automatico',
    text: 'L’app chiama i ruoli da sola, con voce, suoni e tempi. Giocano tutti.',
  },
  {
    mode: 'tavolo',
    label: 'Narratore al Tavolo',
    text: 'Siete insieme, senza carte vere: una persona chiama i ruoli a voce e registra tutto dal suo telefono. Sugli altri ci sono solo la propria carta e gli appunti, e ognuno può accendere musica ed effetti dall’altoparlante in alto. Indica dall’elenco chi narra.',
  },
];

function Lobby({ view, send, onLeave }: { view: RoomView; send: Send; onLeave: () => void }) {
  const { config, me } = view;
  const u = useUniverse();
  const w = useWords();
  // Se chi ha creato la stanza non c'è, la gestisce il primo collegato.
  const host = me.manages;
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const away = view.members.some((m) => !m.online && !m.bot);
  const playing = view.members.filter((m) => !m.narrator).length;
  const bots = view.members.filter((m) => m.bot).length;
  const n = Math.max(MIN_PLAYERS, playing);
  // Si prepara la partita mentre gli altri arrivano: se i conti non tornano lo dice il pulsante per iniziare.
  const maxW = maxWolves(Math.max(n, TEST_PLAYERS), config.extras);
  const suggested = Math.min(suggestedComposition(n).lupo, maxWolves(n, config.extras));
  const wolves = config.wolves ?? suggested;
  const fits = maxExtras(n, wolves);
  const link = `${location.origin}/?s=${view.code}`;
  const [copied, setCopied] = useState(false);
  const [manualLink, setManualLink] = useState(false);

  // Numero libero per il prossimo giocatore aperto da questo computer.
  const lastGuest = useRef(1);
  const addGuest = () => {
    let k = lastGuest.current + 1;
    while (view.members.some((m) => m.name === `Giocatore ${k}`)) k++;
    lastGuest.current = k;
    openGuest(view.code, k);
  };

  const share = async () => {
    const text = `Vieni a giocare a lupi e villaggio! Stanza ${view.code}: ${link}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setManualLink(true);
    }
  };

  return (
    <div className="screen lobby">
      {asking && away && <AwaySheet view={view} send={send} onClose={() => setAsking(false)} />}
      {host && !me.host && (
        <p className="notice" role="status">
          Chi ha creato la stanza è scollegato: finché non torna la gestisci tu.
        </p>
      )}
      <div className="lobby-side">
        <section className="room-code card-panel">
          <span className="muted small">Codice della stanza</span>
          <strong className="code">{view.code}</strong>
          <button className="btn wide" onClick={share}>
            {copied ? 'Link copiato ✓' : 'Invita amici'}
          </button>
          {manualLink && <input aria-label="Link di invito da copiare" readOnly value={link} onFocus={e => e.currentTarget.select()} />}
        </section>
        <NotSaved />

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
              {host && hasNarrator(config.mode) && !m.narrator && !m.bot && (
                <button className="btn ghost small" onClick={() => send({ t: 'narrator', id: m.id })}>
                  Narratore
                </button>
              )}
              {host && m.id !== me.id && (
                <button className="btn ghost small" aria-label={`Togli ${m.name}`} onClick={() => send({ t: 'kick', id: m.id })}>
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>

        {host && (playing < testTable(config.extras) || bots > 0) && (
          <section className="bots card-panel">
            <p>
              {bots > 0
                ? `Partita di prova: ${bots === 1 ? '1 giocatore finto sceglie' : `${bots} giocatori finti scelgono`} a caso${config.mode === 'tavolo' ? ', quando glielo dice chi narra' : ''}. Se entra qualcuno, prende ${bots === 1 ? 'il suo posto' : 'il posto di uno di loro'}.`
                : config.mode === 'tavolo'
                  ? 'Vuoi provare senza altri telefoni? I posti liberi li occupano giocatori finti: nel loro turno chi narra tocca un pulsante e scelgono a caso.'
                  : 'Siete in pochi? Fai un giro di prova: i posti liberi li occupano giocatori finti che scelgono da soli.'}
            </p>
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
      </div>

      <section className="card-panel settings-online">
        <GameModePicker coins={withCoins(view)} disabled={!host} onChange={(coins) => send({ t: 'config', config: { coins } })} />
        <h2>Scegli la cronaca</h2>
        <UniversePicker value={u.id} disabled={!host} onChange={(universe) => send({ t: 'config', config: { universe } })} />
        <div className="opt-row">
          <span>Lupi</span>
          <div className="stepper">
            <button
              className="btn small"
              disabled={!host || wolves <= 1}
              onClick={() => send({ t: 'config', config: { wolves: wolves - 1 } })}
            >
              −
            </button>
            <strong className="wolf-num">{wolves}</strong>
            <button
              className="btn small"
              disabled={!host || wolves >= maxW}
              onClick={() => send({ t: 'config', config: { wolves: wolves + 1 } })}
            >
              +
            </button>
          </div>
        </div>
        <p className="muted small">{suggested === 1 ? 'Suggerito 1' : `Suggeriti ${suggested}`}. Veggente e tenente ci sono sempre; finiti i ruoli, gli altri sono {w('cittadini')}.</p>
        <h2>Ruoli in più</h2>
        <p className="muted small">
          Ognuno prende il posto di {onCard(u.id, 'cittadino').the}
          {playing >= MIN_PLAYERS ? `: con ${n} giocatori e ${wolves === 1 ? '1 lupo' : `${wolves} lupi`} al massimo ${fits}.` : '. Quanti ce ne stanno dipende da quanti siete.'}
        </p>

        <div className="extra-grid">
          {EXTRA_ROLES.map((r) => {
            const on = config.extras.includes(r);
            return (
              <button
                key={r}
                className={`extra-card role-${r}${on ? ' on' : ''}`}
                aria-pressed={on}
                disabled={!host}
                onClick={() =>
                  send({
                    t: 'config',
                    config: {
                      extras: toggleExtra(config.extras, r),
                    },
                  })
                }
              >
                <RoleScene role={r} width={40} />
                <span>
                  <strong>{w(CAST[r].name)}</strong>
                  <span className="extra-state">{on ? '✓ In partita' : EXTRA_TEXT[r]}</span>
                </span>
              </button>
            );
          })}
        </div>
        <GhostSwitch extras={config.extras} disabled={!host} onChange={(extras) => send({ t: 'config', config: { extras } })} />

        <div className="opt-row">
          <span>Minuti di discussione</span>
          <div className="stepper">
            <button
              className="btn small"
              disabled={!host || config.minutes <= 1}
              onClick={() => send({ t: 'config', config: { minutes: config.minutes - 1 } })}
            >
              −
            </button>
            <strong className="wolf-num">{config.minutes}</strong>
            <button
              className="btn small"
              disabled={!host || config.minutes >= 20}
              onClick={() => send({ t: 'config', config: { minutes: config.minutes + 1 } })}
            >
              +
            </button>
          </div>
        </div>
        {config.mode !== 'tavolo' && <TimeSettings view={view} send={send} />}
      </section>

      {leaving && isLastHere(view) && (
        <Sheet title="Uscire e cancellare la stanza?" onClose={() => setLeaving(false)}>
          <p>Non c’è nessun’altra persona: se esci, il codice {view.code} non vale più. Per tenere la stanza basta chiudere l’app.</p>
          <button className="btn primary wide" onClick={onLeave}>
            Esci e cancella
          </button>
          <button className="btn ghost wide" autoFocus onClick={() => setLeaving(false)}>
            Resta nella stanza
          </button>
        </Sheet>
      )}
      <div className="actionbar">
        <button className="btn ghost" onClick={() => (isLastHere(view) ? setLeaving(true) : onLeave())}>
          Esci
        </button>
        {host ? (
          <button className="btn primary" disabled={!!view.startBlock} onClick={() => (away ? setAsking(true) : send({ t: 'start' }))}>
            {view.startBlock ?? 'Distribuisci le carte'}
          </button>
        ) : (
          <span className="muted small">Aspetta che chi gestisce la stanza distribuisca le carte.</span>
        )}
      </div>
    </div>
  );
}

/* ====================== Partita ====================== */

/** L'immagine segue la chiamata pubblica, indipendentemente da chi è vivo. */
function NightDial({ step }: { step: NightStep }) {
  const role = calledRole(step);
  return (
    <div key={step} className="night-dial" aria-hidden="true">
      <div className="orbit" />
      {role ? <RoleScene role={role} width={110} /> : <MoonIcon size={64} />}
    </div>
  );
}

/** Mentre il narratore parla: le sue parole, riga dopo riga, uguali per tutti. */
function Telling({ view }: { view: RoomView }) {
  const g = view.game!;
  const starts = lineStarts(g.say, g.players.map((p) => p.name));
  return (
    <section className="telling" aria-live="polite" key={g.say.join(' ')}>
      <NightDial step={g.nightStep} />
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
  talking,
  onLeave,
}: {
  view: RoomView;
  send: Send;
  offset: number;
  talking: boolean;
  onLeave: () => void;
}) {
  const g = view.game!;
  const { me, task } = view;
  const play = usePlay(view, send);
  const narrator = me.narrator;
  const ghost = !narrator && me.alive === false && g.phase !== 'fine';

  // Vibra quando tocca a te.
  const taskKey = task && !talking ? `${task.k}|${g.night}|${g.phase}|${g.nightStep}|${g.day?.round}` : '';
  useEffect(() => {
    if (taskKey && !g.paused) navigator.vibrate?.(g.phase === 'notte' ? 200 : 80);
  }, [taskKey, g.phase, g.paused]);

  if (isCard(view)) return <TableCard view={view} send={send} onLeave={onLeave} />;
  if (g.phase === 'fine') return <Victory view={view} send={send} onLeave={onLeave} />;
  if (narrator) return <NarratorPanel view={view} send={play} offset={offset} />;

  return (
    <div className={`screen play table phase-${g.phase}`}>
      <Fallen view={view} />
      <aside className="t-card">
        {ghost && (
          <p className="ghost-banner">
            {me.ghost
              ? 'Sei fuori, ma sei diventato un fantasma: ogni notte scegli chi spaventare. Non parli e non voti, e i ruoli degli altri restano segreti.'
              : me.wolf
                ? 'Sei fuori. Puoi ancora vedere il branco sulla tua carta, ma non parli, non voti e non partecipi all’attacco.'
                : 'Sei fuori dal gioco. Di notte dormi come tutti, di giorno non parli e non voti. Le carte degli altri si scoprono a fine partita.'}
          </p>
        )}
        {me.struck && <Struck />}
        <MyCard view={view} />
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
      <aside className="t-players"><Roster view={view} /></aside>
    </div>
  );
}

/** Frecciato da Cupido: chi è l'altro non lo sa. */
const Struck = () => (
  <p className="struck">
    <RoleIcon role="cupido" size={22} />
    <span>
      <strong>Sei stato frecciato.</strong> Cupido ti ha legato a qualcuno, ma non sai a chi: se uno dei due muore, muore anche l’altro.
    </span>
  </p>
);

/** Narratore al Tavolo, per chi gioca: la carta e gli appunti, dall'inizio alla fine. */
function TableCard({ view, send, onLeave }: { view: RoomView; send: Send; onLeave: () => void }) {
  return (
    <div className="screen table-card">
      {view.me.ghost && view.game!.phase !== 'fine' && (
        <p className="ghost-banner">
          Sei fuori, ma sei diventato un fantasma: di notte apri gli occhi quando chi narra chiama i fantasmi, e indica chi spaventare. Non parli e non voti.
        </p>
      )}
      <MyCard view={view} />
      {view.game!.phase === 'fine' && (
        <>
          <p className="muted small" role="status">La partita è finita.{!view.me.manages && ' Per la prossima, aspetta che si torni in sala d’attesa.'}</p>
          <div className="actionbar">
            <button className={`btn ghost${view.me.manages ? '' : ' wide'}`} onClick={onLeave}>
              {view.me.manages ? 'Esci' : 'Esci dalla stanza'}
            </button>
            {view.me.manages && (
              <button className="btn primary" onClick={() => send({ t: 'lobby' })}>
                Torna in sala d’attesa
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** La propria carta: coperta finché non la tieni premuta o la tocchi. */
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
  const became = view.me.became;
  const shown: Role = became ?? role;
  const pack = view.game!.players.filter((p) => p.wolf && p.id !== myPid(view));
  return (
    <section className={`mycard card-panel${open ? ' open' : ''}`}>
      <div className="mycard-tabs">
        <button className={`mycard-toggle${open ? ' on' : ''}`} onClick={() => setTab(open ? null : 'carta')} aria-expanded={open}>
          {open ? 'Copri la carta' : 'La tua carta'}
        </button>
        <button className={`mycard-toggle${tab === 'appunti' ? ' on' : ''}`} onClick={() => setTab(tab === 'appunti' ? null : 'appunti')} aria-expanded={tab === 'appunti'}>
          {tab === 'appunti' ? 'Chiudi gli appunti' : 'I tuoi appunti'}
        </button>
      </div>
      {tab === null && <button className="mycard-back" aria-label="Scopri la tua carta" onClick={() => setTab('carta')}>
        <span>LUPUS!</span>
      </button>}
      {tab === 'appunti' && (
        <div className="mycard-notes">
          {notes.length + choices.length > 0
            ? <Notes notes={notes} choices={choices} isOut={isOut(view)} />
            : <p className="muted small">Ancora niente: qui trovi le tue mosse di ogni notte e, dal mattino, le scelte del tavolo.</p>}
        </div>
      )}
      {open && (
        <div className="mycard-body">
          <RoleCard role={shown} width={130} />
          <div>
            <p className="mycard-role">
              Sei {became ? `${CAST[role].the}, ormai ${became === 'lupo' ? FOE : 'veggente'}` : role === 'lupo' ? FOE : onCard(view.config.universe, role).the}
            </p>
            <p className="small">{roleInfo(shown, withCoins(view), view.config.universe).power}</p>
            {pack.length > 0 && <p className="small">Il tuo branco: {pack.map((p) => p.name).join(', ')}</p>}
          </div>
          {/* Al tavolo i vicini vedono lo schermo: si legge solo a carta scoperta. */}
          {view.me.struck && isCard(view) && <Struck />}
          {isCard(view) && <RoleSheet role={shown} coins={withCoins(view)} />}
        </div>
      )}
    </section>
  );
}

/** Narratore al Tavolo: sotto la carta, tutto quello che c'è da sapere sul proprio ruolo. */
function RoleSheet({ role, coins }: { role: Role; coins: boolean }) {
  const { limits, special } = roleInfo(role, coins, useUniverse().id);
  return (
    <div className="role-sheet small">
      {([['Limiti', limits], ['Casi particolari', special]] as const).map(([title, lines]) => lines.length > 0 && (
        <section key={title}>
          <h3>{title}</h3>
          <ul>{lines.map((t) => <li key={t}>{t}</li>)}</ul>
        </section>
      ))}
    </div>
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
      <NightDial step={g.nightStep} />
      <p className="sleep-title">Chiudi gli occhi e dormi</p>
      <p className="muted">{g.awake}</p>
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
              ? `La notte scorsa hai indicato ${nameIn(view, task.last)}. Con chi vuoi fare il confronto? Al mattino tutti sapranno se stanno nella stessa fazione.`
              : 'Chi vuoi indicare? Domani notte lo confronterai con un’altra persona.'
          }
          choices={task.choices}
          onConfirm={(id) => send({ t: 'gossip', target: id })}
        />
      );
    case 'scare':
      return <ScareTask view={view} task={task} send={send} />;
    case 'pair':
      return <PairTask view={view} task={task} send={send} />;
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
          text="Chi vuoi imitare? Se è un lupo diventi lupo, se è il veggente diventi veggente. Scegli una volta sola."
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
      <Notes notes={view.me.notes} choices={choices} isOut={isOut(view)} compact />
    </details>
  );
}

function SuspectTask({ view, task, send }: { view: RoomView; task: Extract<Task, { k: 'suspect' }>; send: Send }) {
  if (task.done) return <Sleeping view={view} />;
  return (
    <Wake role="cittadino" title="Indica un sospettato">
      <p className="muted small">
        Lo fanno tutti, ma per le monete contano solo {suspectRolesText((r) => view.config.extras.filter((x) => x === r).length, view.config.universe)}. Nessuno vede chi hai indicato.
      </p>
      <Grid view={view} choices={task.choices} selected={[]} onPick={(id) => send({ t: 'suspect', target: id })} />
      <button className="btn ghost wide" onClick={() => send({ t: 'suspect', target: null })}>
        Nessuno
      </button>
      <PastChoices view={view} />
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
function WolfChat({ task, me, send }: { task: Extract<Task, { k: 'wolves' }>; me: string; send: Send }) {
  const [text, setText] = useState('');
  const list = useRef<HTMLUListElement>(null);
  /** Il primo messaggio in vista e la sua altezza, se si stanno rileggendo quelli di prima. */
  const reading = useRef<{ li: Element; top: number } | null>(null);
  const top = (el: Element) => el.getBoundingClientRect().top;
  const last = task.chat.at(-1);
  const newest = last && `${last.n ?? task.chat.length}`;
  // Il server tiene solo gli ultimi messaggi: conta quale è l'ultimo, non quanti sono.
  useLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    const held = last?.from === me ? null : reading.current;
    if (!held) box.scrollTop = box.scrollHeight;
    else if (held.li.isConnected) box.scrollTop += top(held.li) - top(box) - held.top;
  }, [newest]);
  const onScroll = () => {
    const box = list.current!;
    const li = box.scrollHeight - box.scrollTop - box.clientHeight > 40 && [...box.children].find((x) => x.getBoundingClientRect().bottom > top(box));
    reading.current = li ? { li, top: top(li) - top(box) } : null;
  };
  return (
    <section className="wolf-chat" aria-label="Chat del branco">
      <p className="muted small">Chat del branco: la leggete solo voi, e si cancella appena finisce il vostro turno.</p>
      {last && (
        <ul ref={list} aria-live="polite" onScroll={onScroll}>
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
  onConfirm: (id: string) => void;
  onNone?: () => void;
}) {
  const [sel, setSel] = useState<string | null>(null);
  return (
    <Wake role={role} title={title}>
      <p>{text}</p>
      <Grid view={view} choices={choices} selected={[sel]} tags={tags} onPick={setSel} />
      <div className="actionbar">
        {onNone && (
          <button className="btn ghost" onClick={onNone}>
            Nessuno
          </button>
        )}
        <button className="btn primary" disabled={!sel} onClick={() => sel && onConfirm(sel)}>
          {sel ? `${verb} ${nameIn(view, sel)}` : 'Scegli un nome'}
        </button>
      </div>
    </Wake>
  );
}

/** Chi è diventato fantasma. Se sono di più, la scelta vale quando propongono tutti la stessa persona. */
function ScareTask({ view, task, send }: { view: RoomView; task: Extract<Task, { k: 'scare' }>; send: Send }) {
  const me = myPid(view)!;
  const many = task.ghosts.length > 1;
  const mine = task.picks[me];
  const tags: Record<string, string> = {};
  for (const x of task.ghosts) {
    const t = task.picks[x.id];
    if (many && t) tags[t] = [tags[t], x.id === me ? 'tu' : x.name].filter(Boolean).join(', ');
  }
  const others = task.ghosts.filter((x) => x.id !== me).map((x) => x.name);
  return (
    <PickOne
      view={view}
      role="fantasma"
      title={many ? 'Tocca a voi, fantasmi' : `Tocca a te, ${roleCall('fantasma')}`}
      text={
        <>
          {many ? 'Chi volete' : 'Chi vuoi'} spaventare? Salta il voto di eliminazione solo se all’alba restano almeno quattro vivi.
          {many && ` Con te ${others.length > 1 ? 'ci sono' : 'c’è'} ${listNames(others)}: dovete proporre la stessa persona.`}
          {many && mine && ` Hai proposto ${nameIn(view, mine)}: ora aspetta gli altri, o cambia idea.`}
        </>
      }
      choices={task.choices}
      tags={tags}
      verb={many ? 'Propongo' : 'Spavento'}
      onConfirm={(id) => send({ t: 'scare', target: id })}
    />
  );
}

/** Cupido e il truccavoti scelgono due nomi, una volta sola in tutta la partita. */
function PairTask({ view, task, send }: { view: RoomView; task: Extract<Task, { k: 'pair' }>; send: Send }) {
  const [sel, setSel] = useState<string[]>([]);
  const cupid = task.role === 'cupido';
  const pick = (id: string) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id].slice(-2));
  const [a, b] = sel;
  return (
    <Wake role={task.role} title={`Tocca a te, ${roleCall(task.role)}`}>
      <p>
        {cupid
          ? 'Vuoi legare due persone? Se muore una, muore anche l’altra. Sapranno di essere state frecciate, ma non con chi.'
          : 'Vuoi scambiare i voti di due persone? Succede solo se finiscono insieme al ballottaggio, e fino ad allora non lo sa nessuno.'}{' '}
        Puoi farlo una volta sola in tutta la partita.
      </p>
      <Grid view={view} choices={task.choices} selected={sel} onPick={pick} />
      <div className="actionbar">
        <button className="btn ghost" onClick={() => send({ t: 'pair', pair: null })}>
          Non stanotte
        </button>
        <button className="btn primary" disabled={!b} onClick={() => a && b && send({ t: 'pair', pair: [a, b] })}>
          {b ? `${cupid ? 'Lego' : 'Scambio'} ${listNames(sel.map((id) => nameIn(view, id)))}` : a ? 'Scegli un altro nome' : 'Scegli due nomi'}
        </button>
      </div>
    </Wake>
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
      {day?.decisive && day.step !== 'esito' && <p className="callout">Terzo giorno senza morti né risurrezioni. Al ballottaggio esce il più votato, con sorteggio in caso di parità.</p>}
      {day?.drawn && <p className="callout">Parità risolta con un sorteggio tra i primi.</p>}
      {g.phase === 'mattina' && g.scared && task && (task.k === 'coinPower' || task.k === 'coinTarget') && <p className="hint">Sulle monete vota anche chi è spaventato.</p>}
      {talking && view.task && <Hush />}
      {g.coinResult && <p className="callout">{g.coinResult}</p>}
      {g.owlToday && day?.step !== 'esito' && day?.round === 1 && (
        <p className="muted small">Il gufo ha indicato {nameIn(view, g.owlToday)}. Va al ballottaggio se non riceve già la maggioranza assoluta.</p>
      )}
      {g.doubleVote && <p className="muted small">{nameIn(view, g.doubleVote)} oggi ha il doppio voto.</p>}
      {/* Al mattino lo dice già la frase del narratore. */}
      {g.phase === 'giorno' && day?.step !== 'esito' && (
        <>
          {g.penance && <p className="callout">{penanceLine(nameIn(view, g.penance.id), g.penance.what)}</p>}
          {g.scared && <p className="muted small">{scaredLine(nameIn(view, g.scared))}</p>}
          {day?.step === 'voto' && g.scared === view.me.pid && <p className="callout">Hai visto un fantasma: per oggi guardi votare gli altri.</p>}
        </>
      )}
      {day?.step === 'discussione' && g.timer && <TimerView timer={g.timer} offset={offset} />}
      {task?.k === 'discuss' && (
        <button className={`btn wide ${task.ready ? 'sel' : ''}`} onClick={() => send({ t: 'readyToVote', ready: !task.ready })}>
          {task.ready ? 'Sei pronto a votare ✓' : 'Sono pronto a votare'}
        </button>
      )}
      {task?.k === 'vote' && <VoteTask view={view} task={task} send={send} />}
      {task?.k === 'coinPower' && <CoinPower task={task} send={send} />}
      {task?.k === 'coinTarget' && (
        <>
          <h3>{task.runoff && 'Ballottaggio · '}{task.power === 'doppioVoto' ? 'A chi il doppio voto?' : 'A chi lo scudo per stanotte?'}</h3>
          <Grid view={view} choices={task.choices} selected={[task.mine]} onPick={(id) => send({ t: 'coinTarget', target: id })} />
          <p className="muted small">
            Hanno scelto {task.votes} di {task.voters}. Servono {majorityNeeded(task.voters)} voti per la stessa persona, altrimenti {task.runoff ? 'si rimanda' : 'si va al ballottaggio'}.
          </p>
        </>
      )}
      <Outcome view={view} />
      {g.waiting && <p className="muted small center">{g.waiting}</p>}
    </>
  );
}

function CoinPower({ task, send }: { task: Extract<Task, { k: 'coinPower' }>; send: Send }) {
  const opts: ['doppioVoto' | 'scudo' | 'rimanda', string][] = [
    ['doppioVoto', 'Doppio voto a qualcuno oggi'],
    ['scudo', 'Scudo a qualcuno per stanotte'],
    ['rimanda', 'Rimandiamo a domani'],
  ];
  return (
    <section className="card-panel">
      <h3>
        <CoinIcon size={22} /> {task.runoff ? 'Ballottaggio · Come usiamo le monete?' : 'Il villaggio ha 2 monete. Come le usiamo?'}
      </h3>
      {opts.filter(([k]) => !task.runoff || task.runoff.includes(k)).map(([k, label]) => (
        <button key={k} className={`btn wide option${task.mine === k ? ' sel' : ''}`} onClick={() => send({ t: 'coinPower', power: k })}>
          {label}
        </button>
      ))}
      <p className="muted small">
        Hanno votato {task.votes} di {task.voters}. Servono {majorityNeeded(task.voters)} voti per la stessa scelta, altrimenti {task.runoff ? 'si rimanda' : 'si va al ballottaggio'}.
      </p>
    </section>
  );
}

function VoteTask({ view, task, send }: { view: RoomView; task: Extract<Task, { k: 'vote' }>; send: Send }) {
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
            ? `Servono ${task.needed} voti. Se manca la maggioranza si va al ballottaggio anche con zero voti.`
            : task.choices.length === 1
              ? 'È l’unico nome, indicato dal gufo: esce anche se vi astenete tutti.'
              : 'Conta il totale dopo gli eventuali scambi. Anche con zero voti si sorteggia tra i candidati alla pari.'
          : <>Maggioranza assoluta · {task.needed} voti. {task.round === 1
          ? 'Se nessuno la raggiunge si va al ballottaggio, salvo astensione totale senza Gufo.'
          : task.choices.length === 1
            ? 'Per salvare il candidato, astieniti.'
            : 'Senza maggioranza non esce nessuno.'}</>}
      </p>
      <Grid view={view} choices={task.choices} selected={[task.mine]} onPick={(id) => send({ t: 'vote', target: id })} />
      <button className={`btn ghost wide${task.mine === null ? ' sel' : ''}`} onClick={() => send({ t: 'vote', target: null })}>
        Mi astengo
      </button>
      <p className="muted small">
        {task.mine === undefined ? 'Non hai ancora votato.' : 'Puoi cambiare idea finché non votano tutti.'}
      </p>
      <PastChoices view={view} />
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
    </section>
  );
}

function TimerView({ timer, offset }: { timer: NonNullable<RoomView['game']>['timer']; offset: number }) {
  const [, force] = useState(0);
  const rang = useRef(false);
  useEffect(() => {
    const id = window.setInterval(() => force((x) => x + 1), 500);
    return () => window.clearInterval(id);
  }, []);
  if (!timer) return null;
  const left = timer.endsAt ? Math.max(0, Math.min(timer.total, timer.endsAt - (Date.now() + offset))) : timer.left;
  if (timer.endsAt && left === 0 && !rang.current) {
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
      {!timer.endsAt && left > 0 && <span className="muted small"> in pausa</span>}
    </div>
  );
}

/* ---------- Carte scoperte: chi narra e, alla fine, tutti ---------- */

const AWAKE_ROLE: Partial<Record<NightStep, Role>> = { lupi: 'lupo' };

/** Chi è chi: il tavolo a carte scoperte, diviso per squadre. Tocca una carta per rileggere il ruolo. */
function SeeAll({ view }: { view: RoomView }) {
  const g = view.game!;
  const [sel, setSel] = useState<string | null>(null);
  const deaths = new Map(view.full?.players.map((p) => [p.id, p.death]));
  const awake = g.phase === 'notte' ? (AWAKE_ROLE[g.nightStep] ?? g.nightStep) : null;
  const known = g.players.filter((p) => p.role);
  const side = (p: PlayerPublic) => {
    const team = p.wolf ? 'lupi' : ROLES[p.role!].team;
    return team === 'lupi' || team === 'villaggio' ? team : 'solo';
  };
  const groups = [
    { k: 'lupi', title: 'Dalla parte dei lupi' },
    { k: 'villaggio', title: 'Il villaggio' },
    { k: 'solo', title: 'Per conto suo' },
  ].map((x) => ({ ...x, list: known.filter((p) => side(p) === x.k).sort((a, b) => +b.alive - +a.alive) }));
  const picked = known.find((p) => p.id === sel);
  const fate = (p: PlayerPublic) => {
    const called = p.alive && (p.role === awake || (awake === 'lupo' && p.wolf));
    if (called || (awake === 'fantasma' && p.ghost)) return 'sveglia adesso';
    if (p.alive) return 'in gioco';
    const d = deaths.get(p.id);
    return d ? `† ${d.phase === 'notte' ? 'notte' : 'giorno'} ${d.n}` : '† fuori';
  };
  return (
    <section className="seeall card-panel">
      <h3>Chi è chi</h3>
      {groups.map(
        (x) =>
          x.list.length > 0 && (
            <div key={x.k} className={`who who-${x.k}`}>
              <h4>
                {x.title}
                <span>
                  {x.list.filter((p) => p.alive).length} in gioco su {x.list.length}
                </span>
              </h4>
              <ul>
                {x.list.map((p) => {
                  const f = fate(p);
                  return (
                    <li key={p.id}>
                      <button
                        className={`who-card${p.alive ? '' : ' out'}${f === 'sveglia adesso' ? ' awake' : ''}${sel === p.id ? ' sel' : ''}`}
                        aria-expanded={sel === p.id}
                        onClick={() => setSel(sel === p.id ? null : p.id)}
                      >
                        <span className="who-art">
                          <RoleScene role={p.became ?? p.role!} width={92} />
                        </span>
                        <strong>
                          {p.name}
                          {p.id === myPid(view) && ' (tu)'}
                        </strong>
                        <span className="who-role">
                          {onCard(view.config.universe, p.role!).name}
                          {p.became && ` → ${p.became}`}
                          {p.ghost && ' · fantasma'}
                          {view.full?.lovers?.includes(p.id) && ' · frecciato'}
                          {(g.fool === p.id || hamsterWinner(g)?.id === p.id) && ' · ha vinto'}
                        </span>
                        <span className="who-fate">{f}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {picked && side(picked) === x.k && (
                <p className="who-power" role="status">
                  <strong>
                    {picked.name}, {onCard(view.config.universe, picked.role!).name}.
                  </strong>{' '}
                  {roleInfo(picked.became ?? picked.role!, withCoins(view), view.config.universe).power}
                </p>
              )}
            </div>
          ),
      )}
      <details>
        <summary>Cronaca segreta</summary>
        <Chronicle log={view.log} universe={view.config.universe} />
      </details>
    </section>
  );
}

function NarratorPanel({ view, send, offset }: { view: RoomView; send: Send; offset: number }) {
  const g = view.game!;
  const day = g.day;
  /** Vista da cui è partito l'avanzamento: finché il server non risponde il pulsante resta spento. */
  const [asked, setAsked] = useState<RoomView | null>(null);
  const step =
    g.phase === 'notte'
      ? `Notte ${g.night} · ${g.awake}`
      : g.phase === 'mattina'
        ? `Mattina del giorno ${g.night}`
        : `Giorno ${g.night} · ${day?.step === 'discussione' ? 'Discussione' : day?.step === 'voto' ? 'Votazione' : 'Esito'}`;
  return (
    <div className="screen narrator table">
      <Fallen view={view} />
      <div className="t-main">
        <p className="narr-banner">Sei il narratore: leggi ad alta voce su Discord e vai avanti quando è il momento.</p>
        {g.phase === 'notte' && <NightTrail view={view} />}
        <SayBox lines={g.say} step={step} />
        {day?.decisive && day.step !== 'esito' && <p className="callout">Ballottaggio decisivo. Esce il più votato, con sorteggio in caso di parità.</p>}
        {day?.drawn && <p className="callout">Parità risolta con un sorteggio tra i primi.</p>}
        {g.waiting && <p className="waiting">{g.waiting}</p>}
        {g.phase === 'notte' && !g.canNext && g.nextBlock && <p className="muted small">In attesa: {g.nextBlock}</p>}
        {day?.step === 'discussione' && (
          <>
            <TimerView timer={g.timer} offset={offset} />
            {!g.shortDiscussion && <div className="row">
              <button
                className="btn"
                onClick={() =>
                  send({
                    t: 'timer',
                    action: g.timer?.endsAt ? 'pause' : 'start',
                  })
                }
              >
                {g.timer?.endsAt ? 'Pausa' : 'Avvia timer'}
              </button>
              <button className="btn ghost" onClick={() => send({ t: 'timer', action: 'add' })}>
                +1 min
              </button>
              <button className="btn ghost" onClick={() => send({ t: 'timer', action: 'reset' })}>
                Azzera
              </button>
            </div>}
          </>
        )}
        <Outcome view={view} />
        {view.reminders.length > 0 && (
          <details className="remind" open>
            <summary>
              Ricorda <span className="remind-count">{view.reminders.length}</span>
            </summary>
            <ul>
              {view.reminders.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <aside className="t-players">
        <SeeAll view={view} />
      </aside>
      <div className="actionbar">
        <button className="btn primary wide" disabled={!g.canNext || asked === view} onClick={() => send({ t: 'next' }) && setAsked(view)}>
          {g.canNext ? nextLabel(view) : 'Aspetta i giocatori…'}
        </button>
      </div>
    </div>
  );
}

function nextLabel(view: RoomView): string {
  const g = view.game!;
  if (g.phase === 'notte') return g.nightStep === 'giro' ? 'Arriva il mattino' : 'Avanti';
  if (g.phase === 'mattina') return 'Inizia la discussione';
  if (g.day?.step === 'discussione') return 'Passa al voto';
  if (g.day?.step === 'esito') return `Inizia la notte ${g.night + 1}`;
  return 'Avanti';
}

/* ---------- Vittoria ---------- */

function Victory({ view, send, onLeave }: { view: RoomView; send: Send; onLeave: () => void }) {
  const g = view.game!;
  const [story, setStory] = useState(false);
  const gameId = view.full?.id;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const record = useMemo(() => (view.full ? toRecord(view.full, new Date().toISOString()) : null), [gameId, g.winner]);
  // La partita finita va nello storico di questo dispositivo, lo stesso dell'assistente (non le prove con i giocatori finti).
  const real = !!record && !GUEST && !view.members.some((m) => m.bot);
  useEffect(() => {
    if (real) void saveFinished(record).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [real, record?.id]);
  const cls = g.winner === 'lupi' ? 'v-wolves' : g.winner === 'criceto' || g.winner === 'scemo' ? 'v-hamster' : 'v-village';
  return (
    <div className="screen">
      <SayBox lines={g.say} />
      {g.day?.drawn && <p className="callout">Parità risolta con un sorteggio tra i primi.</p>}
      <section className={`victory ${cls}`}>
        {g.winner === 'lupi' ? (
          <HowlingWolf className="v-art" />
        ) : g.winner === 'criceto' || g.winner === 'scemo' ? (
          <div className="v-art v-art-role">
            <RoleScene role={g.winner} width={150} />
          </div>
        ) : (
          <Village className="v-art" />
        )}
        <h1>{WIN[g.winner!]}</h1>
        {record && (
          <button className="btn wide story-btn" onClick={() => setStory(true)}>
            <ScrollIcon size={22} /> Racconto della partita
          </button>
        )}
      </section>
      {story && record && <StorySheet record={record} onClose={() => setStory(false)} />}
      {record && <NightRecap record={record} />}
      <SeeAll view={view} />
      <div className="actionbar">
        <button className={`btn ghost${view.me.manages ? '' : ' wide'}`} onClick={onLeave}>
          {view.me.manages ? 'Esci' : 'Esci dalla stanza'}
        </button>
        {view.me.manages && (
          <button className="btn primary" onClick={() => send({ t: 'lobby' })}>
            Nuova partita
          </button>
        )}
      </div>
    </div>
  );
}
