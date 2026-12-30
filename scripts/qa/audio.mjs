// L'audio vero, misurato sull'uscita mentre suona in Chromium: dissolvenze, giunture dei brani, arresto, musica sotto la voce,
// file mancanti, rete lenta, cambi di fase velocissimi, sospensione, suoni spenti, sottotitoli.
//   node scripts/qa/audio.mjs
import { createReadStream } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
let failed = 0;
const check = (what, ok, info = '') => {
  if (!ok) failed++;
  console.log(ok ? 'ok' : 'NO', what, info === '' ? '' : `· ${info}`);
};
const server = await createServer({
  configFile: false, base: '/', logLevel: 'error', appType: 'custom', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
  plugins: [{
    name: 'prova',
    configureServer(s) {
      s.middlewares.use((req, res, next) => {
        const path = req.url.split('?')[0];
        if (path === '/') return void res.setHeader('content-type', 'text/html').end('<!doctype html><title>prova</title>');
        if (!path.startsWith('/voce/')) return next();
        createReadStream(`online${path}`).on('error', () => res.writeHead(404).end()).pipe(res.setHeader('content-type', 'audio/mp4'));
      });
    },
  }],
});
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
// Le prime battute di una partita vera: sono tutte registrate.
const { sayLines, createGame } = { ...(await server.ssrLoadModule('/src/online/narration.ts')), ...(await server.ssrLoadModule('/src/logic/index.ts')) };
const ROLES = ['lupo', 'veggente', 'tenente', 'cittadino', 'cittadino', 'cittadino'];
const TALE = sayLines(createGame({ seed: 1, players: ROLES.map((role, i) => ({ id: `p${i}`, name: `Gioca ${i}`, role })) }));
if (TALE.length < 2) throw new Error(`servono due battute: ${TALE}`);
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });

/** Una pagina con i moduli audio dell'app e un misuratore su ciò che esce davvero. */
async function lab(prepare) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => check('nessun errore nella pagina', false, e.message));
  await page.addInitScript(() => {
    window.live = new Set();
    window.meters = new Map();
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to instanceof AudioDestinationNode && !(this instanceof AnalyserNode) && !(this.context instanceof OfflineAudioContext)) {
        let m = window.meters.get(this.context);
        if (!m) {
          m = this.context.createAnalyser();
          m.fftSize = 8192;
          connect.call(m, to);
          window.meters.set(this.context, m);
        }
        return connect.call(this, m);
      }
      return connect.call(this, to, ...rest);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) {
      if (this.buffer?.length > 1) {
        window.live.add(this);
        this.addEventListener('ended', () => window.live.delete(this));
      }
      return start.apply(this, a);
    };
    window.rms = () => {
      let sum = 0;
      for (const m of window.meters.values()) {
        if (m.context.state !== 'running') continue;
        const d = new Float32Array(m.fftSize);
        m.getFloatTimeDomainData(d);
        sum += d.reduce((s, x) => s + x * x, 0) / d.length;
      }
      return Math.sqrt(sum);
    };
    window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
    /** Volume medio in un intervallo. */
    window.loud = async (ms) => {
      const v = [];
      for (let t = performance.now(); performance.now() - t < ms; await window.wait(40)) v.push(window.rms());
      return v.reduce((s, x) => s + x, 0) / v.length;
    };
  });
  await prepare?.(page);
  await page.goto(base);
  await page.evaluate(async () => {
    Object.assign(window, await import('/src/ui/sounds.ts'), await import('/src/online/client/voice.ts'));
    window.unlockAudio();
  });
  return page;
}
const slow = (ms, only = /\.m4a/) => (page) => page.route(only, async (r) => {
  await new Promise((f) => setTimeout(f, ms));
  await r.continue().catch(() => undefined);
});

