// Riproduce il server della stanza senza rete o orologio reale.
import { runnerImport } from 'vite';

const games = Number(process.argv[2] ?? 25);
const firstSeed = Number(process.argv[3] ?? 1);
if (!Number.isInteger(games) || games < 1 || games > 10000 ||
    !Number.isInteger(firstSeed) || firstSeed < 0 || firstSeed + games > 2 ** 32)
  throw new Error('Uso: npm run simulate -- [partite per scenario, 1–10000] [seme iniziale, intero a 32 bit]');

const { module: { newRoom, handle, nextWake, tick } } = await runnerImport('./src/online/room.ts', { configFile: false });
const { module: { EXTRA_ROLES } } = await runnerImport('./src/logic/setup.ts', { configFile: false });
const ALL = [...EXTRA_ROLES, 'fantasma'];
const scenarios = [
  [],
  ...ALL.map((r) => [r]),
  ['fantasma', 'guaritrice'],
  ['lupetto', 'medium', 'guaritrice', 'mitomane', 'indemoniato'],
  ['burattinaio', 'pettegola', 'fantasma', 'cupido', 'scemo', 'truccavoti'],
  ALL,
].map((extras) => ({ extras, coins: true }));
// Senza le monete del villaggio: né sospetti di notte né braccia incrociate.
scenarios.push({ extras: [], coins: false }, { extras: ALL, coins: false });

function simulate({ extras, coins }, seed) {
  let s = seed;
  const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  let now = 1000;
  let room = newRoom('TEST');
  const send = (msg) => {
    const out = handle(room, room.hostId, msg, now, rand);
    if (out.error) throw new Error(out.error);
    room = out.room;
  };
  send({ t: 'join', name: 'Anna', token: 'simulation-1' });
  send({ t: 'config', config: { mode: 'auto', extras, coins } });
  send({ t: 'bots', fill: true });
  room.members[0].bot = true;
  send({ t: 'start' });
  for (let i = 0; i < 3000 && room.game.phase !== 'fine'; i++) {
    const wake = nextWake(room);
    if (wake == null || room.game.night > 60) break;
    now = Math.max(now, wake);
    room = tick(room, now, rand);
  }
  return room.game;
}

console.log(`10 bot, 15 con tutti i ruoli · ${games} partite per scenario · semi da ${firstSeed} a ${firstSeed + games - 1}`);
console.table(scenarios.map((scenario) => {
  const { extras, coins } = scenario;
  const wins = { lupi: 0, villaggio: 0 };
  const stalls = [];
  let nights = 0;
  let transformations = 0;
  // Il criceto mannaro vivo vince insieme ai lupi, lo scemo uscito al voto insieme al villaggio.
  let hamster = 0;
  let fool = 0;
  for (let seed = firstSeed; seed < firstSeed + games; seed++) {
    const g = simulate(scenario, seed);
    if (!g.winner) {
      stalls.push(seed);
      continue;
    }
    wins[g.winner]++;
    if (g.fool) fool++;
    if (g.winner === 'lupi' && g.players.some((p) => p.role === 'criceto' && p.alive)) hamster++;
    nights += g.night;
    if (g.lupettoTransformedNight !== null) transformations++;
  }
  const done = games - stalls.length;
  const pct = (n) => done ? (100 * n / done).toFixed(1) + '%' : '—';
  if (stalls.length) console.warn('Stalli', extras, coins ? '' : 'senza monete', stalls);
  return {
    extra: (extras === ALL ? 'tutti' : extras.join(', ') || 'nessuno') + (coins ? '' : ' (senza monete)'),
    lupi: pct(wins.lupi),
    villaggio: pct(wins.villaggio),
    'di cui col criceto': pct(hamster),
    'di cui con lo scemo': pct(fool),
    'notti medie': done ? (nights / done).toFixed(2) : '—',
    'lupetto trasformato': pct(transformations),
    stalli: stalls.length,
  };
}));
