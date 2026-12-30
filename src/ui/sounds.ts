/**
 * Audio dell'app: versi reali e campana (registrazioni libere) e musica di sottofondo in loop.
 * Tutto passa dalla Web Audio API: i file sono precaricati dal service worker e funzionano offline.
 */

import { crossfadeLoop, loopOffset, MUSIC_FADE } from './loop';

const BASE = `${import.meta.env.BASE_URL}sounds/`;

export type SoundName = 'gufo' | 'ululato' | 'gallo' | 'campana';
export type MusicTrack = 'inquietante' | 'orrore' | 'insistente';

export const MUSIC_TRACKS: Record<MusicTrack, { label: string; file: string }> = {
  inquietante: { label: 'Inquietante', file: 'notte-inquietante.m4a' },
  orrore: { label: 'Orrore nel buio', file: 'notte-orrore.m4a' },
  insistente: { label: 'Tensione', file: 'notte-insistente.m4a' },
};

/** Musica fuori dalla notte: di giorno e nell'attesa. One Piece e Harry Potter hanno i loro brani, a fine partita suona quello comune. */
type Theme = `${'onepiece' | 'harrypotter'}-${'giorno' | 'notte' | 'attesa'}`;
export type Ambience = MusicTrack | 'giorno' | 'attesa' | Theme;

const themeOf = (universe: string | undefined) => (universe === 'pirati' ? 'onepiece' : universe === 'harrypotter' ? 'harrypotter' : null);

export function gameMusic(universe: string | undefined, night: boolean, fallback: MusicTrack = 'inquietante'): Ambience {
  const theme = themeOf(universe);
  if (theme) return `${theme}-${night ? 'notte' : 'giorno'}`;
  return night ? fallback : 'giorno';
}

/** Prima della partita: ingresso, sala e preparazione. */
export function lobbyMusic(universe: string | undefined): Ambience {
  const theme = themeOf(universe);
  return theme ? `${theme}-attesa` : 'attesa';
}

const trackFile = (t: Ambience) => (!(t in MUSIC_TRACKS) ? `${t}.m4a` : MUSIC_TRACKS[t as MusicTrack].file);
/** Fuori dalla notte la musica resta più bassa: si parla. */
export const DAY_LEVEL = 0.4;
export const LOBBY_LEVEL = 0.55;

/** Titolo della voce ovunque si scelga, anche nelle stanze: il piano gratuito di ElevenLabs chiede di citarlo lì. */
export const VOICE_TITLE = 'Voce del narratore · elevenlabs.io';

export const AUDIO_CREDITS: { what: string; author: string; source: string }[] = [
  { what: 'Voce del narratore, generata con l’IA', author: 'ElevenLabs', source: 'elevenlabs.io' },
  { what: 'Ululato del lupo', author: 'killyourpepe', source: 'freesound.org/s/395192 (CC0)' },
  { what: 'Gufo', author: 'Anthousai', source: 'freesound.org/s/398734 (CC0)' },
  { what: 'Gallo', author: 'poorenglishjuggler', source: 'freesound.org/s/269496 (CC0)' },
  { what: 'Grilli', author: 'GB01', source: 'freesound.org/s/530477 (CC0)' },
  { what: 'Campana del timer (Church Bell)', author: 'Ulrich Metzner', source: 'opengameart.org/content/church-bell (CC BY-SA 3.0)' },
  { what: 'Musica «Inquietante» (Creepy Ambient Loop)', author: 'epb9000', source: 'opengameart.org (CC0)' },
  { what: 'Musica «Orrore nel buio» (Ambient Horror Track 01)', author: 'Cleyton Kauffman', source: 'opengameart.org (CC0)' },
  { what: 'Musica «Tensione» (Insistent)', author: 'yd', source: 'opengameart.org (CC0)' },
  { what: 'Musica del giorno (Medieval: Exploration, Harvest Season)', author: 'RandomMind', source: 'opengameart.org (CC0)' },
  { what: 'Musica d’attesa (Medieval: The Old Tower Inn, The Bard’s Tale)', author: 'RandomMind', source: 'opengameart.org (CC0)' },
];

let ctx: AudioContext | null = null;

