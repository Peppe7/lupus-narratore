// Chi gestisce la stanza e il Superadmin, su Chromium: espulsioni, partita terminata, stanza chiusa, pannello, falsa traccia e guida.
// Le credenziali del pannello sono quelle di .dev.vars (SUPERADMIN_USER e SUPERADMIN_PASSWORD), solo sul server locale.
//   npm run build:online && npx wrangler dev --port 8787
//   node scripts/qa/gestione.mjs --base http://127.0.0.1:8787 [--foto cartella]
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { Player, createRoom, localBase, sleep } from './client.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const { values: o } = parseArgs({ options: { base: { type: 'string', default: 'http://127.0.0.1:8787' }, foto: { type: 'string', default: '' } } });
const base = localBase(o.base);
const secrets = Object.fromEntries([...readFileSync('.dev.vars', 'utf8').matchAll(/^(\w+)="?([^"\n]*)"?$/gm)].map((m) => [m[1], m[2]]));
if (o.foto) mkdirSync(o.foto, { recursive: true });
const browser = await chromium.launch();
let failed = 0;
const check = (what, ok, info = '') => {
  if (!ok) failed++;
  console.log(ok ? 'ok' : 'NO', what, ok ? '' : info);
};

async function open(path, size = { width: 390, height: 844 }) {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: o.foto ? 2 : 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + path);
  const photo = (name) => o.foto && page.screenshot({ path: `${o.foto}/${name}.png` });
  const press = (name, exact = true) => page.getByRole('button', { name, exact }).first().click();
  return { page, context, errors, photo, press };
}
async function enter(code, name, size) {
  const t = await open(`/?s=${code}`, size);
  await t.page.getByLabel('Il tuo nome').fill(name);
  await t.press('Entra');
  await t.page.locator('.lobby').waitFor();
  return t;
}
/** La pagina di chi gestisce, più altre persone collegate senza pagina. */
async function table(names, size) {
  const code = await createRoom(base);
  const host = await enter(code, 'Host', size);
  const others = [];
  for (const [i, n] of names.entries()) others.push(await new Player(base, code, n, { seed: i }).connect());
  return { code, host, others };
}
/** Passa a un'altra schermata della sala, e aspetta che un tocco non passi per il doppione di quello prima. */
async function step(t, name) {
  await t.page.locator('.lobby-steps button', { hasText: name }).click();
  await sleep(500);
}
/** I comandi della stanza si aprono una volta e restano aperti. */
async function manage(page, button) {
  const box = page.locator('.room-tools details').first();
  if ((await box.getAttribute('open')) === null) await box.locator('summary').click();
  await page.getByRole('button', { name: button }).click();
}

