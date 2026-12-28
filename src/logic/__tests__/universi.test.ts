import { describe, expect, it } from 'vitest';
import {
  CAST,
  ROLE_ORDER,
  UNIVERSES,
  UNIVERSE_IDS,
  buildStory,
  createGame,
  morningLinesFlavored,
  nightIntroLine,
  onCard,
  parseBackup,
  storyText,
  universeOf,
  wakeCall,
  wakeTitle,
  type GameRecord,
  type GameState,
  type StoryEvent,
  type Team,
} from '..';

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

  it('in Harry Potter ogni ruolo ha il suo personaggio, e la carta può dare al ruolo un altro nome', () => {
    const u = UNIVERSES.harrypotter;
    const people = ROLE_ORDER.map((r) => u.characters?.[r]?.name);
    expect(people).not.toContain(undefined);
    expect(new Set(people).size).toBe(ROLE_ORDER.length);
    expect(onCard(u, 'cittadino').the).toBe('un babbano (cittadino)');
    expect(onCard(u, 'pettegola').name).toBe('Pettegolo');
    expect(onCard(u, 'veggente')).toBe(CAST.veggente);
    expect(onCard(UNIVERSES.classico, 'cittadino')).toBe(CAST.cittadino);
    // La voce chiama sempre il ruolo di gioco.
    expect(wakeCall('pettegola')).toBe('Buongiorno pettegola, di chi vuoi sparlare?');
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
      for (const winner of ['lupi', 'villaggio', 'criceto'] as Team[]) {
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
