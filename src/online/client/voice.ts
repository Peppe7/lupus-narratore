import { audioContext, loadAudio, setMusicVolume } from '../../ui/sounds';
import { clipId, clipsFor, type Clip } from '../voice-text';
import RECORDED from './voce.json';

const ids = new Set<string>(RECORDED);
const has = (text: string) => ids.has(clipId(text));
const url = (text: string) => `${import.meta.env.BASE_URL}voce/${clipId(text)}.m4a`;

/** Volume della musica notturna, e quanto scende mentre parla il narratore. */
export const MUSIC_VOLUME = 0.6;
const MUSIC_UNDER_VOICE = 0.28;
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
  const { gain, sources } = current;
  current = null;
  gain.gain.setTargetAtTime(0, a.currentTime, 0.12);
  for (const s of sources) s.stop(a.currentTime + 0.7);
  window.clearTimeout(musicBack);
  setMusicVolume(MUSIC_VOLUME);
}

/** Ripiego per una frase non registrata: la voce del telefono, più lenta e grave. */
function speakWithPhone(text: string) {
  const synth = window.speechSynthesis;
  if (!synth) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'it-IT';
  const voice = synth.getVoices().find((v) => v.lang.startsWith('it'));
  if (voice) u.voice = voice;
  u.rate = 0.85;
  u.pitch = 0.6;
  synth.speak(u);
}

/** Il narratore legge le frasi; `names` sono i nomi al tavolo. */
export async function speak(lines: string[], names: string[]) {
  const a = audioContext();
  const mine = ++turn;
  const text = lines.filter(Boolean);
  const clips: Clip[] = [];
  for (const line of text) {
    const c = clipsFor(line, names, has);
    if (!c) {
      stopVoice();
      text.forEach(speakWithPhone);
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
    if (mine === turn) text.forEach(speakWithPhone);
    return;
  }
  if (mine !== turn) return;
  if (a.state !== 'running') await a.resume().catch(() => {});
  if (mine !== turn) return;
  // Se la frase di prima sta finendo la si lascia finire, altrimenti sfuma.
  let at = a.currentTime + 0.1;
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
  const sources = buffers.map((buf, i) => {
    const s = a.createBufferSource();
    s.buffer = buf;
    s.connect(gain);
    s.start(at);
    at += buf.duration + clips[i].gap;
    return s;
  });
  current = { gain, sources, end: at };
  setMusicVolume(MUSIC_UNDER_VOICE);
  window.clearTimeout(musicBack);
  musicBack = window.setTimeout(() => setMusicVolume(MUSIC_VOLUME), (at - a.currentTime) * 1000);
}
