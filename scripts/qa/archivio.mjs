// L'app si apre e si gioca anche se il telefono non lascia salvare niente, è pieno o ha dati rovinati.
//   node scripts/qa/archivio.mjs --base http://127.0.0.1:8787 [--foto cartella]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { Player, createRoom, localBase } from './client.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const { values: o } = parseArgs({ options: { base: { type: 'string', default: 'http://127.0.0.1:8787' }, foto: { type: 'string' } } });
const base = localBase(o.base);
if (o.foto) mkdirSync(o.foto, { recursive: true });

const block = () => {
  for (const k of ['localStorage', 'sessionStorage'])
    Object.defineProperty(window, k, { configurable: true, get() { throw new DOMException('Accesso negato', 'SecurityError'); } });
};
const full = () => {
  Storage.prototype.setItem = function () { throw new DOMException('Spazio finito', 'QuotaExceededError'); };
};
const KEYS = ['lupus.partita.v1', 'lupus.rubrica.v1', 'lupus.impostazioni.v1', 'lupus.preparazione.v1', 'lupus.archiviate.v1', 'lupus.voti.v1', 'lupus.online.token', 'lupus.online.nome', 'lupus.online.ultima', 'lupus.online.audio', 'lupus.superadmin', 'lupus.manutenzione'];
const fill = (value) => `(() => { if (sessionStorage.getItem('qa')) return; sessionStorage.setItem('qa', '1'); sessionStorage.setItem('lupus.timer.v1', ${JSON.stringify(value)}); sessionStorage.setItem('lupus.inGame', ${JSON.stringify(value)}); for (const k of ${JSON.stringify(KEYS)}) localStorage.setItem(k, ${JSON.stringify(value)}); })()`;
const CASES = {
  normale: null,
  'accesso negato': block,
  'spazio finito': full,
  'JSON troncato': fill('{"present":{"vers'),
  'tipo sbagliato: numero': fill('7'),
  'tipo sbagliato: elenco': fill('[null,{"a":1}]'),
  'tipo sbagliato: oggetto': fill('{"present":{"version":2},"extras":3,"timerMinutes":"x","musicVolume":null,"code":{}}'),
  'solo null': fill('null'),
};
const browser = await chromium.launch();
let failed = 0;
const rows = await Promise.all(Object.entries(CASES).map(async ([name, setup]) => {
  const out = [];
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', deviceScaleFactor: 2 });
  if (setup) await context.addInitScript(setup);
  for (const path of ['/', '/narratore', '/online', '/online?s=ABCDE']) {
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base + path);
    await page.waitForTimeout(700);
    const text = (await page.evaluate(() => document.querySelector('#root').innerText)).trim();
    let step = 'apertura';
    let ok = text.length > 20 && !errors.length;
    // Sull'assistente si va fino in fondo: partita iniziata e tutte le schede aperte.
    if (ok && path === '/narratore') {
      try {
        step = 'nuova partita';
        await page.getByRole('button', { name: /nuova partita|prepara/i }).first().click();
        await page.getByRole('button', { name: /nomi finti/ }).first().click();
        await page.getByRole('button', { name: /Avanti/ }).click();
        await page.getByRole('button', { name: /Inizia la partita/ }).click();
        await page.waitForSelector('.stage');
        for (const tab of await page.locator('.bottomnav button').all()) {
          step = 'scheda ' + (await tab.innerText());
          await tab.click();
          await page.waitForTimeout(150);
          if ((await page.evaluate(() => document.querySelector('.main').innerText)).trim().length < 10) throw new Error('scheda vuota');
        }
        step = 'avviso salvataggio';
        const warned = /non (salva|si salva|può salvare|permette)|spazio|memoria/i.test(await page.evaluate(() => document.querySelector('.app').innerText));
        out.push(`${name} · avviso ${warned ? 'presente' : 'assente'}`);
        if (o.foto) await page.screenshot({ path: `${o.foto}/archivio-${name.replace(/\W+/g, '-')}.png` });
      } catch (e) {
        ok = false;
        errors.push(e.message.split('\n')[0]);
      }
      ok &&= !errors.length;
    }
    if (!ok) failed++;
    out.push(`${ok ? 'ok' : 'NO'} · ${name} · ${path}${ok ? '' : ` · ${step} · ${[...new Set(errors)].join(' | ') || 'pagina vuota'}`}`);
    await page.close();
  }
  // Online: si entra in una stanza vera, e ricaricando si resta la stessa persona finché la scheda vive.
  if (name === 'accesso negato' || name === 'spazio finito') {
    const code = await createRoom(base);
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    try {
      await page.goto(`${base}/online?s=${code}`);
      await page.getByLabel('Il tuo nome').fill('Ada', { timeout: 3000 });
      await page.getByRole('button', { name: 'Entra' }).click();
      await page.waitForSelector('.lobby');
      const watcher = await new Player(base, code, 'Bea').connect();
      // La connessione cade e riparte: il codice del dispositivo non cambia, e Ada resta una sola.
      await context.setOffline(true);
      await page.waitForTimeout(300);
      await context.setOffline(false);
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await watcher.until((v) => v.members.length === 2 && v.members.every((m) => m.online), 8000, 'rientro');
      out.push(`ok · ${name} · stanza online, rientro con la stessa identità`);
      watcher.close();
    } catch (e) {
      failed++;
      out.push(`NO · ${name} · stanza online · ${e.message.split('\n')[0]}`);
    }
  }
  await context.close();
  return out;
}));
for (const r of rows.flat()) console.log(r);
console.log(failed ? `${failed} casi falliti` : 'Tutti i casi superati');
await browser.close();
process.exit(failed ? 1 : 0);