/**
 * Su iPhone (Safari 16.4+): 'playback' suona anche con l'interruttore laterale su silenzioso,
 * 'ambient' lo rispetta e convive con le altre app (Discord).
 */
let sessionType: 'playback' | 'ambient' = 'playback';
function applySession() {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = sessionType;
  } catch {
    /* non supportato */
  }
}
export function setAudioSession(type: typeof sessionType) {
  sessionType = type;
  if (ctx) applySession();
}

let soundsOn = true;
let soundsTurn = 0;
let cancelScene: (() => void) | undefined;

/** Come gli altri effetti, una scena si interrompe anche mentre la voce continua. */
export function setSoundScene(start?: () => () => void) {
  cancelScene?.();
  cancelScene = soundsOn ? start?.() : undefined;
}
const playing = new Set<AudioBufferSourceNode>();

/** Volume scelto per versi, campana e scene della notte: passano tutti da qui, e cambia anche quello che già suona. */
let soundsLevel = 1;
let soundsBus: GainNode | null = null;
export function soundsOut(a: AudioContext): AudioNode {
  if (soundsBus?.context !== a) {
    soundsBus = a.createGain();
    soundsBus.gain.value = soundsLevel;
    soundsBus.connect(a.destination);
  }
  return soundsBus;
}
export function setSoundsVolume(volume: number) {
  soundsLevel = volume;
  if (soundsBus && soundsBus.context === ctx) soundsBus.gain.setTargetAtTime(volume, ctx.currentTime, 0.05);
}

/** Versi e campana: spegnendoli tace subito anche quello che sta già suonando. */
export function enableSounds(on: boolean) {
  soundsOn = on;
  if (on) return;
  soundsTurn++;
  setSoundScene();
  for (const s of playing) s.stop();
  playing.clear();
}
const buffers = new Map<string, Promise<AudioBuffer>>();

/** L'audio online non si ferma quando si passa a un'altra app o scheda. */
let background = false;
export const keepInBackground = () => {
  background = true;
};
const hiddenNow = () => !background && document.visibilityState === 'hidden';

const backListeners = new Set<() => void>();
/** Avvisa quando l'audio riparte dopo essere stato fermo. Restituisce la funzione per smettere. */
export function onAudioBack(fn: () => void): () => void {
  backListeners.add(fn);
  return () => void backListeners.delete(fn);
}

/** Si è fermato (chiamata, app in secondo piano, blocco schermo) e va fatto ripartire. */
let broken = false;
/** Il telefono non lo fa più ripartire: al prossimo tocco se ne crea uno nuovo. */
let dead = false;

function newContext(): AudioContext | null {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  applySession();
  const a = new AC();
  broken = a.state !== 'running';
  a.onstatechange = () => {
    if (a !== ctx) return;
    if (a.state !== 'running') broken = true;
    else recovered();
  };
  return a;
}

function recovered() {
  dead = false;
  if (!broken) return;
  broken = false;
  for (const fn of backListeners) fn();
}

let checking = 0;
/** Tornando in primo piano: riprova, e controlla che l'audio scorra davvero (su iPhone a volte dice di sì ma è muto). */
function wakeAudio() {
  const a = ctx;
  if (!a || document.visibilityState === 'hidden') return;
  if (a.state !== 'running') void a.resume().catch(() => undefined);
  const from = a.currentTime;
  window.clearTimeout(checking);
  checking = window.setTimeout(() => {
    if (a !== ctx || document.visibilityState === 'hidden') return;
    if (a.state === 'running' && a.currentTime > from) recovered();
    else broken = dead = true;
  }, 900);
}

/** Butta l'audio bloccato e riparte da uno nuovo, con la stessa musica. */
function replaceContext() {
  const old = ctx;
  const was = music;
  music = null;
  generation++;
  playing.clear();
  ctx = newContext();
  broken = true;
  dead = false;
  void old?.close().catch(() => undefined);
  if (was) void startMusic(was.track, level, was.epoch);
}

