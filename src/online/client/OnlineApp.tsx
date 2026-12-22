import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  CAST,
  FOE,
  WIN,
  EXTRA_ROLES,
  capital,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROLES,
  MIN_CITIZENS,
  maxExtras,
  maxWolves,
  suggestedComposition,
  toRecord,
  universeOf,
  roleCall,
  wakeTitle,
} from '../../logic';
import type { NightStep, Role, UniverseId } from '../../logic';
import { RoleIcon, MoonIcon, SunIcon, CoinIcon, ScrollIcon } from '../../ui/art/icons';
import { RoleCard, RoleScene } from '../../ui/art/RoleCard';
import { UniverseContext, UniversePicker, useUniverse } from '../../ui/art/universe';
import { HowlingWolf, Village } from '../../ui/art/Scene';
import { DAY_LEVEL, LOBBY_LEVEL, enableSounds, keepInBackground, onAudioBack, playSound, setAudioSession, startMusic, stopMusic, unlockAudio } from '../../ui/sounds';
import { EXTRA_TEXT } from '../../ui/screens/shared';
import { StorySheet } from '../../ui/screens/Story';
import type { Choice, ClientMsg, PlayerPublic, RoomView, Task } from '../protocol';
import { AudioMenu, type AudioPrefs } from '../../ui/AudioMenu';
import { Chronicle } from '../../ui/Chronicle';
import { Entry } from '../../ui/Entry';
import { Guide } from '../../ui/Guide';
import { putRecord } from '../../ui/storage';
import { Backdrop } from './Backdrop';
import { MUSIC_VOLUME, speak, stopVoice } from './voice';
import { looksLikeOwnerKey, saveOwnerKey } from './owner';
import { createRoomCode, forgetRoom, GUEST, guestKey, lastRoom, openGuest, rememberRoom, pageUrl, saveName, savedName, useRoom } from './connection';

type Send = (msg: ClientMsg) => void;

/* ====================== Preferenze audio del telefono ====================== */

// L'interruttore del silenzioso vale anche qui, e la chiamata su Discord non si interrompe.
setAudioSession('ambient');
// Passando a Discord il narratore continua, dove il telefono lo permette.
keepInBackground();
const KEY_AUDIO = guestKey('lupus.online.audio');
// Le schede in più partono mute: suona e parla solo la prima.
const AUDIO_ON: AudioPrefs = { music: !GUEST, sounds: !GUEST, voice: !GUEST, muted: false };
function loadAudio(): AudioPrefs {
  try {
    return {
      ...AUDIO_ON,
      ...JSON.parse(localStorage.getItem(KEY_AUDIO) ?? '{}'),
    };
  } catch {
    return AUDIO_ON;
  }
}

/* ====================== App ====================== */

function codeFromUrl(): string | null {
  const s = new URLSearchParams(location.search).get('s');
  return s && /^[A-Za-z0-9]{4,8}$/.test(s) ? s.toUpperCase() : null;
}

