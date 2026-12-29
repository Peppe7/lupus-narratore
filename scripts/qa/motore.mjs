// Tante partite a caso sul motore, controllate a ogni mossa (vedi src/logic/__tests__/invarianti.ts). Niente rete.
//   node scripts/qa/motore.mjs [--partite 20000] [--seme 1] [--processi 4] [--fallimenti cartella]
import { fork } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { runnerImport } from 'vite';

const { values: o } = parseArgs({
  options: {
    partite: { type: 'string', default: '20000' },
    seme: { type: 'string', default: '1' },
    processi: { type: 'string', default: String(Math.max(1, Math.min(4, availableParallelism() - 1))) },
    fallimenti: { type: 'string' },
    parte: { type: 'string' },
  },
});
const total = Number(o.partite);
const first = Number(o.seme);
const jobs = Number(o.processi);
if (![total, first, jobs].every(Number.isInteger) || total < 1 || jobs < 1) throw new Error('Servono numeri interi.');

if (o.parte !== undefined) {
  const { module: m } = await runnerImport('./src/logic/__tests__/invarianti.ts', { configFile: false });
  const out = { games: 0, moves: 0, nights: 0, maxNights: 0, lupi: 0, villaggio: 0, covered: 0, party: 0, replayed: 0, sizes: {}, roles: {}, tables: new Set(), failures: [] };
  for (let seed = first + Number(o.parte); seed < first + total; seed += jobs) {
    const table = m.randomTable(seed);
    let r;
    try {
      r = m.playChecked(table);
    } catch (e) {
      out.failures.push({ table, problem: `errore: ${e.stack}` });
      continue;
    }
    out.games++;
    if (r.failure) {
      out.failures.push(r.failure);
      continue;
    }
    // Rifare la partita da capo costa: una su venti.
    if (seed % 20 === 0) {
      const problem = m.replayProblem(table, r.actions, r.game);
      if (problem) out.failures.push({ table, problem, actions: r.actions });
      out.replayed++;
    }
    out.moves += r.actions.length;
    out.nights += r.game.night;
    out.maxNights = Math.max(out.maxNights, r.game.night);
    out[r.game.winner]++;
    out.covered += table.covered;
    out.party += table.coins;
    out.sizes[table.players] = (out.sizes[table.players] ?? 0) + 1;
    for (const e of table.extras) out.roles[e] = (out.roles[e] ?? 0) + 1;
    out.tables.add(`${table.players}|${table.wolves}|${table.extras}|${table.coins}|${table.covered}|${table.universe}`);
  }
  process.send({ ...out, tables: [...out.tables] }, () => process.exit(0));
} else {
  const began = performance.now();
  const parts = await Promise.all(
    Array.from({ length: jobs }, (_, i) => new Promise((done, fail) => {
      const child = fork(import.meta.filename, ['--partite', o.partite, '--seme', o.seme, '--processi', String(jobs), '--parte', String(i)]);
      let got;
      child.on('message', (m) => (got = m));
      child.on('exit', (code) => (got ? done(got) : fail(new Error(`Processo ${i} uscito con ${code}`))));
    })),
  );
  const sum = (k) => parts.reduce((n, p) => n + p[k], 0);
  const merge = (k) => parts.reduce((all, p) => (Object.entries(p[k]).forEach(([x, n]) => (all[x] = (all[x] ?? 0) + n)), all), {});
  const failures = parts.flatMap((p) => p.failures);
  console.log({
    partite: sum('games'), semi: `${first}–${first + total - 1}`, tavoliDiversi: new Set(parts.flatMap((p) => p.tables)).size, mosse: sum('moves'),
    nottiMedie: +(sum('nights') / sum('games')).toFixed(2), nottiMassime: Math.max(...parts.map((p) => p.maxNights)),
    vinceIlVillaggio: sum('villaggio'), vinconoILupi: sum('lupi'), aCarteCoperte: sum('covered'), inParty: sum('party'), rifatteDaCapo: sum('replayed'),
    fallite: failures.length, secondi: +((performance.now() - began) / 1000).toFixed(1),
  });
  console.log('Partite per numero di giocatori', merge('sizes'));
  console.log('Partite per ruolo facoltativo', merge('roles'));
  for (const f of failures.slice(0, 10)) console.log('NO', f.problem, JSON.stringify({ tavolo: f.table, notte: f.night, fase: f.phase, passo: f.step, mossa: f.action }));
  if (o.fallimenti && failures.length) {
    mkdirSync(o.fallimenti, { recursive: true });
    for (const f of failures) writeFileSync(join(o.fallimenti, `seme-${f.table.seed}.json`), JSON.stringify(f, null, 2));
  }
  process.exit(failures.length ? 1 : 0);
}
