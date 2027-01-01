// Ogni schermata dell'assistente nei tre universi, con 30 giocatori dai nomi difficili, su telefoni piccoli e grandi,
// in orizzontale e con l'ingrandimento al 200%.
//   npm run build && node scripts/qa/interfaccia.mjs [--universo pirati] [--parte preparazione] [--foto cartella]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { runnerImport } from 'vite';
import { contrast, inspect, modal } from './controlli.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const { values: o } = parseArgs({ options: { cartella: { type: 'string', default: 'dist' }, percorso: { type: 'string', default: '/lupus-narratore/' }, universo: { type: 'string', default: '' }, foto: { type: 'string', default: '' }, misure: { type: 'string', default: '' }, parte: { type: 'string', default: '' } } });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.m4a': 'audio/mp4', '.pdf': 'application/pdf', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(o.percorso.length) || 'index.html';
  try {
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(await readFile(join(o.cartella, path)));
  } catch {
    res.writeHead(404).end();
  }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}${o.percorso}`;
if (o.foto) mkdirSync(o.foto, { recursive: true });
const { module: logic } = await runnerImport('./src/logic/index.ts', { configFile: false });

const SIZES = o.misure ? o.misure.split(',').map((s) => s.split('x').map(Number)) : [[320, 568], [390, 844], [844, 390], [683, 384], [1366, 768]];
/** Per le schermate senza molte varianti bastano la più stretta, la più comune e quella orizzontale. */
const SOME = [[320, 568], [390, 844], [844, 390]];
const NAMES = Array.from({ length: 30 }, (_, i) => [`WWWWWWWWWWWWWWWWWWWWWW${String(i).padStart(2, '0')}`, `Maria Antonietta ${i}`, `🐺👨‍👩‍👧‍👦 Zoë ${i}`, `Al${i}`, `Ġørgé-Ñandú d’Ü ${i}`][i % 5]);
function moments(universe) {
  const seen = new Map();
  for (let seed = 1; seed <= 60 && seen.size < 23; seed++) {
    let x = seed;
    const rand = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const extras = [...logic.EXTRA_ROLES, 'fantasma'];
    const roles = Object.entries(logic.compositionFor(30, 5, extras)).flatMap(([role, n]) => Array(n).fill(role));
    let g = logic.createGame({ players: roles.map((role, i) => ({ name: NAMES[i], role })), wolves: 5, extras, seed, id: `vista-${seed}`, universe, now: '2026-01-01T09:00:00Z' });
    for (let i = 0; i < 1500 && g.phase !== 'fine'; i++) {
      const key = g.phase === 'notte' ? `notte-${g.nightStep}` : g.phase === 'giorno' ? `giorno-${g.day.step}${g.day.round > 1 ? '-ballottaggio' : ''}` : logic.needsCoinDecision(g) ? 'mattina-monete' : 'mattina';
      if (!seen.has(key)) seen.set(key, g);
      const vote = () => ({ type: 'DAY_VOTES', votes: Object.fromEntries(logic.dayVoters(g).map((p) => [p.id, rand() < 0.1 ? null : logic.randomVote(g, p.id, rand)])) });
      const move = logic.randomMove(g, rand) ?? (key.startsWith('giorno-voto') ? vote() : { type: 'NEXT' });
      if (!logic.validateAction(g, move)) g = logic.gameReducer(g, move);
    }
    if (g.phase === 'fine' && !seen.has(`fine-${g.winner}`)) seen.set(`fine-${g.winner}`, g);
  }
  return seen;
}

const browser = await chromium.launch();
const problems = new Map();
let views = 0;
async function look(page, where, universe, { sizes = SIZES, colors = true } = {}) {
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(60);
    views++;
    const found = [...(await inspect(page)), ...(colors && w === 390 ? await contrast(page) : [])];
    for (const what of found) {
      const key = what.replace(/\d+[–>×]\d+$/, '');
      const at = problems.get(key) ?? [];
      at.push(`${universe} ${where} ${w}×${h}`);
      problems.set(key, at);
    }
    if (o.foto) await page.screenshot({ path: `${o.foto}/${universe}-${where}-${w}x${h}.png` });
  }
}
const GAME = 'lupus.partita.v1';
async function universe(u) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await context.route(/workers\.dev/, (r) => r.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const note = (what) => problems.set(what, [...(problems.get(what) ?? []), u]);
  page.on('pageerror', (e) => note(`errore: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && note(`console: ${m.text()}`));
  page.on('dialog', (d) => d.accept());
  await page.goto(base);
  await page.evaluate(([names, un]) => {
    localStorage.setItem('lupus.rubrica.v1', JSON.stringify(names));
    localStorage.setItem('lupus.impostazioni.v1', JSON.stringify({ universe: un, wakeLock: false }));
  }, [NAMES, u]);
  await page.reload();
  await page.locator('.main .screen:visible').first().waitFor();
  await look(page, 'home', u);
  const add = (what, where) => problems.set(what, [...(problems.get(what) ?? []), `${u} ${where}`]);
  const press = (name) => page.locator('.screen:visible').getByRole('button', { name }).first().click();

  // Preparazione: nomi, ruoli, carte.
  await page.setViewportSize({ width: 390, height: 844 });
  await press('Nuova partita');
  for (const chip of await page.locator('.chips .chip').all()) await chip.click();
  await look(page, 'preparazione-nomi', u, { sizes: SOME });
  await press('Avanti');
  for (const card of await page.locator('.extra-card').all()) if ((await card.isEnabled()) && (await card.getAttribute('aria-pressed')) === 'false') await card.click();
  await look(page, 'preparazione-modo', u, { sizes: SOME });
  await press(/Avanti|Assegna|Scegli/);
  await page.waitForTimeout(200);
  await look(page, 'preparazione-ruoli', u, { sizes: SOME });

  const put = async (g) => {
    await page.evaluate(([k, game]) => {
      localStorage.setItem(k, JSON.stringify({ steps: [], present: game }));
      sessionStorage.setItem('lupus.inGame', '1');
    }, [GAME, g]);
    await page.reload();
    await page.locator('.main .screen:visible').first().waitFor();
  };
  const found = moments(u);
  const tables = o.parte === 'preparazione' ? [...found].slice(-1) : [...found];
  for (const [key, g] of tables) {
    await put(g);
    if (o.parte === 'preparazione') continue;
    await look(page, key, u);
    // Il resoconto finale: le carte di tutti, e una notte o un giorno alla volta.
    if (key.startsWith('fine-')) {
      await page.getByRole('button', { name: 'Notti e giorni' }).click();
      await look(page, `${key}-notti`, u);
      await page.locator('.moment').last().click();
      await look(page, `${key}-ultimo`, u, { sizes: SOME });
    }
    // La conferma ripete il nome scelto: si prova con il più lungo e con un altro.
    const names = page.locator('.main .screen:visible .grid .pbtn:enabled:not([aria-disabled=true])');
    if (!/^(notte|giorno-voto|mattina-monete)/.test(key) || !(await names.count())) continue;
    await names.filter({ hasText: 'WWWW' }).or(names).first().click();
    await look(page, `${key}-scelta`, u, { sizes: SOME });
    await names.last().click();
    await look(page, `${key}-scelta2`, u, { sizes: SOME });
  }
  const tabs = await page.locator('.bottomnav button').allInnerTexts();
  for (const tab of tabs) {
    await page.locator('.bottomnav button', { hasText: tab.trim() }).click();
    await page.waitForTimeout(150);
    await look(page, `scheda-${tab.trim()}`, u);
  }
  // Le tre schede della guida, chiuse e con ogni dettaglio aperto, poi la ricerca.
  await page.locator('.bottomnav button', { hasText: 'Regole' }).click();
  for (const name of ['Regolamento', 'Ruoli', 'FAQ']) {
    await page.locator('.manual-tabs button', { hasText: name }).click();
    await look(page, `guida-${name}`, u);
    await page.evaluate(() => document.querySelectorAll('.manual details').forEach((d) => (d.open = true)));
    await look(page, `guida-${name}-aperta`, u, { sizes: SOME });
  }
  await page.getByRole('searchbox').fill('lupo');
  await look(page, 'guida-ricerca', u, { sizes: SOME });
  // Finestre: racconto (di una partita lunga), schermo coperto.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.bottomnav button', { hasText: 'Storico' }).click();
  await page.locator('.game-row-head').first().click();
  await look(page, 'storico-aperto', u, { sizes: SOME });
  const story = page.getByRole('button', { name: 'Racconto' }).first();
  for (const w of await modal(page, story)) add(`racconto: ${w}`, 'storico');
  await story.click();
  await page.waitForTimeout(700);
  await look(page, 'racconto', u, { sizes: SOME });
  await page.keyboard.press('Escape');
  const cover = page.getByRole('button', { name: /Copri/ }).first();
  for (const w of await modal(page, cover, { esc: false, close: 'Torna all’app' })) add(`schermo coperto: ${w}`, 'partita');
  await context.close();
  return found.size;
}
const started = Date.now();
const counts = await Promise.all((o.universo ? [o.universo] : logic.UNIVERSE_IDS).map(universe));
await browser.close();
server.close();
console.log(`${views} viste controllate (${counts.join(', ')} momenti di gioco per universo) in ${Math.round((Date.now() - started) / 1000)} s`);
for (const [what, where] of [...problems].sort((a, b) => b[1].length - a[1].length)) console.log('NO', what, `— ${where.length} volte, es. ${where.slice(0, 2).join('; ')}`);
process.exit(problems.size ? 1 : 0);
