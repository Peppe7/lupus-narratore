/**
 * Audio dell'app: versi reali e campana (registrazioni libere) e musica di sottofondo in loop (brani CC0).
 * Tutto passa dalla Web Audio API: i file sono precaricati dal service worker e funzionano offline.
 */

import type { UniverseId } from '../logic';
import { MAX_BYTES, MAX_SECONDS, deleteOwn, putOwn, readOwn, type Moment, type OwnMusic, type OwnTrack } from './ownMusic';

const BASE = `${import.meta.env.BASE_URL}sounds/`;

export type SoundName = 'gufo' | 'ululato' | 'gallo' | 'campana';
export type MusicTrack = 'inquietante' | 'orrore' | 'insistente';

export const MUSIC_TRACKS: Record<MusicTrack, { label: string; file: string }> = {
  inquietante: { label: 'Inquietante', file: 'notte-inquietante.m4a' },
  orrore: { label: 'Orrore nel buio', file: 'notte-orrore.m4a' },
  insistente: { label: 'Tensione', file: 'notte-insistente.m4a' },
};

/** Musica fuori dalla notte: di giorno e nell'attesa (ingresso, sala, fine partita). */
export type Ambience = MusicTrack | 'giorno' | 'attesa' | OwnTrack;
const isOwn = (t: Ambience): t is OwnTrack => t.includes('-');
const trackFile = (t: Exclude<Ambience, OwnTrack>) => (t === 'giorno' || t === 'attesa' ? `${t}.m4a` : MUSIC_TRACKS[t].file);
/** Il brano personale dell'universo, se c'è, altrimenti quello dell'app. */
export function trackFor(own: OwnMusic, universe: UniverseId, moment: Moment, night: MusicTrack = 'inquietante'): Ambience {
  const mine: OwnTrack = `${universe}-${moment}`;
  return own[mine] !== undefined ? mine : moment === 'notte' ? night : 'giorno';
}

/** Fuori dalla notte la musica resta più bassa: si parla. */
export const DAY_LEVEL = 0.4;
export const LOBBY_LEVEL = 0.55;

export const AUDIO_CREDITS: { what: string; author: string; source: string }[] = [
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
  const was = music?.track;
  music = null;
  generation++;
  playing.clear();
  ctx = newContext();
  broken = true;
  dead = false;
  void old?.close().catch(() => undefined);
  if (was) void startMusic(was, level);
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

/** Legge e decodifica un audio una volta sola. */
function decoded(key: string, read: () => Promise<ArrayBuffer>): Promise<AudioBuffer> {
  const a = audioContext();
  if (!a) return Promise.reject(new Error('Web Audio non disponibile'));
  let p = buffers.get(key);
  if (!p) {
    p = read().then((data) => a.decodeAudioData(data));
    p.catch(() => buffers.delete(key));
    buffers.set(key, p);
  }
  return p;
}

/** Scarica e decodifica un file audio (una volta sola). */
export function loadAudio(url: string): Promise<AudioBuffer> {
  return decoded(url, async () => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`audio ${url}: ${r.status}`);
    return r.arrayBuffer();
  });
}

const ownKey = (t: string) => `personale:${t}`;

function loadTrack(t: Ambience): Promise<AudioBuffer> {
  if (!isOwn(t)) return loadAudio(BASE + trackFile(t));
  const [universe] = t.split('-');
  // Decodificato, un brano occupa decine di MB: restano in memoria solo quelli dell'universo in uso.
  for (const k of buffers.keys()) if (k.startsWith(ownKey('')) && !k.startsWith(ownKey(`${universe}-`))) buffers.delete(k);
  // Se il telefono non riesce a leggerlo suona quello dell'app.
  return decoded(ownKey(t), () => readOwn(t)).catch(() => loadAudio(BASE + trackFile(t.endsWith('-notte') ? 'inquietante' : 'giorno')));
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
    if (a.state !== 'running') void a.resume();
    const src = a.createBufferSource();
    const g = a.createGain();
    g.gain.value = volume;
    src.buffer = buf;
    src.connect(g).connect(a.destination);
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
  gain: GainNode;
  sources: AudioBufferSourceNode[];
}

let music: Playing | null = null;
let generation = 0;
/** Volume scelto, e quanto si abbassa mentre parla il narratore (1 = per niente). */
let level = 0.7;
let duck = 1;
const target = () => Math.max(level * duck, 0.001);

