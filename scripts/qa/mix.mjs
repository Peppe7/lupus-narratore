// Equilibrio fra voce e musica, calcolato (BS.1770) sulla stessa catena audio dell'app: circa 12 LU, senza distorsioni.
//   node scripts/qa/mix.mjs
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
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
// Frasi lunghe, prese a intervalli regolari da tutto il catalogo.
const durations = Object.entries(JSON.parse(await readFile('src/online/durations.json', 'utf8'))).filter(([, ms]) => ms > 3000).map(([id]) => id);
const clips = durations.filter((_, i) => i % Math.ceil(durations.length / 16) === 0);
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => check('nessun errore nella pagina', false, e.message));
await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
const out = await page.evaluate(async (ids) => {
  const { MIX, MUSIC_TRACKS, DAY_LEVEL, LOBBY_LEVEL } = await import('/src/ui/sounds.ts');
  const { voiceBus } = await import('/src/online/client/voice.ts');
  // Il riverbero nasce da un rumore casuale: qui è sempre lo stesso, così la misura si ripete.
  let seed = 7;
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const rate = 48000;
  const seconds = 60;
  const load = async (url) => new OfflineAudioContext(2, 1, rate).decodeAudioData(await (await fetch(url)).arrayBuffer());
  const render = (fill) => {
    const a = new OfflineAudioContext(2, rate * seconds, rate);
    fill(a);
    return a.startRendering();
  };
  const biquad = (x, [b0, b1, b2, a1, a2]) => {
    const y = new Float64Array(x.length);
    for (let i = 0; i < x.length; i++) y[i] = b0 * x[i] + b1 * (x[i - 1] ?? 0) + b2 * (x[i - 2] ?? 0) - a1 * (y[i - 1] ?? 0) - a2 * (y[i - 2] ?? 0);
    return y;
  };
  /** Volume percepito integrato, in LUFS, con i coefficienti della norma a 48 kHz. */
  const lufs = (b) => {
    const step = rate / 10;
    const chans = Array.from({ length: b.numberOfChannels }, (_, c) => biquad(biquad(b.getChannelData(c), [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585]), [1, -2, 1, -1.99004745483398, 0.99007225036621]));
    const power = [];
    for (let i = 0; i + 4 * step <= b.length; i += step) power.push(chans.reduce((t, x) => { let s = 0; for (let k = i; k < i + 4 * step; k++) s += x[k] * x[k]; return t + s / (4 * step); }, 0));
    const db = (p) => -0.691 + 10 * Math.log10(p);
    const mean = (l) => l.reduce((s, x) => s + x, 0) / l.length;
    const loud = power.filter((p) => db(p) > -70);
    const gate = db(mean(loud)) - 10;
    return db(mean(loud.filter((p) => db(p) > gate)));
  };
  const peak = (...bs) => {
    let m = 0;
    for (let c = 0; c < 2; c++) {
      const d = bs.map((b) => b.getChannelData(c));
      for (let i = 0; i < d[0].length; i++) m = Math.max(m, Math.abs(d.reduce((s, x) => s + x[i], 0)));
    }
    return m;
  };
  const speech = await Promise.all(ids.map((id) => load(`/voce/${id}.m4a`)));
  const voice = await render((a) => {
    let at = 0;
    for (const buffer of speech) {
      const s = a.createBufferSource();
      s.buffer = buffer;
      s.connect(voiceBus(a).input);
      s.start(at);
      at += buffer.duration + 0.6;
    }
  });
  const crickets = await load('/sounds/grilli.m4a');
  const night = Object.entries(MUSIC_TRACKS).map(([track, { file }]) => [track, file, 1]);
  const rows = [
    ...night, ['giorno', 'giorno.m4a', DAY_LEVEL], ['attesa', 'attesa.m4a', LOBBY_LEVEL],
    ...['onepiece', 'harrypotter'].flatMap((u) => [[`${u}-notte`, `${u}-notte.m4a`, 1], [`${u}-giorno`, `${u}-giorno.m4a`, DAY_LEVEL]]),
  ];
  const music = await Promise.all(rows.map(async ([track, file, scale]) => {
    const buffer = await load(`/sounds/${file}`);
    const at = (volume) => render((a) => {
      const gain = a.createGain();
      gain.gain.value = volume * scale * (MIX[track] ?? 1);
      gain.connect(a.destination);
      for (const [b, level] of track in MUSIC_TRACKS ? [[buffer, 1], [crickets, 0.45]] : [[buffer, 1]]) {
        const s = a.createBufferSource();
        const g = a.createGain();
        g.gain.value = level;
        s.buffer = b;
        s.loop = true;
        s.connect(g).connect(gain);
        s.start(0, Math.min(30, b.duration / 4));
      }
    });
    // Il volume iniziale è 0,6 nelle stanze e 0,7 nell'assistente: si misura a metà strada.
    const usual = await at(0.65);
    return { track, gain: MIX[track] ?? 1, lufs: lufs(usual), peak: peak(voice, usual), peakFull: peak(voice, await at(1)) };
  }));
  return { voice: lufs(voice), voicePeak: peak(voice), music };
}, clips);
await browser.close();
await server.close();
check(`voce ${out.voice.toFixed(1)} LUFS`, out.voicePeak < 1, `picco ${out.voicePeak.toFixed(2)}`);
for (const m of out.music) {
  const gap = out.voice - m.lufs;
  // Il brano d'attesa suona sotto la voce solo a fine partita e resta com'era nella sala.
  const [low, high] = m.track === 'attesa' ? [10, 13] : [10.5, 14];
  check(`${m.track.padEnd(18)} ${m.lufs.toFixed(1)} LUFS, ${gap.toFixed(1)} LU sotto la voce (guadagno ${m.gain.toFixed(2)})`, gap >= low && gap <= high && m.peak < 1 && m.peakFull < 1, `picco ${m.peak.toFixed(2)}, a volume massimo ${m.peakFull.toFixed(2)}`);
}
process.exit(failed ? 1 : 0);