export function audioContext(): AudioContext | null {
  if (ctx) return ctx;
  ctx = newContext();
  if (!ctx) return null;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') wakeAudio();
    else if (!background) void ctx?.suspend();
  });
  window.addEventListener('pageshow', wakeAudio);
  // iOS fa ripartire l'audio solo dentro un tocco: ogni tocco è buono, non solo il primo.
  const touch = () => {
    if (dead || (ctx && ctx.state !== 'running')) unlockAudio();
  };
  for (const ev of ['pointerup', 'touchend', 'keydown']) window.addEventListener(ev, touch, { capture: true, passive: true });
  return ctx;
}

/** iOS sblocca l'audio solo dentro un gesto dell'utente. */
export function unlockAudio() {
  if (dead) replaceContext();
  const a = audioContext();
  if (!a) return;
  if (a.state !== 'running') void a.resume().catch(() => undefined);
  const b = a.createBuffer(1, 1, 22050);
  const s = a.createBufferSource();
  s.buffer = b;
  s.connect(a.destination);
  s.start(0);
  wakeAudio();
}

/** Scarica e decodifica un file audio (una volta sola). */
export function loadAudio(url: string): Promise<AudioBuffer> {
  const a = audioContext();
  if (!a) return Promise.reject(new Error('Web Audio non disponibile'));
  let p = buffers.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`audio ${url}: ${r.status}`);
        return r.arrayBuffer();
      })
      .then((data) => a.decodeAudioData(data));
    p.catch(() => buffers.delete(url));
    buffers.set(url, p);
  }
  return p;
}

/** Punti di loop senza il silenzio iniziale/finale introdotto dalla codifica AAC. */
function loopBounds(b: AudioBuffer): [number, number] {
  const ch = b.getChannelData(0);
  const th = 1e-3;
  let start = 0;
  let end = ch.length - 1;
  while (start < ch.length && Math.abs(ch[start]) < th) start++;
  while (end > start && Math.abs(ch[end]) < th) end--;
  return [start / b.sampleRate, (end + 1) / b.sampleRate];
}

interface Loop {
  start: number;
  /** Punto di ripresa dopo la dissolvenza. */
  resume: number;
  end: number;
}
const loops = new WeakMap<AudioBuffer, Loop>();

/** Prepara un brano a ripetersi in dissolvenza (una volta sola: i campioni restano modificati). */
function loopOf(b: AudioBuffer, theme: boolean): Loop {
  let l = loops.get(b);
  if (!l) {
    const [start, end] = theme ? [0, Math.min(90, b.duration)] : loopBounds(b);
    const at = (s: number) => Math.round(s * b.sampleRate);
    const channels = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
    const n = crossfadeLoop(channels, at(start), at(end), at(MUSIC_FADE));
    l = { start, resume: start + n / b.sampleRate, end };
    loops.set(b, l);
  }
  return l;
}

/** `preview`: ascolto di prova dalle impostazioni, vale anche con i suoni spenti. */
export async function playSound(name: SoundName, volume = 1, preview = false) {
  if (!soundsOn && !preview) return;
  const a = audioContext();
  if (!a) return;
  const mine = soundsTurn;
  try {
    const buf = await loadAudio(BASE + `${name}.m4a`);
    // Spenti nel frattempo, o app in secondo piano: il suono non deve partire più tardi.
    if (mine !== soundsTurn || a !== ctx || hiddenNow()) return;
    if (a.state !== 'running') void a.resume().catch(() => undefined);
    const src = a.createBufferSource();
    const g = a.createGain();
    g.gain.value = volume;
    src.buffer = buf;
    src.connect(g).connect(soundsOut(a));
    playing.add(src);
    src.onended = () => playing.delete(src);
    src.start();
  } catch {
    /* audio non disponibile: si gioca in silenzio */
  }
}

/* ---------------- Musica di sottofondo ---------------- */

interface Playing {
  track: Ambience;
  epoch?: number;
  started: number;
  /** Volume: scelta di chi ascolta, per l'equilibrio del brano con la voce. */
  gain: GainNode;
  /** Dissolvenza d'uscita, separata dal volume e da quella d'ingresso: ognuna parte da dov'è il suono, senza salti. */
  out: GainNode;
  sources: AudioBufferSourceNode[];
}

let music: Playing | null = null;
let generation = 0;
/** Volume scelto da chi ascolta. */
let level = 0.7;

