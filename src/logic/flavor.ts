import { listNames, morningDeaths, morningLines } from './reminders';
import { hamsterWinner, nameOf } from './rules';
import type { GameState } from './types';
import { universeOf, type UniverseId, type UniverseLines } from './universes';

/**
 * Frasi a sorpresa: varianti delle frasi da leggere ad alta voce.
 * La scelta è deterministica (dipende da partita, notte e tipo di frase), così la stessa
 * schermata mostra sempre la stessa frase anche dopo un riavvio o un "Annulla".
 * Le frasi-segnale delle monete ("Il villaggio ha fiutato qualcosa", ecc.) non cambiano mai:
 * fanno parte delle regole.
 */

/** Hash FNV-1a a 32 bit. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function pick<T>(seed: string, list: readonly T[]): T {
  return list[hashString(seed) % list.length];
}

/** Il nome del villaggio di questa partita. */
export function villageName(gameId: string, universe?: UniverseId): string {
  return pick(`borgo|${gameId}`, universeOf(universe).places);
}

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
}

const NIGHT_INTRO = [
  'Buonanotte villaggio. Chiudete gli occhi.',
  'Cala la notte su {borgo}. Chiudete gli occhi.',
  'Le candele si spengono una dopo l’altra… Occhi chiusi.',
  'Il gufo ha cantato: tutti a nanna. Chiudete gli occhi.',
  'La luna è alta e qualcuno ha fame. Chiudete gli occhi.',
  'Sbarrate le porte e chiudete gli occhi: il bosco ascolta.',
  'Date la buonanotte a chi vi sta vicino: domani potrebbe non esserci. Chiudete gli occhi.',
  'Le ombre si allungano e i sorrisi si spengono. Chiudete gli occhi.',
  'Chi ha la coscienza pulita dormirà bene. Gli altri facciano finta. Occhi chiusi.',
  'Buonanotte a tutti. Sogni d’oro… se ci riuscite. Occhi chiusi.',
];

const MORNING_DEATH = [
  'Buongiorno villaggio. Stanotte ci ha lasciato {x}.',
  'Il gallo canta, ma qualcuno non si sveglierà: stanotte ci ha lasciato {x}.',
  'Buongiorno villaggio. C’è una sedia vuota al tavolo: è quella di {x}.',
  'Il sole sorge, ma non per tutti. Stanotte ci ha lasciato {x}.',
  'Brutte notizie dal bosco: stanotte ci ha lasciato {x}.',
  'Buongiorno villaggio… o quasi. Stanotte ci ha lasciato {x}. Un attimo di silenzio.',
  'Stamattina il posto di {x} a colazione resta vuoto: stanotte ci ha lasciato.',
  'C’è una porta socchiusa e un silenzio che non promette niente di buono. Stanotte ci ha lasciato {x}.',
  'Vorrei dirvi che è stata una bella notte. Non lo è stata. Ci ha lasciato {x}.',
];

const MORNING_TWO = [
  'Buongiorno villaggio. Stanotte ci hanno lasciato {x}.',
  'Il gallo canta, ma due sedie restano vuote: stanotte ci hanno lasciato {x}.',
  'È stata una notte nera: stanotte ci hanno lasciato {x}.',
];

const MORNING_NONE = [
  'Buongiorno villaggio. Stanotte non ci ha lasciato nessuno.',
  'Buongiorno villaggio! Contatevi pure: stanotte non ci ha lasciato nessuno.',
  'Il gallo canta e rispondono tutti all’appello: stanotte non ci ha lasciato nessuno.',
  'È stata una notte tranquilla, o quasi. Stanotte non ci ha lasciato nessuno.',
  'Tutti vivi, tutti qui, tutti sospettosi. Stanotte non ci ha lasciato nessuno.',
  'Nessuna sedia vuota stamattina: stanotte non ci ha lasciato nessuno.',
  'Avevo già preparato il discorso funebre, e invece niente: stanotte non ci ha lasciato nessuno.',
  'Respirate pure, siete tutti interi. Stanotte non ci ha lasciato nessuno.',
];

const ELIMINATED = [
  'Il villaggio ha eliminato {x}.',
  'Il popolo ha parlato: il villaggio ha eliminato {x}.',
  'Forconi alzati e torce accese: il villaggio ha eliminato {x}.',
  'La sentenza è senza appello: il villaggio ha eliminato {x}.',
  '{x}, è stato un piacere. Il villaggio ti ha eliminato.',
  'Il villaggio ha deciso: fuori {x}. Che sia la scelta giusta?',
  'Le mani si sono alzate, e nessuno ha abbassato lo sguardo. Il villaggio ha eliminato {x}.',
  'Applausi, qualche fischio, e una valigia già pronta. Il villaggio ha eliminato {x}.',
  'Se vi siete sbagliati, stanotte ve ne accorgerete. Il villaggio ha eliminato {x}.',
];

const NOBODY = [
  'Oggi restano tutti.',
  'Oggi il villaggio perdona tutti… per ora. Restano tutti.',
  'Nessuno lascia il villaggio oggi. Chissà se i lupi ringraziano.',
  'Tante parole e nessuna condanna. Oggi restano tutti, e qualcuno tira un sospiro di sollievo.',
];

const NOBODY_TIE = [
  'Parità anche al ballottaggio: oggi restano tutti.',
  'Il villaggio non si mette d’accordo: parità anche al ballottaggio, oggi restano tutti.',
  'Due fazioni, nessun vincitore: parità anche al ballottaggio, oggi restano tutti.',
];

const WIN_WOLVES = [
  'Il branco ha preso il villaggio. Le case restano buie.',
  'Ululati di festa: il villaggio adesso è una tana di lupi.',
  'I lupi si leccano i baffi: del villaggio restano solo le ossa.',
  'Vi avevo detto di guardarvi bene intorno. Troppo tardi: vincono i lupi.',
];

