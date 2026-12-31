// Ogni schermata del gioco online nei tre universi e nelle due modalità: ogni compito di ogni ruolo, chi dorme, chi è fuori, chi narra.
// Le viste le prepara la stanza vera (room.ts) con 30 giocatori dai nomi difficili; la pagina le riceve da una connessione finta,
// così si vede ogni momento senza aspettarne i tempi. La rete vera la provano rete.mjs, tavoli.mjs e schermate.mjs.
//   npm run build:online && node scripts/qa/interfaccia-online.mjs [--universo pirati] [--modo auto] [--solo compito] [--misure 390x844] [--foto cartella]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { runnerImport } from 'vite';
import { contrast, inspect, modal } from './controlli.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const { values: o } = parseArgs({ options: { universo: { type: 'string', default: '' }, modo: { type: 'string', default: '' }, solo: { type: 'string', default: '' }, foto: { type: 'string', default: '' }, misure: { type: 'string', default: '320x568,390x844,844x390' }, schede: { type: 'string', default: '4' }, scala: { type: 'string', default: '1' } } });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.m4a': 'audio/mp4', '.webmanifest': 'application/manifest+json' };
let closed = false;
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1);
  if (path === 'api/stato') return void res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ closed, maintenance: closed }));
  const file = extname(path) ? path : 'index.html';
  try {
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(await readFile(join('dist-online', file)));
  } catch {
    res.writeHead(404).end();
  }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
if (o.foto) mkdirSync(o.foto, { recursive: true });
const { module: logic } = await runnerImport('./src/logic/index.ts', { configFile: false });
const { module: online } = await runnerImport('./src/online/room.ts', { configFile: false });

const NAMES = Array.from({ length: 31 }, (_, i) => [`WWWWWWWWWWWWWWWWWWWWWW${String(i).padStart(2, '0')}`, `Maria Antonietta ${i}`, `🐺👨‍👩‍👧‍👦 Zoë ${i}`, `Al${i}`, `Ġørgé-Ñandú d’Ü ${i}`][i % 5]);
const lcg = (s) => () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;

