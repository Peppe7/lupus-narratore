import { hashString, type NightStep, type UniverseId } from '../../logic';

export interface Scene {
  id: string;
  night: number;
  step: NightStep;
  universe: UniverseId;
  /** Secondi dall'inizio al primo dei tre colpi. Solo per la frase della porta. */
  doorAt?: number;
}

// Le sorgenti sono mono. Pochi campioni riutilizzabili, nessun download né rendering
// per l'intera durata della scena, anche quando si attende più di una battuta.
const sounds = new WeakMap<AudioContext, { air: AudioBuffer; wood: AudioBuffer }>();

function sequence(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

function materials(a: AudioContext) {
  const cached = sounds.get(a);
  if (cached) return cached;
  const rand = sequence(952);
  const rate = 24000;
  const air = a.createBuffer(1, rate * 3, rate);
  const noise = air.getChannelData(0);
  for (let i = 0; i < noise.length; i++) noise[i] = rand() * 2 - 1;

  // Porta massiccia. Il legno e il battente vibrano a frequenze diverse.
  const wood = a.createBuffer(1, rate / 2, rate);
  const x = wood.getChannelData(0);
  for (const [hz, level, decay] of [
    [62, .43, 19], [99, .45, 27], [166, .48, 51], [219, .29, 63],
    [332, .32, 94], [459, .42, 110], [781, .19, 125], [1144, .11, 186],
  ]) {
    const loss = Math.exp(-decay / rate);
    const step = 2 * Math.PI * hz / rate;
    for (let i = 0, amp = level; i < x.length; i++, amp *= loss) x[i] += amp * Math.sin(i * step);
  }
  let grain = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / rate;
    grain += .42 * (noise[i] - grain);
    const latch = .16 * Math.exp(-(((t - .05) / .009) ** 2)) + .08 * Math.exp(-(((t - .086) / .013) ** 2));
    x[i] = .92 * (1 - Math.exp(-t * 3000)) * (x[i] + grain * (Math.exp(-t * 170) + latch));
  }
  const pair = { air, wood };
  sounds.set(a, pair);
  return pair;
}

