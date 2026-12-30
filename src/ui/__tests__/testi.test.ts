import { describe, expect, it } from 'vitest';
import { boardFacts, buildStory, chronicle, EXTRA_ROLES, gameReducer, reminders, ROLE_ORDER, roleInfo, storyText, toRecord, UNIVERSE_IDS, type ExtraRole, type GameState } from '../../logic';
import { playChecked } from '../../logic/__tests__/invarianti';
import { sayLines } from '../../online/narration';
import { rulings, rulingsFor } from '../screens/faq';
import { matchGuide } from '../screens/matchGuide';
import { ROLE_TEXT } from '../screens/shared';

/** Tutte le stringhe dentro un valore, con il punto in cui stanno. */
function texts(v: unknown, at: string): [string, string][] {
  if (typeof v === 'string') return [[at, v]];
  if (Array.isArray(v)) return v.flatMap((x, i) => texts(x, `${at}[${i}]`));
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => texts(x, `${at}.${k}`));
  return [];
}

const PLURALS = 'lupi|giocatori|voti|notti|partite|persone|monete|minuti|volte|nomi|carte|fantasmi|cittadini|contadini|babbani|abitanti|mantelli|anime';
const MISTAKES: [string, RegExp][] = [
  ['un singolare al plurale', new RegExp(`(?<![\\d.,])1 (${PLURALS})\\b`, 'i')],
  ['un segnaposto', /undefined|\bnull\b|NaN|\[object|\{\w+\}/],
  ['due spazi', / {2}/],
  ['uno spazio prima della punteggiatura', / [,.;:!?](?!\.)/],
  ['punteggiatura doppia', /,,|;;|::|(?<!\.)\.\.(?!\.)|[,;:]\./],
  ['un apostrofo dritto', /'/],
  ['una parola ripetuta', /(?<!\p{L})(di|a|da|in|con|su|per|tra|il|lo|la|le|gli|un|una|e|che|non|del|della|al|alla|si) \1(?!\p{L})/iu],
  ['un articolo sbagliato', /(?<!\p{L})(il (scemo|spavento|scudo|mitomani)|un (scudo|scemo|spirito)|lo (lupo|criceto|tenente|veggente|gufo)|i (scemi|gufi e|indemoniati)|dei (scemi|indemoniati)|un’(altro|indemoniato|innocente è stato))(?!\p{L})/iu],
  ['un nome di prima', /puttan|zittisc|umano come narratore/i],
];
const wrong = (list: [string, string][]) => [...new Set(list.flatMap(([at, t]) => MISTAKES.filter(([, re]) => re.test(t)).map(([what]) => `${at}: ${what} in «${t.slice(0, 140)}»`)))];

describe('testi dell’app', () => {
  it('schede, guida e risposte: niente refusi meccanici, in ogni cronaca e modalità', () => {
    const list = [
      ...[true, false].flatMap((coins) => [true, false].flatMap((trail) => [
        ...texts(matchGuide(coins, trail), `guida ${coins} ${trail}`),
        ...UNIVERSE_IDS.flatMap((u) => ROLE_ORDER.flatMap((r) => texts(roleInfo(r, coins, u, trail), `scheda ${r} ${u} ${coins} ${trail}`))),
        ...texts(rulingsFor(coins, trail), `risposte ${coins} ${trail}`),
      ])),
      ...texts(rulings, 'risposte'),
      ...texts(ROLE_TEXT, 'ruoli'),
    ].filter(([at]) => !/\.(id|role|key|coins|team|art)$/.test(at));
    expect(list.length).toBeGreaterThan(300);
    expect(wrong(list)).toEqual([]);
  });

  it('in Classica guida e schede non parlano di monete', () => {
    const list = [...texts(matchGuide(false), 'guida'), ...ROLE_ORDER.flatMap((r) => texts(roleInfo(r, false), r)), ...texts(rulings.filter((r) => !('coins' in r && r.coins)), 'risposte')];
    expect(list.filter(([, t]) => /monet|braccia incrociate|doppio voto/i.test(t))).toEqual([]);
  });

  it('senza falsa traccia guida, schede e risposte non la nominano', () => {
    for (const coins of [true, false]) {
      const list = [...texts(matchGuide(coins, false), 'guida'), ...ROLE_ORDER.flatMap((r) => texts(roleInfo(r, coins, 'classico', false), r)), ...texts(rulingsFor(coins, false), 'risposte')];
      expect(list.filter(([, t]) => /falsa traccia|false tracce|la traccia/i.test(t))).toEqual([]);
    }
  });

  it('il regolamento è breve: pochi punti per fase, una frase per ruolo, e ogni ruolo ha la sua', () => {
    for (const { title, brief } of matchGuide(true)) {
      expect(brief.length, title).toBeLessThanOrEqual(5);
      for (const line of brief) expect(line.length, line).toBeLessThan(130);
    }
    expect(Object.keys(ROLE_TEXT).sort()).toEqual([...ROLE_ORDER].sort());
    for (const line of Object.values(ROLE_TEXT)) expect(line.length, line).toBeLessThan(60);
  });

  it('partite intere: promemoria, plancia, voce, cronaca e racconto senza errori di numero o segnaposti', () => {
    const list: [string, string][] = [];
    for (const universe of UNIVERSE_IDS)
      for (const [players, wolves, all] of [[5, 1, false], [7, 1, false], [16, 1, true], [24, 3, true]] as const)
        for (const covered of [false, true])
          for (const seed of [1, 2, 3]) {
            const extras: ExtraRole[] = all ? [...EXTRA_ROLES, 'fantasma'] : [];
            const { start, game, actions, failure } = playChecked({ seed, players, wolves, extras, coins: seed !== 2, covered, universe });
            expect(failure).toBeNull();
            const where = `${universe} ${players} ${covered ? 'coperte' : 'scoperte'} ${seed}`;
            let g: GameState = start;
            for (const a of [null, ...actions]) {
              if (a) g = gameReducer(g, a);
              list.push(...texts(reminders(g), `promemoria ${where}`), ...texts(sayLines(g), `voce ${where}`));
              if (!covered) list.push(...texts(boardFacts(g), `plancia ${where}`));
            }
            const record = toRecord(game, '');
            list.push(...texts(game.log.map((e) => e.text), `registro ${where}`), ...texts(chronicle(game.log, universe), `cronaca ${where}`), ...texts(storyText(buildStory(record)), `racconto ${where}`));
          }
    expect(list.length).toBeGreaterThan(5000);
    expect(wrong(list).slice(0, 25)).toEqual([]);
  }, 30_000);
});
