import { audioContext, loadAudio, setSoundScene, soundsOut } from '../../ui/sounds';
import { clipId, DOOR_REPLY, speechPlan } from '../voice-text';
import DURATIONS from '../durations.json';
import { voiceUrl } from '../../ui/offlineVoice';
import { startScene, type Scene } from './sceneAudio';

const duration = (text: string) => (DURATIONS as Record<string, number>)[clipId(text)] / 1000;
const planFor = (lines: string[], names: string[]) => speechPlan(lines, names, (t) => duration(t) > 0);
const url = (text: string) => voiceUrl(clipId(text));

/** Non anticipare il finale della scena nei sottotitoli. */
export function lineStarts(lines: string[], names: string[]): number[] {
  const starts = lines.map(() => 0);
  let at = 0;
  let prev = -1;
  for (const clip of planFor(lines, names) ?? []) {
    if (clip.line !== prev) starts[clip.line] = at;
    prev = clip.line;
    at += duration(clip.text) + clip.gap;
  }
  return starts;
}

/** Volume della musica all'inizio. Resta costante anche mentre parla il narratore: l'equilibrio è in MIX (sounds.ts). */
export const MUSIC_VOLUME = 0.6;

interface Bus {
  input: GainNode;
  level: GainNode;
  a: BaseAudioContext;
}
let bus: Bus | null = null;

/** Volume scelto per la voce, registrata o del telefono: vale anche per la frase in corso. */
let voiceLevel = 1;
export function setVoiceVolume(volume: number) {
  voiceLevel = volume;
  if (bus && bus.a.state !== 'closed') bus.level.gain.setTargetAtTime(volume, bus.a.currentTime, 0.05);
}

/** Voce asciutta più una coda di riverbero scuro, come in una sala di pietra. */
export function voiceBus(a: BaseAudioContext): Bus {
  if (bus?.a === a) return bus;
  const seconds = 1.55;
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
  wet.gain.value = 0.14;
  const delay = a.createDelay(0.1);
  delay.delayTime.value = 0.028;
  const out = a.createGain();
  out.gain.value = 1.15;
  const limit = a.createDynamicsCompressor();
  limit.threshold.value = -10;
  limit.ratio.value = 6;
  input.connect(out);
  input.connect(delay).connect(room).connect(wet).connect(out);
  // Dopo il limitatore: a volume basso la voce resta la stessa, solo più piano.
  const level = a.createGain();
  level.gain.value = voiceLevel;
  out.connect(limit).connect(level).connect(a.destination);
  bus = { input, level, a };
  return bus;
}

/** La risposta arriva dal corridoio, filtrata dal legno della porta. */
function behindDoor(a: AudioContext, target: AudioNode): AudioNode {
  const low = a.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 3480;
  const high = a.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 155;
  const distance = a.createGain();
  distance.gain.value = .78;
  const pan = a.createStereoPanner();
  pan.pan.value = -.24;
  low.connect(high).connect(distance).connect(pan).connect(target);
  const delay = a.createDelay(.1);
  delay.delayTime.value = .072;
  const echo = a.createGain();
  echo.gain.value = .19;
  distance.connect(delay).connect(echo).connect(target);
  return low;
}

let turn = 0;
let current: { gain: GainNode; sources: AudioBufferSourceNode[] } | null = null;

/** Una nuova fase annulla anche caricamenti, scene e nomi in attesa. */
export function stopVoice() {
  turn++;
  window.speechSynthesis?.cancel();
  setSoundScene();
  if (!current) return;
  const { gain, sources } = current;
  current = null;
  const a = gain.context;
  if (a.state === 'closed') return;
  gain.gain.setTargetAtTime(0, a.currentTime, .02);
  for (const s of sources) s.stop(a.currentTime + .1);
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
    u.volume = voiceLevel;
    u.rate = 0.96;
    u.pitch = 0.8;
    let started = false;
    const mine = turn;
    const done = (ok: boolean) => {
      window.clearTimeout(noStart);
      window.clearTimeout(noEnd);
      resolve(ok);
    };
    // Alcuni telefoni non avvisano mai: non si resta in attesa per sempre.
    const noStart = window.setTimeout(() => {
      if (started) return;
      if (mine === turn) synth.cancel();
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

interface Playback {
  scene?: Scene;
  voice?: boolean;
  onTalk?: (talking: boolean) => void;
}

/** Carica le battute insieme e programma i passaggi tra clip sull'orologio audio. */
export async function speak(lines: string[], names: string[], { scene, voice = true, onTalk }: Playback = {}) {
  stopVoice();
  const mine = turn;
  const clips = planFor(lines, names);
  if (!lines.length || (!voice && !scene)) return;
  const a = audioContext();
  if (a && a.state !== 'running') await a.resume().catch(() => undefined);
  if (mine !== turn) return;

  const buffers = voice && a && clips
    ? await Promise.all(clips.map((c) => loadAudio(url(c.text)).catch(() => null)))
    : [];
  if (mine !== turn || a !== audioContext()) return;
  let at = (a?.currentTime ?? 0) + .1;
  if (a && scene && clips) {
    let total = 0;
    let doorAt: number | undefined;
    for (const [i, clip] of clips.entries()) {
      if (clip.text === DOOR_REPLY) doorAt = total - 2;
      total += (buffers[i]?.duration ?? duration(clip.text)) + clip.gap;
    }
    setSoundScene(() => startScene(a, soundsOut(a), { ...scene, doorAt }, at, total));
  }
  if (!voice) return;

  onTalk?.(true);
  try {
    if (!a || !clips || !buffers.length) {
      for (const line of lines) {
        if (mine !== turn) return;
        await speakWithPhone(line);
      }
      return;
    }
    const gain = a.createGain();
    gain.connect(voiceBus(a).input);
    const sources: AudioBufferSourceNode[] = [];
    current = { gain, sources };
    for (const [i, clip] of clips.entries()) {
      const buffer = buffers[i];
      // Offline possono mancare singoli file. Il telefono supplisce solo per quel frammento.
      if (clip.say || !buffer) {
        await wait((at - a.currentTime) * 1000);
        if (mine !== turn) return;
        const ok = await speakWithPhone(clip.say ?? clip.text.replace(/^nome:/, ''));
        if (mine !== turn) return;
        at = a.currentTime + .05;
        if (ok || !buffer) {
          at += clip.gap;
          continue;
        }
      }
      const source = a.createBufferSource();
      source.buffer = buffer;
      let into = clip.text === DOOR_REPLY ? behindDoor(a, gain) : gain;
      if (clip.level) {
        const softer = a.createGain();
        softer.gain.value = clip.level;
        softer.connect(into);
        into = softer;
      }
      source.connect(into);
      source.start(at);
      sources.push(source);
      at += buffer.duration + clip.gap;
    }
    await wait((at - a.currentTime) * 1000);
  } finally {
    if (mine === turn) {
      current = null;
      onTalk?.(false);
    }
  }
}
