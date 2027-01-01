import { describe, expect, it } from 'vitest';
import {
  CAST,
  ROLE_ORDER,
  UNIVERSES,
  UNIVERSE_IDS,
  boardFacts,
  boardTags,
  buildStory,
  chronicle,
  createGame,
  dayVoters,
  gameReducer,
  gossipTargetError,
  identifyRole,
  inUniverse,
  isFeminine,
  morningLinesFlavored,
  nightIntroLine,
  onCard,
  parseBackup,
  randomMove,
  randomVote,
  reminders,
  roleInfo,
  storyText,
  toRecord,
  universeOf,
  validateAction,
  wakeCall,
  wakeTitle,
  type GameAction,
  type GameRecord,
  type GameState,
  type Role,
  type StoryEvent,
  type Team,
} from '..';
import { sayLines, tableLines } from '../../online/narration';
import { ALL_EXTRAS, DECK } from './helpers';

const NAMES = 'ABCDEFGHIJ'.split('');
const game = (universe?: (typeof UNIVERSE_IDS)[number], id = 'x') =>
  createGame({ players: NAMES.map((name) => ({ name, role: null })), discover: true, universe, id });

const EVENTS: StoryEvent[] = [
  { k: 'braccia' },
  { k: 'ucciso', who: 'A' },
  { k: 'salvato', who: 'A', by: 'tenente' },
  { k: 'salvato', who: 'A', by: 'scudo' },
  { k: 'trasformato', who: 'C' },
  { k: 'zittito', who: 'A' },
  { k: 'traccia', who: 'A' },
  { k: 'visione', seen: [{ who: 'A', yes: false }, { who: 'B', yes: true }, { who: 'D', yes: true }] },
  { k: 'fiutato', who: 'B' },
  { k: 'diviso' },
  { k: 'monete', power: 'doppioVoto', who: 'A' },
  { k: 'monete', power: 'scudo', who: 'A' },
  { k: 'monete', power: 'rimanda' },
  { k: 'eliminato', who: 'B' },
  { k: 'eliminato', who: 'C' },
  { k: 'salvi', tie: true },
  { k: 'salvi', tie: false },
  { k: 'gufo', who: 'A' },
  { k: 'pelliccia', who: 'A' },
  { k: 'smascherato', who: 'A' },
];