function loopSource(a: AudioContext, buf: AudioBuffer, dest: AudioNode, volume: number): AudioBufferSourceNode {
  const [ls, le] = loopBounds(buf);
  const src = a.createBufferSource();
  const g = a.createGain();
  g.gain.value = volume;
  src.buffer = buf;
  src.loop = true;
  src.loopStart = ls;
  src.loopEnd = le;
  src.connect(g).connect(dest);
  src.start(0, ls);
  return src;
}

/** Avvia un brano in dissolvenza (nelle notti dell'app con i grilli sotto). Idempotente. */
export async function startMusic(track: Ambience, volume = 0.7) {
  level = volume;
  const a = audioContext();
  if (!a) return;
  if (music?.track === track) {
    music.gain.gain.cancelScheduledValues(a.currentTime);
    music.gain.gain.setTargetAtTime(target(), a.currentTime, 0.4);
    return;
  }
  stopMusic(1.5);
  const gen = ++generation;
  try {
    const night = track in MUSIC_TRACKS;
    const [buf, crickets] = await Promise.all([loadTrack(track), night ? loadAudio(BASE + 'grilli.m4a') : null]);
    if (gen !== generation || a !== ctx) return; // nel frattempo è stata fermata o cambiata
    if (a.state !== 'running') void a.resume();
    const gain = a.createGain();
    gain.gain.setValueAtTime(0.0001, a.currentTime);
    gain.gain.exponentialRampToValueAtTime(target(), a.currentTime + 2.5);
    gain.connect(a.destination);
    const sources = [loopSource(a, buf, gain, 1)];
    if (crickets) sources.push(loopSource(a, crickets, gain, 0.45));
    music = { track, gain, sources };
  } catch {
    /* audio non disponibile */
  }
}

/** Abbassa la musica sotto la voce (1 = la riporta al suo volume). */
export function duckMusic(factor: number) {
  duck = factor;
  if (!music || !ctx) return;
  music.gain.gain.cancelScheduledValues(ctx.currentTime);
  music.gain.gain.setTargetAtTime(target(), ctx.currentTime, 0.1);
}

/** Ferma la musica in dissolvenza (secondi). */
export function stopMusic(fade = 2) {
  generation++;
  const m = music;
  music = null;
  if (!m || !ctx) return;
  const t = ctx.currentTime;
  m.gain.gain.cancelScheduledValues(t);
  m.gain.gain.setValueAtTime(Math.max(m.gain.gain.value, 0.0001), t);
  m.gain.gain.exponentialRampToValueAtTime(0.0001, t + fade);
  for (const s of m.sources) s.stop(t + fade + 0.05);
}

export function isMusicPlaying(track: Ambience): boolean {
  return music?.track === track;
}

/* ---------------- Musiche personali ---------------- */

/** Il brano vecchio tace e si dimentica. Va fatto prima di salvare: l'elenco aggiornato fa ripartire la musica. */
function forget(track: OwnTrack) {
  if (isMusicPlaying(track)) stopMusic(0.3);
  buffers.delete(ownKey(track));
}

/** Prova a decodificare il file proprio su questo telefono: se riesce qui, suona anche in partita. */
export async function saveOwnTrack(track: OwnTrack, file: File) {
  if (file.size > MAX_BYTES) throw new Error(`Il file è troppo grande: massimo ${MAX_BYTES / 1024 / 1024} MB.`);
  const a = audioContext();
  if (!a) throw new Error('Questo browser non riproduce la musica dell’app.');
  const bytes = await file.arrayBuffer();
  const seconds = await a.decodeAudioData(bytes.slice(0)).then(
    (b) => b.duration,
    () => 0,
  );
  if (!seconds) throw new Error('Questo file non si riesce a leggere: prova con un MP3 o un M4A.');
  if (seconds > MAX_SECONDS + 1) throw new Error(`Il brano è troppo lungo: massimo ${MAX_SECONDS / 60} minuti.`);
  forget(track);
  try {
    await putOwn(track, file.name, bytes);
  } catch {
    throw new Error('Non c’è abbastanza spazio per salvare il brano su questo dispositivo.');
  }
}

export async function removeOwnTrack(track: OwnTrack) {
  forget(track);
  await deleteOwn(track);
}
