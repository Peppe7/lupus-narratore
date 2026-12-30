// Situazioni di rete vere contro `wrangler dev`: doppioni, cadute, schede doppie, rientri, pause, scadenze, sostituti,
// interruzioni e partite di seguito. Ogni situazione ha la sua stanza e vanno tutte insieme. Con i tempi veri le partite intere
// durano decine di minuti: conviene il server con l'orologio accelerato.
//   npx wrangler dev scripts/qa/veloce.mjs --port 8787
//   node scripts/qa/tavoli.mjs --base http://127.0.0.1:8787 [--solo testo] [--seme 1]
import { parseArgs } from 'node:util';
import { Player, createRoom, localBase, momentOf, sleep, speedOf } from './client.mjs';

const { values: o } = parseArgs({ options: { base: { type: 'string', default: 'http://127.0.0.1:8787' }, solo: { type: 'string', default: '' }, seme: { type: 'string', default: '1' } } });
const base = localBase(o.base);
const speed = await speedOf(base);
/** Aspetta tanto tempo di gioco. */
const later = (ms) => sleep(ms / speed);
/** Due misure dell'orologio di gioco prese a distanza di un messaggio. */
const near = (a, b, ms) => Math.abs(a - b) < Math.max(ms, 500 * speed);
let failed = 0;

async function table(n, { extras = [], config = {}, seed = Number(o.seme) } = {}) {
  const code = await createRoom(base);
  const add = (i) => new Player(base, code, `Gioca ${String(i + 1).padStart(2, '0')}`, { seed: seed * 100 + i }).connect();
  const host = await add(0);
  const players = [host, ...(await Promise.all(Array.from({ length: n - 1 }, (_, i) => add(i + 1))))];
  host.send({ t: 'config', config: { mode: 'auto', extras, ...config } });
  // Le schede aperte in più si aggiungono qui, non a chi gioca.
  const all = [...players];
  await host.until((v) => v.config.mode === 'auto' && v.config.extras.length === extras.length && !v.startBlock, 15000, 'sala pronta');
  const t = {
    code, host, players, all, checks: [],
    check(what, ok, info = '') { t.checks.push([what, ok, info]); },
    async start() {
      host.send({ t: 'start' });
      await Promise.all(all.map((p) => p.until((v) => !!v.game && v.game.phase !== 'fine', 15000, 'carte')));
    },
    /** Porta avanti la partita (scelte a caso) fino al momento cercato. */
    async play(done, act = (p) => p.act()) {
      let turn = '';
      let since = 0;
      for (;;) {
        const g = host.view.game;
        if (done(g)) return Promise.all(all.filter((p) => !p.closed).map((p) => p.until((x) => done(x.game), 15000, 'stesso momento')));
        if (over(g)) throw new Error('la partita è finita prima');
        if (g.turn !== turn) [turn, since] = [g.turn, Date.now()];
        else if (Date.now() - since > 200_000) throw new Error('partita ferma');
        // Chi è già arrivato al momento cercato aspetta gli altri.
        for (const p of players) if (p.view && !done(p.view.game)) act(p);
        await sleep(20);
      }
    },
    same() {
      const pub = (p) => JSON.stringify([p.view.game.id, momentOf(p.view.game), p.view.game.turn, p.view.game.coins, p.view.game.players.map((x) => [x.id, x.alive, !!x.voted])]);
      return new Set(all.filter((p) => !p.closed).map(pub)).size === 1;
    },
  };
  return t;
}
const voting = (g) => g.phase === 'giorno' && g.day.step === 'voto';
const talking = (g) => g.phase === 'giorno' && g.day.step === 'discussione';
const over = (g) => g.phase === 'fine';
/** Chi vota davvero adesso (chi gestisce la stanza resta a guardare), e per chi può votare. */
const canVote = (t) => t.players.slice(1).filter((p) => p.view.task?.k === 'vote');
const target = (p) => p.view.task.choices.find((c) => !c.reason).id;

