import { audioContext, loadAudio, duckMusic } from '../../ui/sounds';
import { clipId, clipsFor, type Clip } from '../voice-text';
import RECORDED from './voce.json';

const ids = new Set<string>(RECORDED);
const has = (text: string) => ids.has(clipId(text));
const url = (text: string) => `${import.meta.env.BASE_URL}voce/${clipId(text)}.m4a`;

/** Volume della musica notturna, e quanto scende mentre parla il narratore. */
export const MUSIC_VOLUME = 0.6;
const MUSIC_UNDER_VOICE = 0.45;
const PAUSE_BETWEEN_LINES = 0.5;

interface Bus {
  input: GainNode;
  a: AudioContext;
}
let bus: Bus | null = null;

/** Voce asciutta più una coda di riverbero scuro, come in una sala di pietra. */
function voiceBus(a: AudioContext): Bus {
  if (bus?.a === a) return bus;
  const seconds = 2.4;
  const ir = a.createBuffer(2, Math.round(a.sampleRate * seconds), a.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / d.length;
      // Filtro che si chiude nel tempo: la coda diventa sempre più cupa.
      low += (Math.random() * 2 - 1 - low) * (0.45 - 0.35 * t);
      d[i] = low * (1 - t) ** 3.2;
    }
  }
  const input = a.createGain();
  const room = a.createConvolver();
  room.buffer = ir;
  const wet = a.createGain();
  wet.gain.value = 0.42;
  const delay = a.createDelay(0.1);
  delay.delayTime.value = 0.028;
  const out = a.createGain();
  out.gain.value = 1.5;
  const limit = a.createDynamicsCompressor();
  limit.threshold.value = -10;
  limit.ratio.value = 6;
  input.connect(out);
  input.connect(delay).connect(room).connect(wet).connect(out);
  out.connect(limit).connect(a.destination);
  bus = { input, a };
  return bus;
}

let turn = 0;
let current: { gain: GainNode; sources: AudioBufferSourceNode[]; end: number } | null = null;
let musicBack: number | undefined;

/** Interrompe la voce con una breve dissolvenza. */
export function stopVoice() {
  turn++;
  window.speechSynthesis?.cancel();
  const a = audioContext();
  if (!current || !a) return;
  if (current.gain.context !== a) {
    current = null; // audio rifatto da capo: la frase di prima non c'è più
    return;
  }
  const { gain, sources } = current;
  current = null;
  gain.gain.setTargetAtTime(0, a.currentTime, 0.12);
  for (const s of sources) s.stop(a.currentTime + 0.7);
  window.clearTimeout(musicBack);
  duckMusic(1);
}

/** Voce maschile italiana del telefono, se c'è; altrimenti una qualsiasi italiana. */
function phoneVoice(): SpeechSynthesisVoice | undefined {
  const it = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('it'));
  return it.find((v) => /luca|cosimo|diego|giuseppe|rocko|reed/i.test(v.name)) ?? it[0];
}

/** Legge con la voce del telefono, più lenta e grave. Falso se non riesce a partire. */
function speakWithPhone(text: string): Promise<boolean> {
  const synth = window.speechSynthesis;
  if (!synth) return Promise.resolve(false);
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'it-IT';
    const voice = phoneVoice();
    if (voice) u.voice = voice;
    u.rate = 0.85;
    u.pitch = 0.6;
    let started = false;
    const done = (ok: boolean) => {
      window.clearTimeout(noStart);
      window.clearTimeout(noEnd);
      resolve(ok);
    };
    // Alcuni telefoni non avvisano mai: non si resta in attesa per sempre.
    const noStart = window.setTimeout(() => {
      if (started) return;
      synth.cancel();
      done(false);
    }, 1500);
    const noEnd = window.setTimeout(() => done(started), 1500 + text.length * 250);
    u.onstart = () => (started = true);
    u.onend = () => done(true);
    u.onerror = () => done(started);
    synth.speak(u);
  });
}

const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/** Il narratore legge le frasi; `names` sono i nomi al tavolo. `onTalk` dice quando comincia e quando ha finito davvero. */
export async function speak(lines: string[], names: string[], onTalk: (talking: boolean) => void = () => undefined) {
  const a = audioContext();
  const mine = ++turn;
  const text = lines.filter(Boolean);
  const clips: Clip[] = [];
  for (const line of text) {
    const c = clipsFor(line, names, has);
    if (!c) {
      stopVoice();
      text.forEach((t) => void speakWithPhone(t));
      return;
    }
    clips.push(...c);
    clips[clips.length - 1] = { ...clips[clips.length - 1], gap: clips[clips.length - 1].gap + PAUSE_BETWEEN_LINES };
  }
  if (!a || !clips.length) return;
  let buffers: AudioBuffer[];
  try {
    buffers = await Promise.all(clips.map((c) => loadAudio(url(c.text))));
  } catch {
    if (mine === turn) text.forEach((t) => void speakWithPhone(t));
    return;
  }
  if (mine !== turn || a !== audioContext()) return;
  if (a.state !== 'running') await a.resume().catch(() => {});
  if (mine !== turn) return;
  // Se la frase di prima sta finendo la si lascia finire, altrimenti sfuma.
  let at = a.currentTime + 0.1;
  if (current && current.gain.context !== a) current = null;
  if (current) {
    const left = current.end - a.currentTime;
    if (left > 2.5) {
      stopVoice();
      turn = mine;
      at += 0.5;
    } else if (left > 0) at += left;
  }
  const gain = a.createGain();
  gain.connect(voiceBus(a).input);
  const sources: AudioBufferSourceNode[] = [];
  current = { gain, sources, end: at };
  const play = (i: number) => {
    const s = a.createBufferSource();
    s.buffer = buffers[i];
    s.connect(gain);
    s.start(at);
    sources.push(s);
    at += buffers[i].duration + clips[i].gap;
    current!.end = at;
  };
  onTalk(true);
  duckMusic(MUSIC_UNDER_VOICE);
  window.clearTimeout(musicBack);
  for (let i = 0; i < clips.length; i++) {
    const { say, gap } = clips[i];
    if (!say) {
      play(i);
      continue;
    }
    // Un nome mai registrato: si aspetta la fine del pezzo prima e lo legge il telefono.
    await wait((at - a.currentTime) * 1000);
    if (mine !== turn) return;
    const ok = await speakWithPhone(say);
    if (mine !== turn) return;
    at = a.currentTime + 0.05;
    if (ok) at += gap;
    else play(i);
    current.end = at;
  }
  musicBack = window.setTimeout(() => duckMusic(1), (at - a.currentTime) * 1000);
  window.setTimeout(() => mine === turn && onTalk(false), Math.max(0, at - a.currentTime - PAUSE_BETWEEN_LINES) * 1000);
}