/** Motivi legati alla chiamata pubblica, indipendenti da chi è vivo o ha agito. */
export function startScene(a: AudioContext, out: AudioNode, scene: Scene, at: number, duration: number): () => void {
  if (!Number.isFinite(duration) || duration < .1 || a.state === 'closed') return () => {};
  const rand = sequence(hashString(`${scene.id}|${scene.night}|${scene.step}|${scene.universe}`));
  const { air, wood } = materials(a);
  const end = at + duration;
  const sources: AudioScheduledSourceNode[] = [];
  const nodes: AudioNode[] = [];
  const keep = <T extends AudioNode>(node: T): T => {
    nodes.push(node);
    return node;
  };
  const bus = keep(a.createGain());
  const fade = keep(a.createGain());
  const cancel = keep(a.createGain());
  bus.connect(fade).connect(cancel).connect(out);
  fade.gain.setValueAtTime(1, end - Math.min(.38, duration / 3));
  fade.gain.linearRampToValueAtTime(0, end);

  // Riflessioni corte, una per lato, con il ritorno più lontano meno brillante.
  for (const [delay, level, side] of [[.049, .18, .64], [.079, .12, -.53]]) {
    const tap = keep(a.createDelay(.1));
    const damp = keep(a.createBiquadFilter());
    const gain = keep(a.createGain());
    const pan = keep(a.createStereoPanner());
    tap.delayTime.value = delay;
    damp.frequency.value = 2300;
    gain.gain.value = level;
    pan.pan.value = side;
    bus.connect(tap).connect(damp).connect(gain).connect(pan).connect(fade);
  }

  // Un inviluppo per suono, con una salita morbida o un attacco da percussione.
  function play(src: AudioScheduledSourceNode, last: AudioNode, t: number, len: number,
                attack: number, level: number, side: number, offset = 0) {
    const from = at + t;
    const until = Math.min(end, from + len);
    if (until <= from) return;
    const gain = keep(a.createGain());
    const pan = keep(a.createStereoPanner());
    pan.pan.value = side;
    gain.gain.setValueAtTime(0, from);
    gain.gain.linearRampToValueAtTime(level, from + Math.min(attack, (until - from) * .85));
    gain.gain.exponentialRampToValueAtTime(level * .001, until);
    last.connect(gain).connect(pan).connect(bus);
    sources.push(src);
    if ('buffer' in src) (src as AudioBufferSourceNode).start(from, offset);
    else src.start(from);
    src.stop(until);
  }

  function tone(t: number, len: number, hz: number, to: number, level: number, side: number, attack = .015) {
    const osc = keep(a.createOscillator());
    osc.frequency.setValueAtTime(hz, at + t);
    osc.frequency.exponentialRampToValueAtTime(to, at + t + len);
    play(osc, osc, t, len, attack, level, side);
  }
  function gust(t: number, len: number, hz: number, level: number, side: number, attack: number, q = 1.3) {
    const src = keep(a.createBufferSource());
    src.buffer = air;
    src.loop = true;
    const filter = keep(a.createBiquadFilter());
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(hz, at + t);
    filter.frequency.exponentialRampToValueAtTime(hz * .65, at + t + len);
    filter.Q.value = q;
    src.connect(filter);
    play(src, filter, t, len, attack, level, side, rand() * air.duration);
  }

  const root = { classico: 49, harrypotter: 65.41, pirati: 43.65 }[scene.universe];
  const side = rand() < .5 ? -.52 : .52;
  const cue = Math.min(duration * .2, .38 + .47 * rand());
  const pitch = root * (1 + (rand() - .5) * .026);
  const bell = (t: number, hz: number, p: number, strength = 1) => {
    tone(t, 2.7, hz, hz * .997, .016 * strength, p);
    tone(t, 1.3, hz * 2.71, hz * 2.68, .005 * strength, -p, .004);
  };
  const breath = (t: number, p: number) => {
    gust(t, .93, 1280, .068, p, .37);
    gust(t + .06, .82, 910, .095, p / 2, .33, 3.8);
  };

  // Fondale stereo: il vento cambia quota e il bordone si spegne prima della porta.
  const span = scene.doorAt == null ? duration : Math.max(.15, scene.doorAt);
  gust(0, duration, 260, .112, -.76, duration * .44);
  gust(0, duration, 370, .085, .76, duration * .59);
  tone(0, span, root * 2, root * 2.01, .014, -.25, span * .4);
  tone(0, span, root * 3.01, root * 2.99, .009, .33, span * .55);
  switch (scene.universe) {
    case 'classico': gust(cue, 2.8, 2050, .022, -side, .96); break;
    case 'harrypotter': bell(cue + .4, pitch * 12, -side, .44); break;
    case 'pirati': gust(.05, 3.8, 640, .085, -side, 1.27); break;
  }

  switch (scene.step) {
    case 'intro':
      tone(cue, 3.6, 87, 42, .036, 0, .12);
      gust(.08, span, root * 12, .14, side, span * .61, 28);
      break;
    case 'sospetti': // Fruscii che si rispondono da due lati della piazza.
      gust(cue, .86, 1900, .075, side, .27);
      gust(cue + .55, 1.13, 1350, .07, -side, .38);
      break;
    case 'lupi':
      breath(cue, -side);
      tone(cue + .43, 2.45, 133, 63, .029, side, .2);
      gust(cue + .38, 1.93, 173, .34, side, .21, 2.5);
      break;
    case 'tenente': // Due passi pesanti e il tintinnio della lanterna.
      for (const dt of [0, .53]) {
        tone(cue + dt, .39, 133, 48, .065, side, .008);
        gust(cue + dt, .33, 620, .14, side, .025);
      }
      bell(cue + .62, pitch * 14, side, .73);
      break;
    case 'lupetto':
      for (const dt of [0, .8 + rand() * .12]) {
        tone(cue + dt, .37, 111, 53, .066, 0, .034);
        tone(cue + dt + .2, .31, 123, 75, .043, 0, .025);
      }
      break;
    case 'veggente':
      bell(cue, pitch * 8, side);
      bell(cue + .31, pitch * 12, -side, .85);
      bell(cue + .58, pitch * 16, 0, .62);
      break;
    case 'medium': // Due armonici in crescendo, come vetro sfregato.
      tone(cue, 2.2, 286, 294, .015, side, 1.63);
      tone(cue, 2.3, 303, 296, .014, -side, 1.56);
      gust(cue + .37, 2, 1090, .09, 0, 1.31, 5);
      break;
    case 'gufo':
      for (const dt of [0, .24, .54]) gust(cue + dt, .36, 790, .11, side - side * dt * 3, .09);
      tone(cue + .66, 1.05, 443, 349, .023, -side, .24);
      break;
    case 'guaritrice':
      breath(cue, side);
      tone(cue + .23, 2.6, pitch * 3, pitch * 6, .019, -.14, .95);
      bell(cue + 1.13, pitch * 6, -side);
      break;
    case 'burattinaio': // Il legno delle croci e i fili tirati.
      for (const dt of [0, .19, .47, .66]) gust(cue + dt, .12, 1480 + rand() * 420, .12, side - side * dt, .006, 7);
      tone(cue + .3, 1.5, pitch * 8, pitch * 9, .014, -side, .5);
      break;
    case 'pettegola': // Bisbigli rapidi, da una parte all'altra.
      for (const [dt, p] of [[0, side], [.21, side], [.5, -side], [.72, -side], [1.05, side]]) gust(cue + dt, .24, 2350 + rand() * 500, .07, p, .06, 3);
      break;
    case 'fantasma':
      gust(cue, 2.4, 520, .16, side, 1.1, 9);
      tone(cue + .2, 2.7, 392, 311, .015, -side, 1.1);
      tone(cue + .35, 2.6, 398, 318, .013, side, 1.2);
      break;
    case 'cupido': // La corda dell'arco, la freccia e due rintocchi.
      tone(cue, .5, 196, 185, .05, side, .004);
      gust(cue + .06, .5, 2600, .09, 0, .05, 2.4);
      bell(cue + .55, pitch * 10, -side, .8);
      bell(cue + .8, pitch * 12, side, .7);
      break;
    case 'scemo':
      for (const dt of [0, .13, .27, .52, .64]) bell(cue + dt, pitch * (17 + rand() * 3), side - side * dt, .5);
      break;
    case 'truccavoti': // Schede che scivolano nell'urna.
      for (const dt of [0, .48]) {
        gust(cue + dt, .3, 1700, .1, dt ? -side : side, .13);
        tone(cue + dt + .3, .2, 164, 92, .05, dt ? -side : side, .005);
      }
      break;
    case 'criceto':
      for (const dt of [0, .08, .21, .53, .61]) gust(cue + dt, .15, 2050 + rand() * 830, .084, side, .015);
      break;
    case 'indemoniato':
      tone(cue, 2.85, 112, 82, .029, -side, .66);
      tone(cue, 2.55, 115, 163, .019, side, .77);
      gust(cue + .35, 1.6, 410, .13, side, .67);
      break;
    case 'mitomane': // La stessa firma, riflessa e trasposta di un semitono.
      for (const [dt, f, p] of [[0, 1, side], [.68, 1.059, -side]]) {
        bell(cue + dt, pitch * 7 * f, p, .83);
        bell(cue + dt + .18, pitch * 5 * f, p);
      }
      break;
    case 'giro':
      tone(cue, 3.2, pitch * 4, pitch * 4, .015, -side, 1);
      tone(cue + .22, 3.2, pitch * 5, pitch * 5, .012, side, 1);
      break;
  }

  if (scene.doorAt != null && scene.doorAt >= 0) {
    // La coda dei colpi si allarga nel corridoio e si spegne prima della risposta.
    const corridor = keep(a.createConvolver());
    const ir = a.createBuffer(2, Math.round(a.sampleRate * 1.38), a.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const samples = ir.getChannelData(ch);
      let low = 0;
      for (let i = Math.round(.032 * a.sampleRate); i < samples.length; i++) {
        low += (rand() * 2 - 1 - low) * .28;
        samples[i] = low * Math.exp(-6.7 * i / samples.length);
      }
    }
    corridor.buffer = ir;
    const wet = keep(a.createGain());
    wet.gain.setValueAtTime(0, at);
    wet.gain.setValueAtTime(.42, at + scene.doorAt);
    bus.connect(corridor).connect(wet).connect(fade);
    for (const [dt, rate, level] of [[0, 1, .32], [.308, .992, .26], [.726, 1.01, .35]]) {
      const knock = keep(a.createBufferSource());
      knock.buffer = wood;
      knock.playbackRate.value = rate;
      play(knock, knock, scene.doorAt + dt, .5, .0003, level, side);
    }
    breath(scene.doorAt + 1.04, -side);
  }

  // Il primo soffio dura quanto la scena e fa da orologio anche a scheda nascosta.
  let finished = false;
  function release() {
    finished = true;
    for (const node of nodes) node.disconnect();
    nodes.length = sources.length = 0;
  }
  sources[0].onended = release;
  return () => {
    if (finished) return;
    finished = true;
    if (a.state !== 'running' || a.currentTime < at) {
      for (const s of sources) s.stop();
      release();
      return;
    }
    cancel.gain.setTargetAtTime(0, a.currentTime, .012);
    for (const s of sources) s.stop(Math.min(end, a.currentTime + .075));
  };
}