/** Tutti i momenti diversi di qualche partita, ognuno visto da chi lo vive. */
function moments(universe, mode) {
  const seen = new Map();
  const add = (key, view) => !seen.has(key) && seen.set(key, structuredClone(view));
  for (let seed = 1; seed <= 5; seed++) {
    const rand = lcg(seed * 77);
    let now = Date.parse('2026-01-01T09:00:00Z');
    let room = online.newRoom('ABCDE', universe);
    const send = (id, msg) => {
      const out = online.handle(room, id, msg, now, rand);
      room = out.room;
      return out;
    };
    const seats = mode === 'auto' ? 30 : 31;
    const enter = (i) => send(null, { t: 'join', name: NAMES[i], token: `prova-interfaccia-${i}` }).memberId;
    const ids = [enter(0)];
    // Il trentunesimo entra solo se una persona narra.
    send(ids[0], { t: 'config', config: { mode } });
    while (ids.length < seats) ids.push(enter(ids.length));
    send(ids[0], { t: 'config', config: { coins: seed !== 4, wolves: 5, extras: [...logic.EXTRA_ROLES, 'fantasma'], minutes: 3 } });
    if (mode !== 'auto') send(ids[0], { t: 'narrator', id: ids[0] });
    room = ids.reduce((r, id) => online.setOnline(r, id, true, now), room);
    if (seed === 1) {
      add(`${mode}/sala-gestisce`, online.viewFor(room, ids[0], now));
      add(`${mode}/sala-ospite`, online.viewFor(room, ids[7], now));
      for (const lobbyPage of ['narratore', 'gioco', 'ruoli', 'avvio']) {
        add(`${mode}/sala-gestisce-${lobbyPage}`, online.viewFor({ ...room, lobbyPage }, ids[0], now));
        add(`${mode}/sala-ospite-${lobbyPage}`, online.viewFor({ ...room, lobbyPage }, ids[7], now));
      }
      const alone = { ...room, members: room.members.slice(0, 1), narratorId: null };
      add(`${mode}/sala-da-soli`, online.viewFor(alone, ids[0], now));
      let away = room;
      for (const id of ids.slice(3)) away = online.setOnline(away, id, false, now);
      add(`${mode}/sala-assenti`, online.viewFor({ ...away, lobbyPage: 'avvio' }, ids[0], now));
      const claim = online.handle(room, null, { t: 'join', name: NAMES[5], token: 'un-altro-telefono', back: true }, now, rand).room;
      add(`${mode}/sala-rientro`, online.viewFor(claim, ids[0], now));
    }
    const failed = send(ids[0], { t: 'start' }).error;
    if (failed) throw new Error(failed);
    const players = () => ids.filter((id) => room.seat[id]);
    // Tutti giocano da soli, ma sullo schermo restano persone.
    const auto = (r, on) => ({ ...r, members: r.members.map((m) => (r.seat[m.id] ? { ...m, bot: on } : m)) });
    room = auto(room, true);
    for (let i = 0; i < 1200; i++) {
      const g = room.game;
      const shown = auto(room, false);
      const at = Math.max(now, (g.phase !== 'fine' && online.viewFor(shown, ids[0], now).game.openAt) || 0) + 200;
      const moment = g.phase === 'notte' ? `notte-${g.nightStep}` : g.phase === 'giorno' ? `giorno-${g.day.step}${g.day.round > 1 ? '-ballottaggio' : ''}` : g.phase === 'fine' ? `fine-${g.winner}` : g.phase;
      if (mode === 'tavolo') add(`${mode}/narra/${moment}`, online.viewFor(shown, ids[0], at));
      // Chi narrava una partita cominciata con il Narratore Remoto, che non c'è più: resta a guardare, senza un posto.
      else add(`${mode}/guarda/${moment}`, online.viewFor({ ...shown, members: [...shown.members, { id: 'guarda', name: NAMES[30], token: 'prova-guarda', online: true }] }, 'guarda', at));
      for (const id of players()) {
        const v = online.viewFor(shown, id, at);
        const t = v.task;
        const who = v.me.ghost ? 'fantasma' : v.me.alive ? 'vivo' : 'fuori';
        if (mode === 'tavolo') {
          add(`${mode}/carta-${v.me.role}${g.phase === 'fine' ? '-fine' : ''}`, v);
          // Chi è uscito, dopo qualche giorno: gli appunti hanno più fasi.
          if (who !== 'vivo' && g.phase !== 'fine' && g.night > 2) add(`${mode}/carta-${who}`, v);
          if (g.phase === 'giorno' && g.day.step === 'discussione')
            for (const [name, left, running] of [['corre', 170_000, true], ['ultimo', 40_000, true], ['pausa', 90_000, false], ['scaduto', 0, false]])
              add(`${mode}/tempo-${name}`, online.viewFor(online.handle(shown, ids[0], { t: 'tableTimer', timer: { left, total: 180_000, running } }, at, rand).room, id, at));
        }
        else if (t) add(`${mode}/compito-${t.k}${t.result ? '-risposta' : ''}${t.acked || t.done || (t.k === 'vote' ? t.mine !== undefined : t.mine) ? '-fatto' : ''}${t.runoff ? '-ballottaggio' : ''}${t.round === 2 ? '-ballottaggio' : ''}`, v);
        else add(`${mode}/${who}-${g.phase === 'notte' ? (seed === 1 && g.night === 1 ? 'dorme-prima' : 'dorme') : moment}`, v);
        if (t?.k === 'wolves' && !seen.has(`${mode}/chat`)) {
          let chat = shown;
          const pack = t.pack.map((p) => ids.find((x) => shown.seat[x] === p.id));
          for (let k = 0; k < 30; k++) chat = online.handle(chat, pack[k % pack.length], { t: 'wolfChat', text: k % 3 ? `Messaggio ${k}` : 'Senza-spazi'.repeat(12) }, at + k * 3000, rand).room;
          add(`${mode}/chat`, online.viewFor(chat, id, at + 100_000));
        }
        if (g.phase === 'giorno' && g.day.step === 'discussione' && who === 'vivo' && !seen.has(`${mode}/pausa`)) {
          const by = (r, m, msg) => online.handle(r, m, msg, at, rand).room;
          const boss = shown.hostId ?? ids[0];
          add(`${mode}/pausa`, online.viewFor(by(shown, boss, { t: 'pause', paused: true }), boss, at));
          add(`${mode}/interrompere`, online.viewFor(by(shown, id, { t: 'endPoll' }), id, at));
          let gone = shown;
          for (const x of ids.slice(8, 14)) gone = online.setOnline(gone, x, false, at);
          add(`${mode}/scollegati`, online.viewFor(gone, boss, at + 40_000));
        }
      }
      if (g.phase === 'fine') break;
      const wake = online.nextWake(room);
      if (wake != null) {
        now = Math.max(now, wake);
        room = online.tick(room, now, rand);
      } else {
        const move = logic.randomMove(g, rand) ?? (g.phase === 'giorno' && g.day.step === 'voto' ? { type: 'DAY_VOTES', votes: Object.fromEntries(logic.dayVoters(g).map((p) => [p.id, logic.randomVote(g, p.id, rand)])) } : { type: 'NEXT' });
        now += 5000;
        if (send(ids[0], { t: 'table', action: move, seq: online.viewFor(room, ids[0], now).table.seq }).error) send(ids[0], { t: 'table', action: { type: 'NEXT' }, seq: online.viewFor(room, ids[0], now).table.seq });
      }
    }
  }
  return seen;
}

