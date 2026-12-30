// Salvataggi e app installata, su Chromium con il vero service worker: ripresa da ogni momento, due schede,
// uso senza rete, aggiornamento dell'app a partita in corso, backup.
//   npm run build && node scripts/qa/ripresa.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { runnerImport } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const { values: o } = parseArgs({ options: { cartella: { type: 'string', default: 'dist' }, percorso: { type: 'string', default: '/lupus-narratore/' }, solo: { type: 'string', default: '' } } });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.m4a': 'audio/mp4', '.pdf': 'application/pdf', '.webmanifest': 'application/manifest+json' };
const GAME = 'lupus.partita.v1';
const browser = await chromium.launch();
let failed = 0;
const check = (what, ok, info = '') => {
  if (!ok) failed++;
  console.log(ok ? 'ok' : 'NO', what, ok ? '' : info);
};

/** Il sito, con una versione che si può cambiare: la 2 ha un'altra pagina e un altro service worker. */
async function site() {
  const state = { version: 1 };
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(o.percorso.length) || 'index.html';
    try {
      let body = await readFile(join(o.cartella, path));
      if (state.version > 1 && path === 'index.html') body = String(body).replace('<head>', `<head><meta name="versione" content="${state.version}">`);
      if (state.version > 1 && path === 'sw.js') {
        const next = String(body).replace(/(url:"index\.html",revision:")[0-9a-f]+/, `$1${String(state.version).padStart(32, '0')}`);
        if (next === String(body)) throw new Error('service worker non riconosciuto');
        body = next;
      }
      res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  return Object.assign(state, { base: `http://127.0.0.1:${server.address().port}${o.percorso}`, close: () => server.close() });
}

const { module: logic } = await runnerImport('./src/logic/index.ts', { configFile: false });
/** I momenti diversi di una partita con tutti i ruoli, giocata dal motore. */
function moments() {
  const seen = new Map();
  const seeded = (n) => () => ((n = (n * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let seed = 1; seed <= 40 && seen.size < 40; seed++) {
    const rand = seeded(seed);
    const roles = Object.entries(logic.compositionFor(18, 3, [...logic.EXTRA_ROLES])).flatMap(([role, n]) => Array(n).fill(role));
    const names = roles.map((role, i) => ({ name: `Nome ${i + 1}`, role }));
    let g = logic.createGame({ players: names, wolves: 3, extras: [...logic.EXTRA_ROLES, 'fantasma'], seed, id: `ripresa-${seed}`, now: '2026-01-01T09:00:00Z' });
    for (let i = 0; i < 900 && g.phase !== 'fine'; i++) {
      const key = g.phase === 'notte' ? `notte: ${g.nightStep}` : g.phase === 'giorno' ? `giorno: ${g.day.step}${g.day.round > 1 ? ' (ballottaggio)' : ''}` : g.phase;
      if (!seen.has(key)) seen.set(key, g);
      const vote = () => ({ type: 'DAY_VOTES', votes: Object.fromEntries(logic.dayVoters(g).map((p) => [p.id, rand() < 0.2 ? null : logic.randomVote(g, p.id, rand)])) });
      const move = logic.randomMove(g, rand) ?? (key.startsWith('giorno: voto') ? vote() : { type: 'NEXT' });
      if (move && !logic.validateAction(g, move)) g = logic.gameReducer(g, move);
    }
    if (g.phase === 'fine' && !seen.has('fine')) seen.set('fine', g);
  }
  return seen;
}
const MOMENTS = moments();
for (const key of ['notte: fantasma', 'notte: guaritrice', 'notte: medium', 'giorno: voto (ballottaggio)', 'fine']) if (!MOMENTS.has(key)) throw new Error(`Manca il momento «${key}»`);
const at = (key) => MOMENTS.get(key);

async function visitor({ worker = 'block', game } = {}) {
  const s = await site();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: worker, acceptDownloads: true });
  const errors = [];
  context.on('page', (page) => {
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
  });
  // Il controllo della manutenzione chiede al sito pubblico: le prove non devono toccarlo.
  await context.route(/workers\.dev/, (r) => r.abort());
  const page = await context.newPage();
  await page.goto(s.base);
  if (game) await put(page, game);
  return { s, context, page, errors, async close() { await context.close(); s.close(); } };
}
async function put(page, game) {
  await page.evaluate(([k, g]) => {
    localStorage.setItem(k, JSON.stringify({ steps: [], present: g }));
    sessionStorage.setItem('lupus.inGame', '1');
  }, [GAME, game]);
  await page.reload();
}
const saved = (page) => page.evaluate((k) => localStorage.getItem(k), GAME);
const present = async (page) => JSON.parse(await saved(page))?.present ?? null;
const screen = async (page) => {
  await page.locator('.main .screen:visible').first().waitFor();
  await page.waitForTimeout(80);
  return page.locator('.main').innerText();
};
const next = (page) => page.locator('.actionbar .btn.primary');

const SCENARIOS = {
  async 'ricaricando si torna allo stesso punto, da ogni momento della partita'() {
    const v = await visitor();
    const wrong = [];
    for (const [key, game] of MOMENTS) {
      await put(v.page, game);
      const before = [await screen(v.page), JSON.stringify(await present(v.page))];
      await v.page.reload();
      const after = [await screen(v.page), JSON.stringify(await present(v.page))];
      if (before[0] !== after[0] || before[1] !== after[1] || after[1] !== JSON.stringify(game)) wrong.push(key);
    }
    check(`${this.name} (${MOMENTS.size} momenti)`, !wrong.length && MOMENTS.size > 15, wrong.join(', '));
    return v;
  },
  async 'chiusa l’app per sbaglio, si riprende dalla prima pagina'() {
    const v = await visitor({ game: at('giorno: discussione') });
    await v.page.close();
    const page = await v.context.newPage();
    await page.goto(v.s.base);
    await page.getByRole('button', { name: /Riprendi/ }).first().click();
    await page.locator('.screen.game').waitFor();
    check(this.name, (await present(page)).day.step === 'discussione');
    return v;
  },
  async 'con due schede aperte quella rimasta indietro non cancella le mosse dell’altra'() {
    const v = await visitor({ game: at('mattina') });
    const other = await v.context.newPage();
    await other.goto(v.s.base);
    await v.page.bringToFront();
    await v.page.waitForTimeout(500);
    for (let i = 0; i < 12 && (await present(v.page)).phase === 'mattina'; i++) {
      if (await next(v.page).isEnabled()) await next(v.page).click();
      await v.page.waitForTimeout(450);
    }
    const moved = await present(v.page);
    await other.bringToFront();
    await other.waitForTimeout(300);
    await other.getByRole('button', { name: /Riprendi/ }).first().click();
    await other.locator('.screen.game').waitFor();
    const text = await screen(other);
    check('la scheda di prima è andata avanti', moved.phase === 'giorno', moved.phase);
    check(this.name, JSON.stringify(await present(other)) === JSON.stringify(moved) && text === (await screen(v.page)), text.slice(0, 80));
    return v;
  },
  async 'senza rete l’assistente si apre, riprende la partita e mostra regole, carte e PDF'() {
    const v = await visitor({ worker: 'allow', game: at('notte: veggente') });
    await v.page.evaluate(() => navigator.serviceWorker.ready);
    await v.page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await v.context.setOffline(true);
    v.s.close();
    const lost = [];
    v.page.on('requestfailed', (r) => r.url().startsWith(v.s.base) && lost.push(r.url().replace(v.s.base, '')));
    await v.page.reload();
    check(this.name, (await screen(v.page)).length > 20 && (await present(v.page)).nightStep === 'veggente');
    for (const tab of ['Guida', 'Storico', 'Opzioni']) await v.page.locator('.bottomnav button', { hasText: tab }).click().then(() => screen(v.page));
    const broken = await v.page.evaluate(() => [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src));
    check('nessuna immagine e nessun file mancante senza rete', !broken.length && !lost.length, [...broken, ...lost].join(' '));
    const pdf = await v.page.evaluate((u) => fetch(u).then((r) => [r.status, r.headers.get('content-type')]).catch((e) => [String(e)]), `${v.s.base}regole-lupus.pdf`);
    check('il PDF delle regole si apre senza rete', pdf[0] === 200 && /pdf/.test(pdf[1]), pdf.join(' '));
    return v;
  },
  async 'l’app si aggiorna a partita in corso e riprende dallo stesso punto'() {
    const v = await visitor({ worker: 'allow', game: at('giorno: voto') });
    await v.page.evaluate(() => navigator.serviceWorker.ready);
    await v.page.waitForFunction(() => !!navigator.serviceWorker.controller);
    // Una visita dopo l'installazione, come chi ha l'app da ieri.
    await v.page.reload();
    await screen(v.page);
    await v.page.locator('.grid .pbtn').nth(1).click();
    await v.page.waitForTimeout(500);
    await v.page.locator('.actionbar .btn.primary').click();
    const before = [await saved(v.page), await screen(v.page)];
    v.s.version = 2;
    await v.page.evaluate(async () => void (await navigator.serviceWorker.getRegistration()).update());
    await v.page.waitForSelector('meta[name=versione][content="2"]', { state: 'attached', timeout: 20000 });
    const after = [await saved(v.page), await screen(v.page)];
    check(this.name, before[0] === after[0] && before[1] === after[1], after[1].slice(0, 120));
    const caches = await v.page.evaluate(async () => (await window.caches.keys()).filter((k) => k.includes('precache')).length);
    check('resta una sola copia dell’app in memoria', caches === 1, caches);
    return v;
  },
  async 'backup: esportato, cancellato e importato due volte, lo storico è quello di prima'() {
    const v = await visitor({ game: at('fine') });
    const tab = () => v.page.locator('.bottomnav button', { hasText: 'Storico' }).click();
    await screen(v.page);
    await v.page.waitForTimeout(300);
    await tab();
    const rows = v.page.locator('.game-row');
    await rows.first().waitFor();
    const flat = (text) => text.replace(/Importat[^\n]*/, '').replace(/\n+/g, '\n');
    const before = flat(await screen(v.page));
    await v.page.evaluate(() => (navigator.canShare = () => false));
    const [file] = await Promise.all([v.page.waitForEvent('download'), v.page.getByRole('button', { name: /Esporta/ }).click()]);
    const path = await file.path();
    await v.page.getByRole('button', { name: 'Cancella tutto lo storico' }).click();
    await rows.first().waitFor({ state: 'detached' });
    await v.page.reload();
    await screen(v.page);
    await tab();
    check('la partita eliminata non torna ricaricando', (await rows.count()) === 0);
    for (let i = 0; i < 2; i++) {
      await v.page.locator('input[type=file]').setInputFiles(path);
      await v.page.getByText('Importata 1 partita').waitFor();
    }
    const after = flat(await screen(v.page));
    const differs = after.split('\n').findIndex((l, i) => l !== before.split('\n')[i]);
    check(this.name, after === before, JSON.stringify([before.split('\n').slice(differs, differs + 3), after.split('\n').slice(differs, differs + 3)]));
    await v.page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('non è json') });
    await v.page.getByText('Import non riuscito').waitFor();
    check('un file sbagliato si rifiuta in italiano', /non è un backup/.test(await screen(v.page)));
    return v;
  },
};
await Promise.all(Object.entries(SCENARIOS).filter(([name]) => name.includes(o.solo)).map(async ([name, run]) => {
  try {
    const v = await run.call({ name });
    if (v.errors.length) check(`${name}: errori`, false, v.errors.join(' '));
    await v.close();
  } catch (e) {
    check(name, false, e.message.split('\n').slice(0, 4).join(' '));
  }
}));
await browser.close();
process.exit(failed ? 1 : 0);
