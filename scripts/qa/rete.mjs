// Prove di rete con WebSocket veri: partite automatiche intere, scrutini simultanei e misure. Con i tempi veri una partita
// dura decine di minuti: conviene il server con l'orologio accelerato.
//   npx wrangler dev scripts/qa/veloce.mjs --port 8787
//   node scripts/qa/rete.mjs --base http://127.0.0.1:8787 --giocatori 30 --partite 1 [--extra tutti] [--seme 1] [--bot 0] [--espulsi 0] [--viste intere] [--json file]
// --bot: posti riempiti dalla stanza (si ferma da sola al numero adatto ai ruoli). --espulsi: persone tolte dall'host appena date
// le carte, e al loro posto gioca un bot: è il modo vero per averne quanti si vuole, fino a 30.
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { Player, createRoom, localBase, momentOf, sleep } from './client.mjs';

const { values: o } = parseArgs({
  options: {
    base: { type: 'string', default: 'http://127.0.0.1:8787' },
    giocatori: { type: 'string', default: '30' },
    partite: { type: 'string', default: '1' },
    bot: { type: 'string', default: '0' },
    espulsi: { type: 'string', default: '0' },
    lupi: { type: 'string' },
    seme: { type: 'string', default: '1' },
    extra: { type: 'string', default: 'tutti' },
    universo: { type: 'string', default: 'classico' },
    classica: { type: 'boolean', default: false },
    viste: { type: 'string', default: 'parziali' },
    json: { type: 'string' },
  },
});
const base = localBase(o.base);
const ALL = ['lupetto', 'medium', 'gufo', 'burattinaio', 'pettegola', 'guaritrice', 'cupido', 'criceto', 'scemo', 'indemoniato', 'truccavoti', 'mitomane', 'fantasma'];
const n = Number(o.giocatori);
const gone = Number(o.espulsi);
const bots = Number(o.bot) + gone;
const extras = o.extra === 'tutti' ? [...ALL.slice(0, Math.max(0, n - 3 - (n >= 15 ? 0 : 1))), ...(n >= 15 ? ['fantasma'] : [])].filter((x, i, a) => a.indexOf(x) === i) : o.extra === 'nessuno' ? [] : o.extra.split(',');
const pct = (list, p) => list.length ? Math.round([...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))]) : null;
const span = (list) => ({ n: list.length, mediana: pct(list, 0.5), p95: pct(list, 0.95), max: list.length ? Math.round(Math.max(...list)) : null });

