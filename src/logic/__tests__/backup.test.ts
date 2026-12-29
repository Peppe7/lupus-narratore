import { describe, expect, it } from 'vitest';
import { CAST, EXTRA_ROLES, buildStory, chronicle, computeStats, hamsterWinner, onCard, parseBackup, toRecord, type GameRecord } from '..';
import { playChecked, random } from './invarianti';

const record = (seed: number): GameRecord => {
  const { game } = playChecked({ seed, players: 16, wolves: 1, extras: [...EXTRA_ROLES, 'fantasma'], coins: true, covered: false, universe: seed % 2 ? 'classico' : 'pirati' });
  return toRecord(game, '2026-01-02T10:00:00Z');
};
/** Tutto quello che lo storico mostra di una partita. */
const show = (rs: GameRecord[]) => {
  computeStats(rs);
  for (const r of rs) {
    hamsterWinner(r);
    chronicle(r.log, r.universe);
    buildStory(r);
    for (const p of r.players) if (Object.hasOwn(CAST, p.role)) onCard(r.universe, p.role);
  }
};
const JUNK = [null, 0, -1, 1e9, '', 'boh', '__proto__', 'constructor', [], [null], {}, { k: 'ucciso' }, true];

/** Cambia o toglie una voce a caso, a qualunque profondità. */
function spoil(root: unknown, rand: () => number) {
  let at = root as Record<string, unknown>;
  for (let depth = 0; depth < 8; depth++) {
    const keys = Object.keys(at);
    if (!keys.length) return;
    const k = keys[Math.floor(rand() * keys.length)];
    const next = at[k];
    if (next && typeof next === 'object' && rand() < 0.8) {
      at = next as Record<string, unknown>;
      continue;
    }
    if (rand() < 0.2) delete at[k];
    else at[k] = structuredClone(JUNK[Math.floor(rand() * JUNK.length)]);
    return;
  }
}

describe('backup rovinati o scritti a mano', () => {
  it('uno sano torna uguale', () => {
    const games = [record(1), record(2)];
    expect(parseBackup(JSON.parse(JSON.stringify({ games })))).toEqual(JSON.parse(JSON.stringify(games)));
  });

  it('o si rifiutano, o lo storico li mostra: non bloccano mai l’app', () => {
    const rand = random(5);
    const games = JSON.stringify([record(3), record(4)]);
    let refused = 0;
    let shown = 0;
    for (let i = 0; i < 3000; i++) {
      const json = { games: JSON.parse(games) };
      for (let k = 0; k <= i % 4; k++) spoil(json, rand);
      let parsed: GameRecord[];
      try {
        // Come da un file: il JSON non ha posti vuoti negli elenchi.
        parsed = parseBackup(JSON.parse(JSON.stringify(json)));
      } catch (e) {
        expect((e as Error).message, JSON.stringify(json).slice(0, 200)).toMatch(/non valid[oa]/);
        refused++;
        continue;
      }
      expect(() => show(parsed)).not.toThrow();
      shown++;
    }
    expect(refused).toBeGreaterThan(100);
    expect(shown).toBeGreaterThan(100);
  }, 30_000);

  it('un ruolo di un’altra versione non fa perdere il backup', () => {
    const r = JSON.parse(JSON.stringify(record(1)));
    for (const p of r.players) p.role = 'vampiro';
    const [game] = parseBackup([r]);
    expect(game.players[0].role).toBe('vampiro');
    expect(() => show([game])).not.toThrow();
  });
});
