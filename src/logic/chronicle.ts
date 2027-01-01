import type { LogEntry, Role } from './types';
import { inUniverse, type UniverseId } from './universes';

/** Cronaca della partita: il registro messo in ordine, notte per notte e giorno per giorno. */

export type ChronicleMark = Role | 'monete' | 'alba' | 'voto' | 'fine';

export interface ChronicleRow {
  mark: ChronicleMark;
  /** Chi agisce, o di cosa si parla. */
  who: string;
  text: string;
  /** Un risultato da vedere a colpo d'occhio. */
  tone?: 'morte' | 'bene' | 'svolta';
  votes?: LogEntry['votes'];
}

export interface ChronicleSection {
  kind: 'notte' | 'giorno';
  n: number;
  /** Quello che è stato scelto. */
  rows: ChronicleRow[];
  /** Come è andata a finire. */
  outcome: ChronicleRow[];
}

type Out = Omit<ChronicleRow, 'votes'> & { end?: boolean };
type Rule = [RegExp, (m: RegExpMatchArray) => Out | null];

const row = (mark: ChronicleMark, who: string, text: string, tone?: ChronicleRow['tone']): Out => ({ mark, who, text, tone });
const end = (mark: ChronicleMark, who: string, text: string, tone?: ChronicleRow['tone']): Out => ({ mark, who, text, tone, end: true });
const NAMES: Record<string, Role> = {
  Tenente: 'tenente',
  Lupetto: 'lupetto',
  Veggente: 'veggente',
  Medium: 'medium',
  Gufo: 'gufo',
  Burattinaio: 'burattinaio',
  Pettegola: 'pettegola',
  Fantasma: 'fantasma',
  Fantasmi: 'fantasma',
  Guaritrice: 'guaritrice',
  Cupido: 'cupido',
  'Scemo del villaggio': 'scemo',
  Truccavoti: 'truccavoti',
  'Criceto mannaro': 'criceto',
  Indemoniato: 'indemoniato',
  Mitomane: 'mitomane',
};