const tests = [
  async function musica() {
    const page = await lab();
    const r = await page.evaluate(async () => {
      await window.loadAudio('/sounds/giorno.m4a');
      await window.startMusic('giorno', 0.7);
      const first = await window.loud(250);
      await window.wait(2200);
      const full = await window.loud(1200);
      const t0 = window.audioContext().currentTime;
      window.stopMusic();
      await window.wait(900);
      const half = await window.loud(200);
      while (window.live.size && window.audioContext().currentTime - t0 < 4) await window.wait(5);
      const stopped = window.audioContext().currentTime - t0;
      await window.wait(250);
      return { first, full, half, stopped, after: window.rms(), live: window.live.size };
    });
    check('la musica entra in dissolvenza', r.first < r.full * 0.45, `${r.first.toFixed(4)} → ${r.full.toFixed(4)}`);
    check('la musica esce in dissolvenza', r.half < r.full * 0.95 && r.half > 0, r.half.toFixed(4));
    check('l’arresto arriva dopo circa 2,05 s e non resta niente', Math.abs(r.stopped - 2.05) < 0.15 && r.after < 1e-4 && !r.live, `${r.stopped.toFixed(2)} s`);
  },
  async function giunture() {
    const page = await lab();
    const list = ['notte-inquietante', 'notte-orrore', 'notte-insistente', 'giorno', 'attesa', 'harrypotter-giorno', 'harrypotter-notte', 'harrypotter-attesa', 'onepiece-giorno', 'onepiece-notte', 'onepiece-attesa', 'grilli'];
    const out = await page.evaluate(async (names) => {
      const { crossfadeLoop } = await import('/src/ui/loop.ts');
      return Promise.all(names.map(async (n) => {
        const b = await window.loadAudio(`/sounds/${n}.m4a`);
        const d = b.getChannelData(0);
        const theme = /^(harry|one)/.test(n);
        let s = 0, e = theme ? Math.min(90 * b.sampleRate, d.length) : d.length;
        if (!theme) {
          while (Math.abs(d[s]) < 1e-3) s++;
          while (Math.abs(d[e - 1]) < 1e-3) e--;
        }
        const level = (from, len) => Math.sqrt(d.subarray(from, from + len).reduce((x, y) => x + y * y, 0) / len);
        const half = Math.round(b.sampleRate / 2);
        // Il mezzo secondo più quieto del brano com'è: la giuntura non deve scendere sotto.
        let quiet = 1;
        for (let i = s; i + half < e; i += half) quiet = Math.min(quiet, level(i, half));
        const steps = [];
        for (let i = s + 1; i < e; i += 7) steps.push(Math.abs(d[i] - d[i - 1]));
        steps.sort((x, y) => x - y);
        const fade = crossfadeLoop([d], s, e, 2 * b.sampleRate);
        return { n, jump: Math.abs(d[s + fade] - d[e - 1]), biggest: steps.at(-1), dip: Math.min(...[2, 1.5, 1, 0.5].map((k) => level(e - Math.round(k * b.sampleRate), half))) / quiet, seconds: (e - s) / b.sampleRate };
      }));
    }, list);
    const bad = out.filter((x) => x.jump > x.biggest || x.dip < 0.8);
    check(`${out.length} brani si ripetono senza scatti né buchi`, !bad.length, bad.map((x) => `${x.n}: salto ${x.jump.toFixed(3)} su ${x.biggest.toFixed(3)}, minimo ${x.dip.toFixed(2)}`).join('; '));
  },
  async function voce() {
    const page = await lab();
    const r = await page.evaluate(async (tale) => {
      const talk = [];
      await window.startMusic('attesa', 0.7);
      await window.wait(2200);
      const t0 = performance.now();
      const done = window.speak(tale, [], { onTalk: (on) => talk.push([on, performance.now() - t0]) });
      const starts = window.lineStarts(tale, []);
      await done;
      const after = performance.now() - t0;
      window.stopMusic(0.1);
      await window.wait(400);
      return { talk, starts, after, live: window.live.size };
    }, TALE);
    check('la voce avvisa quando comincia e quando finisce', r.talk.length === 2 && r.talk[0][0] && !r.talk[1][0], JSON.stringify(r.talk.map(([on, t]) => [on, Math.round(t)])));
    check('i sottotitoli seguono la voce, riga per riga', r.starts[0] === 0 && r.starts[1] > 2 && r.starts[1] * 1000 < r.after, `${r.starts.map((x) => x.toFixed(1)).join(', ')} s su ${(r.after / 1000).toFixed(1)}`);
    check('finita la voce non resta niente che suona', !r.live);
  },
  async function costante() {
    // Registrazioni mute: quello che si misura è solo la musica.
    const page = await lab(async (p) => {
      await p.addInitScript(() => {
        const real = AudioContext.prototype.decodeAudioData;
        AudioContext.prototype.decodeAudioData = async function (data) {
          const b = await real.call(this, data);
          const music = b.duration > 30;
          for (let c = 0; c < b.numberOfChannels; c++) {
            const d = b.getChannelData(c);
            for (let i = 0; i < d.length; i++) d[i] = music ? 0.3 * Math.sin(i / 20) : 0;
          }
          return b;
        };
      });
    });
    const r = await page.evaluate(async (tale) => {
      await window.startMusic('onepiece-notte', 0.6);
      await window.wait(2300);
      const alone = await window.loud(300);
      const done = window.speak(tale, []);
      await window.wait(1100);
      const under = await window.loud(300);
      await done;
      await window.wait(700);
      const back = await window.loud(300);
      void window.speak(tale, []);
      await window.wait(900);
      window.stopVoice();
      await window.wait(700);
      return { alone, under, back, cut: await window.loud(300), live: window.live.size };
    }, TALE);
    check('sotto la voce la musica resta costante', Math.abs(r.under / r.alone - 1) < 0.06 && Math.abs(r.back / r.alone - 1) < 0.06, `${(r.under / r.alone).toFixed(2)} → ${(r.back / r.alone).toFixed(2)}`);
    check('interrompendo la voce la musica continua e tace solo la voce', Math.abs(r.cut / r.alone - 1) < 0.06 && r.live === 1, `${(r.cut / r.alone).toFixed(2)}, sorgenti ${r.live}`);
  },
  async function lenta() {
    const page = await lab(slow(1200));
    const r = await page.evaluate(async (tale) => {
      void window.speak(tale, []);
      void window.startMusic('attesa', 0.7);
      void window.playSound('gufo');
      await window.wait(300);
      window.stopVoice();
      window.stopMusic();
      window.enableSounds(false);
      await window.wait(2600);
      const silent = { live: window.live.size, rms: window.rms() };
      window.enableSounds(true);
      // Venti fasi in un secondo: resta solo l'ultima.
      for (let i = 0; i < 20; i++) {
        void window.startMusic(i % 2 ? 'giorno' : 'attesa', 0.7);
        void window.speak([tale[i % 2]], []);
        await window.wait(50);
      }
      await window.wait(4200);
      return { silent, last: window.live.size, track: window.isMusicPlaying('giorno') };
    }, TALE);
    check('rete lenta: quello che si è lasciato non parte in ritardo', !r.silent.live && r.silent.rms < 1e-4, JSON.stringify(r.silent));
    check('venti cambi di fase velocissimi: un brano e una voce soli', r.track && r.last <= 2, `sorgenti ${r.last}`);
  },
  async function mancante() {
    const page = await lab(async (p) => {
      await p.route(/\/voce\//, (r) => r.fulfill({ status: 404, body: '' }));
      await p.route(/sounds\/(attesa|grilli)/, (r) => r.fulfill({ status: 500, body: '' }));
    });
    const r = await page.evaluate(async (tale) => {
      const t0 = performance.now();
      const talk = [];
      await window.startMusic('attesa', 0.7);
      const none = window.live.size;
      await window.startMusic('inquietante', 0.7);
      const alone = window.live.size;
      await window.speak(tale, [], { onTalk: (on) => talk.push(on) });
      return { ms: performance.now() - t0, talk, none, alone };
    }, TALE);
    check('senza registrazioni la partita non resta ad aspettare', r.ms < 30000 && r.talk.join() === 'true,false', `${(r.ms / 1000).toFixed(1)} s`);
    check('senza un brano si sta in silenzio, senza i grilli suona la musica', r.none === 0 && r.alone === 1, `${r.none}, ${r.alone}`);
  },
  async function sospesa() {
    const page = await lab();
    const r = await page.evaluate(async (tale) => {
      await window.startMusic('attesa', 0.7, Date.now() - 20000);
      let back = 0;
      window.onAudioBack(() => back++);
      await window.wait(2200);
      const a = window.audioContext();
      await a.suspend();
      await window.wait(300);
      window.dispatchEvent(new PointerEvent('pointerup'));
      await window.wait(500);
      const running = a.state;
      const loud = await window.loud(300);
      void window.speak(tale, [], { scene: { id: 'x', night: 1, step: 'lupi', universe: 'classico' } });
      await window.wait(900);
      const withScene = window.live.size;
      window.enableSounds(false);
      await window.wait(400);
      const onlyVoice = window.live.size;
      window.stopVoice();
      window.stopMusic(0.2);
      // Anche la coda del riverbero, che dura un secondo e mezzo.
      await window.wait(2000);
      return { running, back, loud, withScene, onlyVoice, end: window.live.size, rms: window.rms() };
    }, TALE);
    check('dopo una sospensione basta un tocco', r.running === 'running' && r.back === 1 && r.loud > 0.001, JSON.stringify(r));
    check('spegnendo i suoni tace la scena ma non la voce, poi il silenzio è completo', r.withScene > r.onlyVoice && r.onlyVoice > 0 && !r.end && r.rms < 1e-3);
  },
  async function volumi() {
    // Registrazioni tutte uguali: quello che cambia è solo il volume scelto.
    const page = await lab(async (p) => {
      await p.addInitScript(() => {
        const real = AudioContext.prototype.decodeAudioData;
        AudioContext.prototype.decodeAudioData = async function (data) {
          const b = await real.call(this, data);
          for (let c = 0; c < b.numberOfChannels; c++) b.getChannelData(c).forEach((_, i, d) => (d[i] = 0.1 * Math.sin(i / 20)));
          return b;
        };
      });
    });
    const r = await page.evaluate(async (tale) => {
      const out = {};
      for (const [name, set, play] of [
        ['effetti', window.setSoundsVolume, () => void window.playSound('campana')],
        ['voce', window.setVoiceVolume, () => void window.speak(tale.slice(0, 1), [])],
      ]) {
        set(1);
        play();
        await window.wait(900);
        const full = await window.loud(300);
        set(0.25);
        await window.wait(400);
        const low = await window.loud(300);
        set(0);
        await window.wait(500);
        out[name] = { low: low / full, off: await window.loud(200), full };
        window.stopVoice();
        window.enableSounds(false);
        window.enableSounds(true);
        await window.wait(300);
      }
      return out;
    }, TALE);
    for (const [name, x] of Object.entries(r))
      check(`il volume di ${name} si regola anche mentre suonano, fino a zero`, x.full > 0.01 && Math.abs(x.low - 0.25) < 0.05 && x.off < 1e-3, `${x.full.toFixed(3)}: ${x.low.toFixed(2)}, ${x.off.toFixed(4)}`);
  },
  async function nomi() {
    const page = await lab();
    const LINES = ['Il gufo ha indicato Ada.', 'Ballottaggio tra Marco e Giulia.', 'Ada, è stato un piacere. Il villaggio ti ha eliminato.'];
    const NAMES = ['Ada', 'Marco', 'Giulia'];
    const r = await page.evaluate(async ([lines, names]) => {
      const { speechMs } = await import('/src/online/room.ts');
      const { speechPlan } = await import('/src/online/voice-text.ts');
      const plan = speechPlan(lines, names, (t) => !names.some((n) => t.includes(n)));
      await window.speak(lines, names); // Riempie la cache: la seconda volta si misurano i tempi, non la rete.
      const starts = [];
      const connect = AudioNode.prototype.connect;
      const start = AudioBufferSourceNode.prototype.start;
      AudioNode.prototype.connect = function (to, ...x) { this.next = to; return connect.call(this, to, ...x); };
      AudioBufferSourceNode.prototype.start = function (at, ...x) {
        starts.push({ at, for: this.buffer.duration, level: this.next.gain.value });
        return start.call(this, at, ...x);
      };
      let talk = 0;
      await window.speak(lines, names, { onTalk: (on) => (talk = on ? performance.now() : performance.now() - talk) });
      Object.assign(AudioNode.prototype, { connect });
      Object.assign(AudioBufferSourceNode.prototype, { start });
      const first = plan.map((c, i) => (c.line !== plan[i - 1]?.line ? starts[i].at - starts[0].at : null)).filter((t) => t != null);
      return { plan, starts, talk, server: speechMs(lines, names) - 600, subtitles: window.lineStarts(lines, names), first };
    }, [LINES, NAMES]);
    const joined = r.plan.flatMap((c, i) => (c.level ? [i] : []));
    const gap = (i) => r.starts[i].at - r.starts[i - 1].at - r.starts[i - 1].for;
    check('il nome segue la frase senza fermarsi', joined.length === 3 && joined.every((i) => Math.abs(gap(i) + 0.03) < 0.002), joined.map((i) => `${Math.round(gap(i) * 1000)} ms`).join(', '));
    check('il nome dentro la frase è più basso, quello che la apre no', r.starts.every((s, i) => Math.abs(s.level - (r.plan[i].level ?? 1)) < 0.01), r.starts.map((s) => s.level.toFixed(2)).join(' '));
    check('il telefono finisce di parlare quando lo prevede il server', Math.abs(r.talk - 100 - r.server) < 250, `${Math.round(r.talk - 100)} ms contro ${r.server}`);
    check('i sottotitoli cambiano con la voce anche dopo i nomi', r.first.every((t, i) => Math.abs(t - r.subtitles[i]) < 0.1), r.first.map((t, i) => `${t.toFixed(2)}/${r.subtitles[i].toFixed(2)}`).join(' '));
  },
];
const only = process.argv[2];
await Promise.all(tests.filter((t) => !only || t.name === only).map((t) => t().catch((e) => check(t.name, false, e.message.split('\n')[0]))));
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
