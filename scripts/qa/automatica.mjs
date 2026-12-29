// Una partita intera con il narratore automatico e i suoi tempi veri (voci comprese), contro `wrangler dev`: dura parecchi minuti.
//   node scripts/qa/automatica.mjs --base http://127.0.0.1:8787 [--giocatori 8] [--seme 1] [--minuti 30]
import { parseArgs } from 'node:util';
import { Player, createRoom, localBase, momentOf, sleep } from './client.mjs';

const { values: o } = parseArgs({ options: { base: { type: 'string', default: 'http://127.0.0.1:8787' }, giocatori: { type: 'string', default: '8' }, seme: { type: 'string', default: '1' }, minuti: { type: 'string', default: '30' } } });
const base = localBase(o.base);
const n = Number(o.giocatori);
const code = await createRoom(base);
const host = await new Player(base, code, 'Gioca 01', { seed: Number(o.seme) * 100 }).connect();
const players = [host, ...(await Promise.all(Array.from({ length: n - 1 }, (_, i) => new Player(base, code, `Gioca ${String(i + 2).padStart(2, '0')}`, { seed: Number(o.seme) * 100 + i + 1 }).connect())))];
const extras = ['lupetto', 'medium', 'fantasma'].slice(0, Math.max(0, n - 5));
host.send({ t: 'config', config: { mode: 'auto', extras, minutes: 1 } });
await host.until((v) => v.config.mode === 'auto' && v.config.extras.length === extras.length && !v.startBlock, 15000, 'sala pronta');
host.send({ t: 'start' });
await Promise.all(players.map((p) => p.until((v) => !!v.game, 15000, 'carte')));
const start = Date.now();
let at = '';
let since = Date.now();
let longest = [0, ''];
const steps = new Set();
while (host.view.game.phase !== 'fine') {
  const g = host.view.game;
  const now = momentOf(g) + g.turn;
  if (now !== at) {
    if (at && Date.now() - since > longest[0]) longest = [Date.now() - since, at];
    at = now;
    since = Date.now();
    steps.add(g.phase === 'notte' ? g.nightStep : g.day ? g.day.step : g.phase);
  }
  if (Date.now() - since > 150_000 || Date.now() - start > Number(o.minuti) * 60_000) {
    console.error('FERMA', at);
    process.exit(1);
  }
  // Si sceglie solo quando la voce ha finito, come fa l'app.
  const clock = Date.now();
  if (!g.openAt || clock >= g.openAt + 150) for (const p of players) p.act();
  await sleep(200);
}
await Promise.all(players.map((p) => p.until((v) => v.game.phase === 'fine', 10000, 'fine')));
const same = new Set(players.map((p) => JSON.stringify([p.view.game.winner, p.view.game.players]))).size;
const leaks = [...new Set(players.flatMap((p) => [...p.leaks]))];
const errors = [...new Set(players.flatMap((p) => p.errors))];
console.log(JSON.stringify({ giocatori: n, notti: host.view.game.night, vincitore: host.view.game.winner, minuti: Math.round((Date.now() - start) / 6000) / 10, momenti: [...steps], attesa_massima_s: Math.round(longest[0] / 1000), attesa: longest[1], stati_finali_diversi: same, segreti: leaks, errori: errors }));
process.exit(same === 1 && !leaks.length && !errors.length ? 0 : 1);
