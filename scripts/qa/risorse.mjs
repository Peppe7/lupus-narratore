// Tutte le risorse del sito: ogni registrazione si decodifica con il browser e dura quanto dice l'indice, nessuna manca o avanza;
// ogni immagine si apre; ogni indirizzo citato nel codice costruito esiste.
//   npm run build && npm run build:online && node scripts/qa/risorse.mjs
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.m4a': 'audio/mp4' };
let failed = 0;
const check = (what, ok, info = '') => {
  if (!ok) failed++;
  console.log(ok ? 'ok' : 'NO', what, ok ? '' : info);
};
const files = async (dir) => (await readdir(dir, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1);
    if (!path) return res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html>');
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(await readFile(path));
  } catch {
    res.writeHead(404).end();
  }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const durations = JSON.parse(await readFile('src/online/durations.json', 'utf8'));
const index = JSON.parse(await readFile('src/online/client/voce.json', 'utf8'));
const listed = new Set(Array.isArray(index) ? index : Object.values(index).every((v) => typeof v === 'string') ? Object.keys(index) : Object.keys(index));
const voices = (await readdir('online/voce')).filter((f) => f.endsWith('.m4a')).map((f) => f.slice(0, -4));
check(`indice delle voci e file coincidono (${voices.length})`, voices.every((v) => listed.has(v)) && listed.size === voices.length, `${listed.size} nell'indice`);
check('ogni voce ha la sua durata', voices.every((v) => durations[v] > 0) && Object.keys(durations).length === voices.length, `${Object.keys(durations).length} durate`);

for (const dist of ['dist', 'dist-online']) {
  const built = await files(dist);
  const audio = built.filter((f) => f.endsWith('.m4a'));
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(base);
  const results = (await Promise.all([0, 1, 2, 3].map((k) => page.evaluate(async (list) => {
    const context = new OfflineAudioContext(1, 1, 44100);
    const out = [];
    for (const f of list) {
      try {
        const b = await context.decodeAudioData(await (await fetch(`/${f}`)).arrayBuffer());
        const d = b.getChannelData(0);
        let peak = 0;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) {
          peak = Math.max(peak, Math.abs(d[i]));
          sum += d[i] ** 2;
        }
        out.push([f, b.duration, peak, 10 * Math.log10(sum / (d.length / 4))]);
      } catch (e) {
        out.push([f, null, String(e)]);
      }
    }
    return out;
  }, audio.filter((_, i) => i % 4 === k))))).flat();
  const bad = results.filter(([, d, peak]) => !d || peak < 0.01);
  check(`${dist}: ${audio.length} file audio si decodificano e non sono muti`, !bad.length, bad.slice(0, 5).join(' '));
  const off = results.filter(([f, d]) => f.includes('/voce/') && Math.abs(d * 1000 - durations[f.slice(-12, -4)]) > 250);
  check(`${dist}: le durate dichiarate sono quelle vere (scarto massimo 250 ms)`, !off.length, off.slice(0, 5).map(([f, d]) => `${f} ${d} ${durations[f.slice(-12, -4)]}`).join('; '));
  const levels = results.filter(([f]) => f.includes('/voce/')).map(([f, , , db]) => [f, db]).sort((a, b) => a[1] - b[1]);
  const usual = levels[levels.length >> 1][1];
  const odd = levels.filter(([, db]) => Math.abs(db - usual) > 3);
  check(`${dist}: tutte le voci hanno lo stesso volume (${levels[0][1].toFixed(1)}…${levels.at(-1)[1].toFixed(1)} dB)`, !odd.length, odd.slice(0, 5).join(' '));
  const images = built.filter((f) => /\.(png|webp|svg|jpe?g)$/.test(f));
  const broken = await page.evaluate(async (list) => {
    const out = [];
    for (const f of list) {
      const img = new Image();
      img.src = `/${f}`;
      await img.decode().catch(() => out.push(f));
    }
    return out;
  }, images.filter((f) => !f.endsWith('.svg')));
  check(`${dist}: ${images.length} immagini si aprono`, !broken.length, broken.join(' '));
  // Ogni file citato nel codice costruito c'è.
  const names = new Set(built.map((f) => f.split('/').at(-1)));
  const cited = new Set();
  for (const f of built.filter((x) => /\.(js|css|html|webmanifest)$/.test(x))) for (const [, name] of (await readFile(f, 'utf8')).matchAll(/([\w.-]+\.(?:m4a|webp|png|svg|woff2?|pdf|css|js|webmanifest))\b/g)) cited.add(name);
  // Le illustrazioni si cercano per nome («lupo.webp») e la costruzione vi aggiunge un'impronta («lupo-a1b2c3.webp»).
  const lost = [...cited].filter((n) => !names.has(n) && ![...names].some((x) => x.startsWith(`${n.replace(/\.\w+$/, '')}-`) && extname(x) === extname(n)) && !/^(\.|index\.js|sw\.js|styles\.css)/.test(n));
  check(`${dist}: i ${cited.size} file citati ci sono tutti`, !lost.length, lost.join(' '));
  const unused = built.filter((f) => /assets\//.test(f) && !cited.has(f.split('/').at(-1)));
  check(`${dist}: nessuna risorsa inutilizzata fra quelle costruite`, !unused.length, unused.join(' '));
  await browser.close();
}
server.close();
process.exit(failed ? 1 : 0);
