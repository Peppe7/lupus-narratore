import { describe, expect, it } from 'vitest';
import { CLASSIC, EXTRA_ROLES, UNIVERSE_IDS, WIN_EMPTY, morningDeaths, nameOf, nightSteps, universeOf, victoryLines, wakeCall, type GameState } from '../../logic';
import { act, bigGame, newGame, nextMove } from '../../logic/__tests__/helpers';
import { FIXED_LINES, calledRole, nightMood, sayLines, tableLines } from '../narration';

describe('narrazione della notte', () => {
  it('La Porta apre soltanto la prima notte classica con atmosfera attiva', () => {
    const g = newGame();
    const intro = sayLines(g);
    expect(intro).toHaveLength(4);
    expect(intro[0]).toMatch(/^Chiudete gli occhi/);
    expect(intro.at(-1)).toBe('Sono io. Apri.');
    expect(intro.every((line) => FIXED_LINES.includes(line))).toBe(true);
    expect(tableLines(g)).toEqual(intro);
    expect(tableLines(g, false)).toEqual(['Buonanotte villaggio. Chiudete gli occhi.']);
    for (const universe of UNIVERSE_IDS) {
      const state = { ...g, settings: { universe } };
      if (universe !== 'classico') expect(sayLines(state)).toHaveLength(1);
      for (let night = 2; night <= 15; night++) {
        const lines = sayLines({ ...state, night });
        expect(lines).toHaveLength(1);
        expect(lines).not.toEqual(sayLines({ ...state, night: night - 1 }));
      }
    }
  });

  it('varia ogni passo senza rivelare se il ruolo è vivo e conserva la chiamata', () => {
    const game = newGame();
    const g = { ...game, discovering: true, settings: { extras: EXTRA_ROLES, wolves: 1 } };
    const steps = nightSteps(g);
    expect(steps).toEqual(expect.arrayContaining(EXTRA_ROLES));
    for (const nightStep of steps.filter((s) => s !== 'intro')) {
      const step: GameState = { ...g, nightStep };
      const role = calledRole(nightStep);
      const lines = sayLines(step);
      const mood = nightMood(step, true)!;
      expect(FIXED_LINES).toContain(mood);
      expect(lines).toContain(mood);
      expect(tableLines(step)).toContain(mood);
      expect(sayLines(step, false)).not.toContain(mood);
      expect(tableLines(step, false)).not.toContain(mood);
      if (role) {
        expect(lines.at(-1)).toBe(wakeCall(role));
        expect(sayLines(step, false).at(-1)).toBe(wakeCall(role));
        expect(sayLines({ ...step, players: step.players.map((p) => ({ ...p, alive: false })) })).toEqual(lines);
      }
      for (let night = 2; night <= 15; night++)
        expect(nightMood({ ...step, night }, true)).not.toBe(nightMood({ ...step, night: night - 1 }, true));
    }
  });

  it('a partita finita si dice prima chi è uscito per ultimo, poi chi ha vinto', () => {
    const g = newGame();
    const end = { ...g, phase: 'fine' as const, winner: 'villaggio' as const };
    const vote = { step: 'esito' as const, round: 1 as const, candidates: null, lastTally: null, eliminated: 'p2', finalTie: false };
    expect(sayLines({ ...end, day: vote }, false)).toEqual(['Il villaggio ha eliminato Lupo2.', ...victoryLines(end, false)]);
    expect(tableLines({ ...end, day: vote }, false)[0]).toBe('Il villaggio ha eliminato Lupo2.');
    let seed = 1;
    const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
    const seen = { alba: 0, voto: 0 };
    for (let k = 0; k < 40; k++) {
      let s = { ...bigGame(12, ['guaritrice', 'gufo'], k + 1), id: `g${k}` };
      while (s.phase !== 'fine') s = act(s, nextMove(s, rand));
      const said = sayLines(s).join(' ');
      const last = s.day?.eliminated ? [s.day.eliminated] : morningDeaths(s);
      seen[s.day?.eliminated ? 'voto' : 'alba']++;
      expect(last.length).toBeGreaterThan(0);
      for (const id of last) expect(said).toContain(nameOf(s, id));
      expect(sayLines(s).slice(-victoryLines(s, true).length)).toEqual(victoryLines(s, true));
    }
    expect(seen.alba).toBeGreaterThan(0);
    expect(seen.voto).toBeGreaterThan(0);
  });

  it('se non è rimasto nessuno il villaggio vince senza festa, e l’alba non dice mai come si è morti', () => {
    const g = newGame();
    for (const universe of UNIVERSE_IDS) {
      const none: GameState = { ...g, phase: 'fine', winner: 'villaggio', settings: { universe }, players: g.players.map((p) => ({ ...p, alive: false })) };
      expect(sayLines(none)).toEqual([WIN_EMPTY]);
      const { death, two } = universeOf(universe).lines ?? CLASSIC;
      for (const line of [...death, ...two]) expect(line).not.toMatch(/lup[oi]|branco|criceto|veggente|cupido/i);
    }
  });

  it('al tavolo introduce i sospetti solo alla prima chiamata', () => {
    const g = { ...newGame(), nightStep: 'sospetti' as const };
    expect(tableLines(g)).toHaveLength(2);
    expect(tableLines({ ...g, draft: { ...g.draft, suspectIndex: 1 } })).toEqual([expect.stringMatching(/, indica un sospettato\.$/)]);
  });
});
