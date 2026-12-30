// Tutta la voce senza rete, con il vero service worker: l'assistente la scarica da solo, poi il server si spegne.
//   npm run build && npm run build:online && node scripts/qa/offline.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.m4a': 'audio/mp4', '.webmanifest': 'application/manifest+json' };
let failed = 0;
const check = (what, ok, info = '') => {
  if (!ok) failed++;
  console.log(ok ? 'ok' : 'NO', what, info === '' ? '' : `· ${info}`);
};
const { versione } = JSON.parse(await readFile('src/online/voce-versione.json', 'utf8'));
const ids = Object.keys(JSON.parse(await readFile('src/online/durations.json', 'utf8')));
const browser = await chromium.launch();

async function offline(folder, base, start) {
  let sent = 0;
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(base.length);
    if (path.startsWith('voce/')) sent++;
    // Come i due siti veri: le pagine sconosciute sono l'app, le risorse sconosciute mancano.
    const file = extname(path) ? path : 'index.html';
    if (path.startsWith('api/')) return res.writeHead(404).end();
    try {
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(await readFile(join(folder, file)));
    } catch {
      res.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/vecchia', (r) => r.fulfill({ contentType: 'text/html', body: '' }));
  await page.goto(`${origin}/vecchia`);
  await page.evaluate(async () => { for (const k of ['voce-3', 'voce-6']) await (await caches.open(k)).put('/x', new Response('x')); });
  await page.goto(origin + base + start);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const saved = () => page.evaluate(async (v) => (await (await caches.open(`voce-${v}`)).keys()).length, versione);
  const until = Date.now() + 60_000;
  while ((await saved()) < ids.length && Date.now() < until) await page.waitForTimeout(300);
  check(`${folder}: scaricate tutte le registrazioni`, (await saved()) === ids.length, `${await saved()} su ${ids.length}`);
  check(`${folder}: ogni registrazione è stata chiesta una volta`, sent === ids.length, sent);
  const old = await page.evaluate(async () => (await caches.keys()).filter((k) => /^voce/.test(k)));
  check(`${folder}: le versioni vecchie non ci sono più`, old.join() === `voce-${versione}`, old.join());
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  await page.reload();
  check(`${folder}: senza rete l’app si apre`, await page.locator('#root button').first().waitFor({ timeout: 10_000 }).then(() => true, () => false));
  const bad = await page.evaluate(async ({ list, base: b, v }) => {
    const a = new OfflineAudioContext(1, 1, 24000);
    const lost = [];
    await Promise.all([0, 1, 2, 3].map(async (k) => {
      for (let i = k; i < list.length; i += 4) {
        try {
          const r = await fetch(`${b}voce/${list[i]}.m4a?v=${v}`);
          if ((await a.decodeAudioData(await r.arrayBuffer())).duration < 0.1) throw new Error('muta');
        } catch {
          lost.push(list[i]);
        }
      }
    }));
    return lost;
  }, { list: ids, base, v: versione });
  check(`${folder}: senza rete si decodificano tutte`, !bad.length, bad.slice(0, 5).join(' '));
  check(`${folder}: nessun errore nella pagina`, !errors.length, errors.slice(0, 3).join(' | '));
  await context.close();
}
await Promise.all([offline('dist', '/lupus-narratore/', ''), offline('dist-online', '/', 'narratore')]);
await browser.close();
process.exit(failed ? 1 : 0);