/** Solo per le partite finite con la vecchia regola, quando il criceto vinceva da solo. */
const WIN_HAMSTER = [
  'Tra lupi e villaggio, a ridere è il criceto mannaro: la vittoria è sua.',
  'Nessuno ci aveva pensato, e il criceto mannaro se la ride: vince lui.',
  'Zanne o forconi? Né l’uno né l’altro: il villaggio appartiene al criceto mannaro.',
];

const WIN_VILLAGE = [
  'Il sole sorge su un villaggio finalmente tranquillo.',
  'L’ultimo lupo è caduto: stanotte si dorme sereni.',
  'Festa in piazza! I lupi sono solo un brutto ricordo.',
  'Contro ogni previsione, avete avuto ragione voi. Il villaggio è salvo.',
];

/** Se nell'ultima notte sono morti tutti, lupi compresi. Con i vivi a zero nessuna festa. */
export const WIN_EMPTY = 'Non è rimasto nessuno, nemmeno i lupi. Vince il villaggio.';

/** Frasi dell'universo classico. */
export const CLASSIC: UniverseLines = {
  night: NIGHT_INTRO,
  death: MORNING_DEATH,
  two: MORNING_TWO,
  none: MORNING_NONE,
  eliminated: ELIMINATED,
  nobody: NOBODY,
  tie: NOBODY_TIE,
  winWolves: WIN_WOLVES,
  winVillage: WIN_VILLAGE,
  winSolo: WIN_HAMSTER,
};

const linesOf = (state: GameState): UniverseLines => universeOf(state.settings.universe).lines ?? CLASSIC;

function choose(state: GameState, key: string, list: readonly string[], on: boolean, vars: Record<string, string> = {}): string {
  const template = rotatingLine(state, key, list, on);
  return fill(template, { borgo: villageName(state.id, state.settings.universe), ...vars });
}

/** Si parte da una frase diversa per partita, poi si scorre il repertorio senza ripetizioni consecutive. */
export function rotatingLine(state: GameState, key: string, list: readonly string[], on: boolean): string {
  return on ? list[(hashString(`${key}|${state.id}`) + state.night - 1) % list.length] : list[0];
}

export function nightIntroLine(state: GameState, on: boolean): string {
  return choose(state, 'notte', linesOf(state).night, on);
}

/** Prima frase del mattino (chi è morto); le frasi delle monete restano quelle di morningLines. */
export function morningOpening(state: GameState, on: boolean): string {
  const deaths = morningDeaths(state);
  // Dalla seconda in poi le frasi parlano di due persone; con il legame di Cupido possono essere tre.
  if (deaths.length > 1) return choose(state, 'morti', linesOf(state).two, on && deaths.length === 2, { x: listNames(deaths.map((id) => nameOf(state, id))) });
  const dead = deaths[0];
  return dead
    ? choose(state, 'morto', linesOf(state).death, on, { x: nameOf(state, dead) })
    : choose(state, 'nessuno', linesOf(state).none, on);
}

/** Testo del mattino con la prima frase a sorpresa e le frasi delle monete invariate. */
export function morningLinesFlavored(state: GameState, on: boolean): string[] {
  const lines = morningLines(state);
  return lines.length ? [morningOpening(state, on), ...lines.slice(1)] : lines;
}

export function dayOutcomeLine(state: GameState, on: boolean): string {
  const day = state.day;
  if (day?.eliminated) return choose(state, 'eliminato', linesOf(state).eliminated, on, { x: nameOf(state, day.eliminated) });
  return day?.finalTie ? choose(state, 'parita', linesOf(state).tie, on) : choose(state, 'salvi', linesOf(state).nobody, on);
}

/** Dopo il voto: lo scambio del truccavoti, chi esce e chi muore per il legame di Cupido. */
export function dayOutcomeLines(state: GameState, on: boolean): string[] {
  const day = state.day;
  const name = (id: string) => nameOf(state, id);
  return [
    ...(day?.swapped ? [`Attenzione, voti truccati! Si scambiano quelli di ${name(day.swapped[0])} e ${name(day.swapped[1])}.`] : []),
    dayOutcomeLine(state, on),
    ...(day?.heartbroken ? [`Il legame di Cupido si porta via anche ${name(day.heartbroken)}.`] : []),
  ];
}

/** A partita finita, cosa si annuncia prima di chi ha vinto: l'ultima uscita, o l'espulsione che ha chiuso la partita. */
export function lastOutcomeLines(state: GameState, on: boolean): string[] {
  const before = state.log.at(-2)?.ev;
  if (before?.k === 'espulso') return [`${before.who} lascia la partita.`];
  return state.day?.eliminated ? dayOutcomeLines(state, on) : state.morning ? morningLinesFlavored(state, on) : [];
}

/** Con chi ha vinto insieme agli altri: il criceto con i lupi, lo scemo con il villaggio. */
export function victoryLines(state: GameState, on: boolean): string[] {
  return [
    victoryLine(state, on),
    ...(hamsterWinner(state) ? ['Ha vinto anche il criceto mannaro.'] : []),
    ...(state.fool && state.winner !== 'scemo' ? ['Ha vinto anche lo scemo del villaggio.'] : []),
  ];
}

export function victoryLine(state: GameState, on: boolean): string {
  const l = linesOf(state);
  if (state.winner === 'scemo') return 'Vince lo scemo del villaggio.';
  if (state.winner === 'villaggio' && !state.players.some((p) => p.alive)) return WIN_EMPTY;
  const list = state.winner === 'lupi' ? l.winWolves : state.winner === 'criceto' ? l.winSolo : l.winVillage;
  return choose(state, 'vittoria', list, on);
}
