import type { UniverseId } from './universes';

export type Role = 'lupo' | 'veggente' | 'lupetto' | 'tenente' | 'medium' | 'gufo' | 'puttana' | 'criceto' | 'indemoniato' | 'mitomane' | 'cittadino';
/** Ruoli facoltativi: il narratore sceglie se metterli in partita. */
export type ExtraRole = 'medium' | 'gufo' | 'puttana' | 'criceto' | 'indemoniato' | 'mitomane';
/** Il criceto mannaro gioca da solo. */
export type Team = 'lupi' | 'villaggio' | 'criceto';
export type SilenceMode = 'dispari' | 'ogni' | 'max2';

export interface Player {
  id: string;
  name: string;
  role: Role;
  alive: boolean;
  /** Ruolo non ancora scoperto: carte distribuite coperte, si scopre nella prima notte. */
  hidden?: boolean;
  /** Quando e come è morto. */
  death?: { phase: 'notte' | 'giorno'; n: number };
}

/** Ruoli che si svegliano di notte e si scoprono nella prima notte. */
export type SpecialRole = Exclude<Role, 'cittadino'>;

export type NightStep = 'intro' | 'sospetti' | 'lupi' | Exclude<SpecialRole, 'lupo'> | 'giro';

export type WolfChoice = { kind: 'uccidi'; target: string } | { kind: 'braccia' };

export interface SeerResult {
  targets: string[];
  /** true = SÌ (lupo o falsa traccia), false = NO */
  results: Record<string, boolean>;
}

export interface NightDraft {
  /** Vivi all'inizio della notte (contano per le monete anche se muoiono stanotte). */
  aliveAtStart: string[];
  suspectOrder: string[];
  suspectIndex: number;
  suspicions: Record<string, string | null>;
  wolves: WolfChoice | null;
  silence: string | null;
  falseTrail: string | null;
  protect: string | null;
  seer: SeerResult | null;
  /** Chi indica il gufo stanotte (andrà al ballottaggio domani). */
  owl?: string | null;
  /** Chi viene riportato in vita stanotte dalla puttana. */
  revive?: string | null;
  /** Chi ha imitato il mitomane (prima notte) e cosa diventa. */
  copy?: { target: string; becomes: MythoRole | null } | null;
  /** Visione del mitomane diventato veggente. */
  mythoSeer?: SeerResult | null;
}

/** Cosa può diventare il mitomane. */
export type MythoRole = 'lupo' | 'veggente';

export type CoinOutcome = 'fiutato' | 'diviso' | 'sparite' | 'nessuno';

export type VictimFate = 'morto' | 'protetto' | 'scudo' | 'trasformato' | 'criceto';

export type CoinDecision =
  | { kind: 'doppioVoto'; target: string }
  | { kind: 'scudo'; target: string }
  | { kind: 'rimanda' };

export interface MorningState {
  night: number;
  /** Chi è morto stanotte per mano dei lupi (null = nessuno). */
  dead: string | null;
  /** Criceto mannaro interrogato dal veggente: muore anche lui. */
  seerDead?: string | null;
  /** Chi ha indicato il gufo (vivo): oggi va comunque al ballottaggio. */
  owl?: string | null;
  /** Chi è tornato in vita stanotte. */
  revived?: string | null;
  /** Vittima scelta dai lupi e suo destino (informazione segreta). */
  victim: { id: string; fate: VictimFate } | null;
  outcome: CoinOutcome;
  /** Più indicato dai cittadini e conteggio (segreto). */
  suspicionTally: Record<string, number>;
  coinsBefore: number;
  coinsAfter: number;
  /** Monete già al tetto: il lupo è stato fiutato ma non si aggiungono monete. */
  capped: boolean;
  silenced: string | null;
  coinDecision: CoinDecision | null;
}

export interface DayState {
  step: 'discussione' | 'voto' | 'esito';
  round: 1 | 2;
  /** Candidati votabili: null = tutti i vivi; al ballottaggio solo i pari. */
  candidates: string[] | null;
  lastTally: Record<string, number> | null;
  eliminated: string | null;
  /** Parità rimasta anche al ballottaggio. */
  finalTie: boolean;
}