const SIZES = o.misure.split(',').map((s) => s.split('x').map(Number));
const browser = await chromium.launch();
const problems = new Map();
let looks = 0;
const note = (what, where) => {
  const key = what.replace(/\d+[–>×]\d+$/, '');
  problems.set(key, [...(problems.get(key) ?? []), where]);
};
async function look(page, where, sizes = SIZES, ignore = /^$/) {
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    looks++;
    for (const what of [...(await inspect(page)), ...(w === 390 ? await contrast(page) : [])]) if (!ignore.test(what)) note(what, `${where} ${w}×${h}`);
    if (o.foto) await page.screenshot({ path: `${o.foto}/${where.replaceAll('/', '-')}-${w}x${h}.png` });
  }
}
async function open(universe) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: Number(o.scala) });
  await context.route((u) => !u.href.startsWith(base), (r) => r.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.on('pageerror', (e) => note(`errore: ${e.message.split('\n')[0]}`, page.where));
  page.on('console', (m) => m.type() === 'error' && note(`console: ${m.text().slice(0, 200)}`, page.where));
  await page.addInitScript(([u]) => {
    localStorage.setItem('lupus.impostazioni.v1', JSON.stringify({ universe: u }));
    localStorage.setItem('lupus.online.nome', 'Maria Antonietta 1');
    localStorage.setItem('lupus.online.audio', JSON.stringify({ music: false, sounds: false, voice: false, muted: true }));
    window.sent = [];
    window.WebSocket = class {
      static OPEN = 1;
      readyState = 0;
      constructor() {
        window.sock = this;
        setTimeout(() => { this.readyState = 1; this.onopen?.({}); });
      }
      send(data) {
        const m = JSON.parse(data);
        window.sent.push(m);
        if (m.t === 'ping') return void this.onmessage?.({ data: '{"t":"pong"}' });
        if (m.t !== 'join') return;
        const reply = sessionStorage.getItem('risposta');
        if (reply) setTimeout(() => this.onmessage({ data: reply }));
      }
      close() { this.readyState = 3; }
    };
  }, [universe]);
  page.show = async (reply, where) => {
    page.where = where;
    await page.evaluate((r) => {
      sessionStorage.setItem('risposta', r);
      localStorage.setItem('lupus.online.ultima', JSON.stringify({ code: 'ABCDE', at: Date.now() }));
    }, JSON.stringify(reply));
    await page.goto(`${base}/?s=ABCDE`);
    // Per chi non gestisce i comandi della stanza sono vuoti e nascosti: conta il primo elemento che si vede.
    await page.locator('.main .screen, .main .table, .main .fallen, .room-tools').locator('visible=true').first().waitFor();
  };
  await page.goto(base);
  return page;
}
if (process.env.ELENCO) {
  for (const mode of ['auto', 'tavolo']) console.log(mode, [...moments('classico', mode).keys()].join(' '));
  process.exit(0);
}
const started = Date.now();
const jobs = [];
const universes = o.universo ? [o.universo] : logic.UNIVERSE_IDS;
let total = 0;
for (const u of universes) {
  // Si preparano prima di aprire le pagine: questo processo fa anche da server, e il calcolo lo tiene occupato.
  let auto, table;
  for (const mode of o.modo ? [o.modo] : ['auto', 'tavolo']) {
    const found = moments(u, mode);
    if (mode === 'auto') auto = found;
    if (mode === 'tavolo') table = found;
    for (const [key, view] of found) {
      if (o.solo && !key.includes(o.solo)) continue;
      total++;
      jobs.push([u, async (page) => {
        const where = `${u}/${key}`;
        await page.show({ t: 'view', rev: 1, view }, where);
        await look(page, where);
        // L'addio copre tutto finché non si chiude, e dopo resta la carta giusta.
        const bye = page.locator('.farewell .btn');
        if (await bye.count()) {
          const ghost = !!view.me.ghost;
          if ((await page.locator('.farewell .torn').count()) === Number(ghost)) note('la carta strappata è solo per chi non diventa un fantasma', where);
          await bye.click();
          await look(page, `${where}+fuori`);
          if ((await page.locator('.mycard-flip .torn').count()) === Number(ghost)) note('la carta strappata è solo per chi non diventa un fantasma', where);
        }
        // La conferma ripete il nome scelto: si prova con il più lungo (e con un secondo, dove se ne scelgono due).
        const names = page.locator('.main .grid .pbtn:enabled:not([aria-disabled=true])');
        if ((await page.locator('.main .actionbar').count()) && (await names.count())) {
          await names.filter({ hasText: 'WWWW' }).or(names).first().click();
          await look(page, `${where}+scelta`, SIZES.slice(0, 1));
          await names.last().click();
          await look(page, `${where}+scelta2`, SIZES.slice(0, 1));
        }
        // Finita la partita tutti hanno il resoconto, anche chi al tavolo vedeva solo la propria carta.
        if (view.game?.phase === 'fine') {
          if (!(await page.locator('.victory').count())) note('a fine partita non si vede chi ha vinto', where);
          if (await page.getByRole('button', { name: /Racconto/ }).count()) note('a fine partita c’è ancora il racconto da condividere', where);
          const shown = await page.locator('.cast-card').count();
          if (shown !== view.game.players.length) note(`chi era chi: ${shown} carte su ${view.game.players.length}`, where);
          await page.locator('.cast-card').first().click();
          await look(page, `${where}+ruolo`, SIZES.slice(0, 1));
          await page.getByRole('dialog').getByRole('button', { name: 'Chiudi' }).click();
          for (const tab of (await page.locator('.recap .seg-btn').allInnerTexts()).slice(1)) {
            await page.locator('.recap .seg-btn', { hasText: tab }).click();
            await look(page, `${where}+${tab.replaceAll(' ', '-')}`);
            const turns = page.locator('.moment');
            if (await turns.count()) {
              await turns.last().click();
              await look(page, `${where}+ultimo`, SIZES.slice(0, 2));
            }
          }
        }
        // La carta scoperta e gli appunti, una volta per ruolo o momento.
        if (/carta-|compito-(see|wolves|medium)|fuori-notte|vivo-dorme/.test(key) && (await page.locator('.mycard-toggle').count())) {
          await page.locator('.mycard-flip').click();
          await look(page, `${where}+carta`);
          // Un altro tocco sulla stessa carta la copre.
          await page.locator('.mycard-flip').click();
          if ((await page.locator('.mycard-body').count()) || !(await page.locator('.mycard-flip .card-back').count())) note('la carta non si copre con un altro tocco', where);
          await page.locator('.mycard-toggle').click();
          await look(page, `${where}+appunti`, SIZES.slice(0, 1));
          // Ogni fase si apre e si chiude con un tocco; all'inizio è aperta solo l'ultima.
          const folds = page.locator('.my-notes details');
          const n = await folds.count();
          if (n) {
            const opened = () => folds.evaluateAll((all) => all.map((d) => d.open));
            if ((await opened()).some((open, i) => open !== (i === n - 1))) note('negli appunti non è aperta solo l’ultima fase', where);
            await folds.first().locator('summary').click();
            if ((await opened())[0] === (n === 1)) note('una fase degli appunti non risponde al tocco', where);
            await folds.first().locator('summary').click();
            if ((await opened())[0] !== (n === 1)) note('una fase degli appunti non si richiude', where);
          }
        }
        if (await page.evaluate(() => [...document.querySelectorAll('.main details:not([open])')].filter((d) => d.checkVisibility()).map((d) => (d.open = true)).length)) await look(page, `${where}+aperti`, SIZES.slice(0, 2));
      }]);
    }
  }
  // Al Tavolo il telefono di chi gioca parte muto, ma si accende e si regola come gli altri, e se lo ricorda.
  if (table && (!o.solo || o.solo === 'audio')) {
    const [key, view] = [...table].find(([k]) => k.includes('/carta-') && !k.endsWith('-fine'));
    jobs.push([u, async (page) => {
      const where = `${u}/${key}+audio`;
      const music = () => page.evaluate(() => window.loops.size);
      const speaker = page.locator('.topbar .mute');
      const wrong = (what) => note(`audio al Tavolo: ${what}`, where);
      // Ogni pagina si apre con l'audio spento (vedi open): qui valgono le scelte tenute da parte.
      const keep = (prefs) => page.evaluate((x) => sessionStorage.setItem('audio', x ?? localStorage.getItem('lupus.online.audio')), prefs && JSON.stringify(prefs));
      await page.addInitScript(() => {
        localStorage.setItem('lupus.online.audio', sessionStorage.getItem('audio') ?? localStorage.getItem('lupus.online.audio'));
        window.loops = new Set();
        const { start, stop } = AudioBufferSourceNode.prototype;
        AudioBufferSourceNode.prototype.start = function (...a) {
          if (this.loop) window.loops.add(this);
          return start.apply(this, a);
        };
        AudioBufferSourceNode.prototype.stop = function (...a) {
          window.loops.delete(this);
          return stop.apply(this, a);
        };
      });
      await keep({ music: true, sounds: true, voice: true, muted: false });
      const reply = { t: 'view', rev: 1, view };
      await page.show(reply, where);
      if ((await speaker.getAttribute('aria-pressed')) !== 'true' || (await music())) wrong('suona senza che nessuno l’abbia acceso');
      await speaker.click();
      await page.waitForFunction(() => window.loops.size > 0).catch(() => wrong('acceso ma non suona'));
      await page.getByRole('button', { name: 'Scegli i suoni' }).click();
      for (const label of ['Volume musica', 'Volume effetti']) {
        const slider = page.getByLabel(label);
        await slider.fill('0.25');
        if ((await slider.inputValue()) !== '0.25') wrong(`${label} non si regola`);
      }
      if (await page.getByLabel('Volume voce').count()) wrong('propone una voce che al Tavolo non c’è');
      // Il riquadro sta sopra la pagina, come una tendina.
      await look(page, where, SIZES, /^coperto/);
      await keep();
      await page.show(reply, where);
      const now = await page.evaluate(() => JSON.parse(localStorage.getItem('lupus.online.audio')));
      if ((await speaker.getAttribute('aria-pressed')) !== 'false' || now.musicVolume !== 0.25 || now.soundsVolume !== 0.25 || now.muted) wrong(`la scelta non resta: ${JSON.stringify(now)}`);
      await speaker.click();
      if (await music()) wrong('spento ma suona');
      await keep({ music: false, sounds: false, voice: false, muted: true });
    }]);
  }
  if (o.solo ? o.solo !== 'ingresso' : !auto) continue;
  const sheets = auto ?? moments(u, 'auto');
  // Pagine senza stanza, risposte del server, finestre.
  jobs.push([u, async (page) => {
    const at = async (path, where) => {
      page.where = `${u}/${where}`;
      await page.goto(base + path);
      await page.locator('.main, .forest, #root > *').first().waitFor();
      await page.waitForTimeout(150);
      await look(page, page.where, [[320, 568], [390, 844], [844, 390], [1366, 768]]);
    };
    await at('/', 'scelta');
    await page.evaluate(() => localStorage.removeItem('lupus.online.ultima'));
    await at('/online', 'ingresso');
    await at('/superadmin', 'superadmin');
    await at('/?s=ABCDE', 'invito');
    for (const [where, reply] of Object.entries({
      'nome-usato': { t: 'error', message: 'Nella stanza c’è già qualcuno con questo nome. Se sei tu, riprenditi il posto.', back: true },
      'conferma': { t: 'error', message: 'Aspetta che chi gestisce la stanza confermi che sei tu.', waiting: true },
      'fuori': { t: 'out', message: 'Chi gestisce la stanza ti ha tolto dal tavolo.' },
      'entrata': { t: 'pong' },
    })) {
      await page.show(reply, `${u}/${where}`);
      await look(page, `${u}/${where}`);
    }
  }]);
  jobs.push([u, async (page) => {
    const show = (key) => page.show({ t: 'view', rev: 1, view: sheets.get(key) }, `${u}/${key}`);
    const check = async (opener, name, options) => {
      for (const w of await modal(page, opener, options)) note(`${name}: ${w}`, page.where);
      await opener.click();
      await page.waitForTimeout(100);
      await look(page, `${page.where}+${name}`);
      await page.keyboard.press('Escape');
    };
    const button = (name) => page.getByRole('button', { name }).first();
    await show('auto/sala-gestisce');
    await check(button('Ruoli e regole'), 'guida');
    await check(button('Chiudi stanza'), 'chiudi');
    await show('auto/sala-assenti');
    // Appena aperta la schermata, «Distribuisci le carte» ignora i tocchi per un attimo.
    await page.waitForTimeout(500);
    await check(page.locator('.actionbar .btn.primary'), 'assenti');
  }]);
}
await Promise.all(Array.from({ length: Number(o.schede) }, async () => {
  const pages = {};
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const [u, run] = job;
    const page = (pages[u] ??= await open(u));
    const from = Date.now();
    await run(page).catch((e) => note(`prova interrotta: ${e.message.split('\n')[0]}`, page.where));
    if (process.env.TEMPI) console.log(Date.now() - from, page.where);
  }
}));
await browser.close();
server.close();
console.log(`${total} momenti, ${looks} viste controllate in ${Math.round((Date.now() - started) / 1000)} s`);
for (const [what, where] of [...problems].sort((a, b) => b[1].length - a[1].length)) console.log('NO', what, `— ${where.length} volte, es. ${where.slice(0, 2).join('; ')}`);
process.exit(problems.size ? 1 : 0);
