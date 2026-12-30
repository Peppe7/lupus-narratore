// Controllo delle schermate online con Chromium: finestre, ballottaggio e nomi con 30 giocatori dai nomi lunghi.
//   node scripts/qa/schermate.mjs --base http://127.0.0.1:8787 --cartella /percorso/immagini
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { Player, createRoom, localBase, momentOf, sleep } from './client.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const { values: o } = parseArgs({ options: { base: { type: 'string', default: 'http://127.0.0.1:8787' }, cartella: { type: 'string', default: 'schermate' }, foto: { type: 'string', default: '' }, scala: { type: 'string', default: '1' } } });
const base = localBase(o.base);
mkdirSync(o.cartella, { recursive: true });
/** Prende l'immagine di queste misure soltanto. */
const photos = o.foto.split(',').filter(Boolean);

export const SIZES = [
  [320, 568], [360, 640], [375, 667], [390, 844], [414, 896], [430, 932], [768, 1024], [1366, 768], [1920, 1080],
  [844, 390], [667, 375],
  // Ingrandimento del browser al 200% su un portatile 1366×768.
  [683, 384],
];
/** 24 caratteri senza spazi, diversi solo in fondo: il caso peggiore per andare a capo. */
export const longName = (i) => `WWWWWWWWWWWWWWWWWWWWWW${String(i).padStart(2, '0')}`;

const results = [];
const note = (what, size, ok, detail) => {
  results.push({ prova: what, misura: size, esito: ok ? 'ok' : 'NO', dettaglio: detail });
  if (!ok) console.log('NO', what, size, JSON.stringify(detail));
};

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block', deviceScaleFactor: Number(o.scala) });
const errors = [];
const page = await context.newPage();
page.setDefaultTimeout(8000);
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const code = await createRoom(base);
const token = crypto.randomUUID();
await page.addInitScript(([c, name, t]) => {
  localStorage.setItem('lupus.online.token', t);
  localStorage.setItem('lupus.online.nome', name);
  localStorage.setItem('lupus.online.ultima', JSON.stringify({ code: c, at: Date.now() }));
  localStorage.setItem('lupus.online.audio', JSON.stringify({ music: false, sounds: false, voice: false, muted: true }));
}, [code, longName(1), token]);
await page.goto(`${base}/?s=${code}`);
await page.waitForSelector('.lobby');
const others = [];
await Promise.all(Array.from({ length: 29 }, async (_, i) => { others[i] = await new Player(base, code, longName(i + 2), { seed: i + 1 }).connect(); }));

const shot = async (name, w, h) => {
  if (photos.includes(`${w}x${h}`)) await page.screenshot({ path: `${o.cartella}/${name}-${w}x${h}.png` });
};
/** Ogni pulsante della finestra si raggiunge (scorrendo, se serve), sta tutto nello schermo e riceve il tocco. */
const reachable = () => page.evaluate(async () => {
  const sheet = document.querySelector('.restart-sheet');
  const box = sheet.getBoundingClientRect();
  const out = { finestra: [Math.round(box.left), Math.round(box.top), Math.round(box.right), Math.round(box.bottom)], fuori: [], larghezza: innerWidth, altezza: innerHeight };
  if (box.left < 0 || box.right > innerWidth + 0.5) out.fuori.push('finestra');
  for (const b of [sheet.querySelector('h2'), ...sheet.querySelectorAll('button')]) {
    b.scrollIntoView({ block: 'nearest' });
    await new Promise((r) => requestAnimationFrame(r));
    const r = b.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5 || !(hit && (b === hit || b.contains(hit)))) out.fuori.push(b.textContent.trim().slice(0, 30));
  }
  sheet.scrollTop = 0;
  return out;
});
const overflow = () => page.evaluate(() => {
  const main = document.querySelector('.main');
  return main.scrollWidth - main.clientWidth;
});

const press = (label) => page.evaluate((l) => [...document.querySelectorAll('.seg-btn')].find((b) => b.textContent.includes(l)).click(), label);
/** Un'altra schermata della sala: appena aperta ignora i tocchi per un attimo. */
const step = async (name) => {
  await page.locator('.lobby-steps button', { hasText: name }).click();
  await sleep(500);
};
const host = others[0];
const ready = () => page.waitForFunction(() => { const b = document.querySelector('.actionbar .btn.primary'); return b && !b.disabled; });

