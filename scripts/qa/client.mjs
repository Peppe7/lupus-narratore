// Giocatore finto per le prove di rete: WebSocket vero, scelte a caso ma riproducibili (stesso seme, stesse scelte).
import { existsSync } from 'node:fs';

const PATCH = new URL('../../src/online/patch.ts', import.meta.url);
/** Le versioni del server senza aggiornamenti parziali mandano sempre la vista intera. */
const { applyPatch } = existsSync(PATCH) ? await import(PATCH.href) : {};

export const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** Le prove si fanno solo sul server locale: mai sul sito pubblico. */
export function localBase(url) {
  if (!LOCAL.test(url)) throw new Error(`Prove di carico solo in locale, non su ${url}.`);
  return url;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Quanto corre l'orologio di gioco: con `veloce.mjs` più di quello vero. */
export const speedOf = (base) => fetch(`${localBase(base)}/api/velocita`).then((r) => (r.ok ? r.json() : 1));

export function seeded(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

export async function createRoom(base) {
  for (let i = 0; i < 80; i++) {
    const r = await fetch(`${localBase(base)}/api/nuova`, { method: 'POST', body: '{}' });
    if (r.ok) return (await r.json()).code;
    if (r.status !== 429) throw new Error(`Creazione della stanza: ${r.status}`);
    await sleep(3000);
  }
  throw new Error('Nessuna stanza disponibile.');
}

/** Prima della fine chi gioca vede solo la propria carta e, se è un lupo, il branco. */
export function leaksIn({ me, game, task, full, log, table, claims, config }) {
  if (!game || me.narrator || (game.phase === 'fine' && !table)) return [];
  const out = [];
  if (me.seesAll || full || log.length) out.push('vista di chi narra');
  if (claims.length && !me.manages) out.push('richieste di rientro');
  if (game.players.some((p) => p.ghost && p.id !== me.pid)) out.push('chi altro è un fantasma');
  for (const p of game.players) {
    if (p.id === me.pid || p.role === undefined) continue;
    if (!me.wolf || !p.wolf) out.push(`ruolo di un altro (${p.role}) a ${me.role}`);
  }
  if (config.mode !== 'tavolo' && game.choices?.some((c) => c.votes)) out.push('chi ha votato chi');
  // Chi viene tolto dalla partita lo vedono tutti, anche di notte.
  if (game.phase === 'notte' && game.choices?.some((c) => c.n >= game.night && c.label !== 'Tolto dalla partita')) out.push('appunti di una notte in corso');
  if (!me.pid && task) out.push('compito a chi non gioca');
  const owner = { protect: 'tenente', lupetto: 'lupetto', medium: 'medium', revive: 'guaritrice', copy: 'mitomane', owl: 'gufo', puppet: 'burattinaio', gossip: 'pettegola', arrow: 'cupido' };
  if (task && ((owner[task.k] && owner[task.k] !== me.role) || (task.role && task.role !== me.role) || (task.k === 'wolves' && !me.wolf) || (task.k === 'scare' && !me.ghost))) out.push(`compito ${task.k} a ${me.role}`);
  return out;
}

export class Player {
  view = null;
  errors = [];
  outs = [];
  stats = { messages: 0, chars: 0, views: 0, patches: 0, resyncs: 0 };
  sent = new Set();
  /** Cose segrete arrivate a chi non doveva averle. */
  leaks = new Set();
  auto = false;
  listeners = new Set();

  constructor(base, code, name, { seed = 1, patches = true, token = crypto.randomUUID(), stay = false } = {}) {
    Object.assign(this, { base: localBase(base), code, name, token, rand: seeded(seed), patches: patches && !!applyPatch, stay });
  }

  async connect({ back } = {}) {
    for (let i = 0; ; i++) {
      try {
        await this.open(back);
        return this;
      } catch (e) {
        // Il server limita gli ingressi per indirizzo: si aspetta il minuto seguente.
        if (i >= 40) throw e;
        await sleep(2000);
      }
    }
  }

  open(back) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${this.base.replace(/^http/, 'ws')}/api/stanza/${this.code}`);
      this.ws = ws;
      const joined = () => {
        if (!this.view) return;
        this.listeners.delete(joined);
        resolve();
      };
      this.view = null;
      this.listeners.add(joined);
      ws.onopen = () => this.send({ t: 'join', name: this.name, token: this.token, back, ...(this.patches && { patch: true }) });
      ws.onerror = () => { this.listeners.delete(joined); reject(new Error('Connessione rifiutata.')); };
      ws.onclose = () => {
        this.closed = true;
        this.wake();
        // Come l'app: caduta la connessione (o riavviato il server) ci si ricollega, e una scelta persa si rifà.
        if (!this.stay || ws !== this.ws || this.listeners.has(joined)) return;
        this.returns = (this.returns ?? 0) + 1;
        this.sent.clear();
        setTimeout(() => void this.connect().catch((e) => this.errors.push(e.message)), 1000);
      };
      ws.onmessage = (e) => { if (ws === this.ws) this.receive(String(e.data)); };
      this.closed = false;
    });
  }

  receive(data) {
    this.stats.messages++;
    this.stats.chars += data.length;
    const msg = JSON.parse(data);
    if (msg.t === 'view') {
      this.stats.views++;
      this.rev = msg.rev;
      this.update(msg.view, msg.received);
    } else if (msg.t === 'patch') {
      this.stats.patches++;
      if (!this.view || msg.base !== this.rev) {
        this.stats.resyncs++;
        return this.send({ t: 'sync' });
      }
      this.rev = msg.rev;
      this.update(applyPatch(this.view, msg.patch), msg.received);
    } else if (msg.t === 'error') this.errors.push(msg.message);
    else if (msg.t === 'out') this.outs.push(msg.message);
    else if (msg.t === 'check') this.send({ t: 'ping' });
    this.wake();
  }

  update(view, received) {
    if (view.error) this.errors.push(view.error);
    if (received) this.received = received;
    this.view = view;
    for (const what of leaksIn(view)) this.leaks.add(what);
    if (this.auto) this.act();
  }

  wake() {
    for (const l of [...this.listeners]) l();
  }

  until(pred, ms = 30_000, what = 'condizione') {
    return new Promise((resolve, reject) => {
      const check = () => {
        // Mentre ci si ricollega non c'è ancora una vista.
        if (!this.view || !pred(this.view, this)) return;
        clearTimeout(timer);
        this.listeners.delete(check);
        resolve(this.view);
      };
      const timer = setTimeout(() => {
        this.listeners.delete(check);
        const g = this.view?.game;
        reject(new Error(`${this.name}: attesa scaduta (${what}); fase ${g?.phase} ${g?.nightStep} ${g?.day?.step ?? ''} notte ${g?.night}`));
      }, ms);
      this.listeners.add(check);
      check();
    });
  }

  send(msg) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(msg));
  }

  close() {
    this.stay = false;
    this.ws?.close();
  }

  /** La mossa di adesso, una volta sola per ogni momento. */
  move() {
    const { task, game, me } = this.view ?? {};
    if (!task || !game || game.paused) return null;
    const pick = (choices) => {
      const ok = choices.filter((c) => !c.reason);
      return ok.length ? ok[Math.floor(this.rand() * ok.length)].id : null;
    };
    switch (task.k) {
      case 'suspect': return task.done ? null : { t: 'suspect', target: pick(task.choices) };
      case 'wolves': {
        // Il branco segue la proposta del primo lupo.
        const lead = task.pack[0].id;
        if (task.ready[me.pid]) return null;
        if (task.agreed) return { t: 'wolfReady', ready: true };
        if (me.pid === lead) return task.picks[lead] ? null : { t: 'wolfPick', pick: { kind: 'uccidi', target: pick(task.victims) } };
        const want = task.picks[lead];
        return want && task.picks[me.pid]?.target !== want.target ? { t: 'wolfPick', pick: want } : null;
      }
      case 'protect': return { t: 'protect', target: pick(task.choices) };
      case 'lupetto': return task.acked ? null : { t: 'ack' };
      case 'medium': return task.acked ? null : { t: 'ack' };
      case 'see': return task.result ? (task.acked ? null : { t: 'ack' }) : { t: 'see', targets: [pick(task.choices)] };
      case 'copy': return task.result ? (task.acked ? null : { t: 'ack' }) : { t: 'copy', target: pick(task.choices) };
      case 'revive': return task.left && task.choices.length ? { t: 'revive', target: this.rand() < 0.6 ? pick(task.choices) : null } : null;
      case 'owl': return { t: 'owl', target: pick(task.choices) };
      case 'puppet': return { t: 'puppet', target: pick(task.choices) };
      case 'gossip': return { t: 'gossip', target: pick(task.choices) };
      case 'scare': {
        // La scelta appena fatta può non comparire subito: non se ne sorteggia un'altra.
        if (this.scared?.turn !== game.turn) this.scared = { turn: game.turn, target: pick(task.choices) };
        // I fantasmi non sanno chi sono gli altri: vanno tutti sul primo dei nomi proposti, in ordine di tavolo.
        const mine = task.picks[me.pid];
        const named = [mine, ...task.proposed].filter(Boolean);
        const want = task.choices.find((c) => named.includes(c.id))?.id ?? this.scared.target;
        return mine === want ? null : { t: 'scare', target: want };
      }
      case 'arrow': return { t: 'arrow', target: this.rand() < 0.5 ? null : pick(task.choices) };
      case 'coinPower': return task.mine ? null : { t: 'coinPower', power: (task.runoff ?? ['doppioVoto', 'scudo', 'rimanda'])[Math.floor(this.rand() * (task.runoff?.length ?? 3))] };
      case 'coinTarget': return task.mine ? null : { t: 'coinTarget', target: pick(task.choices) };
      case 'vote': return task.mine !== undefined ? null : { t: 'vote', target: this.rand() < 0.1 ? null : pick(task.choices) };
      case 'discuss': return task.ready ? null : { t: 'readyToVote', ready: true };
    }
    return null;
  }

  act() {
    const g = this.view?.game;
    if (!g) return;
    const msg = this.move();
    if (!msg) return;
    // La stessa richiesta non parte due volte nello stesso momento, nemmeno se arriva un'altra vista prima della risposta.
    const key = JSON.stringify([g.id, g.night, g.phase, g.nightStep, g.day?.step, g.day?.round, g.turn, msg.t, msg.pick, msg.target && msg.t === 'scare' ? msg.target : 0, this.view.task.result ? 1 : 0, this.view.task.runoff ? 1 : 0]);
    if (this.sent.has(key)) return;
    this.sent.add(key);
    this.send({ ...msg, turn: g.turn });
  }
}

/** Dove si trova la partita, per capire quando cambia. */
export const momentOf = (g) => g && [g.id, g.night, g.phase, g.nightStep, g.day?.step ?? '', g.day?.round ?? ''].join('|');
