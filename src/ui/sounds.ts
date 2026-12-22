/**
 * Audio dell'app: versi reali e campana (registrazioni libere) e musica notturna in loop (brani CC0).
 * Tutto passa dalla Web Audio API: i file sono precaricati dal service worker e funzionano offline.
 */

const BASE = `${import.meta.env.BASE_URL}sounds/`;

export type SoundName = 'gufo' | 'ululato' | 'gallo' | 'campana';
export type MusicTrack = 'inquietante' | 'orrore' | 'insistente';

export const MUSIC_TRACKS: Record<MusicTrack, { label: string; file: string }> = {
  inquietante: { label: 'Inquietante', file: 'notte-inquietante.m4a' },
  orrore: { label: 'Orrore nel buio', file: 'notte-orrore.m4a' },
  insistente: { label: 'Tensione', file: 'notte-insistente.m4a' },
};

export const AUDIO_CREDITS: { what: string; author: string; source: string }[] = [
  { what: 'Ululato del lupo', author: 'killyourpepe', source: 'freesound.org/s/395192 (CC0)' },
  { what: 'Gufo', author: 'Anthousai', source: 'freesound.org/s/398734 (CC0)' },
  { what: 'Gallo', author: 'poorenglishjuggler', source: 'freesound.org/s/269496 (CC0)' },
  { what: 'Grilli', author: 'GB01', source: 'freesound.org/s/530477 (CC0)' },
  { what: 'Campana del timer (Church Bell)', author: 'Ulrich Metzner', source: 'opengameart.org/content/church-bell (CC BY-SA 3.0)' },
  { what: 'Musica «Inquietante» (Creepy Ambient Loop)', author: 'epb9000', source: 'opengameart.org (CC0)' },
  { what: 'Musica «Orrore nel buio» (Ambient Horror Track 01)', author: 'Cleyton Kauffman', source: 'opengameart.org (CC0)' },
  { what: 'Musica «Tensione» (Insistent)', author: 'yd', source: 'opengameart.org (CC0)' },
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
const playing = new Set<AudioBufferSourceNode>();

/** Versi e campana: spegnendoli tace subito anche quello che sta già suonando. */
export function enableSounds(on: boolean) {
  soundsOn = on;
  if (on) return;
  soundsTurn++;
  for (const s of playing) s.stop();
  playing.clear();
}
const buffers = new Map<string, Promise<AudioBuffer>>();

export function audioContext(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  applySession();
  ctx = new AC();
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.visibilityState === 'hidden') void ctx.suspend();
    else if (music) void ctx.resume();
  });
  return ctx;
}

/** iOS sblocca l'audio solo dentro un gesto dell'utente: va chiamata al primo tocco. */
export function unlockAudio() {
  const a = audioContext();
  if (!a) return;
  if (a.state !== 'running') void a.resume();
  const b = a.createBuffer(1, 1, 22050);
  const s = a.createBufferSource();
  s.buffer = b;
  s.connect(a.destination);
  s.start(0);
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

/** `preview`: ascolto di prova dalle impostazioni, vale anche con i suoni spenti. */
export async function playSound(name: SoundName, volume = 1, preview = false) {
  if (!soundsOn && !preview) return;
  const a = audioContext();
  if (!a) return;
  const mine = soundsTurn;
  try {
    const buf = await loadAudio(BASE + `${name}.m4a`);
    // Spenti nel frattempo, o app in secondo piano: il suono non deve partire più tardi.
    if (mine !== soundsTurn || document.visibilityState === 'hidden') return;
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

/* ---------------- Musica notturna ---------------- */

interface Playing {
  track: MusicTrack;
  gain: GainNode;
  sources: AudioBufferSourceNode[];
}

let music: Playing | null = null;
let generation = 0;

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

/** Avvia la musica della notte (con i grilli sotto), in dissolvenza. Idempotente. */
export async function startMusic(track: MusicTrack, volume = 0.7) {
  const a = audioContext();
  if (!a) return;
  if (music?.track === track) {
    music.gain.gain.cancelScheduledValues(a.currentTime);
    music.gain.gain.setTargetAtTime(volume, a.currentTime, 0.4);
    return;
  }
  stopMusic(1);
  const gen = ++generation;
  try {
    const [buf, crickets] = await Promise.all([loadAudio(BASE + MUSIC_TRACKS[track].file), loadAudio(BASE + 'grilli.m4a')]);
    if (gen !== generation) return; // nel frattempo è stata fermata o cambiata
    if (a.state !== 'running') void a.resume();
    const gain = a.createGain();
    gain.gain.setValueAtTime(0.0001, a.currentTime);
    gain.gain.exponentialRampToValueAtTime(Math.max(volume, 0.001), a.currentTime + 2.5);
    gain.connect(a.destination);
    const sources = [loopSource(a, buf, gain, 1), loopSource(a, crickets, gain, 0.45)];
    music = { track, gain, sources };
  } catch {
    /* audio non disponibile */
  }
}

export function setMusicVolume(volume: number) {
  if (!music || !ctx) return;
  music.gain.gain.cancelScheduledValues(ctx.currentTime);
  music.gain.gain.setTargetAtTime(Math.max(volume, 0.001), ctx.currentTime, 0.1);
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

export function isMusicPlaying(): boolean {
  return music !== null;
}