async function game(index) {
  const seed = Number(o.seme) + index;
  const code = await createRoom(base);
  const all = [];
  const add = async (name, i) => {
    const p = new Player(base, code, name, { seed: seed * 1000 + i, patches: o.viste !== 'intere' });
    all.push(p);
    return p.connect();
  };
  const label = (i) => `Giocatore ${String(i + 1).padStart(2, '0')}`;
  const host = await add(label(0), 0);
  // Ingresso simultaneo, a gruppi per stare nel limite di richieste.
  const players = [host, ...(await Promise.all(Array.from({ length: n - Number(o.bot) - 1 }, (_, i) => add(label(i + 1), i + 1))))];
  host.send({ t: 'config', config: { mode: 'auto', extras, coins: !o.classica, universe: o.universo, ...(o.lupi && { wolves: Number(o.lupi) }) } });
  await host.until((v) => v.config.mode === 'auto' && v.config.extras.length === extras.length, 15000, 'impostazioni');
  if (Number(o.bot)) {
    host.send({ t: 'bots', fill: true });
    await host.until((v) => v.members.some((m) => m.bot), 15000, 'bot');
  }
  await host.until((v) => !v.startBlock, 15000, 'partita pronta');
  const seats = host.view.members.length;
  const m = { carte: [], voto: [], ballottaggio: [] };
  const volume = { voto: [], ballottaggio: [], carte: [] };
  const total = () => all.reduce((s, p) => ({ messages: s.messages + p.stats.messages, chars: s.chars + p.stats.chars }), { messages: 0, chars: 0 });
  /** Tempo e traffico da un comando finché tutti sono nel momento nuovo. */
  const measure = async (kind, start, done) => {
    const from = total();
    const t0 = performance.now();
    start();
    await Promise.all(all.map((p) => p.until(done, 60_000, kind)));
    const ms = performance.now() - t0;
    m[kind].push(ms);
    if (volume[kind]) {
      await sleep(150);
      const to = total();
      volume[kind].push({ messages: to.messages - from.messages, chars: to.chars - from.chars });
    }
    return ms;
  };
  const t0 = Date.now();
  await measure('carte', () => host.send({ t: 'start' }), (v) => !!v.game);
  const left = players.splice(1, gone);
  for (const p of left) host.send({ t: 'kick', id: p.view.me.id });
  if (gone) await host.until((v) => v.members.filter((x) => x.standIn).length === gone, 20000, 'bot al posto di chi è stato espulso');
  for (const p of left) all.splice(all.indexOf(p), 1);
  let turn = '';
  let since = 0;
  while (host.view.game.phase !== 'fine') {
    const g = host.view.game;
    if (g.turn !== turn) [turn, since] = [g.turn, Date.now()];
    else if (Date.now() - since > 200_000) throw new Error('Partita ferma: ' + momentOf(g));
    const at = momentOf(g);
    const moved = (v) => momentOf(v.game) !== at;
    // Scrutinio: tutti votano nello stesso istante.
    if (g.phase === 'giorno' && g.day.step === 'voto' && !bots) {
      const kind = g.day.round === 2 ? 'ballottaggio' : 'voto';
      await Promise.all(all.map((p) => p.until((v) => momentOf(v.game) === at, 30000, 'allineamento')));
      await sleep(60);
      await measure(kind, () => { for (const p of players) p.act(); }, moved);
      continue;
    }
    for (const p of players) p.act();
    await sleep(20);
  }
  await Promise.all(all.map((p) => p.until((v) => v.game?.phase === 'fine', 20000, 'fine per tutti')));
  // Coerenza: tutti hanno lo stesso stato pubblico finale.
  const publicOf = (v) => JSON.stringify([v.game.night, v.game.winner, v.game.fool, v.game.players.map((p) => [p.id, p.alive, p.role])]);
  const finals = new Set(all.map((p) => publicOf(p.view)));
  // Riconnessione a partita finita: vista intera.
  const again = all[1] ?? all[0];
  again.close();
  await sleep(100);
  const r0 = performance.now();
  const before = again.stats.chars;
  await again.connect();
  const reconnect = { ms: Math.round(performance.now() - r0), chars: again.stats.chars - before };
  const t = total();
  const out = {
    stanza: code, seme: seed, giocatori: seats, bot: bots && host.view.members.filter((x) => x.bot || x.substitute).length, extra: extras.length, universo: o.universo, modalita: o.classica ? 'classica' : 'party',
    notti: host.view.game.night, vincitore: host.view.game.winner, durata_s: Math.round((Date.now() - t0) / 1000),
    messaggi: t.messages, caratteri: t.chars, viste: all.reduce((s, p) => s + p.stats.views, 0), parziali: all.reduce((s, p) => s + p.stats.patches, 0),
    risincronizzazioni: all.reduce((s, p) => s + p.stats.resyncs, 0), stati_finali_diversi: finals.size,
    segreti_a_chi_non_deve: [...new Set([...all, ...left].flatMap((p) => [...p.leaks]))],
    errori: [...new Set(all.flatMap((p) => p.errors))], riconnessione: reconnect,
    tempi_ms: Object.fromEntries(Object.entries(m).filter(([, x]) => x.length).map(([k, x]) => [k, span(x)])),
    traffico: Object.fromEntries(Object.entries(volume).filter(([, x]) => x.length).map(([k, x]) => [k, { messaggi: Math.round(x.reduce((s, y) => s + y.messages, 0) / x.length), caratteri: Math.round(x.reduce((s, y) => s + y.chars, 0) / x.length) }])),
    vista_max: Math.max(...all.map((p) => JSON.stringify(p.view).length)),
  };
  for (const p of all) p.close();
  return out;
}

const results = [];
let failed = 0;
for (let i = 0; i < Number(o.partite); i++) {
  try {
    const r = await game(i);
    results.push(r);
    console.log(JSON.stringify(r));
    if (r.stati_finali_diversi !== 1 || r.segreti_a_chi_non_deve.length || r.errori.length) failed++;
  } catch (e) {
    failed++;
    console.error('FALLITA', { seme: Number(o.seme) + i, giocatori: n, bot: bots, extra: extras }, e.message);
  }
}
if (o.json) writeFileSync(o.json, JSON.stringify(results, null, 2));
process.exit(failed ? 1 : 0);
