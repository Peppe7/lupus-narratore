import type { Patch } from './patch';
import type { ExtraRole, GameAction, GameState, LogEntry, MythoRole, NightStep, Pair, Penance, Role, RoleTally, UniverseId, Winner } from '../logic';

/**
 * Come si conduce la partita:
 * - `auto`: narra l'app e ognuno sceglie dal proprio telefono;
 * - `tavolo`: una persona narra dal vivo e registra tutto lei, come con l'assistente; i telefoni degli altri fanno da carte.
 */
export type NarratorMode = 'auto' | 'tavolo';
/** Le stanze e i telefoni di prima possono ancora chiedere il Narratore Remoto, che non c'è più: narra l'app. */
export const narratorMode = (mode: unknown): NarratorMode => (mode === 'tavolo' ? mode : 'auto');
export type CoinPower = 'doppioVoto' | 'scudo' | 'rimanda';

/** Le schermate della sala d'attesa, nell'ordine in cui le attraversa chi prepara la partita. */
export const LOBBY_PAGES = ['gruppo', 'narratore', 'gioco', 'ruoli', 'avvio'] as const;
export type LobbyPage = (typeof LOBBY_PAGES)[number];

export interface RoomConfig {
  mode: NarratorMode;
  /** null = lupi suggeriti per il numero di giocatori. */
  wolves: number | null;
  extras: ExtraRole[];
  universe: UniverseId;
  /** Minuti di discussione: alla fine si vota. */
  minutes: number;
  /** Monete del villaggio, con i sospetti di ogni notte (se manca: sì, come nelle stanze di prima). */
  coins?: boolean;
  /** I lupi possono lasciare una falsa traccia, una volta a partita (se manca: sì, come nelle stanze di prima). */
  falseTrail?: boolean;
  /** Raddoppia i limiti di scelta per tutto il tavolo. */
  relaxed?: boolean;
  /** Dopo due cicli senza eliminazioni, discussione di un minuto e voto obbligatorio. */
  antiStall?: boolean;
  /** I bot ragionano su quello che sanno, lo dicono al tavolo e possono mentire. Se manca scelgono a caso. Solo con il Narratore Automatico. */
  hardBots?: boolean;
}

export type WolfPick = { kind: 'uccidi'; target: string } | { kind: 'braccia' };

/** Messaggio fra lupi: esiste solo durante il loro turno, poi sparisce. */
export interface WolfMsg {
  /** Numero progressivo nel turno: ne restano solo gli ultimi, quindi il posto nell'elenco non basta a riconoscerlo. Manca nei turni già iniziati prima. */
  n?: number;
  from: string;
  name: string;
  text: string;
}

export interface WolfDraft {
  /** La vittima, solo quando tutto il branco propone la stessa. */
  pick: WolfPick | null;
  trail: string | null;
}

/**
 * Messaggi dal telefono al server.
 * `turn`: il momento della partita che si aveva davanti toccando (vedi PublicGame.turn). Se intanto è passato, per un
 * doppio tocco o una rete lenta, la scelta non vale per quello dopo. Le app di prima non lo mandano.
 */
