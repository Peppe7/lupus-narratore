import { describe, expect, it } from 'vitest';
import {
  alivePlayers, boardFacts, boardTags, createGame, dayVoters, gameReducer, onStage, randomMove, randomVote,
  validateAction, type GameAction, type GameState, type Role,
} from '..';
import { ALL_EXTRAS, DECK } from './helpers';

const roles: Role[] = [...DECK, 'lupo', 'lupo', 'cittadino'];
const game = (coins = true) =>
  createGame({ players: roles.map((role, i) => ({ name: `${role} ${i}`, role })), wolves: 3, extras: ALL_EXTRAS, seed: 4, coins });
const id = (g: GameState, role: Role) => g.players.find((p) => p.role === role)!.id;
const texts = (g: GameState, role: Role) => (boardTags(g)[id(g, role)] ?? []).map((t) => t.text);
const act = (g: GameState, a: GameAction) => {
  expect(validateAction(g, a), a.type).toBeNull();
  return gameReducer(g, a);
};
/** Porta la notte fino al passo chiesto, senza che i ruoli prima facciano altro che il minimo. */
const at = (g: GameState, nightStep: GameState['nightStep'], more: Partial<GameState> = {}): GameState => ({ ...g, nightStep, ...more });

describe('plancia di chi narra', () => {
  it('ogni mossa registrata di notte compare sul giocatore scelto', () => {
    let g = at(game(), 'lupi', { night: 2 });
    g = act(g, { type: 'WOLVES', choice: { kind: 'uccidi', target: id(g, 'cittadino') }, falseTrail: id(g, 'gufo') });
    g = act(at(g, 'tenente'), { type: 'PROTECT', target: id(g, 'medium') });
    g = act(at(g, 'veggente'), { type: 'SEE', targets: [id(g, 'gufo')] });
    g = act(at(g, 'gufo'), { type: 'OWL', target: id(g, 'medium') });
    g = act(at(g, 'burattinaio'), { type: 'PUPPET', target: id(g, 'pettegola') });
    g = act(at(g, 'pettegola'), { type: 'GOSSIP', target: id(g, 'scemo') });
    g = act(at(g, 'fantasma', { ghosts: [id(g, 'cittadino')] }), { type: 'SCARE', target: id(g, 'scemo') });
    g = act(at(g, 'cupido', { ghosts: [] }), { type: 'CUPID', target: id(g, 'medium') });
    expect(texts(g, 'medium')).toEqual(['protetto', 'domani al ballottaggio', 'prima freccia']);
    expect(boardFacts(g)).toContain('Cupido: gli resta una freccia');
    g = act(at(g, 'cupido'), { type: 'CUPID', target: id(g, 'scemo') });
    g = act(at(g, 'truccavoti', { rigFirst: id(g, 'lupetto') }), { type: 'RIG', target: id(g, 'gufo') });
    expect(texts(g, 'cittadino')).toEqual(['vittima di stanotte']);
    expect(texts(g, 'gufo')).toEqual(['falsa traccia', 'Veggente: SÌ', 'Truccavoti: stanotte']);
    expect(texts(g, 'medium')).toEqual(['protetto', 'domani al ballottaggio', 'frecciato']);
    expect(texts(g, 'pettegola')).toEqual(['domani fa penitenza']);
    expect(texts(g, 'scemo')).toEqual(['domani non parla e non vota', 'Pettegola: stanotte', 'frecciato']);
    expect(boardFacts(g)).toEqual([
      'Monete: 0', 'Braccia incrociate: disponibili', 'Falsa traccia: disponibile', 'Risurrezioni rimaste: 2',
      'Cupido: ha già una coppia',
    ]);

    // Al mattino restano gli effetti sul giorno.
    g = act(at(g, 'giro'), { type: 'NEXT' });
    expect(g.phase).toBe('mattina');
    expect(g.players.find((p) => p.role === 'cittadino')!.alive).toBe(false);
    expect(texts(g, 'cittadino')).toEqual(['fantasma']);
    expect(texts(g, 'gufo')).toEqual([`scambia i voti con ${g.players.find((p) => p.role === 'lupetto')!.name}`]);
    expect(texts(g, 'medium')).toEqual(['indicato per il ballottaggio', 'frecciato']);
    expect(texts(g, 'scemo')).toEqual(['oggi non parla e non vota', 'frecciato']);
    expect(texts(g, 'pettegola')).toEqual([`penitenza: ${g.morning!.penance!.what}`]);
    expect(boardFacts(g)).toContain('Falsa traccia: usata');
  });

  it('dice a chi tocca, anche quando il ruolo è già fuori', () => {
    const g = at(game(), 'tenente');
    expect(onStage(g).map((p) => p.role)).toEqual(['tenente']);
    const out = { ...g, players: g.players.map((p) => (p.role === 'tenente' ? { ...p, alive: false } : p)) };
    expect(onStage(out).map((p) => p.role)).toEqual(['tenente']);
    expect(onStage(at(g, 'lupi')).map((p) => p.role)).toEqual(['lupo', 'lupo', 'lupo']);
    expect(onStage(at(g, 'intro'))).toEqual([]);
    expect(onStage({ ...g, phase: 'giorno' })).toEqual([]);
  });

  it('senza monete non ne parla, e in partite intere non dice mai niente di chi non c’è', () => {
    for (const coins of [true, false]) {
      let g = game(coins);
      let seed = 9;
      const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
      for (let i = 0; i < 1500 && g.phase !== 'fine'; i++) {
        const tags = boardTags(g);
        for (const key of Object.keys(tags)) expect(g.players.some((p) => p.id === key)).toBe(true);
        const all = JSON.stringify([tags, boardFacts(g)]);
        expect(all).not.toMatch(/undefined|null/);
        if (!coins) expect(all).not.toMatch(/sospett|Monete|Braccia|scudo|2 voti/);
        g = act(g, g.phase === 'giorno' && g.day!.step === 'voto'
          ? { type: 'DAY_VOTES', votes: Object.fromEntries(dayVoters(g).map((p) => [p.id, randomVote(g, p.id, rand)])) }
          : randomMove(g, rand) ?? { type: 'NEXT' });
      }
      expect(g.phase).toBe('fine');
      expect(alivePlayers(g).length).toBeLessThan(g.players.length);
    }
  });
});