const SCENARIOS = {
  async 'messaggi doppi e in ritardo per una partita intera'() {
    const t = await table(9, { extras: ['lupetto', 'medium', 'fantasma'] });
    const cast = new Map();
    const old = [];
    const act = (p) => {
      const msg = p.move();
      const turn = p.view.game.turn;
      if (!msg || p.sent.has(turn + msg.t + (p.view.task.result ? 1 : 0) + (p.view.task.agreed ? 1 : 0) + JSON.stringify(msg.pick ?? 0))) return;
      p.sent.add(turn + msg.t + (p.view.task.result ? 1 : 0) + (p.view.task.agreed ? 1 : 0) + JSON.stringify(msg.pick ?? 0));
      if (msg.t === 'vote') cast.set(`${momentOf(p.view.game)}|${p.view.me.name}`, msg.target);
      const full = { ...msg, turn };
      for (let i = 0; i < 3; i++) p.send(full);
      // Le ultime mosse di momenti già passati arrivano in ritardo.
      for (const [who, was] of old.splice(0, 4)) who.send(was);
      setTimeout(() => old.push([p, full]), 60);
    };
    await t.start();
    await t.play(over, act);
    const { log, players } = t.host.view.full;
    const name = Object.fromEntries(players.map((p) => [p.id, p.name]));
    const wrong = [];
    let ballots = 0;
    const round = {};
    for (const e of log.filter((x) => /^(Votazione|Ballottaggio):/.test(x.text))) {
      const r = (round[e.n] = (round[e.n] ?? 0) + 1);
      const by = e.votes.flatMap((v) => v.by.map((who) => [who, v.target]));
      ballots += by.length;
      if (new Set(by.map(([who]) => who)).size !== by.length) wrong.push(`voto doppio, giorno ${e.n}`);
      for (const [who, to] of by) {
        const key = [...cast.keys()].find((k) => k.endsWith(`|${who}`) && k.split('|')[1] === String(e.n) && k.split('|')[5] === String(r));
        if (key === undefined || (name[cast.get(key)] ?? null) !== to) wrong.push(`${who} giorno ${e.n} turno ${r}: ${to}`);
      }
    }
    t.check(`${this.name} (${ballots} voti)`, !wrong.length && ballots > 0 && t.same(), wrong.slice(0, 4).join('; '));
    return t;
  },
  async 'chi vota e chiude subito non perde il voto; al rientro lo ritrova'() {
    const t = await table(7);
    await t.start();
    await t.play(voting);
    const [p] = canVote(t);
    const to = target(p);
    p.send({ t: 'vote', target: to, turn: p.view.game.turn });
    p.close();
    await t.host.until((v) => v.members.find((m) => m.name === p.name).online === false, 10000, 'uscita');
    t.check('il voto è contato', /Hanno votato 1 di/.test(t.host.view.game.waiting), t.host.view.game.waiting);
    await p.connect();
    t.check(this.name, p.view.task?.mine === to, JSON.stringify(p.view.task?.mine));
    return t;
  },
  async 'due schede della stessa persona: stessa vista, un voto solo'() {
    const t = await table(7);
    await t.start();
    await t.play(voting);
    const [p] = canVote(t);
    const twin = await new Player(base, t.code, p.name, { token: p.token }).connect();
    t.all.push(twin);
    const turn = p.view.game.turn;
    const to = target(p);
    p.send({ t: 'vote', target: to, turn });
    twin.send({ t: 'vote', target: to, turn });
    await twin.until((v) => v.task?.mine === to, 5000, 'voto nell’altra scheda');
    await sleep(300);
    t.check(this.name, /Hanno votato 1 di/.test(t.host.view.game.waiting) && p.view.task.mine === to, t.host.view.game.waiting);
    twin.close();
    await sleep(500);
    t.check('chiusa una scheda la persona è ancora collegata', t.host.view.members.find((m) => m.name === p.name).online);
    return t;
  },
  async 'rientro da un altro dispositivo solo con la conferma'() {
    const t = await table(6);
    await t.start();
    const p = t.players[2];
    const { pid, role } = p.view.me;
    const thief = new Player(base, t.code, p.name);
    await Promise.race([thief.connect(), sleep(1500)]).catch(() => undefined);
    t.check('il nome non basta per entrare', !thief.view && thief.errors.length > 0, thief.errors.join(' '));
    p.close();
    await t.host.until((v) => v.members.find((m) => m.name === p.name).online === false, 10000, 'uscita');
    const other = new Player(base, t.code, p.name);
    void other.connect({ back: true }).catch(() => undefined);
    const v = await t.host.until((x) => x.claims.length === 1, 15000, 'richiesta di rientro');
    t.check('prima della conferma non arriva niente', !other.view);
    t.check('la richiesta la vede solo chi gestisce', t.players.slice(1).filter((x) => x !== p).every((x) => !x.view.claims.length));
    t.host.send({ t: 'admit', id: v.claims[0].id, yes: true });
    await other.until((x) => !!x?.game, 10000, 'rientro');
    t.check(this.name, other.view.me.pid === pid && other.view.me.role === role);
    const late = new Player(base, t.code, p.name, { token: p.token });
    await Promise.race([late.connect(), sleep(1500)]).catch(() => undefined);
    t.check('il dispositivo di prima non rientra più da solo', !late.view);
    t.all.push(other);
    for (const x of [thief, late]) x.close();
    return t;
  },
  async 'in pausa durante il voto non si vota; alla ripresa il tempo è quello di prima'() {
    const t = await table(7);
    await t.start();
    await t.play(voting);
    const [a, b] = canVote(t);
    a.send({ t: 'vote', target: target(a), turn: a.view.game.turn });
    await t.host.until((v) => /Hanno votato 1 di/.test(v.game.waiting), 5000, 'primo voto');
    const left = t.host.view.game.deadline - t.host.view.serverNow;
    t.host.send({ t: 'pause', paused: true });
    await b.until((v) => v.game.paused, 5000, 'pausa');
    b.send({ t: 'vote', target: a.view.me.pid, turn: b.view.game.turn });
    await sleep(3000);
    t.check('in pausa il voto non vale', b.errors.includes('La partita è in pausa.') && b.view.task === null);
    t.host.send({ t: 'pause', paused: false });
    await b.until((v) => !v.game.paused && v.task?.k === 'vote', 5000, 'ripresa');
    const after = t.host.view.game.deadline - t.host.view.serverNow;
    t.check(this.name, near(after, left, 1500) && /Hanno votato 1 di/.test(t.host.view.game.waiting), `${left} → ${after}`);
    await t.play(over);
    return t;
  },
  async 'usciti tutti la partita aspetta; rientrati è dov’era'() {
    const t = await table(6);
    await t.start();
    await t.play(voting);
    const [a] = canVote(t);
    a.send({ t: 'vote', target: target(a), turn: a.view.game.turn });
    await t.host.until((v) => /Hanno votato 1 di/.test(v.game.waiting), 5000, 'primo voto');
    const before = [momentOf(t.host.view.game), t.host.view.game.turn, t.host.view.game.deadline - t.host.view.serverNow];
    for (const p of t.all) p.close();
    await sleep(5000);
    await Promise.all(t.all.map((p) => p.connect()));
    await sleep(300);
    const g = t.host.view.game;
    const left = g.deadline - t.host.view.serverNow;
    t.check(this.name, momentOf(g) === before[0] && g.turn === before[1] && !g.paused && near(left, before[2], 2500) && /Hanno votato 1 di/.test(g.waiting), JSON.stringify([before, momentOf(g), left]));
    await t.play(over);
    return t;
  },
  async 'giocatori inattivi: allo scadere del tempo il voto si chiude da solo'() {
    const t = await table(7);
    await t.start();
    await t.play(voting);
    const [a] = canVote(t);
    a.send({ t: 'vote', target: target(a), turn: a.view.game.turn });
    const { turn } = t.host.view.game;
    await t.host.until((v) => v.game.turn !== turn, 60_000, 'scadenza');
    const { lastTally } = t.host.view.game.day;
    t.check(this.name, JSON.stringify(Object.values(lastTally)) === '[1]', JSON.stringify(lastTally));
    await sleep(300);
    t.check('dopo la scadenza tutti vedono lo stesso momento', t.same());
    return t;
  },
  async 'assente da un minuto: gioca un bot, e chi rientra riprende il suo posto'() {
    const t = await table(7, { config: { minutes: 20 } });
    await t.start();
    await t.play(talking);
    const p = t.players.slice(1).find((x) => x.view.me.alive);
    const { id, role } = p.view.me;
    p.close();
    await t.host.until((v) => v.members.find((m) => m.id === id).online === false, 10000, 'uscita');
    t.host.send({ t: 'substitute', id });
    await later(400);
    t.check('prima di un minuto il bot non subentra', !t.host.view.members.find((m) => m.id === id).substitute);
    await later(60_500);
    t.host.send({ t: 'substitute', id });
    await t.host.until((v) => v.members.find((m) => m.id === id).substitute, 5000, 'sostituto');
    for (const x of t.players) if (x !== p) x.act();
    await t.host.until((v) => voting(v.game), 5000, 'voto');
    // Il bot aspetta qualche secondo prima di votare: chi rientra in quel momento sceglie da sé.
    await later(1000);
    await p.connect();
    t.check('al rientro la carta è la stessa', p.view.me.role === role && !p.view.members.find((m) => m.id === id).substitute);
    await later(5500);
    t.check(this.name, p.view.task?.k === 'vote' && p.view.task.mine === undefined, JSON.stringify(p.view.task));
    return t;
  },
  async 'caduto l’host, la stanza passa a un altro e poi torna sua'() {
    const t = await table(6);
    t.host.close();
    // Tocca al primo entrato fra i collegati: entrando insieme può essere chiunque.
    const p = await Promise.any(t.players.slice(1).map((x) => x.until((v) => v.me.manages, 10000, 'gestione').then(() => x)));
    await sleep(300);
    t.check('la gestisce una persona sola', t.players.slice(1).filter((x) => x.view.me.manages).length === 1);
    p.send({ t: 'closeRoom' });
    await sleep(400);
    t.check('chi la gestisce per ora non può chiuderla', p.errors.some((e) => /Solo l’host/.test(e)) && !p.closed);
    await t.host.connect();
    await p.until((v) => !v.me.manages, 5000, 'rientro');
    t.check(this.name, t.host.view.me.manages);
    return t;
  },
  async 'interrotta a maggioranza, in sala e di nuovo carte: tre partite nella stessa stanza'() {
    const t = await table(12, { extras: ['lupetto', 'fantasma', 'cupido'] });
    const ids = new Set();
    const roles = new Set();
    for (let i = 0; i < 3; i++) {
      await t.start();
      const g = t.host.view.game;
      ids.add(g.id);
      roles.add(JSON.stringify(t.players.map((p) => p.view.me.role)));
      const clean = t.all.every((p) => !p.view.me.notes.length && p.view.game.night === 1 && p.view.game.nightStep === 'intro' && !p.view.game.day && !p.view.game.winner && !p.view.game.timer && !p.view.game.endPoll && !p.view.game.paused && !p.view.game.coins && !p.view.game.choices.length && !p.view.me.struck && !p.view.me.ghost && p.view.game.players.every((x) => x.alive && !x.ghost));
      t.check(`partita ${i + 1}: niente della precedente`, clean);
      if (i < 2) {
        // Le carte le dà il server a caso: se due lupi innamorati escono subito la partita finisce prima, e se ne fa un'altra.
        await t.play((x) => over(x) || (voting(x) && x.night > i));
        if (over(t.host.view.game)) {
          t.host.send({ t: 'lobby' });
          await Promise.all(t.all.map((p) => p.until((v) => v.stage === 'lobby' && !v.game, 10000, 'sala')));
          i--;
          continue;
        }
        t.host.send({ t: 'endPoll' });
        await t.players[0].until((v) => !!v.game?.endPoll, 5000, 'votazione per finire');
        for (const p of t.players) p.send({ t: 'endVote', yes: true });
        await Promise.all(t.all.map((p) => p.until((v) => v.stage === 'lobby' && !v.game, 10000, 'sala')));
        // I messaggi della partita interrotta arrivano adesso.
        for (const p of t.players) p.send({ t: 'vote', target: 'p1', turn: g.turn });
        for (const p of t.players) p.sent.clear();
      } else {
        await t.play(over);
        t.host.send({ t: 'lobby' });
        await Promise.all(t.all.map((p) => p.until((v) => v.stage === 'lobby' && !v.game, 10000, 'sala')));
      }
    }
    t.check(this.name, ids.size >= 3 && roles.size > 1, `${ids.size} ${roles.size}`);
    return t;
  },
  async 'collegarsi e scollegarsi in continuazione non ferma e non cambia la partita'() {
    const t = await table(10, { extras: ['lupetto', 'medium', 'gufo'] });
    await t.start();
    let on = true;
    let times = 0;
    const flicker = (async () => {
      // Le carte sono a caso: se la partita finisce presto si continua a rientrare anche dopo.
      for (let i = 0; on || times <= 20; i++) {
        const p = t.players[1 + (i % (t.players.length - 1))];
        p.close();
        await sleep(i % 3 ? 5 : 80);
        await p.connect();
        // Il voto del momento può essersi perso con la connessione: si rimanda, come fa chi tocca di nuovo.
        p.sent.clear();
        times++;
        // Il server ammette 300 ingressi al minuto da un indirizzo, e servono anche alle altre stanze.
        await sleep(500);
      }
    })();
    try {
      await t.play(over);
    } finally {
      on = false;
      await flicker;
    }
    await sleep(500);
    t.check(`${this.name} (${times} rientri)`, t.same());
    return t;
  },
  async 'la chat del branco arriva a tutti i lupi, in ordine, e a nessun altro'() {
    const t = await table(12, { config: { wolves: 3, relaxed: true } });
    await t.start();
    await t.play((g) => g.nightStep === 'lupi');
    const pack = t.players.filter((p) => p.view.me.wolf);
    for (let i = 0; i < 25; i++) for (const w of pack) w.send({ t: 'wolfChat', text: `${w.name} ${i}` });
    await sleep(1500);
    const chats = new Set(pack.map((w) => JSON.stringify(w.view.task.chat)));
    const last = pack[0].view.task.chat;
    const ordered = pack.every((w) => { const mine = last.filter((m) => m.name === w.name).map((m) => Number(m.text.split(' ').at(-1))); return mine.every((x, i) => !i || x === mine[i - 1] + 1) && mine.at(-1) === 24; });
    t.check(this.name, pack.length === 3 && chats.size === 1 && last.length === 60 && ordered && t.players.filter((p) => !p.view.me.wolf).every((p) => !JSON.stringify(p.view).includes('chat')), `${pack.length} ${chats.size} ${last.length} ${ordered}`);
    return t;
  },
};

const started = Date.now();
await Promise.all(Object.entries(SCENARIOS).filter(([name]) => name.includes(o.solo)).map(async ([name, run], i) => {
  await sleep(i * 150);
  let t;
  try {
    t = await run.call({ name });
  } catch (e) {
    t = { checks: [[name, false, e.stack.split('\n').slice(0, 3).join(' ')]], all: [] };
  }
  const leaks = [...new Set(t.all.flatMap((p) => [...p.leaks]))];
  t.checks.push(['… nessuna informazione a chi non deve averla', !leaks.length, leaks.join('; ')]);
  for (const [what, ok, info] of t.checks) {
    if (!ok) failed++;
    console.log(ok ? 'ok' : 'NO', `[${name.slice(0, 32)}…]`, what, ok ? '' : info);
  }
  for (const p of t.all) p.close();
}));
console.log(failed ? `${failed} prove non superate` : 'Tutte le prove superate', `in ${Math.round((Date.now() - started) / 1000)} s`);
process.exit(failed ? 1 : 0);