/**
 * Equilibrio fisso di ogni brano con la voce, circa 12 LU sotto: la musica non si abbassa mentre parla il narratore.
 * I file hanno volumi diversi; i valori si misurano con `node scripts/qa/mix.mjs`, sulla catena audio vera.
 */
export const MIX: Partial<Record<Ambience, number>> = {
  // Ha picchi forti: un po’ più basso, per non distorcere a volume massimo.
  inquietante: 0.55,
  orrore: 0.66,
  insistente: 0.71,
  giorno: 1.43,
  'onepiece-notte': 0.58,
  'onepiece-giorno': 1.32,
  'harrypotter-giorno': 0.46 / DAY_LEVEL,
  'harrypotter-notte': 1.65,
};
const target = (track: Ambience) => level * (MIX[track] ?? 1);

/** Cambia il volume partendo da dov'è: aggiungere una curva a quella in corso non fa salti, cancellarla sì. */
const glide = (a: AudioContext, m: Playing, constant: number) => void m.gain.gain.setTargetAtTime(target(m.track), a.currentTime, constant);

function ramp(a: AudioContext, g: GainNode, from: number, to: number, seconds: number) {
  g.gain.setValueAtTime(from, a.currentTime);
  g.gain.linearRampToValueAtTime(to, a.currentTime + seconds);
}

/** Un brano che si ripete, con la sua dissolvenza d'ingresso. */
function loopSource(a: AudioContext, buf: AudioBuffer, dest: AudioNode, volume: number, elapsed = 0, theme = false): AudioBufferSourceNode {
  const { start, resume, end } = loopOf(buf, theme);
  const src = a.createBufferSource();
  const g = a.createGain();
  ramp(a, g, 0, volume, MUSIC_FADE);
  src.buffer = buf;
  src.loop = true;
  src.loopStart = resume;
  src.loopEnd = end;
  src.connect(g).connect(dest);
  src.start(0, loopOffset(start, resume, end, elapsed));
  return src;
}

/** Avvia un brano in dissolvenza (di notte con i grilli sotto). Idempotente. */
export async function startMusic(track: Ambience, volume = 0.7, epoch?: number) {
  level = volume;
  const a = audioContext();
  if (!a) return;
  const elapsed = () => epoch == null ? 0 : Math.max(0, (Date.now() - epoch) / 1000);
  // Evita riavvii per il rumore della rete, riallinea dopo una sospensione del telefono.
  if (music?.track === track && (epoch == null || Math.abs(a.currentTime - music.started - elapsed()) < 0.25)) {
    glide(a, music, 0.4);
    return;
  }
  stopMusic();
  const gen = ++generation;
  try {
    const night = track in MUSIC_TRACKS;
    // Si scaricano insieme, ma la musica non aspetta i grilli: senza, o se arrivano tardi, suona lo stesso.
    const crickets = night ? loadAudio(BASE + 'grilli.m4a').catch(() => null) : null;
    const buf = await loadAudio(BASE + trackFile(track));
    if (gen !== generation || a !== ctx) return; // nel frattempo è stata fermata o cambiata
    if (a.state !== 'running') void a.resume().catch(() => undefined);
    const out = a.createGain();
    const gain = a.createGain();
    gain.gain.setValueAtTime(target(track), a.currentTime);
    out.connect(gain).connect(a.destination);
    const position = elapsed();
    const started = a.currentTime - position;
    const now: Playing = { track, gain, out, sources: [loopSource(a, buf, out, 1, position, track.includes('-'))], epoch, started };
    music = now;
    const extra = await crickets;
    if (extra && music === now && a === ctx) now.sources.push(loopSource(a, extra, out, 0.45));
  } catch {
    /* audio non disponibile */
  }
}

/** Ferma la musica in dissolvenza (secondi). */
export function stopMusic(seconds = MUSIC_FADE) {
  generation++;
  const m = music;
  music = null;
  if (!m || !ctx) return;
  ramp(ctx, m.out, 1, 0, seconds);
  for (const s of m.sources) s.stop(ctx.currentTime + seconds + 0.05);
  m.sources[0].onended = () => m.gain.disconnect();
}

export function isMusicPlaying(track: Ambience): boolean {
  return music?.track === track;
}