/** Una regola per ogni frase scritta dal reducer; null = non interessa a chi legge. */
const RULES: Rule[] = [
  [/^Sospetti raccolti|^Tutti gli altri sono|chiamat[oa] per copertura/, () => null],
  [/^Sospetti validi: (.+)\.$/, (m) => row('cittadino', 'Sospetti', m[1] === 'nessuno' ? 'nessun nome indicato' : m[1])],
  [/^I lupi sono: (.+)\.$/, (m) => row('lupo', 'Lupi', `sono ${m[1]}`)],
  [new RegExp(`^(${Object.keys(NAMES).join('|')}): (.+)\\.$`), (m) => row(NAMES[m[1]], m[1], `${m[1] === 'Fantasmi' ? 'sono' : 'è'} ${m[2]}`)],
  [/^I lupi incrociano le braccia/, () => row('lupo', 'Lupi', 'incrociano le braccia: nessuna vittima')],
  [/^I lupi scelgono (.+)\.$/, (m) => row('lupo', 'Lupi', `attaccano ${m[1]}`)],
  [/^I lupi zittiscono (.+)\.$/, (m) => row('lupo', 'Lupi', `zittiscono ${m[1]}`)],
  [/^Falsa traccia su (.+)\.$/, (m) => row('lupo', 'Lupi', `lasciano una falsa traccia su ${m[1]}`)],
  [/^Falsa traccia sul (veggente|mitomane già veggente) \((.+)\)/, (m) => row('lupo', 'Lupi', `sprecano la falsa traccia sul ${m[1]} (${m[2]})`)],
  [/^La falsa traccia era sul veggente/, () => row('lupo', 'Lupi', 'falsa traccia sul veggente: non vale, resta disponibile')],
  [/^Il tenente protegge (.+)\.$/, (m) => row('tenente', 'Tenente', `protegge ${m[1]}`)],
  [
    /^Il (veggente|mitomane) interroga — (.+): (SÌ|NO)\.$/,
    (m) => row(m[1] as Role, m[1] === 'veggente' ? 'Veggente' : 'Mitomane', `guarda ${m[2]}: ${m[3]}, ${m[3] === 'SÌ' ? 'vede un lupo' : 'non vede un lupo'}`),
  ],
  [/^Il medium scopre che (.+)\.$/, (m) => row('medium', 'Medium', `scopre che ${m[1]}`)],
  [/^Il gufo (.+)\.$/, (m) => row('gufo', 'Gufo', m[1])],
  [/^Il burattinaio (.+)\.$/, (m) => row('burattinaio', 'Burattinaio', m[1])],
  [/^La pettegola confronta (.+)\.$/, (m) => end('pettegola', 'Pettegola', `confronta ${m[1]}`)],
  [/^La pettegola (.+)\.$/, (m) => row('pettegola', 'Pettegola', m[1])],
  [/^(?:Il fantasma|I fantasmi) (.+)\.$/, (m) => row('fantasma', 'Fantasma', m[1].replace('spaventano', 'spaventa'))],
  [/^Cupido (lega .+|colpisce .+|non scocca .+)\.$/, (m) => row('cupido', 'Cupido', m[1])],
  [/^Il truccavoti (abbina .+)\.$/, (m) => end('truccavoti', 'Truccavoti', m[1])],
  [/^Il truccavoti (.+)\.$/, (m) => row('truccavoti', 'Truccavoti', m[1])],
  [/^(.+) lascia la partita: tolto da chi narra\.$/, (m) => end('fine', m[1], 'lascia la partita: tolto da chi narra', 'svolta')],
  [/^(.+) oggi deve (.+)\.$/, (m) => end('burattinaio', m[1], `oggi deve ${m[2]}`)],
  [/^(.+) diventa un fantasma\.$/, (m) => end('fantasma', m[1], 'diventa un fantasma')],
  [/^(.+) ha visto un fantasma/, (m) => end('fantasma', m[1], 'ha visto un fantasma: oggi non parla e non vota')],
  [/^(.+) muore con (.+): Cupido li aveva legati\.$/, (m) => end('cupido', m[1], `muore con ${m[2]}: li aveva legati Cupido`, 'morte')],
  [/^Voti truccati: (.+)\.$/, (m) => end('truccavoti', 'Voti truccati', m[1], 'svolta')],
  [/^(.+), lo scemo del villaggio, vince/, (m) => end('scemo', m[1], 'è lo scemo del villaggio: ha vinto', 'svolta')],
  [/^La guaritrice (.+)\.$/, (m) => row('guaritrice', 'Guaritrice', m[1])],
  [/^Il mitomane (imita .+)\.$/, (m) => row('mitomane', 'Mitomane', m[1])],
  [/^(.+) viene sbranato\.$/, (m) => end('alba', m[1], 'muore, preda dei lupi', 'morte')],
  [/^(.+), il criceto mannaro, è attaccato/, (m) => end('alba', m[1], 'è il criceto mannaro: i lupi non possono ucciderlo', 'bene')],
  [/^(.+), il lupetto, è attaccato/, (m) => end('alba', m[1], 'è il lupetto: diventa lupo', 'svolta')],
  [/^(.+) è attaccato ma si salva \((.+)\)/, (m) => end('alba', m[1], m[2] === 'scudo' ? 'si salva grazie allo scudo' : 'si salva: c’era il tenente', 'bene')],
  [/^Braccia incrociate: nessuna vittima/, () => end('monete', 'Monete', 'spariscono tutte', 'svolta')],
  [/^Sospetti in parità/, () => end('monete', 'Monete', 'sospetti in parità, nessuna moneta')],
  [/^Il villaggio fiuta (.+), ma le monete/, (m) => end('monete', 'Monete', `il villaggio fiuta ${m[1]}, ma ne ha già 2`)],
  [/^Il villaggio fiuta (.+): \+1 moneta \((\d)\)/, (m) => end('monete', 'Monete', `il villaggio fiuta ${m[1]}: una moneta in più, ora ${m[2]}`, 'bene')],
  [/^Il veggente ha guardato (.+), il criceto mannaro/, (m) => end('alba', m[1], 'è il criceto mannaro e il veggente l’ha visto: muore', 'morte')],
  [/^(.+) torna in vita\.$/, (m) => end('alba', m[1], 'torna in vita', 'bene')],
  [/^Parità sul potere/, () => row('monete', 'Monete', 'nessun accordo, si tengono per domani')],
  [/^(Il villaggio sceglie di tenere le monete|Nessuna maggioranza assoluta sul ).*$/, (m) => row('monete', 'Monete', m[0])],
  [/^Monete spese: (.+)\.$/, (m) => row('monete', 'Monete', m[1])],
  [/^(Votazione|Ballottaggio): (.+)\.$/, (m) => row('voto', m[1], m[2])],
  [/^Parità tra (.+): si rivota/, (m) => row('voto', 'Parità', `si rivota tra ${m[1]}`)],
  [/^Al ballottaggio: (.+)\.$/, (m) => row('voto', 'Al ballottaggio', m[1])],
  [/^Parità al ballottaggio decisivo\. Sorteggio tra (.+)\.$/, (m) => row('voto', 'Sorteggio', m[1])],
  [/^Parità anche al ballottaggio/, () => end('voto', 'Esito', 'ancora parità, non esce nessuno')],
  [/^Nessuno è eliminato.*$/, (m) => end('voto', 'Esito', m[0])],
  [/^Il villaggio elimina (.+)\.$/, (m) => end('voto', m[1], 'esce per voto del villaggio', 'morte')],
  [/^(Vincono i lupi(?: e il criceto mannaro)?|Vincono il villaggio e lo scemo del villaggio|Vince lo scemo del villaggio|Vince il .+)\.$/, (m) => end('fine', 'Fine', m[1].replace('V', 'v'), 'svolta')],
];

/** La riga per una voce del registro; undefined se la frase non è prevista. */
export function describeEntry(e: LogEntry): Out | null | undefined {
  for (const [re, make] of RULES) {
    const m = e.text.match(re);
    if (m) return make(m);
  }
  return undefined;
}

/** Il registro usa i nomi di gioco: quelli dell'universo si mettono qui, mai sui nomi di chi gioca. */
export function chronicle(log: readonly LogEntry[], universe?: UniverseId): ChronicleSection[] {
  const sections: ChronicleSection[] = [];
  for (const e of log) {
    const d = describeEntry(e);
    if (d === null) continue;
    if (d?.mark === 'pettegola') d.who = inUniverse(universe, d.who);
    // La vittoria decisa all'alba chiude la notte; le monete si spendono di giorno.
    const kind = e.phase === 'giorno' || (e.phase === 'mattina' && d?.mark === 'monete') ? 'giorno' : 'notte';
    let s = sections.at(-1);
    if (!s || s.kind !== kind || s.n !== e.n) sections.push((s = { kind, n: e.n, rows: [], outcome: [] }));
    const { end: isEnd, ...r } = d ?? { mark: 'alba' as const, who: '', text: e.text, end: false };
    (isEnd ? s.outcome : s.rows).push(e.votes?.length ? { ...r, votes: e.votes } : r);
  }
  return sections;
}
