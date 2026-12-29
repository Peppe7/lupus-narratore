import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createGame, nightSteps, onStage, type GameState, type NightStep, type Role } from '../../logic';
import { ALL_EXTRAS, DECK } from '../../logic/__tests__/helpers';
import { Night } from '../screens/Night';
import { PrefsContext } from '../screens/shared';

const roles: Role[] = [...DECK, 'lupo', 'lupo', 'cittadino'];
const start = createGame({ players: roles.map((role, i) => ({ name: `${role}-${i}`, role })), wolves: 3, extras: ALL_EXTRAS, seed: 4 });

/** I nomi sulla plancia di chi narra, e se in questo passo si tocca un nome per scegliere. */
const board = (g: GameState) => {
  const prefs = { flavor: false, say: () => {}, timerMinutes: 3, setTimerMinutes: () => {}, phones: true };
  const html = renderToStaticMarkup(createElement(PrefsContext.Provider, { value: prefs }, createElement(Night, { g, dispatch: () => {} })));
  return { picking: /<button[^>]*class="bcell/.test(html), names: [...html.matchAll(/class="bcell-name">([^<]+)</g)].map((m) => m[1]) };
};
const CHOOSE: NightStep[] = [
  'sospetti', 'lupi', 'tenente', 'veggente', 'gufo', 'burattinaio', 'pettegola', 'fantasma', 'guaritrice', 'cupido', 'truccavoti', 'mitomane',
];
const STEPS = [...new Set([...nightSteps(start), ...CHOOSE])];
/** Chi può indicare anche se stesso resta sulla plancia. */
const SELF: NightStep[] = ['tenente', 'truccavoti'];

describe('plancia di notte', () => {
  // Un cittadino è già fuori ed è un fantasma, così anche lui e la guaritrice hanno qualcosa da fare.
  const night = { ...start, ghosts: [start.players.at(-1)!.id], players: start.players.map((p, i) => (i === roles.length - 1 ? { ...p, alive: false } : p)) };

  it.each(STEPS)('%s: mentre si sceglie, chi è chiamato non compare se non può indicarsi', (nightStep) => {
    // Per i sospetti serve l'ordine di chiamata: si parte dal primo vivo.
    const draft = nightStep === 'sospetti' ? { ...night.draft, suspectOrder: [night.players[0].id], suspectIndex: 0 } : night.draft;
    const g: GameState = { ...night, nightStep, draft };
    const { picking, names } = board(g);
    expect(picking).toBe(CHOOSE.includes(nightStep));
    const gone = picking && !SELF.includes(nightStep) ? onStage(g).map((p) => p.id) : [];
    if (picking && !SELF.includes(nightStep)) expect(gone.length).toBeGreaterThan(0);
    expect(names).toEqual(g.players.filter((p) => !gone.includes(p.id)).map((p) => p.name));
  });

  it('chi si è unito al branco sparisce insieme ai lupi', () => {
    const joined = start.players.find((p) => p.role === 'mitomane')!;
    const g: GameState = { ...night, nightStep: 'lupi', night: 2, mythoman: 'lupo' };
    expect(onStage(g).map((p) => p.id)).toContain(joined.id);
    expect(board(g).names).not.toContain(joined.name);
    expect(board(g).names).toHaveLength(start.players.length - 4);
  });
});
