import type { UniverseId } from './universes';

/** Ruoli facoltativi: il narratore sceglie se metterli in partita. Il fantasma è l'unico senza carta: lo diventa chi esce, se non sta con i lupi. */
export type ExtraRole =
  | 'lupetto'
  | 'medium'
  | 'gufo'
  | 'burattinaio'
  | 'pettegola'
  | 'fantasma'
  | 'guaritrice'
  | 'cupido'
  | 'criceto'
  | 'scemo'
  | 'indemoniato'
  | 'truccavoti'
  | 'mitomane';
/** Le opzioni che sono anche carte del mazzo. */
export type ExtraCard = Exclude<ExtraRole, 'fantasma'>;
export type Role = 'lupo' | 'veggente' | 'tenente' | 'cittadino' | ExtraRole;
/** Criceto mannaro e scemo del villaggio stanno ognuno per conto suo, anche se il primo vince con i lupi e il secondo con il villaggio. */
export type Team = 'lupi' | 'villaggio' | 'criceto' | 'scemo';
/** Chi vince la partita: lupi o villaggio. Criceto e scemo da soli restano per lo storico delle vecchie regole. */
export type Winner = Team;
/** Due nomi abbinati: i legati da Cupido, chi si scambia i voti, il confronto della pettegola. */
export type Pair = [string, string];
export interface Player {
  id: string;
  name: string;
  role: Role;
  alive: boolean;
  /** Ruolo non ancora scoperto: carte distribuite coperte, si scopre nella prima notte. */
  hidden?: boolean;
  /** Quando e come è morto. */
  /** `vote`: è uscito lui al voto, non per il legame di Cupido. */
  death?: { phase: 'notte' | 'giorno'; n: number; vote?: boolean };
  /** Tolto dalla partita da chi narra: non diventa fantasma e non può tornare in vita. */
  gone?: true;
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
  falseTrail: string | null;
  protect: string | null;
  seer: SeerResult | null;
  /** Chi indica il gufo stanotte (andrà al ballottaggio domani). */
  owl?: string | null;
  /** Chi viene riportato in vita stanotte dalla guaritrice. */
  revive?: string | null;
  /** Chi ha imitato il mitomane stanotte e cosa diventa. */
  copy?: { target: string; becomes: MythoRole | null } | null;
  /** Visione del mitomane diventato veggente. */
  mythoSeer?: SeerResult | null;
  /** Chi sceglie il burattinaio e la penitenza estratta. */
  puppet?: Penance | null;
  /** Chi indica la pettegola stanotte. */
  gossip?: string | null;
  /** Chi indica il truccavoti stanotte. */
  rig?: string | null;
  /** Chi spaventano i fantasmi: domani non parla e non vota. */
  scare?: string | null;
}

export interface Penance {
  id: string;
  /** Cosa deve fare: «parlare in rima». */
  what: string;
}

/** Cosa può diventare il mitomane. */
export type MythoRole = 'lupo' | 'veggente';

export type CoinOutcome = 'fiutato' | 'diviso' | 'sparite' | 'nessuno';

export type VictimFate = 'morto' | 'protetto' | 'scudo' | 'trasformato' | 'criceto';

export type CoinDecision =
  | { kind: 'doppioVoto'; target: string }
  | { kind: 'scudo'; target: string }
  | { kind: 'rimanda'; reason?: 'scelta' | 'potere' | 'destinatario' };

export interface MorningState {
  night: number;
  /** Chi è morto stanotte per mano dei lupi (null = nessuno). */
  dead: string | null;
  /** Criceto mannaro interrogato dal veggente: muore anche lui. */
  seerDead?: string | null;
  /** Chi ha indicato il gufo (vivo): ballottaggio salvo eliminazione diretta. */
  owl?: string | null;
  /** Chi è tornato in vita stanotte. */
  revived?: string | null;
  /** Legato da Cupido a chi è morto stanotte: muore anche lui. */
  heartbroken?: string | null;
  /** Penitenza di oggi (solo se chi la subisce è vivo). */
  penance?: Penance | null;
  /** Confronto della pettegola tra il nome della notte scorsa e quello di stanotte. */
  gossip?: { pair: Pair; same: boolean } | null;
  /** Spaventato dai fantasmi: oggi non parla e non vota. */
  scared?: string | null;
  /** Vittima scelta dai lupi e suo destino (informazione segreta). */
  victim: { id: string; fate: VictimFate } | null;
  outcome: CoinOutcome;
  /** Più indicato dai cittadini e conteggio (segreto). */
  suspicionTally: Record<string, number>;
  coinsBefore: number;
  coinsAfter: number;
  /** Monete già al tetto: il lupo è stato fiutato ma non si aggiungono monete. */
  capped: boolean;
  coinDecision: CoinDecision | null;
}

