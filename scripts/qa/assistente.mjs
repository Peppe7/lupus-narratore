// Assistente locale su Chromium, con l'orologio finto: timer abbandonato, doppi tocchi, ricarica, annullamento.
//   npm run build && node scripts/qa/assistente.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { runnerImport } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const { values: o } = parseArgs({ options: { cartella: { type: 'string', default: 'dist' }, percorso: { type: 'string', default: '/lupus-narratore/' } } });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.m4a': 'audio/mp4', '.pdf': 'application/pdf', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(o.percorso.length) || 'index.html';
  try {
    const body = await readFile(join(o.cartella, path));
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}${o.percorso}`;
const browser = await chromium.launch();
let failed = 0;
const check = (what, ok, info = '') => {
  if (!ok) failed++;
  console.log(ok ? 'ok' : 'NO', what, ok ? '' : info);
};

const { module: logic } = await runnerImport('./src/logic/index.ts', { configFile: false });
/** Una partita vera, portata dal motore al mattino del primo giorno, o fino alla discussione o al voto. Nella notte non muore nessuno. */
function morning(step) {
  const roles = ['lupo', 'veggente', 'tenente', 'cittadino', 'cittadino', 'cittadino', 'cittadino'];
  let g = logic.createGame({ players: roles.map((role, i) => ({ name: `Nome ${i + 1}`, role })), wolves: 1, extras: [], seed: 7, id: 'partita-di-prova', now: '2026-01-01T09:00:00Z' });
  for (let i = 0; i < 60 && (g.phase === 'notte' || (step && g.day?.step !== step)); i++) {
    const seed = i / 60;
    const move = g.nightStep === 'lupi' && !g.draft.wolves ? { type: 'WOLVES', choice: { kind: 'uccidi', target: 'p4' } } : g.nightStep === 'tenente' && !g.draft.protect ? { type: 'PROTECT', target: 'p4' } : g.phase === 'notte' ? logic.randomMove(g, () => seed) : null;
    g = logic.gameReducer(g, move && !logic.validateAction(g, move) ? move : { type: 'NEXT' });
  }
  if (g.phase === 'notte') throw new Error(`Notte ferma a ${g.nightStep}`);
  return g;
}

async function open(g) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  // Il controllo della manutenzione chiede al sito pubblico: le prove non devono toccarlo.
  await context.route(/workers\.dev/, (r) => r.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
  await page.addInitScript((game) => {
    window.bells = 0;
    navigator.vibrate = () => (window.bells++, true);
    if (game && !sessionStorage.getItem('qa')) {
      localStorage.setItem('lupus.partita.v1', JSON.stringify({ steps: [], present: game }));
      sessionStorage.setItem('lupus.inGame', '1');
      sessionStorage.setItem('qa', '1');
    }
  }, g);
  await page.goto(base);
  const t = {
    page, errors,
    button: (name) => page.getByRole('button', { name }),
    tab: (name) => page.locator('.bottomnav button', { hasText: name }).click(),
    /** La campana fa vibrare il telefono: ogni rintocco programmato si conta così. */
    bells: () => page.evaluate(() => window.bells),
    timer: () => page.evaluate(() => sessionStorage.getItem('lupus.timer.v1')),
    game: () => page.evaluate(() => JSON.parse(localStorage.getItem('lupus.partita.v1'))?.present ?? null),
    pass: (s) => page.clock.runFor(s * 1000),
    close: () => context.close(),
  };
  if (g) await page.locator('.screen.game').waitFor();
  return t;
}
/** Timer da un minuto già avviato. */
async function counting() {
  const t = await open(morning('discussione'));
  for (let i = 0; i < 2; i++) await t.button('Un minuto in meno').click();
  await t.button('Avvia il timer').click();
  await t.pass(5);
  return t;
}
const abandon = async (t) => {
  await t.tab('Opzioni');
  await t.button('Abbandona e prepara una nuova partita').click();
};

const SCENARIOS = {
  async 'il timer arriva in fondo e suona, anche da un’altra scheda o con la guida aperta'() {
    const t = await counting();
    await t.tab('Regole');
    await t.pass(65);
    check(this.name, (await t.bells()) > 0, await t.timer());
    return t;
  },
  async 'abbandonata la partita la campana non suona più'() {
    const t = await counting();
    await abandon(t);
    check('abbandonando il timer si cancella', (await t.timer()) === null);
    await t.pass(70);
    check(this.name, (await t.bells()) === 0);
    return t;
  },
  async 'una partita nuova parte senza il timer di quella di prima'() {
    const t = await counting();
    await t.tab('Opzioni');
    await t.button(/Ricomincia/).first().click();
    await t.pass(70);
    const g = await t.game();
    check(this.name, (await t.bells()) === 0 && (await t.timer()) === null && g.id !== 'partita-di-prova' && g.night === 1 && g.phase === 'notte' && g.day === null, JSON.stringify([await t.bells(), await t.timer(), g.phase]));
    return t;
  },
  async 'ricaricando la pagina il timer continua da dov’era'() {
    const t = await counting();
    await t.page.reload();
    await t.page.locator('.dtimer.running').waitFor();
    await t.pass(65);
    check(this.name, (await t.bells()) > 0);
    return t;
  },
  async 'passando al voto si ferma; annullando riprende da dov’era'() {
    const t = await counting();
    await t.button('Passa alla votazione').click();
    await t.pass(70);
    check('durante il voto non suona', (await t.bells()) === 0);
    await t.button('Annulla ultima azione').click();
    const shown = await t.page.locator('.dt-time').innerText();
    check(this.name, /^0:5\d$/.test(shown), shown);
    return t;
  },
  async 'un doppio tocco su «avanti» fa un passo solo'() {
    const t = await open(morning());
    await t.pass(1);
    const next = t.page.locator('.actionbar .btn.primary');
    // Due tocchi nello stesso gesto, prima che l'orologio finto vada avanti.
    await next.click();
    await next.click();
    await t.pass(0.1);
    const now = await t.game();
    check(this.name, now.phase === 'giorno' && now.day.step === 'discussione', JSON.stringify([now.phase, now.day]));
    await t.pass(1);
    await next.click();
    check('il tocco seguente vale', (await t.game()).day.step === 'voto');
    return t;
  },
  async 'i lupi: scelta la vittima un solo «avanti», con la falsa traccia una domanda in più'() {
    const wolves = (falseTrail) => {
      const roles = ['lupo', 'veggente', 'tenente', 'cittadino', 'cittadino', 'cittadino', 'cittadino'];
      const g = logic.createGame({ players: roles.map((role, i) => ({ name: `Nome ${i + 1}`, role })), wolves: 1, extras: [], coins: false, falseTrail, seed: 7, now: '2026-01-01T09:00:00Z' });
      return logic.gameReducer(g, { type: 'NEXT' });
    };
    const t = await open(wolves(false));
    const next = t.page.locator('.actionbar .btn.primary');
    await t.pass(1);
    await t.page.locator('.grid .pbtn', { hasText: 'Nome 4' }).click();
    check('il pulsante dice la vittima e la buonanotte', /Nome 4 · Buonanotte lupi/.test(await next.innerText()), await next.innerText());
    await next.click();
    const g = await t.game();
    check(this.name, g.nightStep === 'tenente' && g.draft.wolves?.target === 'p4', JSON.stringify([g.nightStep, g.draft.wolves]));
    const u = await open(wolves(true));
    const go = u.page.locator('.actionbar .btn.primary');
    await u.pass(1);
    await u.page.locator('.grid .pbtn', { hasText: 'Nome 4' }).click();
    await go.click();
    await u.pass(1);
    check('con la falsa traccia si chiede ancora', (await u.game()).nightStep === 'lupi' && (await go.isDisabled()));
    await u.page.locator('.grid .pbtn', { hasText: 'Nome 5' }).click();
    await go.click();
    const h = await u.game();
    check('scelta la traccia si passa al tenente', h.nightStep === 'tenente' && h.draft.falseTrail === 'p5', JSON.stringify([h.nightStep, h.draft.falseTrail]));
    t.errors.push(...u.errors);
    await u.close();
    return t;
  },
  async 'il truccavoti: un nome a notte, e il giorno dopo i voti si scambiano già al primo turno'() {
    const roles = ['lupo', 'veggente', 'tenente', 'truccavoti', 'cittadino', 'cittadino', 'cittadino', 'cittadino', 'cittadino'];
    const start = logic.createGame({ players: roles.map((role, i) => ({ name: `Nome ${i + 1}`, role })), wolves: 1, extras: ['truccavoti'], coins: false, falseTrail: false, seed: 7, now: '2026-01-01T09:00:00Z' });
    // Seconda notte, dopo le altre chiamate: la notte prima aveva indicato Nome 5.
    const night = { ...start, night: 2, nightStep: 'truccavoti', rigFirst: 'p5', rigNames: ['p3', 'p5'], draft: { ...start.draft, wolves: { kind: 'uccidi', target: 'p9' }, protect: 'p9' } };
    const t = await open(night);
    const next = t.page.locator('.actionbar .btn.primary');
    await t.pass(1);
    check('legge chi aspetta la seconda persona', /farà coppia con Nome 5/.test(await t.page.locator('.todo').innerText()));
    for (const own of ['Nome 3', 'Nome 4', 'Nome 5']) await t.page.locator('.grid .pbtn', { hasText: own }).click({ force: true });
    check('non può indicare se stesso né chi ha già indicato', await next.isDisabled());
    await t.page.locator('.grid .pbtn', { hasText: 'Nome 6' }).click();
    await next.click();
    check('un nome solo e un solo «avanti»', (await t.game()).draft.rig === 'p6');
    while ((await t.game()).day?.step !== 'voto') {
      await t.pass(1);
      await next.click();
    }
    const vote = await t.game();
    // Nome 5 riceve quattro voti, Nome 7 due e Nome 6 uno: senza lo scambio al ballottaggio andrebbero i primi due.
    for (const target of ['Nome 5', 'Nome 5', 'Nome 5', 'Nome 5', 'Nome 7', 'Nome 7', 'Nome 6']) {
      await t.pass(1);
      await t.page.locator('.grid .pbtn', { hasText: target }).click();
      await next.click();
    }
    while (await t.button('Astenuto').count()) {
      await t.pass(1);
      await t.button('Astenuto').click();
      await next.click();
    }
    await t.pass(1);
    const count = await t.page.locator('.progress').innerText();
    check('lo spoglio dice lo scambio e chi va al ballottaggio', /Nome 5 e Nome 6 si scambiano/.test(count) && /Al ballottaggio: Nome 6 e Nome 7/.test(count), count);
    await next.click();
    const say = await t.page.locator('.phrase-say').innerText();
    check(this.name, /voti truccati/.test(say) && /Si rivota solo tra Nome 6 e Nome 7/.test(say) && (await t.game()).day.swapped?.join() === 'p5,p6', say);
    const u = await open(vote);
    await u.button('Esito del tavolo').click();
    await u.page.locator('.grid .pbtn', { hasText: 'Nome 5' }).click();
    check('l’esito del tavolo chiede dei voti all’altra persona', (await u.page.getByText('Anche Nome 6 ha ricevuto almeno un voto?').count()) === 1 && (await u.page.locator('.actionbar .btn.primary').isDisabled()));
    const [ask, bar] = await Promise.all([u.button('No, nessuno').boundingBox(), u.page.locator('.actionbar').boundingBox()]);
    check('la domanda si vede senza scorrere', ask.y > 60 && ask.y + ask.height <= bar.y, JSON.stringify([ask, bar]));
    if (process.env.FOTO) await u.page.screenshot({ path: `${process.env.FOTO}/esito-domanda.png` });
    await u.button('No, nessuno').click();
    check('senza voti all’altra persona non si scambia niente', (await u.page.locator('.actionbar .btn.primary').innerText()) === 'Elimina Nome 5');
    await u.button('Sì, almeno uno').click();
    const label = await u.page.locator('.actionbar .btn.primary').innerText();
    await u.page.locator('.actionbar .btn.primary').click();
    check('con l’esito del tavolo esce l’altra persona', /Voti scambiati · Elimina Nome 6/.test(label) && (await u.game()).day.eliminated === 'p6', label);
    const w = await open({ ...night, rigged: ['p5', 'p6'], rigFirst: null, rigNames: ['p5', 'p6'] });
    await w.pass(1);
    check('con la coppia pronta si chiama e si va avanti', /La coppia è già pronta: Nome 5 e Nome 6/.test(await w.page.locator('.deadcall').innerText()) && !(await w.page.locator('.grid .pbtn').count()));
    if (process.env.FOTO) await w.page.waitForTimeout(4500).then(() => w.page.screenshot({ path: `${process.env.FOTO}/coppia-pronta.png` }));
    await w.page.locator('.actionbar .btn.primary').click();
    check('la coppia pronta non si tocca', (await w.game()).nightStep !== 'truccavoti' && (await w.game()).rigged.join() === 'p5,p6');
    t.errors.push(...u.errors, ...w.errors);
    await u.close();
    await w.close();
    return t;
  },
  async 'Cupido: una freccia a notte, il legame con la seconda, e può aspettare'() {
    const roles = ['lupo', 'veggente', 'tenente', 'cupido', 'cittadino', 'cittadino', 'cittadino', 'cittadino', 'cittadino'];
    const start = logic.createGame({ players: roles.map((role, i) => ({ name: `Nome ${i + 1}`, role })), wolves: 1, extras: ['cupido'], coins: false, falseTrail: false, seed: 7, now: '2026-01-01T09:00:00Z' });
    const night = { ...start, nightStep: 'cupido', draft: { ...start.draft, wolves: { kind: 'uccidi', target: 'p9' }, protect: 'p9' } };
    const t = await open(night);
    const next = t.page.locator('.actionbar .btn.primary');
    await t.pass(1);
    check('la prima freccia da sola non lega', /scoccare la prima freccia/.test(await t.page.locator('.todo').innerText()) && (await next.isDisabled()));
    await t.page.locator('.grid .pbtn', { hasText: 'Nome 4' }).click({ force: true });
    check('non può colpire se stesso', await next.isDisabled());
    await t.page.locator('.grid .pbtn', { hasText: 'Nome 5' }).click();
    if (process.env.FOTO) await t.page.waitForTimeout(4500).then(() => t.page.screenshot({ path: `${process.env.FOTO}/cupido-prima.png` }));
    await next.click();
    const one = await t.game();
    check('un nome solo e un solo «avanti»', one.cupidFirst === 'p5' && !one.lovers && one.nightStep !== 'cupido');
    const u = await open({ ...night, night: 2, cupidFirst: 'p5' });
    await u.pass(1);
    const go = u.page.locator('.actionbar .btn.primary');
    check('alla seconda legge chi è già stato colpito', /Nome 5 ha la prima freccia/.test(await u.page.locator('.todo').innerText()));
    await u.page.locator('.grid .pbtn', { hasText: 'Nome 5' }).click({ force: true });
    check('non due volte la stessa persona', await go.isDisabled());
    await u.page.locator('.grid .pbtn', { hasText: 'Nome 6' }).click();
    if (process.env.FOTO) await u.page.waitForTimeout(4500).then(() => u.page.screenshot({ path: `${process.env.FOTO}/cupido-seconda.png` }));
    await go.click();
    check(this.name, (await u.game()).lovers?.join() === 'p5,p6' && (await u.game()).used.cupido === true);
    const w = await open({ ...night, night: 2, cupidFirst: 'p5' });
    await w.pass(1);
    await w.button('Non stanotte').click();
    await w.page.locator('.actionbar .btn.primary').click();
    check('aspettando tiene la prima freccia', (await w.game()).cupidFirst === 'p5' && !(await w.game()).used.cupido && (await w.game()).nightStep !== 'cupido');
    t.errors.push(...u.errors, ...w.errors);
    await u.close();
    await w.close();
    return t;
  },
  async 'i voti segnati a metà restano ricaricando, non passano a un’altra partita'() {
    const t = await open(morning('voto'));
    const first = await t.page.locator('.progress').first().innerText();
    await t.page.locator('.grid .pbtn').nth(1).click();
    check('toccare un nome non basta: il voto va confermato', (await t.page.locator('.progress').first().innerText()) === first);
    await t.pass(1);
    await t.page.locator('.actionbar .btn.primary').click();
    await t.page.reload();
    check('dopo la ricarica tocca al secondo', /2 di 7/.test(await t.page.locator('.progress').first().innerText()));
    await abandon(t);
    check(this.name, (await t.game()) === null);
    return t;
  },
};
await Promise.all(Object.entries(SCENARIOS).map(async ([name, run]) => {
  try {
    const t = await run.call({ name });
    if (t.errors.length) check(`${name}: errori`, false, t.errors.join(' '));
    await t.close();
  } catch (e) {
    check(name, false, e.message.split('\n').slice(0, 3).join(' '));
  }
}));
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