describe('universi', () => {
  it('ogni universo ha personaggi, frasi e racconto completi', () => {
    for (const id of UNIVERSE_IDS) {
      const u = UNIVERSES[id];
      expect(u.id).toBe(id);
      // Il narratore usa solo i ruoli di gioco: i personaggi delle carte non entrano in frasi e racconto.
      const spoken = JSON.stringify([u.lines, u.story]);
      for (const c of Object.values(u.characters ?? {})) for (const word of c.name.match(/[\p{L}]{4,}/gu)!) expect(spoken).not.toContain(word);
      // Nessun soprannome: i ruoli sono quelli di gioco ovunque.
      expect(JSON.stringify([u.name, u.tagline, u.places, Object.values(u.characters ?? {}), u.lines, u.story])).not.toMatch(
        /licaon|cassandra|ettore|medusa|specchio|tremotino|cappuccett|ammutinat|cartomante|nostromo|mozzo|pappagallo|fantasma|runista|portascudo|troll|montanar|traditor/i,
      );
      if (id === 'classico') continue;
      const { night, death, two, none, eliminated } = u.lines!;
      for (const l of night) expect(l).toMatch(/occhi/i);
      for (const l of [...death, ...two, ...eliminated]) expect(l).toContain('{x}');
      for (const l of death) expect(l).toContain('stanotte ci ha lasciato'.slice(1));
      for (const l of none) expect(l).toContain('non ci ha lasciato nessuno');
      // Stesse voci di racconto in tutti gli universi.
      expect(Object.keys(u.story!.lines).sort()).toEqual(Object.keys(UNIVERSES.pirati.story!.lines).sort());
    }
  });

  it('in Harry Potter e One Piece ogni ruolo ha il suo personaggio', () => {
    for (const id of ['harrypotter', 'pirati'] as const) {
      const people = ROLE_ORDER.map((r) => UNIVERSES[id].characters?.[r]?.name);
      expect(people).not.toContain(undefined);
      expect(new Set(people).size).toBe(ROLE_ORDER.length);
    }
    expect(UNIVERSES.classico.characters).toBeUndefined();
  });

  it('il cittadino è un contadino nel villaggio, un marinaio tra i pirati e un babbano in Harry Potter, dove la pettegola è un pettegolo', () => {
    const hp = (t: string) => inUniverse('harrypotter', t);
    expect(onCard('harrypotter', 'cittadino')).toEqual({ name: 'Babbano', the: 'un babbano' });
    expect(onCard('harrypotter', 'pettegola')).toEqual({ name: 'Pettegolo', the: 'il pettegolo' });
    expect(hp(wakeCall('pettegola'))).toBe('Buongiorno pettegolo, di chi vuoi sparlare?');
    expect(hp(wakeTitle('pettegola'))).toBe('Si sveglia il pettegolo');
    expect(hp('La pettegola tace. Il turno della pettegola, scelti dalla pettegola.')).toBe('Il pettegolo tace. Il turno del pettegolo, scelti dal pettegolo.');
    // Solo parole intere.
    expect(hp('Un pettegolezzo in cittadina.')).toBe('Un pettegolezzo in cittadina.');
    expect([isFeminine('harrypotter', 'pettegola'), isFeminine('harrypotter', 'guaritrice'), isFeminine('classico', 'pettegola')]).toEqual([false, true, true]);
    for (const id of ['classico', 'pirati', undefined] as const)
      for (const r of ROLE_ORDER)
        expect(onCard(id, r)).toEqual(
          r !== 'cittadino' ? { name: CAST[r].name, the: CAST[r].the } : id === 'pirati' ? { name: 'Marinaio', the: 'un marinaio' } : { name: 'Contadino', the: 'un contadino' },
        );
    expect(inUniverse('pirati', 'Tutti gli altri sono cittadini.')).toBe('Tutti gli altri sono marinai.');
  });

  it.each([
    ['harrypotter', /pettegol[ae]|cittadin|contadin/i],
    ['classico', /cittadin|babban/i],
    ['pirati', /cittadin|contadin|babban/i],
  ] as const)('in %s nessun testo di gioco usa i nomi degli altri universi, ma i nomi di chi gioca restano', (universe, OLD) => {
    for (const r of ROLE_ORDER)
      for (const coins of [true, false]) {
        const { name, plural, power, limits, special } = roleInfo(r, coins, universe);
        expect([name, plural, power, ...limits, ...special].join(' ')).not.toMatch(OLD);
      }
    const extras = ALL_EXTRAS;
    const roles: Role[] = [...DECK, 'cittadino'];
    // Due giocatori si chiamano proprio come i ruoli.
    const players = roles.map((role, i) => ({ name: i === 3 ? 'Pettegola' : i === 4 ? 'Cittadino' : `G${i}`, role }));
    const only = (texts: string[]) => texts.map((t) => t.replace(/\b(Pettegola|Cittadino)\b/g, '')).join(' | ');
    for (const discover of [true, false])
      for (let seed = 1; seed <= 6; seed++) {
        let g = createGame({ players: discover ? players.map((p) => ({ ...p, role: null })) : players, discover, wolves: 1, extras, universe, seed });
        let n = seed;
        const rand = () => (n = (n * 1664525 + 1013904223) >>> 0) / 2 ** 32;
        const seen: string[] = [];
        for (let i = 0; i < 900 && g.phase !== 'fine'; i++) {
          const why = validateAction(g, { type: 'NEXT' });
          seen.push(...sayLines(g), ...tableLines(g), ...reminders(g), ...boardFacts(g), ...Object.values(boardTags(g)).flat().map((t) => t.text), ...(why ? [why] : []));
          seen.push(...g.players.flatMap((p) => gossipTargetError(g, p.id) ?? []));
          const role = g.phase === 'notte' ? identifyRole(g) : null;
          const move: GameAction = role
            ? { type: 'IDENTIFY', role, ids: g.players.filter((_, k) => players[k].role === role).map((p) => p.id) }
            : g.phase === 'giorno' && g.day!.step === 'voto'
              ? { type: 'DAY_VOTES', votes: Object.fromEntries(dayVoters(g).map((p) => [p.id, randomVote(g, p.id, rand)])) }
              : randomMove({ ...g, discovering: false }, rand) ?? { type: 'NEXT' };
          expect(validateAction(g, move)).toBeNull();
          g = gameReducer(g, move);
        }
        expect(g.phase).toBe('fine');
        const record = toRecord(g, '');
        seen.push(storyText(buildStory(record)));
        for (const s of chronicle(g.log, universe)) seen.push(...[...s.rows, ...s.outcome].map((r) => `${r.who} ${r.text}`));
        expect(only(seen)).not.toMatch(OLD);
        // Il nome di chi gioca non cambia.
        expect(seen.join(' ')).toMatch(/\bPettegola\b/);
        expect(seen.join(' ')).not.toMatch(/\b(?:Babbano|Contadino|Marinaio) (?:è|ha|e)\b/);
      }
  });

  it('le frasi-segnale delle monete non cambiano mai', () => {
    for (const id of UNIVERSE_IDS) {
      const g = game(id);
      const m = { night: 1, dead: null, victim: null, coinsBefore: 0, coinsAfter: 0 };
      const say = (outcome: string) =>
        morningLinesFlavored({ ...g, phase: 'mattina', morning: { ...m, outcome } } as unknown as GameState, true);
      expect(say('fiutato')[1]).toBe('Il villaggio ha fiutato qualcosa.');
      expect(say('diviso')[1]).toBe('Il villaggio è diviso.');
      expect(say('sparite')[1]).toBe('Le monete sono sparite.');
    }
  });

  it('il narratore chiama sempre con il ruolo di gioco', () => {
    expect(wakeCall('lupo')).toBe('Buongiorno lupi, chi volete uccidere?');
    expect(wakeCall('veggente')).toBe('Buongiorno veggente, di chi vuoi sapere?');
    expect(wakeTitle('lupo')).toBe('Si svegliano i lupi');
    expect(wakeTitle('criceto')).toBe('Si sveglia il criceto mannaro');
  });

  it('nessun segnaposto resta nei testi, per tutti i racconti e i finali', () => {
    for (const id of UNIVERSE_IDS) {
      expect(nightIntroLine(game(id), true)).not.toMatch(/[{}]/);
      for (const winner of ['lupi', 'villaggio', 'criceto', 'scemo'] as Team[]) {
        const r = {
          id: 'r',
          universe: id,
          winner,
          nights: 1,
          players: NAMES.map((name) => ({
            name,
            role: name === 'B' ? 'lupo' : name === 'C' ? 'lupetto' : 'cittadino',
            team: name === 'B' || name === 'C' ? 'lupi' : 'villaggio',
            alive: true,
          })),
          log: EVENTS.map((ev) => ({ n: 1, phase: 'notte', text: '', ev })),
        } as unknown as GameRecord;
        const text = storyText(buildStory(r));
        expect(text).not.toMatch(/[{}]|undefined/);
      }
    }
  });

  it('partite e backup senza universo, o con uno sconosciuto, sono classici', () => {
    expect(game().settings.universe).toBeUndefined();
    expect(universeOf(undefined).id).toBe('classico');
    expect(universeOf('constructor').id).toBe('classico');
    // Universo rimosso: partite, storico e impostazioni salvate tornano al villaggio.
    expect(universeOf('fiaba').id).toBe('classico');
    expect(universeOf('giganti').id).toBe('classico');
    const rec = { id: 'a', winner: 'lupi', players: [], nights: 1 };
    expect(parseBackup([{ ...rec, universe: 'boh' }])[0].universe).toBe('classico');
    expect(parseBackup([{ ...rec, universe: 'pirati' }])[0].universe).toBe('pirati');
  });
});
