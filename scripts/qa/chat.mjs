// La chat dei lupi oltre i 60 messaggi: l'ultimo resta in vista, e chi rilegge quelli di prima non viene spostato.
//   node scripts/qa/chat.mjs --base http://127.0.0.1:8787
import { parseArgs } from 'node:util';
import { createRequire } from 'node:module';
import { Player, createRoom, localBase, sleep } from './client.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const { values: o } = parseArgs({ options: { base: { type: 'string', default: 'http://127.0.0.1:8787' }, foto: { type: 'string' } } });
const base = localBase(o.base);
let failed = 0;
const check = (what, ok, info = '') => {
  if (!ok) failed++;
  console.log(ok ? 'ok' : 'NO', what, ok ? '' : info);
};

const code = await createRoom(base);
const people = [];
for (let i = 0; i < 9; i++) people.push(await new Player(base, code, i ? `Persona ${i}` : 'Narra').connect());
const [narrator] = people;
narrator.send({ t: 'config', config: { mode: 'remoto', wolves: 2, coins: false } });
narrator.send({ t: 'narrator', id: narrator.view.me.id });
await narrator.until((v) => v.members.some((m) => m.narrator), 5000, 'narratore');
narrator.send({ t: 'start' });
await narrator.until((v) => v.game, 5000, 'inizio');
narrator.send({ t: 'next', turn: narrator.view.game.turn });
await narrator.until((v) => v.game.nightStep === 'lupi', 20_000, 'lupi');
const isWolf = (p) => p.view.task?.k === 'wolves';
for (let i = 0; i < 100 && people.filter(isWolf).length < 2; i++) await sleep(200);
const [mine, other] = people.filter(isWolf);

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(([token, name]) => {
  localStorage.setItem('lupus.online.token', token);
  localStorage.setItem('lupus.online.nome', name);
}, [mine.token, mine.name]);
await page.goto(`${base}/?s=${code}`);
const enter = page.getByRole('button', { name: 'Entra', exact: true });
await enter.or(page.locator('.wolf-chat')).first().waitFor();
if (await enter.isVisible()) await enter.click();
await page.locator('.wolf-chat').waitFor();

let sent = 0;
const say = async (n, long = false) => {
  for (let i = 0; i < n; i++) {
    other.send({ t: 'wolfChat', text: `Messaggio numero ${++sent}${long ? ' '.padEnd(120, 'x ') : ''}` });
    await sleep(25);
  }
  await page.getByText(new RegExp(`Messaggio numero ${sent}( |$)`)).waitFor();
  await sleep(150);
};
const list = page.locator('.wolf-chat ul');
/** Il primo e l'ultimo messaggio in vista, e dove sta il primo. */
const seen = () => list.evaluate((ul) => {
  const box = ul.getBoundingClientRect();
  const on = [...ul.children].filter((li) => li.getBoundingClientRect().bottom > box.top + 1 && li.getBoundingClientRect().top < box.bottom - 1);
  return { count: ul.children.length, first: on[0].innerText.split('\n').at(-1), last: on.at(-1).innerText.split('\n').at(-1), top: Math.round(on[0].getBoundingClientRect().top - box.top), bottom: Math.round(ul.scrollHeight - ul.scrollTop - ul.clientHeight) };
});

await say(60);
let s = await seen();
check('60 messaggi: si vede l’ultimo', s.count === 60 && s.last === 'Messaggio numero 60', JSON.stringify(s));
// Messaggi più alti di quelli che escono dall'elenco: se la lista non scorre, l'ultimo resta fuori.
await say(5, true);
s = await seen();
check('65 messaggi, gli ultimi lunghi: si vede ancora l’ultimo', s.count === 60 && s.last.startsWith('Messaggio numero 65') && s.bottom <= 1, JSON.stringify(s));
await list.evaluate((ul) => (ul.scrollTop = ul.scrollHeight / 2));
await sleep(150);
const before = await seen();
await say(5);
s = await seen();
check('chi rilegge i messaggi di prima resta dov’era', s.first === before.first && Math.abs(s.top - before.top) <= 1, JSON.stringify([before, s]));
if (o.foto) await page.screenshot({ path: o.foto });
await page.getByLabel('Scrivi al branco').fill('Scrivo io');
await page.getByRole('button', { name: 'Invia' }).click();
await page.getByText('Scrivo io', { exact: true }).waitFor({ timeout: 4000 }).catch(() => {});
await sleep(150);
check('il tocco su «Invia» manda il messaggio e si può continuare a scrivere', await page.getByLabel('Scrivi al branco').evaluate((x) => x.value === '' && document.activeElement === x));
s = await seen();
check('scrivendo si torna in fondo', s.last === 'Scrivo io', JSON.stringify(s));
check('nessun errore nella pagina', !errors.length, errors.join(' '));
await browser.close();
people.forEach((p) => p.close());
process.exit(failed ? 1 : 0);
