import { describe, expect, it } from 'vitest';
import { EXTRA_ROLES, UNIVERSE_IDS, nightSteps, wakeCall, type GameState } from '../../logic';
import { newGame } from '../../logic/__tests__/helpers';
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

  it('al tavolo introduce i sospetti solo alla prima chiamata', () => {
    const g = { ...newGame(), nightStep: 'sospetti' as const };
    expect(tableLines(g)).toHaveLength(2);
    expect(tableLines({ ...g, draft: { ...g.draft, suspectIndex: 1 } })).toEqual([expect.stringMatching(/, indica un sospettato\.$/)]);
  });
});