export type ClientMsg = { turn?: string } & (
  /**
   * `back`: «sono io», per riprendersi il posto da un altro dispositivo. `patch`: sa ricevere le sole differenze.
   * `page`: la pagina aperta; quando si ricollega, la sua connessione di prima non conta più.
   */
  | { t: 'join'; name: string; token: string; back?: boolean; patch?: boolean; page?: string }
  | { t: 'config'; config: Partial<RoomConfig> }
  | { t: 'narrator'; id: string | null }
  /** La schermata della sala che chi gestisce ha davanti: gli altri la seguono. */
  | { t: 'lobbyPage'; page: LobbyPage }
  /** In sala libera il posto. In partita: con il Narratore Automatico passa a un bot, al tavolo la persona lascia la partita. */
  | { t: 'kick'; id: string }
  /** `away`: che fare di chi non è collegato. Senza, se manca qualcuno la partita non comincia. */
  | { t: 'start'; away?: 'togli' | 'tieni' }
  /** Chiude la stanza per tutti: l'host, o chi narra al tavolo. */
  | { t: 'closeRoom' }
  /** Lo mandano solo le app di prima: dalla stanza non si esce più da soli, e il server risponde con un errore. */
  | { t: 'leave' }
  /** Risposta a chi chiede di riprendersi il posto da un altro dispositivo. */
  | { t: 'admit'; id: string; yes: boolean }
  /** Giocatori di prova: true = riempi il tavolo quanto basta per i ruoli scelti, false = toglili tutti. */
  | { t: 'bots'; fill: boolean }
  | { t: 'suspect'; target: string | null }
  /** La proposta di un lupo: i compagni la vedono subito. */
  | { t: 'wolfPick'; pick: WolfPick }
  | { t: 'wolfTrail'; target: string | null }
  | { t: 'wolfChat'; text: string }
  | { t: 'wolfReady'; ready: boolean }
  | { t: 'protect'; target: string }
  | { t: 'see'; targets: string[] }
  | { t: 'revive'; target: string | null }
  | { t: 'copy'; target: string }
  | { t: 'owl'; target: string | null }
  | { t: 'puppet'; target: string }
  | { t: 'gossip'; target: string }
  /** La proposta di un fantasma: vale quando è la stessa per tutti i fantasmi. */
  | { t: 'scare'; target: string }
  | { t: 'rig'; target: string }
  /** Cupido: chi colpisce la freccia di stanotte, o null per aspettare un'altra notte. */
  | { t: 'arrow'; target: string | null }
  | { t: 'ack' }
  | { t: 'coinPower'; power: CoinPower }
  | { t: 'coinTarget'; target: string }
  | { t: 'vote'; target: string | null }
  /** Senza `ready` (app di prima) si passa da sì a no e viceversa. */
  | { t: 'readyToVote'; ready?: boolean }
  /** Una frase detta ai bot difficili con i pulsanti: quale (`PHRASES` in say.ts) e su chi. */
  | { t: 'say'; phrase: string; target?: string }
  /** Un minuto di discussione in più. */
  | { t: 'timer'; action: 'add' }
  /** Narratore al Tavolo: la mossa che chi narra registra. `seq` è quello della vista: un doppio tocco non vale due volte. */
  | { t: 'table'; action: GameAction | { type: 'UNDO' }; seq: number }
  /** Narratore al Tavolo: il timer della discussione com'è sul telefono di chi narra, da mostrare agli altri. null = azzerato. */
  | { t: 'tableTimer'; timer: { left: number; total: number; running: boolean } | null }
  | { t: 'pause'; paused: boolean }
  | { t: 'substitute'; id: string }
  | { t: 'endPoll' }
  | { t: 'endVote'; yes: boolean }
  | { t: 'lobby' }
  /** Termina la partita in corso e riporta tutti in sala d'attesa: chi narra al tavolo, o l'host con il Narratore Automatico. */
  | { t: 'restart'; to: 'sala' }
  /** Manca un pezzo della vista: la si rimanda intera. */
  | { t: 'sync' }
  | { t: 'ping' }
);

/** Per quante ore si può tornare in una stanza dove non è più collegato nessuno: poi si cancella. */
export const ROOM_HOURS = 12;

export interface MemberView {
  id: string;
  name: string;
  online: boolean;
  narrator: boolean;
  host: boolean;
  /** Giocatore di prova, mosso dal server. */
  bot: boolean;
  offlineSince?: number;
  substitute?: boolean;
  /** Bot che ha preso il posto di una persona espulsa: non è una partita di prova. */
  standIn?: boolean;
}

export interface PlayerPublic {
  /** Ha già espresso la propria scelta nel voto pubblico. */
  voted?: boolean;
  id: string;
  name: string;
  alive: boolean;
  /** È diventato un fantasma dopo l'uscita: di sé lo sa ognuno, degli altri solo chi vede tutto. */
  ghost?: boolean;
  /** Ruolo: visibile solo a fine partita, al narratore, ai morti e (per i compagni) ai lupi. */
  role?: Role;
  /** Il lupetto trasformato appare come lupo ai compagni. */
  wolf?: boolean;
  /** Cosa è diventato (lupetto, mitomane). */
  became?: MythoRole | null;
}

export interface Choice {
  id: string;
  /** Motivo per cui non si può scegliere (null = si può). */
  reason: string | null;
}

export interface Availability {
  ok: boolean;
  reason?: string;
}