// 1. Finestra di chi manca: 28 persone scollegate con il nome più largo possibile.
await step('Narra');
await press('Automatico');
await host.until((v) => v.config.mode === 'auto');
await step('Avvio');
await ready();
for (const p of others.slice(1)) p.close();
await page.waitForFunction(() => document.querySelectorAll('.members li.away').length === 28);
await page.click('.actionbar .btn.primary');
await page.waitForSelector('.restart-sheet');
for (const [w, h] of SIZES) {
  await page.setViewportSize({ width: w, height: h });
  await sleep(80);
  await shot('assenti', w, h);
  const r = await reachable();
  note('finestra assenti', `${w}x${h}`, r.fuori.length === 0, r);
}
await page.keyboard.press('Escape');
for (const [w, h] of SIZES) {
  await page.setViewportSize({ width: w, height: h });
  const over = await overflow();
  note('sala senza scorrimento laterale', `${w}x${h}`, over <= 0, { over });
}
await Promise.all(others.slice(1).map((p) => p.connect()));

// 2. Ballottaggio fra tutti: ognuno vota la persona accanto e si finisce tutti alla pari.
await page.setViewportSize({ width: 390, height: 844 });
await step('Gioco');
await press('Classica');
await step('Avvio');
host.send({ t: 'config', config: { minutes: 20, relaxed: true } });
await host.until((v) => v.config.coins === false);
// La stessa persona della pagina, da una seconda scheda: fa le mosse al suo posto.
const twin = await new Player(base, code, longName(1), { seed: 99, token }).connect();
await ready();
await page.click('.actionbar .btn.primary');
await host.until((v) => !!v.game, 20000, 'inizio');
const table = [twin, ...others];
// Il narratore automatico ha i suoi tempi: una notte senza ruoli in più dura circa un minuto e mezzo.
const go = async (pred) => {
  for (let i = 0; i < 6000 && !pred(host.view.game); i++) {
    for (const p of table) p.act();
    await sleep(40);
  }
  if (!pred(host.view.game)) throw new Error('Momento non raggiunto: ' + momentOf(host.view.game));
};
const day = (step) => (g) => g.phase === 'giorno' && g.day.step === step;
await go(day('discussione'));
await page.waitForSelector('.t-main');
await sleep(150);
const names = async (step) => {
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    await sleep(80);
    await shot(step, w, h);
    const over = await overflow();
    note(`${step} senza scorrimento laterale`, `${w}x${h}`, over <= 0, { over });
    if (w >= 960) {
      // Nella colonna laterale ogni nome si legge per intero.
      const cut = await page.evaluate(() => [...document.querySelectorAll('.ro-name')].filter((x) => x.scrollWidth > x.clientWidth + 1).length);
      note('nomi interi nella colonna laterale', `${w}x${h}`, cut === 0, { tagliati: cut });
    }
  }
};
await names('discussione');
for (const p of table) p.act();
await host.until(day('voto') && ((v) => v.game.day?.step === 'voto'), 8000, 'voto');
await Promise.all(table.map((p) => p.until((v) => v.game.day?.step === 'voto')));
const living = host.view.game.players.filter((p) => p.alive).map((p) => p.id);
for (const p of table) {
  const { task, me } = p.view;
  if (task?.k === 'vote') p.send({ t: 'vote', target: living[(living.indexOf(me.pid) + 1) % living.length], turn: p.view.game.turn });
}
await host.until((v) => v.game.day?.round === 2, 8000, 'ballottaggio');
// Si vota quando la voce ha finito.
await page.locator('.t-main .grid .pbtn').first().waitFor({ timeout: 60_000 });
await sleep(200);
for (const [w, h] of SIZES) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => { document.querySelector('.main').scrollTop = 0; });
  await sleep(80);
  await shot('ballottaggio', w, h);
  const r = await page.evaluate(() => {
    const top = (s) => { const x = document.querySelector(s); return x ? Math.round(x.getBoundingClientRect().top) : null; };
    const say = document.querySelector('.phrase')?.getBoundingClientRect();
    const h3 = [...document.querySelectorAll('.t-main h3')].find((x) => x.textContent.includes('Ballottaggio'));
    return { frase: Math.round(say?.height ?? 0), titolo: h3 ? Math.round(h3.getBoundingClientRect().top) : null, primoNome: top('.t-main .grid .pbtn'), schermo: innerHeight };
  });
  // I nomi da votare cominciano entro una schermata; con i nomi più larghi possibili, sui telefoni piccoli basta un gesto (un quarto
  // di schermata in più), in orizzontale una schermata.
  note('ballottaggio: si vota subito', `${w}x${h}`, r.primoNome !== null && r.primoNome < r.schermo * (h < 600 ? 2 : h < 700 ? 1.25 : 1), r);
  note('ballottaggio senza scorrimento laterale', `${w}x${h}`, (await overflow()) <= 0, {});
}

const summary = { stanza: code, prove: results.length, fallite: results.filter((r) => r.esito !== 'ok').length, errori_console: [...new Set(errors)] };
writeFileSync(`${o.cartella}/esito.json`, JSON.stringify({ summary, results }, null, 2));
console.log(JSON.stringify(summary));
for (const p of others) p.close();
await browser.close();
process.exit(summary.fallite || summary.errori_console.length ? 1 : 0);
