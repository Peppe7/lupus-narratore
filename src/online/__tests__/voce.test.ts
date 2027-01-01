import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLASSIC, EXTRA_ROLES, PENANCES, ROLE_ORDER, UNIVERSE_IDS, createGame, inUniverse, penanceLine, scaredLine, universeOf, wakeCall } from '../../logic';
import { newGame } from '../../logic/__tests__/helpers';
import RECORDED from '../client/voce.json';
import DURATIONS from '../durations.json';
import { handle, newRoom, nextWake, speechMs, tick } from '../room';
import { lineStarts } from '../client/voice';
import { FIXED_LINES, goodnight, sayLines } from '../narration';
import { clipId, clipsFor, SOMEONE, speechPlan, split, UNRECORDED } from '../voice-text';

/** Tutto quello che il narratore può dire, con {x} al posto dei nomi. */
function everyLine(): string[] {
  const out = [
    ...FIXED_LINES,
    wakeCall('fantasma', true),
    goodnight('fantasma', true),
    'Il villaggio ha fiutato qualcosa.',
    'Il villaggio è diviso.',
    'Le monete sono sparite.',
    'Il gufo ha indicato {x}.',
    'Un miracolo: {x} è di nuovo tra noi.',
    '{x} e {x}.',
    scaredLine('{x}'),
    ...PENANCES.map((what) => penanceLine('{x}', what)),
    'Attenzione, voti truccati! Si scambiano quelli di {x} e {x}.',
    'Era lo scemo del villaggio, e ha vinto! La partita continua per tutti gli altri.',
    'Il legame di Cupido si porta via anche {x}.',
    'Ha vinto anche lo scemo del villaggio.',
    ...UNRECORDED,
  ];
  for (const id of UNIVERSE_IDS) {
    const u = universeOf(id);
    // Le frasi con i nomi dei ruoli: in un universo qualcuno può chiamarsi in un altro modo.
    const roles = ROLE_ORDER.filter((r) => r !== 'cittadino').flatMap((r) => [wakeCall(r), goodnight(r)]);
    const gossip = ['stessa fazione', 'fazioni diverse'].map((x) => `La pettegola ha confrontato {x} e {x}: ${x}.`);
    out.push(...[...roles, ...gossip].map((l) => inUniverse(id, l)));
    for (const t of Object.values(u.lines ?? CLASSIC).flat())
      for (const borgo of t.includes('{borgo}') ? u.places : ['']) out.push(t.replaceAll('{borgo}', borgo));
  }
  return out;
}
const texts = [...new Set([SOMEONE, ...everyLine().flatMap((l) => split(l).flatMap((c) => ('slot' in c ? [] : [c.text])))])];

// `VOCE=file.json npx vitest run voce` scrive i testi da registrare per scripts/generate-voce.py.
if (process.env.VOCE) writeFileSync(process.env.VOCE, JSON.stringify(texts, null, 1));