/** Quello che deve fare questo giocatore adesso. */
export type Task =
  | { k: 'suspect'; choices: Choice[]; done: boolean }
  | {
      k: 'wolves';
      draft: WolfDraft;
      /** Proposta di ogni lupo. */
      picks: Record<string, WolfPick>;
      /** Falsa traccia proposta da ogni lupo (assente = nessuna). */
      trails: Record<string, string | null>;
      /** Vittima e falsa traccia uguali per tutti: si può confermare. */
      agreed: boolean;
      chat: WolfMsg[];
      ready: Record<string, boolean>;
      pack: { id: string; name: string }[];
      victims: Choice[];
      braccia: Availability;
      trail: Availability & { choices: Choice[] };
      error: string | null;
    }
  | { k: 'protect'; choices: Choice[] }
  | { k: 'lupetto'; signal: 'si' | 'no'; acked: boolean }
  /** `role`: il veggente, o il mitomane che lo è diventato. */
  | {
      k: 'see';
      role: 'veggente' | 'mitomane';
      choices: Choice[];
      result: { id: string; yes: boolean }[] | null;
      acked: boolean;
    }
  | { k: 'medium'; answer: { id: string; wolf: boolean } | null; acked: boolean }
  | { k: 'revive'; choices: Choice[]; left: number }
  | { k: 'copy'; choices: Choice[]; result: { id: string; becomes: MythoRole | null } | null; acked: boolean }
  | { k: 'owl'; choices: Choice[] }
  | { k: 'puppet'; choices: Choice[] }
  /** `last`: chi ha indicato la notte prima, da confrontare con la nuova scelta. */
  | { k: 'gossip'; choices: Choice[]; last: string | null }
  /** `last`: chi aspetta la seconda persona della coppia. */
  | { k: 'rig'; choices: Choice[]; last: string | null }
  /**
   * Chi sono gli altri fantasmi non si dice: direbbe da che parte stava chi è fuori. `proposed`: i nomi proposti dagli altri, senza
   * dire da chi né da quanti. `picks` e `ghosts` hanno solo se stessi: i nomi sono quelli che si aspettano le app di prima.
   */
  | { k: 'scare'; choices: Choice[]; picks: Record<string, string>; ghosts: { id: string; name: string }[]; proposed?: string[] }
  /** `last`: chi è già stato colpito dalla prima freccia. */
  | { k: 'arrow'; choices: Choice[]; last: string | null }
  | { k: 'coinPower'; mine: string | null; votes: number; voters: number; runoff?: CoinPower[] }
  | { k: 'coinTarget'; power: 'doppioVoto' | 'scudo'; choices: Choice[]; mine: string | null; votes: number; voters: number; runoff: boolean }
  | { k: 'vote'; choices: Choice[]; mine: string | null | undefined; round: 1 | 2; votes: number; voters: number; double: boolean }
  /** `say`: quante frasi si possono ancora dire oggi ai bot difficili. Manca se non c'è nessuno che le ascolta. */
  | { k: 'discuss'; ready: boolean; readyCount: number; needed: number; say?: number };

export interface TimerState {
  /** Fine del conto alla rovescia (ms, orologio del server). */
  endsAt: number;
  total: number;
  /** Narratore al Tavolo: tempo rimasto (ms) quando il conto è fermo. Assente mentre scorre. */
  left?: number;
}

export interface PublicGame {
  paused: boolean;
  /** Orario della propria scadenza, mai quello di un altro ruolo notturno. */
  deadline: number | null;
  shortDiscussion: boolean;
  endPoll: { expires: number; yes: number; required: number; mine?: boolean } | null;
  /** Cambia a ogni distribuzione delle carte. */
  id: string;
  /** Momento preciso della partita: cambia a ogni passo e a ogni scrutinio, ballottaggi compresi. Va rimandato con le scelte. */
  turn: string;
  night: number;
  phase: GameState['phase'];
  nightStep: NightStep;
  /** Passi di questa notte (per il percorso). */
  steps: NightStep[];
  players: PlayerPublic[];
  coins: number;
  /** Frase del narratore per questo momento. */
  say: string[];
  /** Con il narratore automatico: ora in cui la frase è finita e si può scegliere (orologio del server). */
  openAt: number | null;
  musicSince?: number;
  /** Chi è sveglio adesso (titolo uguale per tutti). */
  awake: string;
  doubleVote: string | null;
  coinResult: string | null;
  owlToday: string | null;
  /** Chi oggi non parla e non vota: ha visto un fantasma. */
  scared: string | null;
  /** Penitenza di oggi. */
  penance: Penance | null;
  day: GameState['day'];
  winner: Winner | null;
  /** Lo scemo del villaggio, quando ha vinto. */
  fool: string | null;
  timer: TimerState | null;
  /** Pronti al voto: quanti lo hanno chiesto. */
  waiting: string | null;
  /** Le scelte del tavolo finora, per gli appunti: le stesse per tutti. Mancano se il server è di una versione precedente. */
  choices?: TableNote[];
  /** I ruoli distribuiti, sempre tutti: chi esce non li cambia. Manca se il server è di una versione precedente. */
  roles?: RoleTally[];
  /** Cosa si è detto al tavolo con i bot difficili, dal primo giorno. */
  talk?: Spoken[];
}

