/** Suoni d'ambiente sintetizzati con la Web Audio API: nessun file audio. */

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function envelope(g: GainNode, t: number, attack: number, hold: number, release: number, peak: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
}

/** Gufo: due "uh-uh" morbidi con leggero vibrato. */
function owl(a: AudioContext) {
  const t0 = a.currentTime + 0.05;
  const hoots: [number, number][] = [
    [0, 0.35],
    [0.55, 0.25],
    [0.9, 0.6],
  ];
  for (const [off, len] of hoots) {
    const o = a.createOscillator();
    const lfo = a.createOscillator();
    const lfoGain = a.createGain();
    const g = a.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(390, t0 + off);
    o.frequency.exponentialRampToValueAtTime(330, t0 + off + len);
    lfo.frequency.value = 6;
    lfoGain.gain.value = 8;
    lfo.connect(lfoGain).connect(o.frequency);
    envelope(g, t0 + off, 0.06, len * 0.5, len * 0.5, 0.25);
    o.connect(g).connect(a.destination);
    o.start(t0 + off);
    lfo.start(t0 + off);
    o.stop(t0 + off + len + 0.2);
    lfo.stop(t0 + off + len + 0.2);
  }
}

/** Ululato: glissando lungo filtrato, sale e poi cala. */
function howl(a: AudioContext) {
  const t0 = a.currentTime + 0.05;
  const o = a.createOscillator();
  const o2 = a.createOscillator();
  const f = a.createBiquadFilter();
  const g = a.createGain();
  const lfo = a.createOscillator();
  const lfoGain = a.createGain();
  o.type = 'sawtooth';
  o2.type = 'sine';
  for (const osc of [o, o2]) {
    osc.frequency.setValueAtTime(260, t0);
    osc.frequency.exponentialRampToValueAtTime(560, t0 + 0.9);
    osc.frequency.setValueAtTime(560, t0 + 1.8);
    osc.frequency.exponentialRampToValueAtTime(380, t0 + 3.2);
  }
  lfo.frequency.value = 5;
  lfoGain.gain.value = 6;
  lfo.connect(lfoGain);
  lfoGain.connect(o.frequency);
  lfoGain.connect(o2.frequency);
  f.type = 'lowpass';
  f.frequency.value = 1100;
  f.Q.value = 6;
  envelope(g, t0, 0.5, 1.8, 1.0, 0.12);
  o.connect(f);
  o2.connect(f);
  f.connect(g).connect(a.destination);
  for (const osc of [o, o2, lfo]) {
    osc.start(t0);
    osc.stop(t0 + 3.5);
  }
}

/** Gallo: quattro sillabe "chic-chi-ri-chì" con salti di tono. */
function rooster(a: AudioContext) {
  const t0 = a.currentTime + 0.05;
  const notes: [number, number, number, number][] = [
    [0, 0.12, 700, 900],
    [0.16, 0.12, 820, 1000],
    [0.32, 0.14, 900, 1150],
    [0.5, 0.6, 1200, 820],
  ];
  for (const [off, len, f1, f2] of notes) {
    const o = a.createOscillator();
    const f = a.createBiquadFilter();
    const g = a.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(f1, t0 + off);
    o.frequency.exponentialRampToValueAtTime(f2, t0 + off + len);
    f.type = 'bandpass';
    f.frequency.value = 1400;
    f.Q.value = 2;
    envelope(g, t0 + off, 0.02, len * 0.6, len * 0.4, 0.08);
    o.connect(f).connect(g).connect(a.destination);
    o.start(t0 + off);
    o.stop(t0 + off + len + 0.1);
  }
}

export type SoundName = 'gufo' | 'ululato' | 'gallo';

export function playSound(name: SoundName) {
  const a = audio();
  if (!a) return;
  try {
    if (name === 'gufo') owl(a);
    else if (name === 'ululato') howl(a);
    else rooster(a);
  } catch {
    // audio non disponibile: ignora
  }
}