describe('voce del narratore', () => {
  const ids = new Set(RECORDED as string[]);
  const has = (t: string) => ids.has(clipId(t));

  it.skipIf(!!process.env.VOCE)('ogni frase possibile è registrata', () => {
    // Le tre battute nuove possono mancare finché non si pubblica una voce che le ha: o tutte, o nessuna.
    const missing = texts.filter((t) => !has(t));
    expect(missing).toEqual(missing.length ? [...UNRECORDED] : []);
    // Nessuna registrazione di frasi che non esistono più.
    const wanted = new Set(texts.map(clipId));
    const names = readFileSync('scripts/voce-nomi.txt', 'utf8').split(/\s+/).filter(Boolean);
    for (const n of names) wanted.add(clipId(`nome:${n.toLowerCase().replace('|', ' ')}`));
    expect([...ids].filter((id) => !wanted.has(id))).toEqual([]);
    for (const id of ids) {
      expect(existsSync(`online/voce/${id}.m4a`), id).toBe(true);
      expect((DURATIONS as Record<string, number>)[id], id).toBeGreaterThan(0);
    }
  });

  it('nelle partite vere il narratore non dice niente che non sia in elenco', () => {
    const known = new Set(texts);
    const heard = new Set<string>();
    for (const [i, universe] of UNIVERSE_IDS.entries())
      for (let seed = 1; seed <= 3; seed++) {
        let s = seed * 31 + i;
        const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
        let now = 1000;
        let room = newRoom('VOCE');
        const send = (msg: Parameters<typeof handle>[2]) => (room = handle(room, room.hostId, msg, now, rand).room);
        send({ t: 'join', name: 'Anna', token: 'token-anna-xx' });
        send({ t: 'config', config: { mode: 'auto', universe, extras: [...EXTRA_ROLES, 'fantasma'] } });
        send({ t: 'bots', fill: true });
        room.members[0].bot = true;
        send({ t: 'start' });
        const names = room.game!.players.map((p) => p.name);
        for (let k = 0; k < 2000 && room.game!.phase !== 'fine'; k++) {
          now = Math.max(now, nextWake(room)!);
          room = tick(room, now, rand);
          for (const l of sayLines(room.game!)) {
            const clips = clipsFor(l, names, (t) => t.startsWith('nome:') || known.has(t));
            expect(clips, l).not.toBeNull();
            for (const c of clips!) heard.add(c.say ?? c.text);
          }
        }
        expect(room.game!.phase).toBe('fine');
      }
    for (const t of ['stessa fazione.', 'fazioni diverse.', 'ha visto un fantasma: oggi non parla e non vota.', 'Il legame di Cupido si porta via anche…']) expect(heard).toContain(t);
    // A caso lo scambio dei voti e la vittoria dello scemo possono non capitare: qui succede tutto insieme.
    const game = {
      ...createGame({ players: (['lupo', 'veggente', 'tenente', 'cittadino'] as const).map((role, i) => ({ name: `Giocatore ${i + 1}`, role })), extras: [], wolves: 1, seed: 1 }),
      phase: 'giorno' as const,
      day: { step: 'esito' as const, round: 2 as const, candidates: null, lastTally: null, eliminated: 'p2', finalTie: false, swapped: ['p1', 'p2'] as [string, string], heartbroken: 'p3' },
    };
    const said = sayLines(game);
    expect(said).toHaveLength(3);
    const over = sayLines({ ...game, phase: 'fine', winner: 'villaggio', fool: 'p2' });
    expect(over).toContain('Ha vinto anche lo scemo del villaggio.');
    for (const l of [...said, ...over]) expect(clipsFor(l, game.players.map((p) => p.name), (t) => t.startsWith('nome:') || known.has(t)), l).not.toBeNull();
  }, 60_000);

  it.skipIf(!!process.env.VOCE)('il timer del server somma le durate registrate e le pause, esclusa la pausa finale', () => {
    const ms = (text: string) => (DURATIONS as Record<string, number>)[clipId(text)];
    const first = 'Il villaggio è diviso.';
    const second = 'Le monete sono sparite.';
    expect(speechMs([first])).toBe(600 + ms(first));
    expect(speechMs([first, second])).toBe(600 + ms(first) + 600 + ms(second));
    const intro = sayLines(newGame());
    expect(speechMs(intro)).toBe(600 + intro.reduce((t, line) => t + ms(line), 0) + 2 * 600 + 2350);
    const prefix = 'Il gufo ha indicato…';
    const name = 'Zzqtlyx';
    expect(speechMs(['Il gufo ha indicato Ada.'], ['Ada'])).toBe(600 + ms(prefix) - 30 + ms('nome:ada'));
    expect(speechMs([`Il gufo ha indicato ${name}.`], [name])).toBeGreaterThanOrEqual(600 + ms(prefix) - 30 + 1500 + ms(SOMEONE));
    expect(Number.isFinite(speechMs(['Frase senza registrazione.']))).toBe(true);
  });

  it.skipIf(!!process.env.VOCE)('i sottotitoli rispettano le pause e i nomi della battuta precedente', () => {
    const intro = sayLines(newGame());
    const pause = 2350;
    const start = lineStarts(intro, []).at(-1)!;
    expect(Math.round(start * 1000)).toBe(speechMs(intro.slice(0, -1)) - 600 + pause);
    const line = 'Il gufo ha indicato Ada.';
    const next = lineStarts([line, 'Le monete sono sparite.'], ['Ada'])[1];
    expect(Math.round(next * 1000)).toBe(speechMs([line], ['Ada']) - 600 + 600);
  });

  it('le tre battute nuove le legge il telefono solo finché non sono registrate', () => {
    for (const line of UNRECORDED) {
      expect(clipsFor(line, ['Ada'], () => false)).toEqual([{ text: SOMEONE, say: line, gap: 0.6 }]);
      expect(clipsFor(line, ['Ada'], () => true)).toEqual([{ text: line, gap: 0 }]);
    }
  });

  it('la pausa segue la punteggiatura, anche attorno ai nomi e tra due battute', () => {
    const gaps = (lines: string[]) => speechPlan(lines, ['Ada', 'Ugo'], (t) => !/Ada|Ugo/.test(t))!.map((c) => c.gap);
    expect(gaps(['Ada, è stato un piacere. Il villaggio ti ha eliminato.'])).toEqual([0.32, 0]);
    expect(gaps(['Il villaggio ha deciso: fuori Ada. Che sia la scelta giusta?', 'Le monete sono sparite.'])).toEqual([-0.03, 0.6, 0.7, 0]);
    expect(gaps(['Ballottaggio tra Ada e Ugo.'])).toEqual([-0.03, 0.12, -0.03, 0]);
    expect(gaps(['Un miracolo: Ada è di nuovo tra noi.'])).toEqual([0.06, 0.12, 0]);
  });

  it('un nome dentro la frase è più basso di uno che la apre', () => {
    const levels = (line: string) => clipsFor(line, ['Ada', 'Ugo', 'Maria Rossi'], (t) => !/Ada|Ugo|Maria/.test(t) && t !== 'nome:maria rossi')!.map((c) => c.level ?? 1);
    expect(levels('Ada, è stato un piacere. Il villaggio ti ha eliminato.')).toEqual([1, 1]);
    expect(levels('Un miracolo: Ada è di nuovo tra noi.')).toEqual([1, 1, 1]);
    expect(levels('Ballottaggio tra Ada e Ugo.')).toEqual([1, 0.56, 1, 0.56]);
    expect(levels('Il villaggio ha eliminato Maria Rossi.')).toEqual([1, 0.56, 0.56]);
  });

  it('i nomi registrati si compongono, gli altri si leggono come sono scritti', () => {
    const known = new Set(['nome:ada', 'nome:maria', 'nome:rossi']);
    const has = (t: string) => (t.startsWith('nome:') ? known.has(t) : !/ada|peppins|rossi|fefe|🐺/i.test(t));
    const say = (l: string, names: string[]) => clipsFor(l, names, has)?.map((c) => c.say ?? c.text);
    expect(say('Brutte notizie: stanotte ci ha lasciato Ada (bot).', ['Ada (bot)'])).toEqual(['Brutte notizie: stanotte ci ha lasciato…', 'nome:ada']);
    expect(say('Il villaggio ha eliminato Peppins.', ['Peppins'])).toEqual(['Il villaggio ha eliminato…', 'Peppins']);
    expect(say('Il villaggio ha eliminato maria rossi.', ['maria rossi'])).toEqual(['Il villaggio ha eliminato…', 'nome:maria', 'nome:rossi']);
    // Due omonimi restano distinguibili.
    expect(say('Il villaggio ha eliminato Ada B.', ['Ada B.'])).toEqual(['Il villaggio ha eliminato…', 'Ada B']);
    expect(say('fefe, indica un sospettato.', ['fefe'])).toEqual(['fefe', 'indica un sospettato.']);
    expect(say('Il villaggio ha eliminato 🐺✨.', ['🐺✨'])).toEqual(['Il villaggio ha eliminato…', SOMEONE]);
    expect(clipsFor('Frase mai vista', [], () => false)).toBeNull();
  });
});