const scenarios = {
  async 'in sala: niente «Esci», e chi viene tolto lo sa'() {
    const { code, host, others } = await table(['Anna', 'Bea']);
    const guest = await enter(code, 'Ospite');
    check('chi gioca non trova un’uscita', (await guest.page.getByRole('button', { name: /esci/i }).count()) === 0);
    check('chi gioca non chiude la stanza', (await guest.page.getByRole('button', { name: /^(Chiudi stanza|Togli )/ }).count()) === 0);
    await guest.photo('sala-ospite');
    await host.photo('sala-host');
    // Senza falsa traccia: lo vedono tutti.
    const trail = (t) => t.page.getByRole('button', { name: 'Falsa traccia' });
    await step(host, 'Ruoli');
    await trail(guest).waitFor();
    check('chi aspetta segue la schermata di chi gestisce', (await guest.page.locator('.lobby').getAttribute('data-page')) === 'ruoli');
    await trail(host).click();
    await guest.page.waitForFunction(() => [...document.querySelectorAll('.extra-card')].some((b) => /Falsa traccia/.test(b.textContent) && !b.classList.contains('on')));
    await trail(guest).click();
    await sleep(300);
    check('la falsa traccia la cambia solo chi gestisce', others[0].view.config.falseTrail === false && (await trail(host).getAttribute('aria-pressed')) === 'false');
    await trail(host).scrollIntoViewIfNeeded();
    await host.photo('sala-falsa-traccia');
    // Chi aspetta può guardare un'altra schermata da solo, e poi tornare a seguire.
    await step(guest, 'Gioco');
    check('guardare da soli non sposta gli altri', (await host.page.locator('.lobby').getAttribute('data-page')) === 'ruoli' && others[0].view.lobbyPage === 'ruoli');
    await guest.press(/Torna a seguire/, false);
    await trail(guest).waitFor();
    await step(host, 'Gruppo');
    await host.press('Togli Ospite');
    await guest.page.getByText('Sei fuori dalla stanza').waitFor();
    check(this.name, others[0].view.members.length === 3 && !host.errors.length && !guest.errors.length);
    return [host, guest, ...others];
  },
  async 'automatico: l’host espelle, gioca un bot; poi termina e chiude'() {
    const { code, host, others } = await table(['Anna', 'Bea', 'Carlo', 'Dino']);
    const guest = await enter(code, 'Ospite');
    await step(host, 'Avvio');
    await host.press('Distribuisci le carte');
    await guest.page.locator('.mycard').first().waitFor();
    check('chi gioca non trova comandi per uscire o chiudere', (await guest.page.getByRole('button', { name: /esci|termina|espelli|chiudi stanza/i }).count()) === 0 && (await guest.page.getByText('Gestisci stanza').count()) === 0);
    await manage(host.page, 'Espelli un giocatore');
    await host.photo('espelli-elenco');
    await host.page.getByRole('dialog').getByRole('button', { name: 'Ospite' }).click();
    await host.photo('espelli-conferma');
    await host.press('Espelli Ospite');
    await guest.page.getByText('Sei fuori dalla stanza').waitFor();
    await guest.photo('espulso');
    await others[0].until((v) => v.members.some((m) => m.standIn && m.name === 'Ospite (bot)'), 3000, 'bot');
    check('la partita continua', others[0].view.game.phase === 'notte' && others[0].view.game.players.some((p) => p.name === 'Ospite'));
    await host.page.getByText('Ospite non è più in partita').waitFor();
    await host.photo('dopo-espulsione');
    await manage(host.page, 'Termina partita');
    await host.press('Termina per tutti');
    await host.page.locator('.lobby').waitFor();
    check('in sala non restano sostituti', others[0].view.members.every((m) => !m.bot));
    check('dopo una partita si riparte dall’ultima schermata', (await host.page.locator('.lobby').getAttribute('data-page')) === 'avvio');
    await step(host, 'Gruppo');
    await host.press('Chiudi stanza');
    await host.press('Chiudi per tutti');
    await host.page.getByText('Sei fuori dalla stanza').waitFor();
    check(this.name, !host.errors.length && !guest.errors.length, JSON.stringify([host.errors, guest.errors]));
    return [host, guest, ...others];
  },
  async 'al tavolo: chi narra espelle e la partita continua senza la persona'() {
    const { code, host, others } = await table(['Anna', 'Bea', 'Carlo', 'Dino', 'Elia']);
    await step(host, 'Narra');
    await host.press(/Narratore al Tavolo/, false);
    const guest = await enter(code, 'Ospite');
    await host.page.locator('.chip', { hasText: 'Host' }).click();
    await step(host, 'Avvio');
    await host.press('Distribuisci le carte');
    await host.page.locator('.at-table').waitFor();
    await guest.page.locator('.mycard').first().waitFor();
    await manage(host.page, 'Espelli un giocatore');
    // Non un lupo: tolto l'unico, la partita finirebbe subito.
    const who = others.find((p) => p.view.me.role !== 'lupo');
    const stays = others.find((p) => p !== who);
    await host.page.getByRole('dialog').getByRole('button', { name: who.name }).click();
    await host.photo('espelli-tavolo');
    await host.press(`Espelli ${who.name}`);
    await stays.until((v) => v.members.every((m) => m.name !== who.name), 3000, 'espulsione');
    await sleep(200);
    check('chi è espulso lo sa', who.outs.length === 1 || who.closed, JSON.stringify(who.outs));
    const { game, members } = stays.view;
    check('niente bot al tavolo, e la carta resta segreta', members.every((m) => !m.bot) && game.phase === 'notte' && !game.players.find((p) => p.name === who.name).alive && !stays.leaks.size, JSON.stringify([...stays.leaks]));
    await host.photo('tavolo-dopo');
    await manage(host.page, 'Termina partita');
    await host.press('Termina per tutti');
    await host.page.locator('.lobby').waitFor();
    check(this.name, !host.errors.length && !guest.errors.length, JSON.stringify([host.errors, guest.errors]));
    return [host, guest, ...others];
  },
  async 'pannello Superadmin: accesso, elenchi, eliminazioni, manutenzione'() {
    const { code, host, others } = await table(['Anna', 'Bea', 'Carlo']);
    await step(host, 'Avvio');
    await host.press('Distribuisci le carte');
    await host.page.locator('.mycard').first().waitFor();
    const waiting = await createRoom(base);
    const admin = await open('/superadmin');
    const { page } = admin;
    const login = async (user, password) => {
      await page.getByLabel('Nome utente').fill(user);
      await page.getByLabel('Password').fill(password);
      await admin.press('Entra');
    };
    await page.getByLabel('Password').waitFor();
    await admin.photo('superadmin-accesso');
    await login(secrets.SUPERADMIN_USER, 'non è questa');
    await page.getByText('Nome utente o password sbagliati.').waitFor();
    await login(secrets.SUPERADMIN_USER, secrets.SUPERADMIN_PASSWORD);
    const row = (c) => page.locator('.admin-list li', { hasText: c });
    await row(code).waitFor();
    check('stanza in gioco e stanza in attesa', /In gioco/.test(await row(code).innerText()) && /In attesa/.test(await row(waiting).innerText()));
    await admin.photo('superadmin-stanze');
    await admin.press('Partite');
    await row(code).waitFor();
    check('partita in corso', /In corso/.test(await row(code).innerText()));
    await admin.photo('superadmin-partite');
    await row(code).getByRole('button').click();
    await admin.photo('superadmin-conferma');
    await admin.press('Elimina definitivamente');
    await host.page.locator('.lobby').waitFor();
    await page.getByText('1 partita eliminata.').waitFor();
    check('la partita sparisce', (await row(code).count()) === 0);
    await admin.press('Stanze');
    await row(code).getByRole('button').click();
    await admin.press('Elimina definitivamente');
    await host.page.getByText('eliminata da chi gestisce l’app').waitFor();
    await page.getByText('1 stanza eliminata.').waitFor();
    check('la stanza sparisce', (await row(code).count()) === 0 && (await row(waiting).count()) === 1);
    await page.reload();
    await row(waiting).waitFor();
    check('ricaricando si resta dentro, e la pagina non può leggere l’accesso', !(await page.evaluate(() => document.cookie)).includes('lupus_admin'));
    // Una stanza chiusa dall'host non lascia righe nel pannello.
    const brief = await table(['Gino', 'Ada', 'Ugo']);
    await page.reload();
    await row(brief.code).waitFor();
    await step(brief.host, 'Gruppo');
    await brief.host.press('Chiudi stanza');
    await brief.host.press('Chiudi per tutti');
    await brief.host.page.getByText('Sei fuori dalla stanza').waitFor();
    await page.reload();
    await row(waiting).waitFor();
    check('chiusa dall’host, la stanza sparisce anche dal pannello', (await row(brief.code).count()) === 0);
    // Manutenzione: chiusa per gli altri, aperta per il Superadmin.
    page.on('dialog', (d) => void d.accept());
    const guest = await open('/');
    await page.getByRole('switch').click();
    await page.getByText('Accesa:').waitFor();
    await guest.page.reload();
    await guest.page.getByText('App in manutenzione').waitFor();
    await guest.photo('manutenzione');
    await page.goto(`${base}/online`);
    await page.getByLabel('Il tuo nome').fill('Direzione');
    await admin.press('Crea una stanza');
    await page.locator('.lobby').waitFor();
    check('in manutenzione il Superadmin gioca', true);
    await page.goto(`${base}/superadmin`);
    await page.getByRole('switch').click();
    await page.getByText('Spenta:').waitFor();
    await admin.press('Esci');
    await page.getByLabel('Password').waitFor();
    check(this.name, !admin.errors.length && !host.errors.length && (await page.request.get(`${base}/api/superadmin/stanze`)).status() === 401, JSON.stringify(admin.errors));
    return [host, admin, guest, ...others];
  },
  async 'assistente: si toglie un giocatore, e si annulla'() {
    const t = await open('/narratore');
    await t.page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('lupus.impostazioni.v1') ?? '{}');
      localStorage.setItem('lupus.impostazioni.v1', JSON.stringify({ ...s, falseTrail: false }));
    });
    await t.page.reload();
    await t.press(/^(Nuova partita|Prepara)/, false);
    for (const n of ['Anna', 'Bea', 'Carlo', 'Dino', 'Elia', 'Fede']) {
      await t.page.getByPlaceholder(/nome/i).first().fill(n);
      await t.page.keyboard.press('Enter');
    }
    await t.press('Avanti →');
    const trail = t.page.getByRole('button', { name: /ingannare il veggente/ });
    await trail.scrollIntoViewIfNeeded();
    check('la scelta di prima è rimasta', (await trail.getAttribute('aria-pressed')) === 'false');
    await t.photo('assistente-falsa-traccia');
    await t.press(/Conosco già i ruoli/, false);
    for (const [role, name] of [['Lupo', 'Anna'], ['Veggente', 'Bea'], ['Tenente', 'Carlo']]) {
      await t.page.getByRole('radio', { name: new RegExp(`^${role}`) }).click();
      await t.page.getByRole('button', { name: new RegExp(`^${name}:`) }).click();
    }
    await t.press('Gli altri sono contadini');
    await t.press('Inizia la partita');
    const game = () => t.page.evaluate(() => JSON.parse(localStorage.getItem('lupus.partita.v1')).present);
    check('la partita nasce senza falsa traccia', (await game()).settings.falseTrail === false && (await t.page.getByText(/falsa traccia/i).count()) === 0);
    await t.press('Togli un giocatore');
    await t.photo('assistente-togli');
    await t.page.getByRole('dialog').getByRole('button', { name: 'Fede' }).click();
    await t.photo('assistente-togli-conferma');
    await t.press('Togli Fede');
    await t.page.locator('.sheet').waitFor({ state: 'detached' });
    check('chi è tolto è fuori', (await game()).players.find((p) => p.name === 'Fede').gone === true);
    await t.photo('assistente-dopo');
    await t.press('Annulla ultima azione');
    check('annullando rientra', (await game()).players.every((p) => p.alive && !p.gone));
    check(this.name, !t.errors.length, JSON.stringify(t.errors));
    return [t];
  },
  async 'guida: tre schede, ricerca su tutte'() {
    const t = await open('/narratore');
    await t.page.locator('.bottomnav button', { hasText: 'Regole' }).click();
    for (const name of ['Regolamento', 'Ruoli', 'FAQ']) {
      await t.press(name);
      await t.page.waitForTimeout(150);
      await t.photo(`guida-${name.toLowerCase()}`);
    }
    check(this.name, !t.errors.length, JSON.stringify(t.errors));
    return [t];
  },
};
await Promise.all(Object.entries(scenarios).map(async ([name, run]) => {
  try {
    for (const x of await run.call({ name })) await (x.context?.close() ?? x.close());
  } catch (e) {
    check(name, false, e.message.split('\n').slice(0, 3).join(' '));
  }
}));
await sleep(100);
await browser.close();
process.exit(failed ? 1 : 0);