export function OnlineApp() {
  const [code, setCode] = useState<string | null>(codeFromUrl);
  const [name, setName] = useState(savedName);
  // Dopo un ricaricamento (es. aggiornamento del sito) si rientra da soli nella stessa stanza.
  const [audio, setAudio] = useState(loadAudio);
  useEffect(() => localStorage.setItem(KEY_AUDIO, JSON.stringify(audio)), [audio]);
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
        top={
          <header className="topbar">
            <span className="topbar-title">
              <MoonIcon size={20} /> Lupus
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

function Shell({
  sky,
  top,
  universe = 'classico',
  children,
}: {
  sky: 'notte' | 'giorno' | 'sangue';
  top?: ReactNode;
  universe?: UniverseId;
  children: ReactNode;
}) {
  return (
    <UniverseContext.Provider value={universe}>
      <div className={`app online theme-${sky}`} data-universe={universe}>
        <Backdrop mode={sky} />
        {top ?? (
          <header className="topbar">
            <span className="topbar-title">
              <MoonIcon size={20} /> Lupus
            </span>
          </header>
        )}
        <main className="main">{children}</main>
      </div>
    </UniverseContext.Provider>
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
  audio: AudioPrefs;
  onEnter: (code: string, name: string) => void;
}) {
  useGameAudio(null, audio);
  const [owner, setOwner] = useState(false);
  const [n, setN] = useState(name);
  const [c, setC] = useState(code ?? '');
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cleanName = n.trim().replace(/\s+/g, ' ');
  const cleanCode = c.trim().toUpperCase();
  const last = code ? null : lastRoom();

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      onEnter(await createRoomCode(), cleanName);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Entry title="Gioco online" text="Ognuno gioca dal suo telefono o dal computer. Voce e risate restano su Discord.">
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
                  onClick={() => {
                    saveOwnerKey(c);
                    setC('');
                    setOwner(true);
                  }}
                >
                  Attiva
                </button>
              ) : (
                <button className="btn" disabled={!cleanName || cleanCode.length < 4 || cleanCode.length > 8} onClick={() => onEnter(cleanCode, cleanName)}>
                  Entra
                </button>
              )}
            </div>
            {owner && <p className="muted small">Fatto: da questo dispositivo puoi ricominciare le partite in corso con il narratore automatico.</p>}
          </>
        )}
        {err && <p className="blocked-inline">{err}</p>}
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
  audio: AudioPrefs;
  setAudio: (a: AudioPrefs) => void;
  onLeave: () => void;
}) {
  const conn = useRoom(code, name);
  const { view, status, joinError, send } = conn;
  // Finché si gioca la stanza resta fresca nella memoria del telefono.
  useEffect(() => {
    if (view) rememberRoom(code);
  }, [code, view]);
  useGameAudio(view, audio);

  if (joinError) {
    return (
      <Shell sky="notte">
        <div className="screen">
          <h1 className="title">{conn.canReturn ? 'Eri già al tavolo?' : 'Non riesci a entrare'}</h1>
          <p className="blocked-inline">{joinError}</p>
          {conn.canReturn && (
            <button className="btn primary wide" onClick={conn.takeSeat}>
              Sono {name}: riprendo il mio posto
            </button>
          )}
          <button className="btn wide" onClick={onLeave}>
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
        </div>
      </Shell>
    );
  }

  const g = view.game;
  const sky: 'notte' | 'giorno' | 'sangue' =
    view.stage !== 'gioco' || !g
      ? 'notte'
      : g.phase === 'notte'
        ? 'notte'
        : g.phase === 'fine' && g.winner === 'lupi'
          ? 'sangue'
          : 'giorno';

  return (
    <Shell
      sky={sky}
      universe={universeOf(view.config.universe).id}
      top={<RoomBar view={view} send={send} status={status} audio={audio} setAudio={setAudio} />}
    >
      {view.error && <p className="blocked-inline toast">{view.error}</p>}
      <Notice view={view} />
      {view.stage === 'lobby' || !g ? (
        <Lobby view={view} send={send} onLeave={onLeave} />
      ) : (
        <GameScreen key={g.id} view={view} send={send} offset={conn.offset} />
      )}
    </Shell>
  );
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

function OnlineAudio({ audio, setAudio }: { audio: AudioPrefs; setAudio: (a: AudioPrefs) => void }) {
  const change = (patch: Partial<AudioPrefs>) => {
    // Sblocca l'audio solo quando si accende qualcosa.
    if (patch.muted === false || patch.music || patch.sounds || patch.voice) unlockAudio();
    setAudio({ ...audio, ...patch });
  };
  return <AudioMenu prefs={audio} onChange={change} note="Su iPhone conta anche l’interruttore laterale del silenzioso." />;
}

/** Solo per chi ha creato l'app: interrompe la partita e ricomincia. */
function RestartSheet({ send, onClose }: { send: Send; onClose: () => void }) {
  const go = (to: 'carte' | 'sala') => {
    send({ t: 'restart', to });
    onClose();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="restart-back" onClick={onClose}>
      <section className="card-panel restart-sheet" role="dialog" aria-modal="true" aria-label="Ricomincia la partita" onClick={(e) => e.stopPropagation()}>
        <h2>Ricominciare la partita?</h2>
        <p className="muted">Quella in corso si interrompe per tutti e non va nello storico.</p>
        <button className="btn primary wide" onClick={() => go('carte')}>
          Ricomincia con nuove carte
        </button>
        <button className="btn wide" onClick={() => go('sala')}>
          Torna alla sala d’attesa
        </button>
        <button className="btn ghost wide" autoFocus onClick={onClose}>
          Continua questa partita
        </button>
      </section>
    </div>
  );
}

function RoomBar({
  view,
  send,
  status,
  audio,
  setAudio,
}: {
  view: RoomView;
  send: Send;
  status: string;
  audio: AudioPrefs;
  setAudio: (a: AudioPrefs) => void;
}) {
  const g = view.game;
  const [guide, setGuide] = useState(false);
  const label = !g ? `Stanza ${view.code}` : g.phase === 'fine' ? 'Fine' : g.phase === 'notte' ? `Notte ${g.night}` : `Giorno ${g.night}`;
  const [restart, setRestart] = useState(false);
  return (
    <header className="topbar">
      <span className="topbar-title">
        {g && g.phase !== 'notte' ? <SunIcon size={20} /> : <MoonIcon size={20} />}
        {label}
      </span>
      {g && (
        <span className="coins-mini" aria-label={`Monete: ${g.coins}`}>
          {Array.from({ length: g.coins }, (_, i) => (
            <CoinIcon key={i} size={20} />
          ))}
        </span>
      )}
      <span className="spacer" />
      <span className={`net net-${status}`} title={status} />
      <button className="icon-btn" aria-label="Ruoli e regole" onClick={() => setGuide(true)}>
        ?
      </button>
      {view.me.canRestart && (
        <button className="icon-btn" aria-label="Ricomincia la partita" onClick={() => setRestart(true)}>
          ↻
        </button>
      )}
      <OnlineAudio audio={audio} setAudio={setAudio} />
      {restart && view.me.canRestart && createPortal(<RestartSheet send={send} onClose={() => setRestart(false)} />, document.querySelector('.app')!)}
      {guide && createPortal(<Guide onClose={() => setGuide(false)} />, document.querySelector('.app')!)}
    </header>
  );
}

/** Musica, versi e voce, uguali su tutti i telefoni. */
function useGameAudio(view: RoomView | null, prefs: AudioPrefs) {
  const audio = prefs.muted ? { music: false, sounds: false, voice: false } : prefs;
  const g = view?.game;
  const phase = g?.phase;
  const step = g?.nightStep;
  const sayKey = g ? `${g.id}|${g.night}|${g.phase}|${g.nightStep}|${g.day?.step}|${g.day?.round}|${g.say.join(' ')}` : '';
  const auto = view?.config.mode === 'auto';
  const prev = useRef<string>('');
  // L'audio è ripartito dopo una pausa del telefono: si ripete la frase di adesso, che nessuno ha sentito.
  const [back, setBack] = useState(0);
  useEffect(
    () =>
      onAudioBack(() => {
        prev.current = '';
        setBack((n) => n + 1);
      }),
    [],
  );

  useEffect(() => {
    if (!audio.music) stopMusic(0.2);
    else if (phase === 'notte') void startMusic('inquietante', MUSIC_VOLUME);
    else if (phase && phase !== 'fine') void startMusic('giorno', MUSIC_VOLUME * DAY_LEVEL);
    else void startMusic('attesa', MUSIC_VOLUME * LOBBY_LEVEL);
  }, [phase, audio.music]);

  useEffect(() => enableSounds(audio.sounds), [audio.sounds]);

  useEffect(() => {
    if (!g || !audio.sounds) return;
    if (phase === 'notte' && step === 'intro') void playSound('gufo', 0.8);
    else if (phase === 'notte' && step === 'lupi') void playSound('ululato', 0.5);
    else if (phase === 'mattina') void playSound('gallo', 0.8);
    else if (phase === 'fine') void playSound(g.winner === 'lupi' ? 'ululato' : 'gallo');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, step, g?.night, g?.id]);

  useEffect(() => {
    if (!g || !auto || !audio.voice) {
      stopVoice();
      return;
    }
    if (prev.current === sayKey) return;
    prev.current = sayKey;
    void speak(
      g.say,
      g.players.map((p) => p.name),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sayKey, auto, audio.voice, back]);
}

/* ====================== Sala d'attesa ====================== */

function Lobby({ view, send, onLeave }: { view: RoomView; send: Send; onLeave: () => void }) {
  const { config, me } = view;
  const u = useUniverse();
  const host = me.host;
  const playing = view.members.filter((m) => !m.narrator).length;
  const bots = view.members.filter((m) => m.bot).length;
  const n = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, playing));
  const maxW = maxWolves(n, config.extras);
  const suggested = Math.min(suggestedComposition(n).lupo, maxW);
  const wolves = config.wolves ?? suggested;
  const link = `${location.origin}/?s=${view.code}`;
  const [copied, setCopied] = useState(false);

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
    } catch {
      /* annullato */
    }
  };

  return (
    <div className="screen lobby">
      <div className="lobby-side">
        <section className="room-code card-panel">
          <span className="muted small">Codice della stanza</span>
          <strong className="code">{view.code}</strong>
          <button className="btn wide" onClick={share}>
            {copied ? 'Link copiato: incollalo su Discord' : 'Invita (copia il link per Discord)'}
          </button>
        </section>

        <h2>
          Al tavolo{' '}
          <span className="muted small">
            ({playing} giocatori · servono da {MIN_PLAYERS} a {MAX_PLAYERS})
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
              {m.host && <span className="badge">crea</span>}
              {m.narrator && <span className="badge narr">narratore</span>}
              {host && config.mode === 'umano' && !m.narrator && !m.bot && (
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

        {host && (playing < MIN_PLAYERS || bots > 0) && (
          <section className="bots card-panel">
            <p>
              {bots > 0
                ? `Partita di prova: ${bots} giocatori finti scelgono a caso. Se entra qualcuno, prende il posto di uno di loro.`
                : 'Siete in pochi? Fai un giro di prova: i posti liberi li occupano giocatori finti che scelgono da soli.'}
            </p>
            <div className="row">
              {playing < MIN_PLAYERS && (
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
        <h2>Universo</h2>
        <UniversePicker value={u.id} disabled={!host} onChange={(universe) => send({ t: 'config', config: { universe } })} />
        <h2>Come giochiamo</h2>
        <div className="seg wide-seg" role="radiogroup" aria-label="Narratore">
          <button
            className={`seg-btn${config.mode === 'umano' ? ' sel' : ''}`}
            disabled={!host}
            onClick={() => send({ t: 'config', config: { mode: 'umano' } })}
          >
            Narratore in carne e ossa
          </button>
          <button
            className={`seg-btn${config.mode === 'auto' ? ' sel' : ''}`}
            disabled={!host}
            onClick={() => send({ t: 'config', config: { mode: 'auto' } })}
          >
            Narratore automatico
          </button>
        </div>
        <p className="muted small">
          {config.mode === 'umano'
            ? 'Una persona conduce su Discord: vede tutto, legge le frasi e decide quando andare avanti. Non gioca.'
            : 'L’app chiama i ruoli da sola, con voce, suoni e tempi. Giocano tutti.'}
        </p>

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
        <p className="muted small">Suggeriti {suggested}. Veggente, lupetto e tenente sono sempre uno; gli altri cittadini.</p>
        <h2>Ruoli in più</h2>
        <p className="muted small">
          Restano sempre almeno {MIN_CITIZENS} cittadini: con {n} giocatori e {wolves === 1 ? '1 lupo' : `${wolves} lupi`} al massimo {maxExtras(n, wolves)}.
        </p>

        <div className="extra-grid">
          {EXTRA_ROLES.map((r) => {
            const on = config.extras.includes(r);
            return (
              <button
                key={r}
                className={`extra-card role-${r}${on ? ' on' : ''}`}
                aria-pressed={on}
                disabled={!host || (!on && config.extras.length >= maxExtras(n, wolves))}
                onClick={() =>
                  send({
                    t: 'config',
                    config: {
                      extras: on ? config.extras.filter((x) => x !== r) : [...config.extras, r],
                    },
                  })
                }
              >
                <RoleScene role={r} width={40} />
                <span>
                  <strong>{CAST[r].name}</strong>
                  <span className="extra-state">{on ? '✓ In partita' : EXTRA_TEXT[r]}</span>
                </span>
              </button>
            );
          })}
        </div>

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
      </section>

      {host ? (
        <div className="actionbar">
          <button className="btn ghost" onClick={onLeave}>
            Esci
          </button>
          <button className="btn primary" disabled={!!view.startBlock} onClick={() => send({ t: 'start' })}>
            {view.startBlock ?? 'Distribuisci le carte'}
          </button>
        </div>
      ) : (
        <p className="muted center">Aspetta che chi ha creato la stanza distribuisca le carte.</p>
      )}
    </div>
  );
}

/* ====================== Partita ====================== */

function GameScreen({ view, send, offset }: { view: RoomView; send: Send; offset: number }) {
  const g = view.game!;
  const { me, task } = view;
  const narrator = me.narrator;
  const ghost = !narrator && me.alive === false && g.phase !== 'fine';

  // Vibra quando tocca a te.
  const taskKey = task ? `${task.k}|${g.night}|${g.phase}|${g.nightStep}` : '';
  useEffect(() => {
    if (taskKey && g.phase === 'notte') navigator.vibrate?.(200);
  }, [taskKey, g.phase]);

  if (g.phase === 'fine') return <Victory view={view} send={send} />;
  if (narrator) return <NarratorPanel view={view} send={send} offset={offset} />;

  return (
    <div className={`screen play table phase-${g.phase}`}>
      {g.restarted && g.night === 1 && g.phase === 'notte' && (
        <p className="restart-note">La partita è ricominciata: hai una carta nuova.</p>
      )}
      <Fallen view={view} />
      <aside className="t-card">
        {ghost && (
          <p className="ghost-banner">
            {me.seesAll
              ? 'Sei un fantasma: vedi tutto, ma non puoi parlare né fare segni ai vivi.'
              : 'Sei un fantasma, ma la puttana può ancora riportarti in vita: finché può farlo, i ruoli degli altri restano segreti anche per te.'}
          </p>
        )}
        {!(ghost && me.seesAll) && <MyCard view={view} />}
      </aside>
      <div className="t-main">
        {g.phase === 'notte' ? (
          task ? (
            <TaskPanel view={view} task={task} send={send} />
          ) : (
            <Sleeping view={view} ghost={ghost} />
          )
        ) : (
          <DayArea view={view} send={send} offset={offset} />
        )}
      </div>
      <aside className="t-players">{ghost && me.seesAll ? <SeeAll view={view} /> : <Roster view={view} />}</aside>
    </div>
  );
}

/** La propria carta: coperta finché non la tieni premuta o la tocchi. */
function MyCard({ view }: { view: RoomView }) {
  const [open, setOpen] = useState(false);
  const role = view.me.role;
  if (!role) return null;
  const became = view.me.became;
  const shown: Role = became ?? role;
  const pack = view.game!.players.filter((p) => p.wolf && p.id !== myPid(view));
  return (
    <section className={`mycard card-panel${open ? ' open' : ''}`}>
      <button className="mycard-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? 'Copri la carta' : 'Guarda la tua carta'}
      </button>
      {!open && <button className="mycard-back" tabIndex={-1} aria-hidden="true" onClick={() => setOpen(true)} />}
      {open && (
        <div className="mycard-body">
          <RoleCard role={shown} width={130} />
          <div>
            <p className="mycard-role">
              Sei {became ? `${CAST[role].the}, ormai ${became === 'lupo' ? FOE : 'veggente'}` : role === 'lupo' ? FOE : CAST[role].the}
            </p>
            <p className="small">{ROLES[shown].power}</p>
            {pack.length > 0 && <p className="small">Il tuo branco: {pack.map((p) => p.name).join(', ')}</p>}
            {view.me.notes.length > 0 && (
              <>
              <p className="small notes-title">I tuoi appunti</p>
              <ul className="notes small">
                {view.me.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
              </>
            )}
          </div>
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
  puttana: 'Puttana',
  criceto: 'Criceto',
  indemoniato: 'Indemoniato',
  mitomane: 'Mitomane',
  giro: 'Alba',
};

function NightTrail({ view }: { view: RoomView }) {
  const g = view.game!;
  const idx = g.steps.indexOf(g.nightStep);
  return (
    <ol className="trail" aria-label={`Passo ${idx + 1} di ${g.steps.length}`}>
      {g.steps.map((s, i) => (
        <li key={s} className={i < idx ? 'done' : i === idx ? 'now' : ''}>
          {STEP_LABEL[s]}
        </li>
      ))}
    </ol>
  );
}

function Sleeping({ view, ghost }: { view: RoomView; ghost: boolean }) {
  const g = view.game!;
  return (
    <section className="sleep">
      <div className="sleep-moon">
        <MoonIcon size={64} />
      </div>
      <p className="sleep-title">{ghost ? g.awake : 'Chiudi gli occhi e dormi'}</p>
      <p className="muted">{ghost ? 'Guardi dall’aldilà.' : g.awake}</p>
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
  onPick,
}: {
  view: RoomView;
  choices: Choice[];
  selected: (string | null | undefined)[];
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
              <span className="pbtn-name">{p.name}</span>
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
          role="puttana"
          title={`Tocca a te, ${roleCall('puttana')}`}
          text={`Chi vuoi riportare in vita? ${task.left === 1 ? 'Ti resta una sola risurrezione.' : `Te ne restano ${task.left} in tutta la partita.`}`}
          choices={task.choices}
          onConfirm={(id) => send({ t: 'revive', target: id })}
          onNone={() => send({ t: 'revive', target: null })}
        />
      ) : (
        <Wake role="puttana" title={`Tocca a te, ${roleCall('puttana')}`}>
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
          text="Chi vuoi imitare? Se è un lupo diventi lupo, se è il veggente diventi veggente. Scegli solo stanotte."
          choices={task.choices}
          onConfirm={(id) => send({ t: 'copy', target: id })}
        />
      );
    default:
      return null;
  }
}

const PAST_LABEL = { sospetto: 'Notte', voto: 'Giorno', ballottaggio: 'Ballottaggio' } as const;

/** Chi ho già indicato di notte e votato di giorno: serve proprio mentre si sceglie. */
function PastChoices({ view }: { view: RoomView }) {
  const { past } = view.me;
  if (!past.length) return null;
  const out = (id: string) => !view.game!.players.find((p) => p.id === id)?.alive;
  const list = (title: string, items: typeof past) =>
    items.length > 0 && (
      <div>
        <h4>{title}</h4>
        <ul>
          {items.map((c, i) => (
            <li key={i}>
              <span className="muted">
                {PAST_LABEL[c.k]} {c.n}:
              </span>{' '}
              <strong>{c.target ? nameIn(view, c.target) : 'nessuno'}</strong>
              {c.target && out(c.target) && <span className="muted small"> · fuori</span>}
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <section className="past" aria-label="Le tue scelte finora">
      {list('I tuoi sospetti', past.filter((c) => c.k === 'sospetto'))}
      {list('I tuoi voti', past.filter((c) => c.k !== 'sospetto'))}
    </section>
  );
}

function SuspectTask({ view, task, send }: { view: RoomView; task: Extract<Task, { k: 'suspect' }>; send: Send }) {
  if (task.done) return <Sleeping view={view} ghost={false} />;
  return (
    <Wake role="cittadino" title="Indica un sospettato">
      <p className="muted small">Lo fanno tutti, ma contano solo cittadini, medium, gufo e puttana. Nessuno vede chi hai indicato.</p>
      <PastChoices view={view} />
      <Grid view={view} choices={task.choices} selected={[]} onPick={(id) => send({ t: 'suspect', target: id })} />
      <button className="btn ghost wide" onClick={() => send({ t: 'suspect', target: null })}>
        Nessuno
      </button>
    </Wake>
  );
}

function WolvesTask({ view, task, send }: { view: RoomView; task: Extract<Task, { k: 'wolves' }>; send: Send }) {
  const d = task.draft;
  const myId = myPid(view);
  const ready = !!(myId && task.ready[myId]);
  const set = (patch: Partial<typeof d>) => send({ t: 'wolfDraft', draft: { ...d, ...patch } });
  const victimId = d.pick?.kind === 'uccidi' ? d.pick.target : null;
  return (
    <Wake role="lupo" title={wakeTitle('lupo')}>
      <p className="pack">
        Branco:{' '}
        {task.pack.map((w) => (
          <span key={w.id} className={`pack-wolf${task.ready[w.id] ? ' ready' : ''}`}>
            {w.name}
            {task.ready[w.id] ? ' ✓' : ''}
          </span>
        ))}
      </p>
      <p className="muted small">Le scelte sono condivise: decidete insieme. Si va avanti quando siete tutti d’accordo.</p>
      <h3>Vittima</h3>
      <Grid view={view} choices={task.victims} selected={[victimId]} onPick={(id) => set({ pick: { kind: 'uccidi', target: id } })} />
      {task.braccia.ok ? (
        <button className={`btn wide option${d.pick?.kind === 'braccia' ? ' sel' : ''}`} onClick={() => set({ pick: { kind: 'braccia' } })}>
          Braccia incrociate (nessuna vittima, il villaggio perde le monete)
        </button>
      ) : null}
      {task.trail.ok && (
        <>
          <h3>Falsa traccia? (una volta a partita)</h3>
          <p className="muted small">
            Se stanotte il veggente guarda quella persona, gli sembrerà {FOE}. Sul veggente stesso non ha effetto.
          </p>
          <Grid view={view} choices={task.trail.choices} selected={[d.trail]} onPick={(id) => set({ trail: d.trail === id ? null : id })} />
        </>
      )}
      {task.error && <p className="blocked-inline">{task.error}</p>}
      <div className="actionbar">
        <button
          className={`btn ${ready ? 'ghost' : 'primary'} wide`}
          disabled={!d.pick}
          onClick={() => send({ t: 'wolfReady', ready: !ready })}
        >
          {ready ? 'Aspetto il branco… (tocca per cambiare)' : d.pick ? 'Siamo d’accordo' : 'Scegliete la vittima'}
        </button>
      </div>
    </Wake>
  );
}

function PickOne({
  view,
  role,
  title,
  text,
  choices,
  onConfirm,
  onNone,
}: {
  view: RoomView;
  role: Role;
  title: string;
  text: string;
  choices: Choice[];
  onConfirm: (id: string) => void;
  onNone?: () => void;
}) {
  const [sel, setSel] = useState<string | null>(null);
  return (
    <Wake role={role} title={title}>
      <p>{text}</p>
      <Grid view={view} choices={choices} selected={[sel]} onPick={setSel} />
      <div className="actionbar">
        {onNone && (
          <button className="btn ghost" onClick={onNone}>
            Nessuno
          </button>
        )}
        <button className="btn primary" disabled={!sel} onClick={() => sel && onConfirm(sel)}>
          {sel ? `Scelgo ${nameIn(view, sel)}` : 'Scegli un nome'}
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

function DayArea({ view, send, offset }: { view: RoomView; send: Send; offset: number }) {
  const g = view.game!;
  const task = view.task;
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
      <SayBox lines={g.say} step={step} />
      {g.owlToday && day?.step !== 'esito' && g.phase !== 'mattina' && (
        <p className="muted small">Il gufo ha indicato {nameIn(view, g.owlToday)}: va al ballottaggio con il più votato.</p>
      )}
      {g.doubleVote && <p className="muted small">{nameIn(view, g.doubleVote)} oggi ha il doppio voto.</p>}
      {day?.step === 'discussione' && g.timer && <TimerView timer={g.timer} offset={offset} />}
      {task?.k === 'discuss' && (
        <button className={`btn wide ${task.ready ? 'sel' : ''}`} onClick={() => send({ t: 'readyToVote' })}>
          {task.ready ? 'Sei pronto a votare ✓' : 'Sono pronto a votare'}
        </button>
      )}
      {task?.k === 'vote' && <VoteTask view={view} task={task} send={send} />}
      {task?.k === 'coinPower' && <CoinPower task={task} send={send} />}
      {task?.k === 'coinTarget' && (
        <>
          <h3>{task.power === 'doppioVoto' ? 'A chi il doppio voto?' : 'A chi lo scudo per stanotte?'}</h3>
          <Grid view={view} choices={task.choices} selected={[task.mine]} onPick={(id) => send({ t: 'coinTarget', target: id })} />
          <p className="muted small">
            Hanno scelto {task.votes} di {task.voters}. Con la parità si rimanda.
          </p>
        </>
      )}
      {day?.step === 'esito' && day.lastTally && <Tally view={view} tally={day.lastTally} />}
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
        <CoinIcon size={22} /> Il villaggio ha 2 monete: come le usiamo?
      </h3>
      {opts.map(([k, label]) => (
        <button key={k} className={`btn wide option${task.mine === k ? ' sel' : ''}`} onClick={() => send({ t: 'coinPower', power: k })}>
          {label}
        </button>
      ))}
      <p className="muted small">
        Hanno votato {task.votes} di {task.voters}. Decide la maggioranza; con la parità si rimanda.
      </p>
    </section>
  );
}

function VoteTask({ view, task, send }: { view: RoomView; task: Extract<Task, { k: 'vote' }>; send: Send }) {
  return (
    <section>
      <h3>
        {task.round === 2 ? 'Ballottaggio: chi esce?' : 'Chi vuoi eliminare?'}
        {task.double && <span className="badge">doppio voto</span>}
      </h3>
      <PastChoices view={view} />
      <Grid view={view} choices={task.choices} selected={[task.mine]} onPick={(id) => send({ t: 'vote', target: id })} />
      <button className={`btn ghost wide${task.mine === null ? ' sel' : ''}`} onClick={() => send({ t: 'vote', target: null })}>
        Mi astengo
      </button>
      <p className="muted small">
        {task.mine === undefined ? 'Non hai ancora votato.' : 'Puoi cambiare idea finché non votano tutti.'} Hanno votato {task.votes} di{' '}
        {task.voters}.
      </p>
    </section>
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
  return (
    <section className="fallen card-panel" aria-label="Chi è fuori dal gioco">
      <p className="fallen-row">
        <strong>Eliminati ({out.length})</strong>
        {out.length === 0 && <span className="muted">ancora nessuno</span>}
        {out.map((p) => (
          <span key={p.id} className="chip-out">
            † {p.name}
            {p.id === myPid(view) && ' (tu)'}
          </span>
        ))}
      </p>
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
  const left = timer.endsAt ? Math.max(0, timer.endsAt - (Date.now() + offset)) : timer.left;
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

/* ---------- Narratore e fantasmi ---------- */

function SeeAll({ view }: { view: RoomView }) {
  const g = view.game!;
  return (
    <section className="seeall card-panel">
      <h3>Chi è chi</h3>
      <ul className="rolelist">
        {g.players.map((p) => (
          <li key={p.id} className={p.alive ? '' : 'dead'}>
            <span className="rl-name">{p.name}</span>
            <span className="rl-role">
              {p.role ? `${CAST[p.role].name}${p.became ? ` (${p.became})` : ''}` : '?'}
            </span>
            <span className="rl-state">{p.alive ? 'vivo' : 'morto'}</span>
          </li>
        ))}
      </ul>
      <details open={g.phase === 'fine'}>
        <summary>Cronaca segreta</summary>
        <Chronicle log={view.log} />
      </details>
    </section>
  );
}

function NarratorPanel({ view, send, offset }: { view: RoomView; send: Send; offset: number }) {
  const g = view.game!;
  const day = g.day;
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
        {g.waiting && <p className="waiting">{g.waiting}</p>}
        {g.phase === 'notte' && !g.canNext && g.nextBlock && <p className="muted small">In attesa: {g.nextBlock}</p>}
        {day?.step === 'discussione' && (
          <>
            <TimerView timer={g.timer} offset={offset} />
            <div className="row">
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
            </div>
          </>
        )}
        {day?.step === 'esito' && day.lastTally && <Tally view={view} tally={day.lastTally} />}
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
        <button className="btn primary wide" disabled={!g.canNext} onClick={() => send({ t: 'next' })}>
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

function Victory({ view, send }: { view: RoomView; send: Send }) {
  const g = view.game!;
  const [story, setStory] = useState(false);
  const gameId = view.full?.id;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const record = useMemo(() => (view.full ? toRecord(view.full, new Date().toISOString()) : null), [gameId, g.winner]);
  // La partita finita va nello storico di questo dispositivo, lo stesso dell'assistente (non le prove con i giocatori finti).
  const real = !!record && !GUEST && !view.members.some((m) => m.bot);
  useEffect(() => {
    if (real) void putRecord(record).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [real, record?.id]);
  const cls = g.winner === 'lupi' ? 'v-wolves' : g.winner === 'criceto' ? 'v-hamster' : 'v-village';
  return (
    <div className="screen">
      <SayBox lines={g.say} />
      <section className={`victory ${cls}`}>
        {g.winner === 'lupi' ? (
          <HowlingWolf className="v-art" />
        ) : g.winner === 'criceto' ? (
          <div className="v-art v-art-role">
            <RoleScene role="criceto" width={150} />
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
      <SeeAll view={view} />
      {view.me.host && (
        <div className="actionbar">
          <button className="btn primary wide" onClick={() => send({ t: 'lobby' })}>
            Torna alla sala: nuova partita
          </button>
        </div>
      )}
    </div>
  );
}