/** Evento strutturato per il racconto della partita (i nomi, non gli id: così vale anche nello storico). */
export type StoryEvent =
  | { k: 'braccia' }
  | { k: 'ucciso'; who: string }
  | { k: 'salvato'; who: string; by: 'tenente' | 'scudo' }
  | { k: 'trasformato'; who: string }
  | { k: 'zittito'; who: string }
  | { k: 'traccia'; who: string }
  | { k: 'visione'; seen: { who: string; yes: boolean }[] }
  | { k: 'fiutato'; who: string }
  | { k: 'diviso' }
  | { k: 'monete'; power: 'doppioVoto' | 'scudo' | 'rimanda'; who?: string }
  | { k: 'eliminato'; who: string }
  | { k: 'salvi'; tie: boolean }
  | { k: 'gufo'; who: string }
  | { k: 'pelliccia'; who: string }
  | { k: 'smascherato'; who: string }
  | { k: 'spiriti'; who: string; yes: boolean }
  | { k: 'risorto'; who: string }
  | { k: 'imitazione'; who: string; target: string; becomes: MythoRole | null }
  | { k: 'vittoria'; team: Team };

export interface LogEntry {
  n: number;
  phase: 'notte' | 'mattina' | 'giorno';
  text: string;
  ev?: StoryEvent;
}

export interface PowerCounts {
  braccia: number;
  falsaTraccia: number;
  visioni: number;
  risurrezioni: number;
  silenzi: number;
  doppioVoto: number;
  scudo: number;
  rimanda: number;
  protezioniRiuscite: number;
}

export interface GameState {
  version: 1;
  id: string;
  startedAt: string;
  endedAt: string | null;
  /** wolves: numero di lupi scelto; se manca vale la composizione suggerita. */
  settings: { silenceMode: SilenceMode; wolves?: number; extras?: ExtraRole[]; universe?: UniverseId };
  players: Player[];
  /** Prima notte con le carte coperte: i ruoli si scoprono man mano che si svegliano. */
  discovering?: boolean;
  rngSeed: number;
  night: number;
  phase: 'notte' | 'mattina' | 'giorno' | 'fine';
  nightStep: NightStep;
  draft: NightDraft;
  coins: number;
  /** "Rimanda": le 2 monete restano fino al mattino seguente senza aggiungerne. */
  coinsHeld: boolean;
  lupettoTransformedNight: number | null;
  lastProtected: string | null;
  silencedEver: string[];
  silenceCount: number;
  used: { braccia: boolean; falsaTraccia: boolean };
  /** Visioni già usate dal veggente e dal mitomane diventato veggente. */
  visions?: number;
  mythoVisions?: number;
  /** Risurrezioni già avvenute. */
  revives?: number;
  /** Cosa è diventato il mitomane (dopo la prima notte). */
  mythoman?: MythoRole | null;
  /** Chi è stato eliminato al voto il giorno prima: lo chiede il medium. */
  lastVoted?: string | null;
  silencedToday: string | null;
  doubleVote: string | null;
  /** Indicato dal gufo: oggi va comunque al ballottaggio. */
  owlToday?: string | null;
  shield: string | null;
  morning: MorningState | null;
  day: DayState | null;
  log: LogEntry[];
  winner: Team | null;
  powers: PowerCounts;
}

export type GameAction =
  | { type: 'NEXT' }
  | { type: 'SUSPECT'; target: string | null }
  | { type: 'IDENTIFY'; role: SpecialRole; ids: string[] }
  | { type: 'WOLVES'; choice: WolfChoice; silence?: string | null; falseTrail?: string | null }
  | { type: 'PROTECT'; target: string }
  /** Un nome, oppure nessuno per tenersi la visione. */
  | { type: 'SEE'; targets: string[] }
  | { type: 'REVIVE'; target: string | null }
  | { type: 'COPY'; target: string }
  | { type: 'OWL'; target: string | null }
  | { type: 'COINS'; decision: CoinDecision }
  | { type: 'DAY_VOTES'; votes: Record<string, string | null> }
  | { type: 'DAY_ELIMINATE'; target: string | null };

export interface SetupPlayer {
  name: string;
  role: Role | null;
}

export interface GameRecord {
  id: string;
  date: string;
  endedAt: string;
  players: { name: string; role: Role; team: Team; alive: boolean }[];
  winner: Team;
  nights: number;
  log: LogEntry[];
  powers: PowerCounts;
  silenceMode: SilenceMode;
  universe?: UniverseId;
}
