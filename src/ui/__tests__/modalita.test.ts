import { expect, it } from 'vitest';
import { matchGuide } from '../screens/matchGuide';

it('Party aggiunge solo un capitolo finale alla partita Classica', () => {
  const classic = matchGuide(false);
  const party = matchGuide(true);
  expect(classic.at(-1)?.title).toBe('La fine della partita');
  expect(JSON.stringify(classic)).not.toMatch(/monet|doppio voto|scudo|braccia incrociate|party/i);
  expect(party.slice(0, -1)).toEqual(classic);
  expect(party.at(-1)?.title).toContain('Party');
  expect(party.at(-1)?.role).toBe('monete');
});
