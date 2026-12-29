// Uscita dalla stanza con la rete buona, muta o assente, su Chromium.
//   node scripts/qa/uscita.mjs --base http://127.0.0.1:8787
import { parseArgs } from 'node:util';
import { createRequire } from 'node:module';
import { Player, createRoom, localBase, sleep } from './client.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const { values: o } = parseArgs({ options: { base: { type: 'string', default: 'http://127.0.0.1:8787' } } });
const base = localBase(o.base);
const browser = await chromium.launch();
let failed = 0;
const check = (what, ok, info = '') => {
  if (!ok) failed++;
  console.log(ok ? 'ok' : 'NO', what, ok ? '' : info);
};

/** Una stanza con un'altra persona collegata, e la pagina di chi esce. `net.mute`: il server non risponde più. */
async function table(alone = false) {
  const code = await createRoom(base);
  const other = alone ? null : await new Player(base, code, 'Altra').connect();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const net = { mute: false, left: 0 };
  await page.routeWebSocket(/\/api\/stanza\//, (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((m) => {
      if (String(m).includes('"leave"')) net.left++;
      if (!net.mute) server.send(m);
    });
    server.onMessage((m) => { if (!net.mute) ws.send(m); });
  });
  await page.goto(`${base}/?s=${code}`);
  await page.getByLabel('Il tuo nome').fill('Esce');
  await page.getByRole('button', { name: 'Entra', exact: true }).click();
  await page.locator('.lobby').waitFor();
  const here = () => other.view.members.some((m) => m.name === 'Esce');
  return { code, other, page, context, net, errors, here, exit: page.locator('.lobby > .actionbar .btn.ghost') };
}
const home = (page) => page.locator('.online-home, .home-form').first().waitFor();

const scenarios = {
  async 'rete buona: esce alla conferma, senza schermate di attesa'() {
    const t = await table();
    await t.exit.click();
    await home(t.page);
    await t.other.until(() => !t.here(), 3000, 'uscita');
    check(this.name, t.net.left === 1 && !t.errors.length, JSON.stringify([t.net, t.errors]));
    return t;
  },
  async 'il server tace: lo dice, si può restare e la stanza è ancora lì'() {
    const t = await table();
    t.net.mute = true;
    await t.exit.click();
    check('niente uscita finta', await t.page.locator('.lobby').isVisible());
    await t.page.getByText('Uscita non confermata').waitFor();
    check('per gli altri è ancora al tavolo', t.here());
    await t.page.getByRole('button', { name: 'Resta nella stanza' }).click();
    t.net.mute = false;
    await t.page.locator('.lobby').waitFor();
    await sleep(600);
    check(this.name, t.here() && !t.errors.length);
    return t;
  },
  async 'il server tace, poi risponde: con «Riprova adesso» si esce davvero'() {
    const t = await table();
    t.net.mute = true;
    await t.exit.click();
    await t.page.getByText('Uscita non confermata').waitFor();
    t.net.mute = false;
    await t.page.getByRole('button', { name: 'Riprova adesso' }).click();
    await home(t.page);
    await t.other.until(() => !t.here(), 3000, 'uscita');
    check(this.name, !t.errors.length);
    return t;
  },
  async 'senza rete: lo dice subito, e quando torna esce da solo'() {
    const t = await table();
    t.net.mute = true;
    await t.context.setOffline(true);
    await t.page.getByText('Riconnessione in corso').waitFor();
    await t.exit.click();
    await t.page.getByText('Uscita non confermata').waitFor({ timeout: 1500 });
    t.net.mute = false;
    await t.context.setOffline(false);
    await home(t.page);
    await t.other.until(() => !t.here(), 5000, 'uscita');
    check(this.name, !t.errors.length);
    return t;
  },
  async 'chiude senza aspettare e poi rientra: la vecchia uscita non lo manda fuori'() {
    const t = await table();
    t.net.mute = true;
    await t.exit.click();
    await t.page.getByRole('button', { name: 'Chiudi senza aspettare' }).click();
    await home(t.page);
    t.net.mute = false;
    await t.page.getByRole('button', { name: `Torna nella stanza ${t.code}` }).click();
    await t.page.locator('.lobby').waitFor();
    await sleep(1500);
    check(this.name, (await t.page.locator('.lobby').isVisible()) && t.here() && !t.errors.length);
    return t;
  },
  async 'ultima persona: esce e la stanza non si propone più'() {
    const t = await table(true);
    await t.exit.click();
    await t.page.getByRole('dialog').getByRole('button', { name: /^Esci/ }).click();
    await home(t.page);
    check(this.name, (await t.page.getByRole('button', { name: /Torna nella stanza/ }).count()) === 0 && !t.errors.length);
    return t;
  },
};
await Promise.all(Object.entries(scenarios).map(async ([name, run]) => {
  try {
    const t = await run.call({ name });
    t.other?.close();
    await t.context.close();
  } catch (e) {
    check(name, false, e.message.split('\n')[0]);
  }
}));
await browser.close();
process.exit(failed ? 1 : 0);