export interface DayState {
  /** Al terzo giorno senza morti né risurrezioni il ballottaggio deve eliminare qualcuno. */
  decisive?: boolean;
  drawn?: boolean;
  step: 'discussione' | 'voto' | 'esito';
  round: 1 | 2;
  /** Candidati votabili: null = tutti i vivi, al ballottaggio solo i finalisti. */
  candidates: string[] | null;
  lastTally: Record<string, number> | null;
  eliminated: string | null;
  /** Parità rimasta anche al ballottaggio. */
  finalTie: boolean;
  /** Lo scambio del truccavoti, solo se ha cambiato l'esito dell'ultimo scrutinio: `lastTally` resta quello vero. */
  swapped?: Pair | null;
  /** Legato da Cupido a chi è uscito: esce anche lui. */
  heartbroken?: string | null;
}

/** Evento strutturato per il racconto della partita (i nomi, non gli id: così vale anche nello storico). */
export type StoryEvent =
  | { k: 'braccia' }
  | { k: 'ucciso'; who: string }
  | { k: 'salvato'; who: string; by: 'tenente' | 'scudo' }
  | { k: 'trasformato'; who: string }
  /** Regola tolta: resta per leggere le partite vecchie dello storico. */
  | { k: 'zittito'; who: string }
  | { k: 'traccia'; who: string; wasted?: boolean }
  | { k: 'visione'; seen: { who: string; yes: boolean; falseTrail?: boolean }[] }
  | { k: 'fiutato'; who: string }
  | { k: 'diviso' }
  | { k: 'monete'; power: 'doppioVoto' | 'scudo' | 'rimanda'; who?: string }
  /** turned: lupetto o mitomane che in quel momento era un lupo (assente nelle partite vecchie). */
  | { k: 'eliminato'; who: string; turned?: boolean }
  | { k: 'salvi'; tie: boolean }
  | { k: 'gufo'; who: string }
  | { k: 'pelliccia'; who: string }
  | { k: 'smascherato'; who: string }
  | { k: 'spiriti'; who: string; yes: boolean }
  | { k: 'risorto'; who: string }
  | { k: 'imitazione'; who: string; target: string; becomes: MythoRole | null }
  | { k: 'penitenza'; who: string; what: string }
  | { k: 'pettegolezzo'; who: string; other: string; same: boolean }
  | { k: 'spavento'; who: string }
  | { k: 'frecce'; who: string; other: string }
  | { k: 'cuore'; who: string; other: string }
  | { k: 'trucco'; who: string; other: string }
  | { k: 'scambio'; who: string; other: string }
  | { k: 'scemo'; who: string }
  | { k: 'espulso'; who: string }
  | { k: 'vittoria'; team: Winner };

export interface LogEntry {
  n: number;
  phase: 'notte' | 'mattina' | 'giorno';
  text: string;
  ev?: StoryEvent;
  /** Chi ha indicato chi (sospetti che valgono, voti del giorno), per la cronaca. */
  votes?: { target: string | null; by: string[] }[];
}

export interface PowerCounts {
  braccia: number;
  falsaTraccia: number;
  /** Assenti nello storico precedente alla distinzione tra tentativi ed esiti. */
  tracceRiuscite?: number;
  tracceSprecate?: number;
  visioni: number;
  risurrezioni: number;
  doppioVoto: number;
  scudo: number;
  rimanda: number;
  protezioniRiuscite: number;
}

