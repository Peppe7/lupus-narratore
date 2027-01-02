import { describe, expect, it } from 'vitest';
import { EXTRA_ROLES, MAX_PLAYERS, MIN_PLAYERS, createGame, maxWolves } from '..';
import type { ExtraCard, ExtraRole } from '../types';
import { playChecked, randomTable, replayProblem, type Table } from './invarianti';

/** Il resoconto di una partita fallita: basta il tavolo, con il suo seme, a rifarla uguale. */
const check = (table: Table) => {
  const { game, actions, failure } = playChecked(table);
  expect(failure && { problema: failure.problem, tavolo: table, notte: failure.night, fase: failure.phase, passo: failure.step, mossa: failure.action }).toBeNull();
  return { game, actions };
};

describe('partite a caso, controllate a ogni mossa', () => {
  // Per provarne di più: node scripts/qa/motore.mjs
  it.each(Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i))('%i giocatori', (n) => {
    for (let k = 0; k < 6; k++) check(randomTable(n * 1000 + k, n));
  });

  it('ogni coppia di ruoli facoltativi, con i fantasmi, in Party e a carte coperte', () => {
    let seed = 50_000;
    for (const [i, a] of EXTRA_ROLES.entries())
      for (const b of EXTRA_ROLES.slice(i + 1)) {
        const extras: ExtraRole[] = [a, b, 'fantasma'];
        check({ seed: seed++, players: 10, wolves: Math.min(2, maxWolves(10, extras)), extras, coins: true, covered: seed % 3 === 0, universe: 'classico' });
      }
  }, 30_000);

  it('salvare, riaprire e annullare non cambia niente', () => {
    for (let seed = 90_000; seed < 90_012; seed++) {
      const table = randomTable(seed, 12);
      const { game, actions } = check(table);
      expect(replayProblem(table, actions, game), `seme ${seed}`).toBeNull();
    }
  });
});

describe('una partita nuova non eredita niente', () => {
  it('dopo una partita con ogni ruolo e potere', () => {
    const cards: ExtraCard[] = [...EXTRA_ROLES];
    const table: Table = { seed: 77, players: 16, wolves: 1, extras: [...cards, 'fantasma'], coins: true, covered: false, universe: 'classico' };
    const { game } = check(table);
    const again = createGame({ players: game.players, wolves: 1, extras: table.extras, seed: 5, id: 'nuova' });
    expect(again).toEqual(createGame({ players: game.players.map((p) => ({ name: p.name, role: p.role })), wolves: 1, extras: table.extras, seed: 5, id: 'nuova' }));
    expect(again).toMatchObject({
      night: 1, phase: 'notte', nightStep: 'intro', coins: 0, ghosts: [], log: [], winner: null, morning: null, day: null, doubleVote: null, shield: null,
      lastProtected: null, lupettoTransformedNight: null, used: { braccia: false, falsaTraccia: false },
    });
    expect(again.players.every((p) => p.alive && !p.death)).toBe(true);
    for (const k of ['revives', 'mythoman', 'mythoAgain', 'quietNights', 'lastVoted', 'lovers', 'cupidFirst', 'cupidNames', 'rigged', 'lastGossip', 'gossipNames', 'fool'] as const) expect(again[k]).toBeUndefined();
    expect(Object.values(again.powers).every((n) => n === 0)).toBe(true);
  });
});
