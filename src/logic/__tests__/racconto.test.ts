import { describe, expect, it } from 'vitest';
import { dayOutcomeLine, morningLinesFlavored, nightIntroLine, villageName, victoryLine } from '../flavor';
import { morningLines } from '../reminders';
import { toRecord } from '../stats';
import { buildStory, storyText } from '../story';
import type { GameRecord, GameState } from '../types';
import { act, citizensAccuse, killOff, newGame, playNight } from './helpers';

const kill = (target: string) => ({ kind: 'uccidi' as const, target });

/** Partita completa: notte 1 con silenzio, sospetti su Lupo1, veggente; giorno 1 eliminato Lupo1; poi Lupo2. */
function fullGame(): GameState {
  let s = newGame();
  s = playNight(s, { wolves: kill('p6'), protect: 'p5', suspicions: citizensAccuse('p1'), see: ['p1'] });
  s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
  s = act(s, { type: 'DAY_ELIMINATE', target: 'p1' });
  s = act(s, { type: 'NEXT' });
  s = playNight(s, { wolves: kill('p8'), protect: 'p8', see: ['p2'] });
  s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
  s = act(s, { type: 'DAY_ELIMINATE', target: 'p2' });
  return s;
}

describe('frasi a sorpresa', () => {
  it('spente: restano le frasi classiche', () => {
    let s = newGame();
    expect(nightIntroLine(s, false)).toBe('Buonanotte villaggio. Chiudete gli occhi.');
    s = playNight(s, { wolves: kill('p6'), protect: 'p5' });
    expect(morningLinesFlavored(s, false)).toEqual(morningLines(s));
  });

  it('accese: deterministiche, con il nome giusto e i segnali delle monete invariati', () => {
    const s = playNight(newGame(), { wolves: kill('p6'), protect: 'p5', suspicions: citizensAccuse('p1') });
    const a = morningLinesFlavored(s, true);
    expect(a).toEqual(morningLinesFlavored(s, true));
    expect(a[0]).toContain('Anna');
    expect(a[1]).toBe('Il villaggio ha fiutato qualcosa.');
    expect(nightIntroLine(s, true)).toMatch(/occhi/i);
  });

  it('ogni partita ha il suo villaggio, sempre lo stesso', () => {
    expect(villageName('abc')).toBe(villageName('abc'));
    const names = new Set(Array.from({ length: 40 }, (_, i) => villageName(`partita-${i}`)));
    expect(names.size).toBeGreaterThan(3);
  });

  it('esito del giorno e vittoria', () => {
    const s = fullGame();
    expect(dayOutcomeLine(s, true)).toContain('Lupo2');
    expect(dayOutcomeLine(s, false)).toBe('Il villaggio ha eliminato Lupo2.');
    expect(victoryLine(s, false)).toBe('Il sole sorge su un villaggio finalmente tranquillo.');
  });
});

describe('racconto della partita', () => {
  it('racconta la falsa traccia anche se il lupetto diventa lupo dopo la visione', () => {
    const g = killOff(newGame(), ['p6', 'p7', 'p8', 'p9']);
    const s = playNight(g, { wolves: kill('p4'), falseTrail: 'p4', protect: 'p5', see: ['p4'] });
    const story = buildStory(toRecord(s, '2026-01-01'));
    expect(story.chapters[0].lines.join(' ')).toContain('impronte false dei lupi');
  });

  it('capitoli per notti e giorni, con i fatti principali e il finale', () => {
    const s = fullGame();
    expect(s.winner).toBe('villaggio');
    const story = buildStory(toRecord(s, '2026-01-01T00:00:00Z'));
    expect(story.title).toBe(`La cronaca di ${villageName(s.id)}`);
    expect(story.chapters.map((c) => c.title)).toEqual(['Notte 1', 'Giorno 1', 'Notte 2', 'Giorno 2']);
    const n1 = story.chapters[0].lines.join(' ');
    expect(n1).toContain('Anna'); // vittima
    expect(n1).toContain('Lupo1'); // veggente e fiuto
    expect(story.chapters[1].lines.join(' ')).toMatch(/Lupo1.*un lupo/);
    expect(story.chapters[2].lines.join(' ')).toMatch(/Luca.*tenente/);
    expect(story.ending).toMatch(/Vince il villaggio/);
    expect(story.cast[0]).toBe('Lupi: Lupo1 †, Lupo2 †');
    const text = storyText(story);
    expect(text).toContain('— Notte 1 —');
    expect(buildStory(toRecord(s, 'x'))).toEqual(story); // deterministico
  });

  it('partite vecchie senza eventi: usa il testo del registro', () => {
    const r: GameRecord = {
      ...toRecord(fullGame(), 'x'),
      log: [
        { n: 1, phase: 'notte', text: 'Anna viene sbranato.' },
        { n: 1, phase: 'giorno', text: 'Vincono il villaggio.' },
      ],
    };
    const story = buildStory(r);
    expect(story.chapters).toEqual([{ title: 'Notte 1', lines: ['Anna viene sbranato.'] }]);
  });
});