export interface GameState {
  /** 1 = partite di quando il lupetto era sempre in gioco (vedi upgradeGame). */
  version: 1 | 2;
  id: string;
  startedAt: string;
  endedAt: string | null;
  /** wolves: numero di lupi (manca nelle partite più vecchie, se era quello suggerito). coins e falseTrail: ci sono solo se si gioca senza monete o senza falsa traccia. */
  settings: { wolves?: number; extras?: ExtraRole[]; universe?: UniverseId; coins?: false; falseTrail?: false };
  players: Player[];
  /**
   * Chi è fantasma adesso, in ordine di uscita: conserva il ruolo e la fazione della sua carta.
   * Manca se si gioca senza, e nelle partite cominciate quando il fantasma era una carta.
   */
  ghosts?: string[];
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
  used: { braccia: boolean; falsaTraccia: boolean };
  /** Risurrezioni già avvenute. */
  revives?: number;
  /** Cosa è diventato il mitomane, dalla mattina dopo la scelta. */
  mythoman?: MythoRole | null;
  /** Il mitomane è tornato in vita: è di nuovo quello dell’inizio e deve scegliere ancora chi imitare. */
  mythoAgain?: boolean;
  /** Notti consecutive senza morti né risurrezioni, azzerate anche dalle eliminazioni diurne. */
  quietNights?: number;
  /** Chi è stato eliminato al voto il giorno prima: lo chiede il medium. */
  lastVoted?: string | null;
  /** Legati da Cupido: se muore uno muore anche l'altro. Finito il legame, Cupido ne forma un altro con due persone nuove. */
  lovers?: Pair | null;
  /** Colpito dalla prima freccia di Cupido: il legame parte con la seconda. */
  cupidFirst?: string | null;
  /** Tutti quelli già colpiti da Cupido: nessuno due volte. */
  cupidNames?: string[];
  /** La coppia del truccavoti: vale ogni giorno finché lo scambio non viene annunciato o uno dei due esce. */
  rigged?: Pair | null;
  /** Indicato dal truccavoti e ancora senza la seconda persona. */
  rigFirst?: string | null;
  /** Tutti quelli già indicati dal truccavoti: nessuno due volte. */
  rigNames?: string[];
  /** Oggi lo scambio è stato annunciato: con la notte la coppia si scioglie. */
  rigShown?: boolean;
  /** Indicato dalla pettegola e ancora senza la seconda persona per il confronto. */
  lastGossip?: string | null;
  /** Tutti quelli già indicati dalla pettegola: nessuno due volte. */
  gossipNames?: string[];
  /** Ultima penitenza estratta: non esce due volte di fila. */
  lastPenance?: string | null;
  /** Lo scemo del villaggio, quando ha vinto. */
  fool?: string | null;
  doubleVote: string | null;
  /** Indicato dal gufo: ballottaggio salvo eliminazione diretta. */
  owlToday?: string | null;
  shield: string | null;
  morning: MorningState | null;
  day: DayState | null;
  log: LogEntry[];
  winner: Winner | null;
  powers: PowerCounts;
}

export type GameAction =
  | { type: 'NEXT' }
  | { type: 'SUSPECT'; target: string | null }
  | { type: 'IDENTIFY'; role: SpecialRole; ids: string[] }
  | { type: 'WOLVES'; choice: WolfChoice; falseTrail?: string | null }
  | { type: 'PROTECT'; target: string }
  /** Un solo nome per notte. */
  | { type: 'SEE'; targets: string[] }
  | { type: 'REVIVE'; target: string | null }
  | { type: 'COPY'; target: string }
  | { type: 'OWL'; target: string | null }
  | { type: 'PUPPET'; target: string }
  | { type: 'GOSSIP'; target: string }
  | { type: 'SCARE'; target: string }
  /** null = non stanotte. */
  | { type: 'CUPID'; target: string | null }
  | { type: 'RIG'; target: string }
  | { type: 'COINS'; decision: CoinDecision }
  | { type: 'DAY_VOTES'; votes: Record<string, string | null> }
  /** `both`: anche l'altra persona della coppia del truccavoti ha ricevuto voti. Serve solo se `target` è uno dei due. */
  | { type: 'DAY_ELIMINATE'; target: string | null; both?: boolean }
  /** Chi narra toglie una persona dalla partita, in qualunque momento. */
  | { type: 'EXPEL'; target: string };

export interface SetupPlayer {
  name: string;
  role: Role | null;
}

export interface GameRecord {
  id: string;
  date: string;
  endedAt: string;
  players: { name: string; role: Role; team: Team; alive: boolean }[];
  winner: Winner;
  /** Nome dello scemo vincitore, anche per lo storico delle vecchie regole. */
  fool?: string;
  nights: number;
  log: LogEntry[];
  powers: PowerCounts;
  universe?: UniverseId;
}