/** Una frase di un bot, detta davanti a tutti. */
export interface Spoken {
  id: number;
  /** Giorno. */
  n: number;
  /** Id del giocatore. */
  from: string;
  text: string;
}

/** Cosa si è saputo di una persona, e come. */
export interface Seen {
  id: string;
  wolf: boolean;
  how: 'visione' | 'spiriti' | 'imitazione' | 'guardia';
  /** Il mitomane ha scoperto che è il veggente. */
  seer?: true;
}

/** Una mossa o una cosa scoperta da un giocatore, per i suoi appunti. */
export interface Note {
  k: 'notte' | 'giorno';
  n: number;
  /** Icona. */
  mark: Role | 'voto';
  label: string;
  text: string;
  /** La persona scelta, per segnare se è fuori. */
  target?: string | null;
  /** La risposta ricevuta, per il bot che gioca con questa carta. */
  seen?: Seen;
}

/** Una scelta del tavolo o una notizia data a tutti: uguale negli appunti di ognuno, dal mattino in poi. */
export interface TableNote {
  /** Giorno. */
  n: number;
  /** Icona. */
  mark: Role | 'voto' | 'monete' | 'alba' | 'esce';
  label: string;
  text: string;
  /** Narratore al Tavolo: chi ha votato chi. */
  votes?: LogEntry['votes'];
}

export interface Me {
  manages: boolean;
  id: string;
  /** Id del proprio posto nella partita. */
  pid?: string;
  name: string;
  host: boolean;
  /** Può terminare la partita in corso ed espellere un giocatore. */
  canStop: boolean;
  /** Può chiudere la stanza per tutti. */
  canClose: boolean;
  narrator: boolean;
  /** Ruolo (assente per il narratore e prima dell'inizio). */
  role?: Role;
  wolf?: boolean;
  alive?: boolean;
  /** Quando si è usciti dal gioco. Manca a chi è in gioco e se il server è di una versione precedente. */
  out?: { phase: 'notte' | 'giorno'; n: number; vote?: boolean };
  /** Lupetto o mitomane: cosa è diventato. */
  became?: MythoRole | null;
  /** È uscito ed è diventato un fantasma. */
  ghost?: boolean;
  /** La coppia già pronta, solo al truccavoti e solo mentre viene chiamato: stanotte non indica nessuno. */
  pair?: Pair;
  /** Vede tutto: chi narra, e tutti a partita finita. */
  seesAll: boolean;
  /** Tutto quello che ha fatto e scoperto, notte per notte e giorno per giorno. */
  notes: Note[];
}

export interface RoomView {
  code: string;
  serverNow: number;
  config: RoomConfig;
  members: MemberView[];
  me: Me;
  stage: 'lobby' | 'gioco';
  /** In sala: la schermata di chi gestisce. Manca se il server è di una versione precedente. */
  lobbyPage?: LobbyPage;
  /** Problemi che impediscono l'inizio (in sala d'attesa). */
  startBlock: string | null;
  game: PublicGame | null;
  task: Task | null;
  /** Stato completo: solo per chi narra e, a partita finita, per tutti. */
  full: GameState | null;
  /** Narratore al Tavolo, solo per chi narra: numero dell'ultima mossa e quante se ne possono annullare. */
  table: { seq: number; undo: number } | null;
  /** Registro segreto: solo per chi narra e, a partita finita, per tutti. */
  log: LogEntry[];
  /** Chi chiede di rientrare da un altro dispositivo: lo vedono solo chi narra e chi gestisce la stanza. */
  claims: { id: string; name: string }[];
  /** Avviso per tutti. */
  notice: { text: string; at: number } | null;
  error: string | null;
}

export type ServerMsg =
  | { t: 'view'; view: RoomView; rev?: number; received?: ClientMsg['t'] }
  /** Cosa è cambiato rispetto alla vista numero `base`. */
  | { t: 'patch'; base: number; rev: number; patch?: Patch; received?: ClientMsg['t'] }
  /** `waiting`: la richiesta di rientro aspetta una conferma. */
  | { t: 'error'; message: string; back?: boolean; waiting?: boolean }
  /** Non si è più in questa stanza: la connessione si chiude qui. */
  | { t: 'out'; message: string }
  /** L'app è in manutenzione: entra solo il Superadmin. */
  | { t: 'maintenance' }
  | { t: 'pong' }
  | { t: 'check' };
