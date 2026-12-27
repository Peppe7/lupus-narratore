import { nextRandom } from './rng';

/**
 * Penitenze del burattinaio, dette dopo «{nome} oggi deve». Si fanno tutte con la voce,
 * così vanno bene anche per chi gioca a distanza. Ognuna è una battuta registrata.
 */
export const PENANCES: readonly string[] = [
  'parlare in rima',
  'parlare solo sottovoce',
  'parlare di sé in terza persona',
  'finire ogni frase con «eccì»',
  'fare il verso del lupo prima di parlare',
  'parlare cantando',
  'parlare al rallentatore',
  'rispondere solo con altre domande',
  'chiamare tutti «maestà»',
  'ripetere due volte l’ultima parola di ogni frase',
  'parlare senza mai dire «sì» o «no»',
  'fare un complimento a chiunque nomini',
];

/** Estrae una penitenza diversa dall'ultima. Restituisce anche il nuovo seme. */
export function drawPenance(seed: number, last?: string | null): [string, number] {
  const list = PENANCES.filter((p) => p !== last);
  const [r, next] = nextRandom(seed);
  return [list[Math.floor(r * list.length)], next];
}

/** L'annuncio, con il nome al posto giusto. */
export const penanceLine = (name: string, what: string): string => `${name} oggi deve ${what}.`;
