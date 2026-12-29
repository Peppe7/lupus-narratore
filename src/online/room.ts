/**
 * Stanza di gioco online: logica pura (senza rete), eseguita dal server.
 * Tiene la partita con il reducer di sempre, raccoglie le scelte dei telefoni
 * e costruisce per ognuno una vista con solo quello che può sapere.
 */
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROLE_ORDER,
  alivePlayers,
  awakeWolves,
  ballot,
  becameOf,
  bracciaAvailability,
  calledPlayers,
  capital,
  cleanName,
  coinDeferral,
  coinTargetError,
  compositionFor,
  copyTargetError,
  createGame,
  currentSuspectCaller,
  dayCandidates,
  dayMajority,
  dayVoters,
  deadPlayers,
  extrasError,
  falseTrailAvailability,
  falseTrailTargetError,
  gameReducer,
  ghostsOf,
  gossipTargetError,
  inUniverse,
  isStruck,
  isWolf,
  listNames,
  lupettoSignal,
  majorityNeeded,
  maxWolves,
  mediumAnswer,
  mythoMustCopy,
  nameOf,
  needsCoinDecision,
  nightSteps,
  normalizeExtras,
  onCard,
  owlTargetError,
  pairLeft,
  pairTargetError,
  playerById,
  protectTargetError,
  puppetTargetError,
  reminders,
  renameRoles,
  reviveTargetError,
  revivesLeft,
  roleAlive,
  scaredToday,
  scareTargetError,
  seerOfStep,
  seerResult,
  seerTargetError,
  testTable,
  universeOf,
  upgradeGame,
  validateAction,
  victimError,
  wakeTitle,
  withLupetto,
} from '../logic';
import { tableNotes } from './choices';
import { calledRole, sayLines } from './narration';
import { clipId, speechPlan } from './voice-text';
import DURATIONS from './durations.json';
import { atTable, autoNarrating, control, manage, narratorFallbackAt, NOT_AT_TABLE, onPresence, pollPassed, pollStatus, recoveryWake, scheduleDeadline, shortDiscussion } from './recovery';
import type { GameAction, GameState, Player, Role } from '../logic';
import type {
  Choice,
  ClientMsg,
  CoinPower,
  MemberView,
  PlayerPublic,
  PublicGame,
  RoomConfig,
  RoomView,
  Task,
  TimerState,
  WolfDraft,
  Note,
  TableNote,
  WolfMsg,
  WolfPick,
} from './protocol';
import { hasNarrator, narratorMode, ROOM_HOURS } from './protocol';

export interface Member {
  id: string;
  name: string;
  token: string;
  online: boolean;
  offlineSince?: number;
  substitute?: boolean;
  /** Ha lasciato la partita di sua scelta: può rientrare, ma in sala non torna. */
  left?: boolean;
  /** Giocatore di prova: sceglie da solo, a caso. */
  bot?: boolean;
  /** Ha creato l'app: il suo codice è stato verificato. */
  owner?: boolean;
}

const POWERS: CoinPower[] = ['doppioVoto', 'scudo', 'rimanda'];

export interface Pending {
  deadline?: { at: number; kind: string };
  key: string;
  /** Quando è cominciato questo momento. */
  since?: number;
  suspects: Record<string, string | null>;
  /** Quando il narratore automatico ha finito di parlare. */
  openAt?: number;
  /** Quanto dura almeno il turno di un ruolo dopo la chiamata: uguale che sia vivo, veloce o già fuori. */
  floor?: number;
  /** Scelta già fatta, che vale quando il turno è durato abbastanza. */
  held?: { memberId: string; msg: ClientMsg } | null;
  wolf: WolfDraft;
  wolfPicks?: Record<string, WolfPick>;
  wolfTrails?: Record<string, string | null>;
  wolfChat?: WolfMsg[];
  wolfReady: Record<string, boolean>;
  wolfError: string | null;
  /** Chi vuole spaventare ogni fantasma. */
  scares?: Record<string, string>;
  acks: Record<string, boolean>;
  coinPower: Record<string, CoinPower | null>;
  coinPowerRunoff?: CoinPower[];
  coinWinner: 'doppioVoto' | 'scudo' | null;
  coinTarget: Record<string, string | null>;
  coinTargetRunoff?: string[];
  votes: Record<string, string | null>;
  readyToVote: Record<string, boolean>;
}

export interface Room {
  pausedAt?: number;
  emptyPause?: boolean;
  narratorAway?: boolean;
  quietCycles?: number;
  endPoll?: { expires: number; votes: Record<string, boolean> };
  code: string;
  hostId: string | null;
  narratorId: string | null;
  members: Member[];
  /** Ultimo numero usato per un membro: gli id non si riusano mai, nemmeno dopo un'uscita. */
  lastId?: number;
  /** Richieste di riprendersi il posto da un altro dispositivo, in attesa di conferma. */
  claims?: { id: string; token: string }[];
  /** Ultima volta che qualcuno ha usato la stanza: le stanze abbandonate si cancellano. */
  usedAt?: number;
  config: RoomConfig;
  stage: 'lobby' | 'gioco';
  game: GameState | null;
  /** Posto a tavola: id del membro → id del giocatore nella partita. */
  seat: Record<string, string>;
  pending: Pending;
  soundtrack?: { key: string; since: number };
  /** Promemoria privati per giocatore. */
  notes: Record<string, Note[]>;
  /** Le scelte del tavolo, uguali negli appunti di tutti. Mancano nelle partite cominciate prima che ci fossero. */
  choices?: TableNote[];
  timer: TimerState | null;
  /** Prossimo passo automatico (narratore automatico). */
  scheduled: { at: number; key: string } | null;
  /** Prossima mossa dei giocatori di prova. */
  botMove?: { at: number; key: string } | null;
  /** Ultimo avviso per tutti. */
  notice?: { text: string; at: number };
  /** La partita in corso è cominciata interrompendone un'altra. */
  restarted?: boolean;
  /** Narratore al Tavolo: com'era la partita prima di ogni mossa, per annullarla. */
  past?: { game: GameState; notes: Room['notes']; choices?: Room['choices'] }[];
  /** Narratore al Tavolo: mosse registrate finora, annullamenti compresi. Non riparte mai da zero. */
  seq?: number;
}

/** Mosse annullabili: la stanza intera deve stare nello spazio di un salvataggio. */
const TABLE_UNDO = 60;

export type Rand = () => number;

/** Tutti i giocatori, più una persona che narra. */
export const MAX_MEMBERS = MAX_PLAYERS + 1;

export function newRoom(code: string, universe: Room['config']['universe'] = 'classico'): Room {
  return {
    code,
    hostId: null,
    narratorId: null,
    members: [],
    config: { mode: 'remoto', wolves: null, extras: [], universe, minutes: 3 },
    stage: 'lobby',
    game: null,
    seat: {},
    pending: emptyPending(''),
    notes: {},
    timer: null,
    scheduled: null,
  };
}

/** Aggiorna una stanza salvata da una versione precedente del server. */
export function upgradeRoom(saved: Room): Room {
  let room = renameRoles(saved);
  const mode = narratorMode(room.config.mode);
  const universe = universeOf(room.config.universe).id;
  if (mode !== room.config.mode || universe !== room.config.universe) room = { ...room, config: { ...room.config, mode, universe } };
  if (room.game?.version !== 1) return room;
  // Il lupetto resta anche se questo tavolo ricomincia o torna in sala.
  return { ...room, game: upgradeGame(room.game), config: { ...room.config, extras: withLupetto(room.config.extras) } };
}

function emptyPending(key: string): Pending {
  return {
    key,
    suspects: {},
    wolf: { pick: null, trail: null },
    wolfReady: {},
    wolfError: null,
    acks: {},
    coinPower: {},
    coinWinner: null,
    coinTarget: {},
    votes: {},
    readyToVote: {},
  };
}

/** Identifica il momento della partita: quando cambia, le scelte raccolte si azzerano. */
export function stepKey(g: GameState): string {
  return [g.night, g.phase, g.nightStep, g.day?.step ?? '', g.day?.round ?? '', g.morning?.coinDecision ? 1 : 0].join('|');
}

/** Il momento preciso a cui si riferisce una scelta: partita, notte o giorno, passo e scrutinio. Contiene solo cose che sanno tutti. */
export function turnOf(room: Room): string {
  const g = room.game!;
  const p = room.pending.key === stepKey(g) ? room.pending : null;
  return [g.id, stepKey(g), p?.coinPowerRunoff ? 2 : 1, p?.coinWinner ?? '', p?.coinTargetRunoff ? 2 : 1].join('|');
}

/**
 * Voto o «avanti» di un'app di prima, che non dice a quale momento appartiene. Nel primo secondo di un ballottaggio, o
 * di un passo nuovo, nessuno ha avuto il tempo di leggere: è il doppione del tocco che ha appena chiuso quello di prima.
 */
export const isOldDuplicate = (room: Room, msg: ClientMsg, now: number): boolean =>
  (msg.t === 'next' || (msg.t === 'vote' && room.game?.day?.round === 2)) && msg.turn === undefined && now < (room.pending.since ?? 0) + 1000;

/** La stessa scelta arrivata di nuovo nello stesso turno (doppio tocco, messaggio rimandato): è già stata presa, non è un errore. */
function alreadyTaken(g: GameState, pend: Pending, memberId: string, msg: ClientMsg): boolean {
  const content = (m: ClientMsg) => JSON.stringify({ ...m, turn: undefined });
  if (pend.held) return content(pend.held.msg) === content(msg) && (pend.held.memberId === memberId || msg.t === 'scare');
  if (msg.t === 'copy') return g.draft.copy?.target === msg.target;
  const seen = seerOfStep(g) === 'mitomane' ? g.draft.mythoSeer : g.draft.seer;
  return msg.t === 'see' && !!seen && content({ t: 'see', targets: seen.targets }) === content({ t: 'see', targets: msg.targets });
}

/* ---------------- Chi è chi ---------------- */

export function isNarrator(room: Room, memberId: string): boolean {
  return hasNarrator(room.config.mode) && room.narratorId === memberId;
}

/** Membri che giocano (chi narra no). */
export function playingMembers(room: Room): Member[] {
  return room.members.filter((m) => !isNarrator(room, m.id));
}

function playerOf(room: Room, memberId: string): Player | undefined {
  const pid = room.seat[memberId];
  return pid && room.game ? playerById(room.game, pid) : undefined;
}

export function startBlock(room: Room): string | null {
  const n = playingMembers(room).length;
  if (hasNarrator(room.config.mode) && !room.narratorId) return 'Scegli chi fa il narratore.';
  if (n < MIN_PLAYERS) return `Servono almeno ${MIN_PLAYERS} giocatori (ora ${n}).`;
  if (n > MAX_PLAYERS) return `Si gioca al massimo in ${MAX_PLAYERS} (ora ${n}).`;
  const extras = extrasError(n, room.config.extras);
  if (extras) return extras;
  const max = maxWolves(n, room.config.extras);
  if (room.config.wolves !== null && room.config.wolves > max) return `Con ${n} giocatori${room.config.extras.length ? ' e questi ruoli' : ''} i lupi possono essere al massimo ${max}.`;
  return null;
}

/* ---------------- Messaggi ---------------- */

export interface Outcome {
  closeRoom?: boolean;
  room: Room;
  /** Errore da mostrare solo a chi ha mandato il messaggio. */
  error?: string;
  /** Può riprendersi il posto dicendo «sono io». */
  back?: boolean;
  /** Il posto che chiede risulta ancora collegato: chi gestisce la rete controlla se è vero. */
  busy?: string;
  /** Nuovo membro (per legare la connessione). */
  memberId?: string;
  /** Ha chiesto di riprendersi il posto: aspetta la conferma di chi gestisce la stanza. */
  waiting?: boolean;
}

const clone = <T>(x: T): T => structuredClone(x);

export function handle(room0: Room, memberId: string | null, msg: ClientMsg, now: number, rand: Rand): Outcome {
  const room = clone(room0);
  if (msg.t === 'ping') return { room: room0 };
  if (msg.t === 'join') {
    // Una connessione vale una persona sola.
    const already = room.members.find((m) => m.id === memberId);
    if (already && already.token !== msg.token) return { room: room0, error: 'Sei già in questa stanza.' };
    const out = join(room, msg.name, msg.token, !!msg.back, now);
    if (out.memberId) {
      onPresence(room, out.memberId, true, now);
      if (room.game) sync(room, now, rand);
    }
    return out.error && !out.waiting ? { ...out, room: room0 } : out;
  }
  if (!memberId) return { room: room0, error: 'Prima entra nella stanza.' };
  const me = room.members.find((m) => m.id === memberId);
  if (!me) return { room: room0, error: 'Non sei in questa stanza.' };
  // Se chi ha creato la stanza non c'è, la gestisce il primo collegato.
  const host = manage(room, memberId);
  const fail = (error: string): Outcome => ({ room: room0, error });

  if (msg.t === 'closeRoom') {
    // La gestione temporanea non autorizza a cancellare la stanza.
    if (memberId !== room.hostId) return fail('Solo l’host può chiudere la stanza.');
    return { room: room0, closeRoom: true };
  }
  if (msg.t === 'leave') return { room: leave(room, me, now, rand) };
  if (msg.t === 'admit') {
    const claim = room.claims?.find((c) => c.id === msg.id);
    if (!host) return fail('Solo chi gestisce la stanza può farlo.');
    if (!claim) return fail('La richiesta non c’è più.');
    room.claims = room.claims!.filter((c) => c !== claim);
    if (msg.yes === true) takeSeat(room, room.members.find((m) => m.id === claim.id)!, claim.token, now);
    return { room };
  }
  if (msg.t === 'pause' || msg.t === 'substitute' || msg.t === 'endPoll' || msg.t === 'endVote') {
    const result = control(room, memberId, msg, now);
    if (result === 'lobby') backToLobby(room);
    else if (result) return fail(result);
    return { room: sync(room, now, rand) };
  }
  if (room.pausedAt != null && msg.t !== 'restart') return fail('La partita è in pausa.');
  if (room.pending.deadline && now >= room.pending.deadline.at && msg.t !== 'restart') {
    return { room: tick(room0, now, rand), error: 'Tempo scaduto.' };
  }

  switch (msg.t) {
    case 'config': {
      if (!host || room.stage !== 'lobby') return fail('Solo chi gestisce la stanza può cambiare le impostazioni.');
      const c = { ...room.config, ...msg.config };
      if (!Number.isFinite(c.minutes)) return fail('Durata non valida.');
      if (c.wolves !== null && !Number.isFinite(c.wolves)) return fail('Numero di lupi non valido.');
      room.config = {
        mode: narratorMode(c.mode),
        wolves: c.wolves === null ? null : Math.max(1, Math.round(c.wolves)),
        extras: normalizeExtras(Array.isArray(c.extras) ? c.extras : []),
        universe: universeOf(c.universe).id,
        minutes: Math.min(20, Math.max(1, Math.round(c.minutes))),
        coins: c.coins !== false,
        relaxed: c.relaxed === true,
        antiStall: c.antiStall === true,
      };
      balanceBots(room);
      return { room };
    }
    case 'narrator': {
      if (!host || room.stage !== 'lobby') return fail('Solo chi gestisce la stanza sceglie il narratore.');
      if (msg.id !== null && !room.members.some((m) => m.id === msg.id)) return fail('Persona sconosciuta.');
      if (room.members.some((m) => m.id === msg.id && m.bot)) return fail('Un giocatore di prova non può fare il narratore.');
      room.narratorId = msg.id;
      balanceBots(room);
      return { room };
    }
    case 'kick': {
      if (!host || room.stage !== 'lobby') return fail('Non puoi farlo adesso.');
      if (msg.id === memberId) return fail('Non puoi toglierti da solo.');
      removeMember(room, msg.id);
      return { room };
    }
    case 'bots':
      if (!host || room.stage !== 'lobby') return fail('Solo chi gestisce la stanza può farlo.');
      if (msg.fill) fillBots(room);
      else room.members = room.members.filter((m) => !m.bot);
      return { room };
    case 'start': {
      // Un secondo tocco: le carte sono già state date.
      if (host && room.stage === 'gioco') return { room: room0 };
      if (!host || room.stage !== 'lobby') return fail('Solo chi gestisce la stanza può iniziare.');
      // Le carte non vanno a chi non c'è, se non lo decide chi gestisce la stanza.
      const away = room.members.filter((m) => !m.bot && !m.online);
      if (away.length && msg.away === 'togli') {
        for (const m of away) removeMember(room, m.id);
        balanceBots(room);
      } else if (away.length && msg.away !== 'tieni')
        return fail(`${away.map((m) => m.name).join(', ')} non ${away.length > 1 ? 'sono' : 'è'} in linea.`);
      const out = start(room, now, rand);
      return out.error ? fail(out.error) : out;
    }
    case 'lobby':
      if (!(manage(room, memberId) || (atTable(room) && isNarrator(room, memberId))) || (room.game && room.game.phase !== 'fine')) return fail('Solo chi gestisce la stanza può farlo, a partita finita.');
      backToLobby(room);
      return { room };
    case 'restart': {
      // Chi narra può solo terminarla: dare subito nuove carte resta a chi ha creato l'app.
      if (!canRestart(room, me) && !(msg.to === 'sala' && isRunning(room) && isNarrator(room, memberId)))
        return fail(`Non puoi ${msg.to === 'sala' ? 'fermare' : 'ricominciare'} questa partita.`);
      backToLobby(room);
      if (msg.to === 'sala') {
        room.notice = { text: `${me.name} ha fermato la partita.`, at: now };
        return { room };
      }
      const out = start(room, now, rand);
      if (out.error) return fail(out.error);
      out.room.restarted = true;
      return out;
    }
    default:
      return play(room, room0, memberId, msg, now, rand);
  }
}

/** Toglie una persona dalla stanza: se la gestiva, passa a un'altra. */
function removeMember(room: Room, id: string) {
  room.members = room.members.filter((m) => m.id !== id);
  room.claims = room.claims?.filter((c) => c.id !== id);
  delete room.seat[id];
  if (room.narratorId === id) room.narratorId = null;
  const people = room.members.filter((m) => !m.bot);
  if (room.hostId === id) room.hostId = (people.find((m) => m.online) ?? people[0])?.id ?? null;
  // Senza persone non resta niente da giocare.
  if (!people.length) room.members = [];
}

function leave(room: Room, me: Member, now: number, rand: Rand): Room {
  const g = room.game;
  if (!g || g.phase === 'fine') {
    removeMember(room, me.id);
    if (!g) balanceBots(room);
    return room;
  }
  // Il posto resta suo: al rientro lo ritrova. Intanto nessuno deve aspettarlo.
  const seated = playerOf(room, me.id);
  onPresence(room, me.id, false, now);
  me.left = true;
  const narrator = isNarrator(room, me.id);
  let then = '';
  if (atTable(room)) then = narrator ? ': si riprende quando rientra' : '';
  else if (narrator) {
    narratorGone(room, now);
    then = ': continua il narratore automatico';
  } else if (seated) {
    me.substitute = true;
    if (seated.alive) then = ': un bot gioca al suo posto';
  }
  room.notice = { at: now, text: `${me.name} ha lasciato la partita${then}.` };
  if (pollPassed(room, me.id, now)) {
    backToLobby(room);
    return room;
  }
  return sync(room, now, rand);
}

/** Chi narra non c'è: da qui va avanti il narratore automatico, fino al suo rientro. */
function narratorGone(room: Room, now: number) {
  const g = room.game!;
  room.narratorAway = true;
  if (g.phase === 'giorno' && g.day?.step === 'discussione' && !room.timer?.endsAt)
    room.timer = timerAction(room.timer, 'start', room.config.minutes, now);
}

function backToLobby(room: Room) {
  room.hostId = room.members.find((m) => manage(room, m.id))?.id ?? room.hostId;
  for (const m of room.members.filter((x) => x.left)) removeMember(room, m.id);
  delete room.claims;
  delete room.pausedAt;
  delete room.emptyPause;
  delete room.narratorAway;
  delete room.endPoll;
  delete room.quietCycles;
  for (const m of room.members) delete m.substitute;
  room.stage = 'lobby';
  room.game = null;
  room.seat = {};
  room.notes = {};
  delete room.choices;
  room.timer = null;
  room.scheduled = null;
  room.botMove = null;
  room.pending = emptyPending('');
  room.restarted = false;
  delete room.past;
  balanceBots(room);
}

function isRunning(room: Room): boolean {
  return room.stage === 'gioco' && !!room.game && room.game.phase !== 'fine';
}

/** Partita in corso, con qualsiasi narratore, e a chiederlo è chi ha creato l'app. */
function canRestart(room: Room, m: Member): boolean {
  return !!m.owner && isRunning(room);
}

/** Il codice è stato verificato: da ora questa persona può fermare o ricominciare le partite in questa stanza. */
export function setOwner(room0: Room, memberId: string): Room {
  if (room0.members.find((m) => m.id === memberId)?.owner !== undefined) return room0;
  const room = clone(room0);
  const m = room.members.find((x) => x.id === memberId);
  if (m) m.owner = true;
  return room;
}

/** Sono usciti tutti di loro scelta. Chi si è solo scollegato (schermo bloccato, rete assente) conta ancora. */
export const isAbandoned = (room: Room): boolean => !room.members.some((m) => !m.bot && !m.left);

/** Per quanto si tiene una stanza dove non è collegato nessuno. */
export const roomLife = (room: Room): number => (isAbandoned(room) ? 1 : ROOM_HOURS) * 3_600_000;

/** Il posto passa a un altro dispositivo: lo sanno tutti. */
function takeSeat(room: Room, m: Member, token: string, now: number) {
  m.token = token;
  // Il permesso di ricominciare si verifica da capo, con il codice di questo dispositivo.
  delete m.owner;
  room.claims = room.claims?.filter((c) => c.id !== m.id);
  room.notice = { text: `${m.name} è di nuovo in gioco, da un altro dispositivo.`, at: now };
}

function join(room: Room, rawName: string, token: string, back: boolean, now: number): Outcome {
  const name = cleanName(rawName);
  if (typeof token !== 'string' || token.length < 8 || token.length > 100) return { room, error: 'Codice di accesso non valido.' };
  const known = room.members.find((m) => m.token === token);
  if (known) {
    known.online = true;
    // È tornato dal suo telefono: chi chiedeva il suo posto non era lui, o non serve più.
    room.claims = room.claims?.filter((c) => c.id !== known.id);
    if (name && room.stage === 'lobby' && !room.members.some((m) => m !== known && sameName(m.name, name))) known.name = name;
    return { room, memberId: known.id };
  }
  if (!name) return { room, error: 'Scrivi il tuo nome.' };
  // Stesso nome da un altro dispositivo (su iPhone anche l'app in Home e Safari sono due dispositivi diversi).
  const same = room.members.find((m) => sameName(m.name, name));
  if (same && !same.bot) {
    if (!back) return { room, error: `Nella stanza c’è già ${same.name}. Se sei tu, riprendi il tuo posto.`, back: true };
    if (same.online) return { room, error: `${same.name} sta giocando adesso da un altro dispositivo: chiudi lì il gioco e riprova.`, back: true, busy: same.id };
    // Il nome lo sanno tutti: a partita in corso, prima di mostrare la carta serve la conferma di qualcun altro.
    const secret = !!room.game && room.game.phase !== 'fine';
    if (secret && room.members.some((m) => m !== same && !m.bot && !m.left)) {
      room.claims = [...(room.claims ?? []).filter((c) => c.id !== same.id && c.token !== token), { id: same.id, token }];
      const boss = room.members.find((m) => manage(room, m.id));
      return {
        room,
        waiting: true,
        error: boss
          ? `${boss.name} gestisce la stanza e deve confermare che sei tu. Appena lo fa, riprendi il tuo posto.`
          : 'Adesso non è collegato nessun altro. Appena qualcuno torna può confermare che sei tu.',
      };
    }
    takeSeat(room, same, token, now);
    same.online = true;
    return { room, memberId: same.id };
  }
  if (room.stage !== 'lobby') return { room, error: 'La partita è già cominciata. Se stavi giocando, torna indietro e scrivi lo stesso nome di prima.' };
  if (room.members.length >= (hasNarrator(room.config.mode) ? MAX_MEMBERS : MAX_PLAYERS))
    return { room, error: `La stanza è piena: si gioca al massimo in ${MAX_PLAYERS}.` };
  if (same) return { room, error: `C’è già qualcuno che si chiama ${name}.` };
  const member: Member = { id: freeId(room), name, token, online: true };
  room.members.push(member);
  if (!room.hostId) room.hostId = member.id;
  balanceBots(room);
  return { room, memberId: member.id };
}

/** Chi aspettava una conferma ha chiuso la pagina. */
export function dropClaim(room0: Room, token: string): Room {
  if (!room0.claims?.some((c) => c.token === token)) return room0;
  const room = clone(room0);
  room.claims = room.claims!.filter((c) => c.token !== token);
  return room;
}

function freeId(room: Room): string {
  const used = room.members.map((m) => Number(m.id.slice(1)) || 0);
  room.lastId = Math.max(room.lastId ?? 0, ...used) + 1;
  return `m${room.lastId}`;
}

const BOT_NAMES = [
  'Ada', 'Bruno', 'Clara', 'Diego', 'Emma', 'Furio', 'Greta', 'Igor', 'Livia',
  'Marco', 'Nora', 'Oscar', 'Pia', 'Rocco', 'Sonia', 'Tullio', 'Viola', 'Zeno',
];

/** Aggiunge giocatori di prova fino a un tavolo di dieci, o più grande se i ruoli scelti non ci stanno. */
function fillBots(room: Room) {
  const size = testTable(room.config.extras);
  for (const base of BOT_NAMES) {
    if (playingMembers(room).length >= size || room.members.length >= MAX_MEMBERS) return;
    const name = `${base} (bot)`;
    // Il token vuoto non supera il controllo d'ingresso: nessuno può entrare al suo posto.
    if (!room.members.some((m) => sameName(m.name, name))) room.members.push({ id: freeId(room), name, token: '', online: true, bot: true });
  }
}

/** Se ci sono giocatori di prova, lascia il posto alle persone vere e tiene il tavolo alla misura giusta. */
function balanceBots(room: Room) {
  if (!room.members.some((m) => m.bot)) return;
  while (playingMembers(room).length > testTable(room.config.extras)) {
    const i = room.members.findLastIndex((m) => m.bot);
    if (i < 0) return;
    room.members.splice(i, 1);
  }
  fillBots(room);
}

const sameName = (a: string, b: string) => a.toLocaleLowerCase('it') === b.toLocaleLowerCase('it');

function shuffled<T>(items: T[], rand: Rand): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function start(room: Room, now: number, rand: Rand): Outcome {
  const block = startBlock(room);
  if (block) return { room, error: block };
  const members = playingMembers(room);
  const n = members.length;
  const comp = compositionFor(n, room.config.wolves, room.config.extras);
  const roles = shuffled(
    ROLE_ORDER.flatMap((r) => Array.from({ length: comp[r] }, () => r as Role)),
    rand,
  );
  // Anche l'ordine dei posti è casuale: così gli id non dicono niente.
  const seated = shuffled(members, rand);
  const game = createGame({
    players: seated.map((m, i) => ({ name: m.name, role: roles[i] })),
    wolves: room.config.wolves,
    extras: room.config.extras,
    universe: room.config.universe,
    coins: room.config.coins,
    seed: Math.floor(rand() * 2 ** 31) + 1,
    id: `o-${room.code}-${now.toString(36)}`,
    now: new Date(now).toISOString(),
  });
  room.game = game;
  room.seat = Object.fromEntries(seated.map((m, i) => [m.id, game.players[i].id]));
  room.notes = {};
  delete room.choices;
  room.timer = null;
  room.scheduled = null;
  room.pending = emptyPending('');
  delete room.past;
  room.stage = 'gioco';
  return { room: sync(room, now, rand) };
}

/* ---------------- Azioni di gioco ---------------- */

function apply(room: Room, action: GameAction): string | null {
  const g = room.game!;
  const err = validateAction(g, action);
  if (err) return err;
  const next: GameState | undefined = gameReducer(g, action);
  if (!next) return 'Mossa sconosciuta.';
  room.game = next;
  noteMove(room, g, action);
  // Al tavolo si vota indicandosi davanti a tutti; altrove chi ha votato chi si scopre a fine partita.
  const news = tableNotes(g, next, atTable(room));
  if (news.length) room.choices = [...(room.choices ?? []), ...news];
  if (g.phase === 'notte' && next.phase !== 'notte') noteRebirth(room, next);
  if (next.night !== g.night) {
    room.quietCycles = g.day?.eliminated || g.morning?.dead || g.morning?.seerDead ? 0 : (room.quietCycles ?? 0) + 1;
  }
  return null;
}

function note(room: Room, pid: string, k: Note['k'], n: number, mark: Note['mark'], label: string, text: string, target?: string | null) {
  room.notes[pid] = [...(room.notes[pid] ?? []), { k, n, mark, label, text, target }];
}

/** Negli appunti di chi l'ha fatta va ogni mossa, che arrivi dal suo telefono o la registri chi narra. `g`: la partita prima della mossa. */
function noteMove(room: Room, g: GameState, action: GameAction) {
  const name = (id: string | null) => (id ? nameOf(g, id) : 'nessuno');
  const night = (role: Role, mark: Note['mark'], label: string, text: string, target?: string | null) => {
    const p = g.players.find((x) => x.role === role);
    if (p) note(room, p.id, 'notte', g.night, mark, label, text, target);
  };
  switch (action.type) {
    case 'SUSPECT':
      return note(room, currentSuspectCaller(g)!.id, 'notte', g.night, 'cittadino', 'Sospetto', name(action.target), action.target);
    case 'WOLVES':
      for (const w of awakeWolves(g)) {
        const { choice, falseTrail } = action;
        if (choice.kind === 'uccidi') note(room, w.id, 'notte', g.night, 'lupo', 'Vittima', name(choice.target), choice.target);
        else note(room, w.id, 'notte', g.night, 'lupo', 'Vittima', 'nessuna, braccia incrociate');
        if (falseTrail) note(room, w.id, 'notte', g.night, 'lupo', 'Falsa traccia', name(falseTrail), falseTrail);
      }
      return;
    case 'PROTECT':
      return night('tenente', 'tenente', 'Hai protetto', name(action.target), action.target);
    case 'SEE': {
      const who = seerOfStep(g)!;
      const res = seerResult(room.game!, who)!;
      for (const id of res.targets) night(who, 'veggente', 'Hai guardato', `${name(id)} → ${res.results[id] ? 'SÌ, è un lupo' : 'NO, non è un lupo'}`, id);
      return;
    }
    case 'OWL':
      return night('gufo', 'gufo', 'Al ballottaggio', name(action.target), action.target);
    case 'PUPPET':
      return night('burattinaio', 'burattinaio', 'Penitenza', `${name(action.target)} → ${room.game!.draft.puppet!.what}`, action.target);
    case 'GOSSIP':
      return night('pettegola', 'pettegola', 'Hai indicato', name(action.target), action.target);
    case 'SCARE':
      for (const p of ghostsOf(g)) note(room, p.id, 'notte', g.night, 'fantasma', 'Spaventato', name(action.target), action.target);
      return;
    case 'CUPID':
      if (!action.pair) return;
      night('cupido', 'cupido', 'Hai legato', listNames(action.pair.map(name)));
      // I due sanno di essere legati a qualcuno, ma non a chi.
      for (const id of action.pair) note(room, id, 'notte', g.night, 'cupido', 'Frecciato', 'Cupido ti ha legato a qualcuno: se muore, muori anche tu');
      return;
    case 'RIG':
      return action.pair ? night('truccavoti', 'truccavoti', 'Voti da scambiare', listNames(action.pair.map(name))) : undefined;
    case 'REVIVE':
      return night('guaritrice', 'guaritrice', 'Riportato in vita', name(action.target));
    case 'COPY': {
      const { becomes } = room.game!.draft.copy!;
      const text = becomes === 'lupo' ? 'era un lupo: lo sei anche tu' : becomes ? 'era il veggente: lo sei anche tu' : 'non cambia niente';
      return night('mitomane', 'mitomane', 'Hai imitato', `${name(action.target)} → ${text}`, action.target);
    }
    case 'DAY_VOTES': {
      const label = g.day!.round === 2 ? 'Ballottaggio' : 'Voto';
      for (const p of dayVoters(g)) note(room, p.id, 'giorno', g.night, 'voto', label, name(action.votes[p.id]), action.votes[p.id]);
    }
  }
}

/** Il risorto conserva il ruolo che aveva alla morte. */
function noteRebirth(room: Room, g: GameState) {
  const p = playerById(g, g.morning?.revived);
  if (p?.role !== 'lupetto' && p?.role !== 'mitomane') return;
  const role = becameOf(g, p) ?? (p.role === 'lupetto' ? 'lupetto' : 'abitante senza poteri');
  note(room, p.id, 'notte', g.night, p.role, 'Di nuovo in vita', `resti ${role}`);
}

/** La risposta che lupetto e medium ricevono senza scegliere: va negli appunti quando l'hanno vista. */
function noteAnswer(room: Room, g: GameState) {
  const p = g.phase === 'notte' && alivePlayers(g).find((x) => x.role === g.nightStep);
  if (!p) return;
  if (p.role === 'lupetto') {
    const sig = lupettoSignal(g);
    if (sig === 'si' || sig === 'no') note(room, p.id, 'notte', g.night, 'lupetto', 'Risposta', sig === 'si' ? 'SÌ, ora sei un lupo' : 'NO, resti con il villaggio');
  } else if (p.role === 'medium') {
    const m = mediumAnswer(g);
    if (m) note(room, p.id, 'notte', g.night, 'medium', 'Gli spiriti', `${nameOf(g, m.id)} → ${m.wolf ? 'SÌ, era un lupo' : 'NO, non era un lupo'}`);
  }
}

const samePick = (a?: WolfPick, b?: WolfPick) =>
  !!a && !!b && a.kind === b.kind && (a.kind !== 'uccidi' || b.kind !== 'uccidi' || a.target === b.target);

/** La proposta condivisa da questi lupi, se è la stessa per tutti. */
function agreed(pend: Pending, pack: { id: string }[]): WolfPick | null {
  const first = pack.length ? pend.wolfPicks?.[pack[0].id] : undefined;
  return first && pack.every((w) => samePick(pend.wolfPicks?.[w.id], first)) ? first : null;
}

const trailOf = (pend: Pending, id: string) => pend.wolfTrails?.[id] ?? null;
/** Anche la falsa traccia (o il farne a meno) dev'essere la stessa per tutti. */
const sameTrail = (pend: Pending, pack: { id: string }[]) => pack.every((w) => trailOf(pend, w.id) === trailOf(pend, pack[0].id));

/** Quando il turno del ruolo chiamato può finire. */
const floorAt = (pend: Pending) => (pend.openAt ?? 0) + (pend.floor ?? 0);
const HELD: ClientMsg['t'][] = ['protect', 'owl', 'revive', 'puppet', 'gossip', 'scare', 'pair'];

/** Con questa proposta i fantasmi sono tutti d'accordo? */
const scareAgreed = (pend: Pending, g: GameState, pid: string, target: string) =>
  ghostsOf(g).every((x) => x.id === pid || pend.scares?.[x.id] === target);

/** Un fantasma sceglie da fuori, ma solo nel suo turno. */
const hauntsNow = (g: GameState, p: Player) => g.phase === 'notte' && g.nightStep === 'fantasma' && ghostsOf(g).includes(p);

function play(room: Room, room0: Room, memberId: string, msg: ClientMsg, now: number, rand: Rand): Outcome {
  const fail = (error: string): Outcome => ({ room: room0, error });
  const g = room.game;
  if (room.stage !== 'gioco' || !g) return fail('La partita non è cominciata.');
  // La scelta era per un altro momento: un doppio tocco o un messaggio in ritardo. Chi l'ha mandata riceve quello di adesso.
  if (msg.turn !== undefined && msg.turn !== turnOf(room)) return { room: room0 };
  const narrator = isNarrator(room, memberId);

  if (atTable(room) || msg.t === 'table') {
    if (!atTable(room) || !narrator || msg.t !== 'table') return fail(NOT_AT_TABLE);
    // Un doppio tocco, o una mossa partita prima di vedere l'ultima: vale quello che c'è già.
    if (msg.seq !== (room.seq ?? 0)) return { room: room0 };
    const past = room.past ?? [];
    if (msg.action.type === 'UNDO') {
      const before = past.pop();
      if (!before) return fail('Non c’è niente da annullare.');
      Object.assign(room, before);
    } else {
      const before = { game: g, notes: { ...room.notes }, choices: room.choices };
      const err = apply(room, msg.action);
      if (err) return fail(err);
      if (msg.action.type === 'NEXT') noteAnswer(room, g);
      room.past = [...past, before].slice(-TABLE_UNDO);
    }
    room.seq = (room.seq ?? 0) + 1;
    return { room: sync(room, now, rand) };
  }

  if (msg.t === 'next') {
    if (!narrator) return fail('Solo il narratore va avanti.');
    if (g.phase === 'giorno' && g.day?.step === 'discussione') room.timer = null;
    const err = apply(room, { type: 'NEXT' });
    if (err) return fail(err);
    return { room: sync(room, now, rand) };
  }
  if (msg.t === 'timer') {
    if (!narrator && !(manage(room, memberId) && msg.action === 'add')) return fail('Solo il narratore gestisce il timer.');
    if (g.phase !== 'giorno' || g.day?.step !== 'discussione' || shortDiscussion(room)) return fail('Timer non disponibile.');
    room.timer = timerAction(room.timer, msg.action, room.config.minutes, now);
    return { room: sync(room, now, rand) };
  }

  const p = playerOf(room, memberId);
  if (!p) return fail(narrator ? 'Il narratore non gioca.' : 'Non sei in questa partita.');
  if (!p.alive && !(msg.t === 'scare' && hauntsNow(g, p))) return fail('Sei fuori dal gioco: puoi solo guardare.');
  room.pending = room.pending.key === stepKey(g) ? room.pending : emptyPending(stepKey(g));
  const pend = room.pending;
  const step = g.phase === 'notte' ? g.nightStep : null;

  if (alreadyTaken(g, pend, memberId, msg)) return { room: room0 };

  // Chi sceglie in un attimo rivelerebbe che il suo ruolo è vivo: la scelta si controlla subito e vale poco dopo.
  if (autoNarrating(room) && HELD.includes(msg.t) && now < floorAt(pend) && (msg.t !== 'scare' || scareAgreed(pend, g, p.id, msg.target))) {
    if (pend.held) return fail('Hai già scelto.');
    const trial = play(clone(room), room0, memberId, msg, floorAt(pend), rand);
    if (trial.error) return trial;
    pend.held = { memberId, msg };
    return { room: sync(room, now, rand) };
  }

  switch (msg.t) {
    case 'suspect': {
      if (step !== 'sospetti') return fail('Non è il momento dei sospetti.');
      if (!g.draft.suspectOrder.includes(p.id)) return fail('Stanotte non devi indicare.');
      if (msg.target !== null) {
        const t = playerById(g, msg.target);
        if (!t || !t.alive || t.id === p.id) return fail('Scelta non valida.');
      }
      pend.suspects[p.id] = msg.target;
      break;
    }
    case 'wolfPick': {
      if (step !== 'lupi' || !isWolf(g, p)) return fail('Non è il turno dei lupi.');
      pend.wolfPicks = { ...pend.wolfPicks, [p.id]: msg.pick };
      pend.wolf.pick = agreed(pend, awakeWolves(g));
      pend.wolfReady = {};
      pend.wolfError = null;
      break;
    }
    case 'wolfChat': {
      if (step !== 'lupi' || !isWolf(g, p)) return fail('Non è il turno dei lupi.');
      const text = String(msg.text).trim().slice(0, 200);
      if (!text) return { room: room0 };
      const chat = pend.wolfChat ?? [];
      pend.wolfChat = [...chat, { n: (chat.at(-1)?.n ?? chat.length) + 1, from: p.id, name: p.name, text }].slice(-60);
      return { room };
    }
    case 'wolfTrail': {
      if (step !== 'lupi' || !isWolf(g, p)) return fail('Non è il turno dei lupi.');
      pend.wolfTrails = { ...pend.wolfTrails, [p.id]: msg.target };
      pend.wolf.trail = sameTrail(pend, awakeWolves(g)) ? msg.target : null;
      pend.wolfReady = {};
      pend.wolfError = null;
      break;
    }
    case 'wolfReady': {
      if (step !== 'lupi' || !isWolf(g, p)) return fail('Non è il turno dei lupi.');
      if (msg.ready && !pend.wolf.pick) return fail('Prima scegliete tutti la stessa vittima.');
      if (msg.ready && !sameTrail(pend, awakeWolves(g))) return fail('Mettetevi d’accordo anche sulla falsa traccia.');
      pend.wolfReady[p.id] = msg.ready;
      break;
    }
    case 'protect': {
      if (step !== 'tenente' || p.role !== 'tenente') return fail('Non è il tuo turno.');
      const err = apply(room, { type: 'PROTECT', target: msg.target });
      if (err) return fail(err);
      break;
    }
    case 'see': {
      const who = seerOfStep(g);
      if (!who || p.role !== who) return fail('Non è il tuo turno.');
      const err = apply(room, { type: 'SEE', targets: msg.targets });
      if (err) return fail(err);
      break;
    }
    case 'owl': {
      if (step !== 'gufo' || p.role !== 'gufo') return fail('Non è il tuo turno.');
      const err = apply(room, { type: 'OWL', target: msg.target });
      if (err) return fail(err);
      break;
    }
    case 'revive': {
      if (step !== 'guaritrice' || p.role !== 'guaritrice') return fail('Non è il tuo turno.');
      const err = apply(room, { type: 'REVIVE', target: msg.target });
      if (err) return fail(err);
      break;
    }
    case 'puppet': {
      if (step !== 'burattinaio' || p.role !== 'burattinaio') return fail('Non è il tuo turno.');
      const err = apply(room, { type: 'PUPPET', target: msg.target });
      if (err) return fail(err);
      break;
    }
    case 'gossip': {
      if (step !== 'pettegola' || p.role !== 'pettegola') return fail('Non è il tuo turno.');
      const err = apply(room, { type: 'GOSSIP', target: msg.target });
      if (err) return fail(err);
      break;
    }
    case 'scare': {
      if (!hauntsNow(g, p)) return fail('Non è il tuo turno.');
      if (pend.held) return fail('Avete già scelto.');
      const action: GameAction = { type: 'SCARE', target: msg.target };
      const err = scareAgreed(pend, g, p.id, msg.target) ? apply(room, action) : validateAction(g, action);
      if (err) return fail(err);
      pend.scares = { ...pend.scares, [p.id]: msg.target };
      break;
    }
    case 'pair': {
      if ((step !== 'cupido' && step !== 'truccavoti') || p.role !== step) return fail('Non è il tuo turno.');
      if (msg.pair !== null && !Array.isArray(msg.pair)) return fail('Servono due persone diverse.');
      const err = apply(room, { type: step === 'cupido' ? 'CUPID' : 'RIG', pair: msg.pair });
      if (err) return fail(err);
      break;
    }
    case 'copy': {
      if (step !== 'mitomane' || p.role !== 'mitomane') return fail('Non è il tuo turno.');
      const err = apply(room, { type: 'COPY', target: msg.target });
      if (err) return fail(err);
      break;
    }
    case 'ack': {
      if (step === 'lupetto' && p.role === 'lupetto') {
        const sig = lupettoSignal(g);
        if (sig !== 'si' && sig !== 'no') return fail('Non c’è niente da confermare.');
        if (!pend.acks[p.id]) noteAnswer(room, g);
      } else if (step === 'medium' && p.role === 'medium') {
        if (!pend.acks[p.id]) noteAnswer(room, g);
      } else if (step === 'mitomane' && p.role === 'mitomane' && g.draft.copy) {
        // Ha visto cosa è diventato.
      } else if (seerOfStep(g) && p.role === seerOfStep(g)) {
        if (!seerResult(g, seerOfStep(g)!)) return fail('Prima scegli chi guardare.');
      } else return fail('Non c’è niente da confermare.');
      pend.acks[p.id] = true;
      break;
    }
    case 'coinPower': {
      if (!needsCoinDecision(g) || pend.coinWinner) return fail('Non è il momento delle monete.');
      if (!(pend.coinPowerRunoff ?? POWERS).includes(msg.power)) return fail('Potere non valido.');
      pend.coinPower[p.id] = msg.power;
      break;
    }
    case 'coinTarget': {
      if (!needsCoinDecision(g) || !pend.coinWinner) return fail('Non è il momento di scegliere.');
      const t = playerById(g, msg.target);
      if (!t?.alive || (pend.coinTargetRunoff && !pend.coinTargetRunoff.includes(t.id))) return fail('Scelta non valida.');
      const err = coinTargetError(g, pend.coinWinner, t.id);
      if (err) return fail(err);
      pend.coinTarget[p.id] = msg.target;
      break;
    }
    case 'vote': {
      if (g.phase !== 'giorno' || g.day?.step !== 'voto') return fail('Non si vota adesso.');
      if (scaredToday(g) === p.id) return fail('Hai visto un fantasma: oggi non voti.');
      if (msg.target !== null) {
        if (msg.target === p.id) return fail('Non puoi votare te stesso.');
        if (!dayCandidates(g).some((c) => c.id === msg.target)) return fail('Non è votabile in questo turno.');
      }
      pend.votes[p.id] = msg.target;
      break;
    }
    case 'readyToVote': {
      if (g.phase !== 'giorno' || g.day?.step !== 'discussione') return fail('Non è il momento.');
      pend.readyToVote[p.id] = msg.ready === undefined ? !pend.readyToVote[p.id] : msg.ready === true;
      break;
    }
    default:
      return fail('Messaggio sconosciuto.');
  }
  return { room: sync(room, now, rand) };
}

function timerAction(t: TimerState | null, action: 'start' | 'pause' | 'reset' | 'add', minutes: number, now: number): TimerState {
  const total = minutes * 60_000;
  const cur = t ?? { endsAt: null, left: total, total };
  const left = cur.endsAt ? Math.max(0, cur.endsAt - now) : cur.left;
  switch (action) {
    case 'start':
      return { ...cur, endsAt: now + (left > 0 ? left : total), left: left > 0 ? left : total };
    case 'pause':
      return { ...cur, endsAt: null, left };
    case 'reset':
      return { endsAt: null, left: total, total };
    case 'add':
      return cur.endsAt
        ? { ...cur, endsAt: cur.endsAt + 60_000, total: cur.total + 60_000 }
        : { ...cur, left: left + 60_000, total: cur.total + 60_000 };
  }
}

/* ---------------- Avanzamento automatico ---------------- */

function coinBallot<T extends string>(votes: (T | null)[]) {
  const count = new Map<T, number>();
  for (const v of votes) if (v !== null) count.set(v, (count.get(v) ?? 0) + 1);
  return ballot([...count], majorityNeeded(votes.length));
}

/** Risolve quello che è già deciso (sospetti, lupi, monete, voti) e programma il narratore automatico. */
export function sync(room: Room, now: number, rand: Rand): Room {
  if (room.endPoll && now >= room.endPoll.expires) delete room.endPoll;
  if (room.pausedAt != null) return room;
  for (const m of room.members) if (!m.online) m.offlineSince ??= now;
  for (let guard = 0; guard < 60; guard++) {
    const g = room.game;
    if (!g || g.phase === 'fine') {
      delete room.claims;
      delete room.endPoll;
      delete room.pending.deadline;
      room.scheduled = null;
      room.botMove = null;
      return room;
    }
    // Mattina e votazioni condividono la stessa traccia, anche al rientro.
    const musicKey = g.id + '|' + g.night + '|' + (g.phase === 'notte' ? 'notte' : 'giorno');
    if (room.soundtrack?.key !== musicKey) room.soundtrack = { key: musicKey, since: now };
    // Al tavolo non si aspettano scelte dai telefoni e niente va avanti da solo.
    if (atTable(room)) return room;
    const key = stepKey(g);
    if (room.pending.key !== key) {
      room.pending = { ...emptyPending(key), since: now };
      if (autoNarrating(room)) {
        room.pending.openAt = now + speechMs(sayLines(g), g.players.map((p) => p.name));
        room.pending.floor = between(rand, 10000, 14000);
      }
      if (g.phase === 'giorno' && g.day?.step === 'discussione') {
        // Il tempo comincia quando il narratore ha finito di parlare.
        const short = shortDiscussion(room);
        room.timer = timerAction(null, autoNarrating(room) || short ? 'start' : 'reset', short ? 1 : room.config.minutes, room.pending.openAt ?? now);
      } else if (!(g.phase === 'giorno' && g.day?.step === 'voto')) room.timer = null;
    }
    const pend = room.pending;
    const alive = alivePlayers(g);

    // Sospetti: quando tutti hanno indicato, si inseriscono nell'ordine della notte.
    if (g.phase === 'notte' && g.nightStep === 'sospetti') {
      const order = g.draft.suspectOrder.slice(g.draft.suspectIndex);
      if (order.length && order.every((id) => id in pend.suspects)) {
        for (const id of order) apply(room, { type: 'SUSPECT', target: pend.suspects[id] ?? null });
        continue;
      }
    }

    // Lupi: si decide quando tutto il branco è pronto sulla stessa scelta.
    if (g.phase === 'notte' && g.nightStep === 'lupi') {
      const pack = awakeWolves(g);
      if (pack.length && pend.wolf.pick && pack.every((w) => pend.wolfReady[w.id])) {
        const err = commitWolves(room);
        if (!err) continue;
        room.pending = { ...pend, wolfReady: {}, wolfError: err };
      }
    }

    // Servono due maggioranze assolute, prima sul potere e poi sul destinatario.
    if (needsCoinDecision(g)) {
      if (!pend.coinWinner && alive.every((p) => p.id in pend.coinPower)) {
        const { winner, runoff } = coinBallot(alive.map((p) => pend.coinPower[p.id]));
        if (runoff.length && !pend.coinPowerRunoff) {
          pend.coinPowerRunoff = runoff;
          pend.coinPower = {};
        } else if (!winner || winner === 'rimanda') {
          apply(room, { type: 'COINS', decision: { kind: 'rimanda', reason: winner ? 'scelta' : 'potere' } });
        } else pend.coinWinner = winner;
        continue;
      }
      if (pend.coinWinner && alive.every((p) => p.id in pend.coinTarget)) {
        const { winner: target, runoff } = coinBallot(alive.map((p) => pend.coinTarget[p.id]));
        if (runoff.length && !pend.coinTargetRunoff) {
          pend.coinTargetRunoff = runoff;
          pend.coinTarget = {};
          continue;
        }
        apply(room, {
          type: 'COINS',
          decision: target ? { kind: pend.coinWinner, target } : { kind: 'rimanda', reason: 'destinatario' },
        });
        continue;
      }
    }

    // Votazione del giorno: quando hanno votato tutti quelli che possono.
    if (g.phase === 'giorno' && g.day?.step === 'voto' && dayVoters(g).every((p) => p.id in pend.votes)) {
      if (!apply(room, { type: 'DAY_VOTES', votes: pend.votes })) continue;
    }

    // Discussione: con il narratore automatico si vota quando la maggioranza è pronta.
    if (
      autoNarrating(room) &&
      g.phase === 'giorno' &&
      g.day?.step === 'discussione' &&
      alive.filter((p) => pend.readyToVote[p.id]).length > alive.length / 2
    ) {
      room.timer = null;
      apply(room, { type: 'NEXT' });
      continue;
    }

    scheduleDeadline(room, now);
    schedule(room, g, now);
    scheduleBots(room, g, now, rand);
    return room;
  }
  return room;
}

function commitWolves(room: Room): string | null {
  const d = room.pending.wolf;
  if (!d.pick) return 'Scegliete la vittima.';
  return apply(room, { type: 'WOLVES', choice: d.pick, falseTrail: d.trail });
}

const duration = (text: string) => (DURATIONS as Record<string, number>)[clipId(text)];

/** Stesso montaggio del telefono. Lascia un margine per l'avvio e per i nomi letti dalla sintesi vocale. */
export function speechMs(lines: string[], names: string[] = []): number {
  const clips = speechPlan(lines, names, (text) => duration(text) > 0);
  const startup = 600;
  if (!clips) return startup + lines.reduce((ms, line) => ms + 1500 + line.length * 100, 0);
  return clips.reduce((ms, clip) => {
    const recorded = duration(clip.text) ?? 0;
    // Il telefono attende fino a 1,5 s per avviare la sintesi, poi può ripiegare su «Qualcuno».
    const spoken = clip.say ? 1500 + Math.max(recorded, clip.say.length * 250) + 50 : recorded;
    return ms + spoken + Math.round(clip.gap * 1000);
  }, startup);
}

const between = (rand: Rand, a: number, b: number) => Math.round(a + rand() * (b - a));

/** Quanto aspettare, da quando il narratore tace, prima di andare avanti da soli (null = si aspetta qualcuno). */
function autoDelay(room: Room, g: GameState): { ms: number; variant: string; floor?: boolean } | null {
  const pend = room.pending;
  const cover = () => ({ ms: 0, floor: true, variant: 'copertura' });
  if (pend.held) return { ms: 0, floor: true, variant: 'tenuta' };
  /** C'è una risposta da leggere: si va avanti quando l'ha vista. */
  const reading = (role: Role) => {
    const who = g.players.find((p) => p.role === role)!;
    return pend.acks[who.id] ? { ms: 1500, floor: true, variant: 'ok' } : { ms: 20000, variant: 'attesa' };
  };
  if (g.phase === 'notte') {
    switch (g.nightStep) {
      case 'intro':
        return { ms: 1500, variant: '' };
      case 'tenente':
        return roleAlive(g, 'tenente') ? null : cover();
      case 'lupetto': {
        const sig = lupettoSignal(g);
        if (sig === 'morto' || sig === 'gia-lupo') return cover();
        return reading('lupetto');
      }
      case 'veggente': {
        if (g.draft.seer) return reading('veggente');
        return roleAlive(g, 'veggente') ? null : cover();
      }
      case 'medium':
        return roleAlive(g, 'medium') && mediumAnswer(g) ? reading('medium') : cover();
      case 'guaritrice':
        return roleAlive(g, 'guaritrice') && revivesLeft(g) && deadPlayers(g).length ? null : cover();
      case 'mitomane': {
        if (mythoMustCopy(g)) return null;
        if (g.draft.copy || g.draft.mythoSeer) return reading('mitomane');
        return seerOfStep(g) && roleAlive(g, 'mitomane') ? null : cover();
      }
      case 'gufo':
        return roleAlive(g, 'gufo') ? null : cover();
      case 'burattinaio':
      case 'pettegola':
      case 'fantasma':
      case 'cupido':
      case 'truccavoti':
        // Morto, potere già usato o nessuno da scegliere: si chiama lo stesso, per copertura.
        return validateAction(g, { type: 'NEXT' }) ? null : cover();
      case 'criceto':
      case 'scemo':
      case 'indemoniato':
        return { ms: 1500, variant: '' };
      case 'giro':
        return { ms: 1500, variant: '' };
      default:
        return null;
    }
  }
  if (g.phase === 'mattina') return needsCoinDecision(g) ? null : { ms: 8000, variant: g.morning?.coinDecision ? 'monete' : '' };
  if (g.phase === 'giorno') {
    if (g.day?.step === 'discussione') {
      const t = room.timer;
      return t?.endsAt ? { ms: Math.max(0, t.endsAt - Date.now()), variant: `t${t.endsAt}` } : null;
    }
    if (g.day?.step === 'esito') return { ms: 7000, variant: '' };
  }
  return null;
}

function schedule(room: Room, g: GameState, now: number) {
  if (!autoNarrating(room) && !shortDiscussion(room) && !room.pending.held) {
    room.scheduled = null;
    return;
  }
  const d = autoDelay(room, g);
  if (!d) {
    room.scheduled = null;
    return;
  }
  const key = `${stepKey(g)}#${d.variant}`;
  if (room.scheduled?.key === key) return;
  // Il timer della discussione usa l'ora esatta di fine, non un ritardo da adesso.
  const at = g.phase === 'giorno' && g.day?.step === 'discussione' && room.timer?.endsAt ? room.timer.endsAt : Math.max(Math.max(now, room.pending.openAt ?? 0) + d.ms, d.floor ? floorAt(room.pending) : 0);
  room.scheduled = { at, key };
}

/* ---------------- Giocatori di prova ---------------- */

/** Cosa farebbe adesso un giocatore di prova (null = niente, o aspetta le persone vere). */
function botMsg(room: Room, memberId: string, rand: Rand): ClientMsg | null {
  const g = room.game;
  const p = playerOf(room, memberId);
  const task = g && p ? taskFor(room, g, p) : null;
  if (!g || !p || !task) return null;
  const pend = room.pending;
  const any = (choices: Choice[]): string | null => {
    const ok = choices.filter((c) => !c.reason);
    return ok.length ? ok[Math.floor(rand() * ok.length)].id : null;
  };
  const humans = (players: { id: string }[]) =>
    players.filter((x) => room.members.some((m) => !m.bot && !m.substitute && room.seat[m.id] === x.id));
  switch (task.k) {
    case 'suspect':
      return task.done ? null : { t: 'suspect', target: any(task.choices) };
    case 'wolves': {
      if (task.ready[p.id]) return null;
      // Nel branco decidono le persone vere: i bot si accodano quando sono d'accordo.
      const people = humans(task.pack);
      if (people.length && sameTrail(pend, people) && trailOf(pend, p.id) !== trailOf(pend, people[0].id)) return { t: 'wolfTrail', target: trailOf(pend, people[0].id) };
      if (task.agreed) return { t: 'wolfReady', ready: true };
      const lead = people.length ? agreed(pend, people) : Object.values(task.picks)[0];
      if (lead) return samePick(task.picks[p.id], lead) ? null : { t: 'wolfPick', pick: lead };
      const target = people.length ? null : any(task.victims);
      return target ? { t: 'wolfPick', pick: { kind: 'uccidi', target } } : null;
    }
    case 'protect': {
      const target = any(task.choices);
      return target ? { t: 'protect', target } : null;
    }
    case 'lupetto':
      return task.acked ? null : { t: 'ack' };
    case 'see': {
      if (task.result) return task.acked ? null : { t: 'ack' };
      const target = any(task.choices);
      return target ? { t: 'see', targets: [target] } : null;
    }
    case 'medium':
      return task.acked ? null : { t: 'ack' };
    case 'revive':
      return task.left && task.choices.length ? { t: 'revive', target: rand() < 0.6 ? any(task.choices) : null } : null;
    case 'copy': {
      if (task.result) return task.acked ? null : { t: 'ack' };
      const target = any(task.choices);
      return target ? { t: 'copy', target } : null;
    }
    case 'owl':
      return { t: 'owl', target: any(task.choices) };
    case 'puppet': {
      const target = any(task.choices);
      return target ? { t: 'puppet', target } : null;
    }
    case 'gossip': {
      const target = any(task.choices);
      return target ? { t: 'gossip', target } : null;
    }
    case 'scare': {
      // Come nel branco: decidono le persone vere, i bot si accodano quando sono d'accordo.
      const people = humans(task.ghosts);
      const lead = task.picks[(people[0] ?? task.ghosts.find((x) => task.picks[x.id]) ?? p).id];
      if (people.length && !(lead && people.every((x) => task.picks[x.id] === lead))) return null;
      const target = lead ?? any(task.choices);
      return target && task.picks[p.id] !== target ? { t: 'scare', target } : null;
    }
    case 'pair': {
      const a = rand() < 0.5 ? null : any(task.choices);
      const b = a && any(task.choices.filter((c) => c.id !== a));
      return { t: 'pair', pair: a && b ? [a, b] : null };
    }
    case 'coinPower': {
      const options = task.runoff ?? POWERS;
      return task.mine ? null : { t: 'coinPower', power: options[Math.floor(rand() * options.length)] };
    }
    case 'coinTarget': {
      const target = task.mine ? null : any(task.choices);
      return target ? { t: 'coinTarget', target } : null;
    }
    case 'vote':
      return task.mine === undefined ? { t: 'vote', target: any(task.choices) } : null;
    case 'discuss':
      // Pronti solo quando lo sono tutte le persone vere ancora vive.
      return autoNarrating(room) && !task.ready && humans(alivePlayers(g)).every((x) => pend.readyToVote[x.id])
        ? { t: 'readyToVote', ready: true }
        : null;
  }
}

function scheduleBots(room: Room, g: GameState, now: number, rand: Rand) {
  const key = stepKey(g);
  if (!room.members.some((m) => (m.bot || m.substitute) && botMsg(room, m.id, () => 0))) room.botMove = null;
  else if (room.botMove?.key !== key) room.botMove = { at: Math.max(now, room.pending.openAt ?? 0) + between(rand, 2500, 5000), key };
}

function moveBots(room0: Room, now: number, rand: Rand): Room {
  let room = clone(room0);
  const key = stepKey(room.game!);
  room.botMove = null;
  for (const m of room.members.filter((x) => x.bot || x.substitute)) {
    if (!room.game || stepKey(room.game) !== key) break;
    const msg = botMsg(room, m.id, rand);
    if (msg) room = play(clone(room), room, m.id, msg, now, rand).room;
  }
  return sync(room, now, rand);
}

/** Quando deve svegliarsi il server (null = mai). */
export function nextWake(room: Room): number | null {
  return recoveryWake(room);
}

/** Nessuna risposta vale astensione. Solo per i ruoli obbligati sceglie un bot, senza spendere poteri facoltativi. */
function expire(room: Room, now: number, rand: Rand): Room {
  const g = room.game!;
  const p = room.pending;
  delete p.deadline;
  if (g.phase === 'giorno' && g.day?.step === 'voto') {
    for (const x of dayVoters(g)) p.votes[x.id] ??= null;
  } else if (needsCoinDecision(g)) {
    const votes = p.coinWinner ? p.coinTarget : p.coinPower;
    for (const x of alivePlayers(g)) votes[x.id] ??= null;
  } else if (g.phase === 'notte') {
    if (g.nightStep === 'sospetti') {
      for (const id of g.draft.suspectOrder) p.suspects[id] ??= null;
    } else if (g.nightStep === 'lupi') {
      const pack = awakeWolves(g);
      const valid = alivePlayers(g).filter((x) => !victimError(g, x.id));
      const proposed = valid.filter((x) => pack.some((w) => {
        const pick = p.wolfPicks?.[w.id];
        return pick?.kind === 'uccidi' && pick.target === x.id;
      }));
      const choices = proposed.length ? proposed : valid;
      p.wolf = { pick: { kind: 'uccidi', target: choices[Math.floor(rand() * choices.length)].id }, trail: null };
      for (const w of pack) p.wolfReady[w.id] = true;
    } else if (g.nightStep === 'fantasma') {
      // Senza accordo vale la proposta di più fantasmi, poi il caso.
      const picks = Object.values(p.scares ?? {});
      const count = (id: string) => picks.filter((x) => x === id).length;
      const valid = alivePlayers(g).filter((x) => !scareTargetError(g, x.id));
      const top = Math.max(...valid.map((x) => count(x.id)));
      const choices = valid.filter((x) => count(x.id) === top);
      apply(room, { type: 'SCARE', target: choices[Math.floor(rand() * choices.length)].id });
    } else {
      for (const m of playingMembers(room)) {
        const msg = botMsg(room, m.id, rand);
        if (!msg) continue;
        if (msg.t === 'revive' || msg.t === 'owl') msg.target = null;
        if (msg.t === 'pair') msg.pair = null;
        const result = play(room, room, m.id, msg, now, rand);
        if (!result.error) return result.room;
      }
    }
  }
  return sync(room, now, rand);
}

/** Sveglia del server: esegue il passo programmato, se è ancora quello giusto. */
export function tick(room0: Room, now: number, rand: Rand): Room {
  const s = room0.scheduled;
  const g = room0.game;
  const b = room0.botMove;
  if (room0.endPoll && room0.endPoll.expires <= now) return sync(clone(room0), now, rand);
  if (!g || g.phase === 'fine' || room0.pausedAt != null) return room0;
  if ((narratorFallbackAt(room0) ?? Infinity) <= now) {
    const recovery = clone(room0);
    narratorGone(recovery, now);
    return sync(recovery, now, rand);
  }
  if (room0.pending.deadline && room0.pending.deadline.at <= now) return expire(clone(room0), now, rand);
  if (b && b.at <= now && b.key === stepKey(g)) return moveBots(room0, now, rand);
  if (!s || s.at > now || !s.key.startsWith(`${stepKey(g)}#`)) return room0;
  const room = clone(room0);
  room.scheduled = null;
  const { held } = room.pending;
  if (held) {
    room.pending.held = null;
    const out = play(room, room, held.memberId, held.msg, now, rand);
    return out.error ? sync(out.room, now, rand) : out.room;
  }
  if (g.phase === 'giorno' && g.day?.step === 'discussione') room.timer = null;
  apply(room, { type: 'NEXT' });
  return sync(room, now, rand);
}

/* ---------------- Viste ---------------- */

const AWAKE: Partial<Record<GameState['nightStep'], string>> = {
  intro: 'Scende la notte',
  sospetti: 'Ognuno indica un sospettato',
  giro: 'Sta per fare giorno',
};

function awakeLine(g: GameState): string {
  const role = calledRole(g.nightStep);
  return role ? inUniverse(g.settings.universe, wakeTitle(role, calledPlayers(g, role).length > 1)) : AWAKE[g.nightStep] ?? '';
}

function choicesOf(_g: GameState, players: Player[], reason: (id: string) => string | null): Choice[] {
  return players.map((p) => ({ id: p.id, reason: reason(p.id) }));
}

function taskFor(room: Room, g: GameState, p: Player): Task | null {
  if (atTable(room) || (!p.alive && !hauntsNow(g, p))) return null;
  const pend = room.pending.key === stepKey(g) ? room.pending : emptyPending(stepKey(g));
  if (pend.held && (room.seat[pend.held.memberId] === p.id || g.nightStep === 'fantasma')) return null;
  const alive = alivePlayers(g);
  const others = alive.filter((x) => x.id !== p.id);
  const seeTask = (role: 'veggente' | 'mitomane'): Task => {
    const res = seerResult(g, role);
    return {
      k: 'see',
      role,
      choices: choicesOf(g, alive, (id) => seerTargetError(g, id, role)),
      result: res ? res.targets.map((id) => ({ id, yes: res.results[id] })) : null,
      acked: !!pend.acks[p.id],
    };
  };
  if (g.phase === 'notte') {
    switch (g.nightStep) {
      case 'sospetti':
        if (!g.draft.suspectOrder.includes(p.id)) return null;
        return { k: 'suspect', choices: choicesOf(g, others, () => null), done: p.id in pend.suspects };
      case 'lupi': {
        if (!isWolf(g, p)) return null;
        const pack = awakeWolves(g);
        const ft = falseTrailAvailability(g);
        return {
          k: 'wolves',
          draft: pend.wolf,
          picks: pend.wolfPicks ?? {},
          trails: pend.wolfTrails ?? {},
          agreed: !!pend.wolf.pick && sameTrail(pend, pack),
          chat: pend.wolfChat ?? [],
          ready: pend.wolfReady,
          pack: pack.map((w) => ({ id: w.id, name: w.name })),
          victims: choicesOf(g, alive, (id) => victimError(g, id)),
          braccia: bracciaAvailability(g),
          trail: {
            ...ft,
            choices: choicesOf(g, alive, (id) => falseTrailTargetError(g, id)),
          },
          error: pend.wolfError,
        };
      }
      case 'tenente':
        if (p.role !== 'tenente') return null;
        return { k: 'protect', choices: choicesOf(g, alive, (id) => protectTargetError(g, id)) };
      case 'lupetto': {
        if (p.role !== 'lupetto') return null;
        const sig = lupettoSignal(g);
        if (sig !== 'si' && sig !== 'no') return null;
        return { k: 'lupetto', signal: sig, acked: !!pend.acks[p.id] };
      }
      case 'mitomane': {
        if (p.role !== 'mitomane') return null;
        const copy = g.draft.copy;
        if (copy || mythoMustCopy(g))
          return {
            k: 'copy',
            choices: choicesOf(g, alive, (id) => copyTargetError(g, id)),
            result: copy ? { id: copy.target, becomes: copy.becomes } : null,
            acked: !!pend.acks[p.id],
          };
        return seerOfStep(g) ? seeTask('mitomane') : null;
      }
      case 'veggente':
        return p.role === 'veggente' ? seeTask('veggente') : null;
      case 'medium':
        return p.role === 'medium' ? { k: 'medium', answer: mediumAnswer(g), acked: !!pend.acks[p.id] } : null;
      case 'guaritrice':
        if (p.role !== 'guaritrice') return null;
        return { k: 'revive', choices: choicesOf(g, deadPlayers(g), (id) => reviveTargetError(g, id)), left: revivesLeft(g) };
      case 'gufo':
        if (p.role !== 'gufo') return null;
        return { k: 'owl', choices: choicesOf(g, alive, (id) => owlTargetError(g, id)) };
      case 'burattinaio':
        return p.role === 'burattinaio' ? { k: 'puppet', choices: choicesOf(g, alive, (id) => puppetTargetError(g, id)) } : null;
      case 'pettegola':
        if (p.role !== 'pettegola') return null;
        return { k: 'gossip', choices: choicesOf(g, alive, (id) => gossipTargetError(g, id)), last: g.lastGossip ?? null };
      case 'fantasma':
        if (!hauntsNow(g, p)) return null;
        return {
          k: 'scare',
          choices: choicesOf(g, alive, (id) => scareTargetError(g, id)),
          picks: pend.scares ?? {},
          ghosts: ghostsOf(g).map((x) => ({ id: x.id, name: x.name })),
        };
      case 'cupido':
      case 'truccavoti': {
        const role = g.nightStep;
        if (p.role !== role || !pairLeft(g, role)) return null;
        return { k: 'pair', role, choices: choicesOf(g, alive, (id) => pairTargetError(g, role, id)) };
      }
      default:
        return null;
    }
  }
  if (g.phase === 'mattina' && needsCoinDecision(g)) {
    const power = pend.coinWinner;
    if (!power)
      return { k: 'coinPower', mine: pend.coinPower[p.id] ?? null, votes: Object.keys(pend.coinPower).length, voters: alive.length, runoff: pend.coinPowerRunoff };
    return {
      k: 'coinTarget',
      power,
      runoff: !!pend.coinTargetRunoff,
      choices: choicesOf(g, alive.filter((x) => !pend.coinTargetRunoff || pend.coinTargetRunoff.includes(x.id)), (id) => coinTargetError(g, power, id)),
      mine: pend.coinTarget[p.id] ?? null,
      votes: Object.keys(pend.coinTarget).length,
      voters: alive.length,
    };
  }
  if (g.phase === 'giorno' && g.day?.step === 'discussione') {
    return {
      k: 'discuss',
      ready: !!pend.readyToVote[p.id],
      readyCount: alive.filter((x) => pend.readyToVote[x.id]).length,
      needed: Math.floor(alive.length / 2) + 1,
    };
  }
  if (g.phase === 'giorno' && g.day?.step === 'voto' && scaredToday(g) !== p.id) {
    return {
      k: 'vote',
      choices: choicesOf(g, dayCandidates(g), (id) => (id === p.id ? 'Non puoi votare te stesso.' : null)),
      mine: p.id in pend.votes ? pend.votes[p.id] : undefined,
      round: g.day.round,
      needed: dayMajority(g),
      votes: Object.keys(pend.votes).length,
      voters: dayVoters(g).length,
      double: g.doubleVote === p.id,
    };
  }
  return null;
}

/** Avanzamento visibile a tutti (solo dove non rivela ruoli). */
function waitingText(room: Room, g: GameState, seesAll: boolean): string | null {
  if (atTable(room)) return null;
  const pend = room.pending.key === stepKey(g) ? room.pending : emptyPending(stepKey(g));
  const alive = alivePlayers(g);
  if (g.phase === 'notte' && g.nightStep === 'sospetti') {
    const done = g.draft.suspectOrder.filter((id) => id in pend.suspects).length;
    return `Sospetti: ${done} di ${g.draft.suspectOrder.length}`;
  }
  if (seesAll && g.phase === 'notte' && g.nightStep === 'lupi') {
    const pack = awakeWolves(g);
    const pick = pend.wolf.pick;
    const what = !pick ? 'non ancora d’accordo sulla vittima' : pick.kind === 'braccia' ? 'braccia incrociate' : `vittima: ${nameOf(g, pick.target)}`;
    return `Lupi pronti: ${pack.filter((w) => pend.wolfReady[w.id]).length} di ${pack.length} · ${what}`;
  }
  if (seesAll && g.phase === 'notte' && (g.nightStep === 'lupetto' || g.nightStep === 'veggente')) {
    const who = g.players.find((p) => p.role === g.nightStep);
    if (who?.alive) {
      if (g.nightStep === 'lupetto') {
        const sig = lupettoSignal(g);
        if (sig === 'si' || sig === 'no') return pend.acks[who.id] ? `Il lupetto ha visto il suo ${sig === 'si' ? 'SÌ' : 'NO'}.` : 'Il lupetto sta guardando il telefono…';
      } else if (!g.draft.seer) return 'Il veggente sta scegliendo…';
      else return pend.acks[who.id] ? 'Il veggente ha visto la risposta.' : 'Il veggente sta guardando la risposta…';
    }
  }
  const role = g.phase === 'notte' ? calledRole(g.nightStep) : null;
  // Solo se c'è davvero una scelta da fare: altrimenti il ruolo è chiamato per copertura.
  if (seesAll && role && role !== 'medium' && validateAction(g, { type: 'NEXT' })) {
    const ghosts = role === 'fantasma' ? ghostsOf(g) : [];
    if (ghosts.length > 1) return `I fantasmi si mettono d’accordo: hanno proposto ${Object.keys(pend.scares ?? {}).length} di ${ghosts.length}`;
    if (ghosts.length || roleAlive(g, role)) return `${capital(onCard(g.settings.universe, role).the)} sta scegliendo…`;
  }
  if (g.phase === 'mattina' && needsCoinDecision(g)) {
    const n = pend.coinWinner ? Object.keys(pend.coinTarget).length : Object.keys(pend.coinPower).length;
    return `Monete: hanno votato ${n} di ${alive.length}`;
  }
  if (g.phase === 'giorno' && g.day?.step === 'voto') return `Hanno votato ${Object.keys(pend.votes).length} di ${dayVoters(g).length}`;
  if (g.phase === 'giorno' && g.day?.step === 'discussione') {
    const r = alive.filter((p) => pend.readyToVote[p.id]).length;
    const need = Math.floor(alive.length / 2) + 1;
    // Un solo numero per tutti: quanti pronti servono davvero, non quanti sono al tavolo.
    if (autoNarrating(room)) return `Si vota quando sono pronti in ${need} (la maggioranza dei ${alive.length} in gioco): ora ${r}.`;
    return r ? `Pronti a votare: ${r} di ${alive.length}. Decide il narratore quando si vota.` : null;
  }
  return null;
}

export function viewFor(room: Room, memberId: string, now: number, error: string | null = null): RoomView {
  const m = room.members.find((x) => x.id === memberId)!;
  const narrator = isNarrator(room, memberId);
  const g = room.game;
  const p = playerOf(room, memberId);
  const ended = g?.phase === 'fine';
  // Al tavolo i telefoni fanno da carte: ognuno vede solo la sua, anche da fuori e a partita finita.
  const table = atTable(room);
  // Chi è fuori dorme come gli altri e scopre le carte solo alla fine. Mostrarle prima direbbe anche che la guaritrice non può più agire.
  const seesAll = narrator || (!table && !!ended);
  const meWolf = !!g && !!p && isWolf(g, p);

  const members: MemberView[] = room.members.map((x) => ({
    id: x.id,
    name: x.name,
    online: x.online,
    narrator: isNarrator(room, x.id),
    host: room.hostId === x.id,
    bot: !!x.bot,
    offlineSince: x.offlineSince,
    substitute: x.substitute,
    left: x.left,
  }));

  let game: PublicGame | null = null;
  const task = g && p && room.stage === 'gioco' && room.pausedAt == null ? taskFor(room, g, p) : null;
  if (g && room.stage === 'gioco') {
    const ghosts = ghostsOf(g);
    const players: PlayerPublic[] = g.players.map((x) => {
      const pub: PlayerPublic = { id: x.id, name: x.name, alive: x.alive };
      // Quando il fantasma era una carta, chi l'aveva restava un segreto.
      if (!x.alive && ghosts.includes(x) && (g.ghosts || seesAll)) pub.ghost = true;
      if (g.phase === 'giorno' && g.day?.step === 'voto') pub.voted = x.id in room.pending.votes;
      if (seesAll || x.id === p?.id) {
        pub.role = x.role;
        pub.wolf = isWolf(g, x);
        pub.became = becameOf(g, x);
      } else if (meWolf && !table && isWolf(g, x)) {
        pub.role = x.role;
        pub.wolf = true;
        pub.became = becameOf(g, x);
      }
      return pub;
    });
    const nextErr = validateAction(g, { type: 'NEXT' });
    game = {
      paused: room.pausedAt != null,
      endPoll: pollStatus(room, memberId),
      autoNarrating: autoNarrating(room),
      shortDiscussion: shortDiscussion(room),
      deadline: task || narrator || g.phase !== 'notte' ? room.pending.deadline?.at ?? null : null,
      id: g.id,
      turn: turnOf(room),
      restarted: !!room.restarted,
      night: g.night,
      phase: g.phase,
      nightStep: g.nightStep,
      steps: nightSteps(g),
      players,
      coins: g.coins,
      say: sayLines(g),
      musicSince: room.soundtrack?.since,
      openAt: (room.pending.key === stepKey(g) && room.pending.openAt) || null,
      awake: g.phase === 'notte' ? awakeLine(g) : '',
      doubleVote: g.doubleVote,
      coinResult: g.phase === 'mattina' && g.morning?.coinDecision
        ? g.morning.coinDecision.kind === 'rimanda'
          ? coinDeferral[g.morning.coinDecision.reason ?? 'scelta']
          : `${g.morning.coinDecision.kind === 'scudo' ? 'Scudo' : 'Doppio voto'} a ${nameOf(g, g.morning.coinDecision.target)}.`
        : null,
      owlToday: g.owlToday ?? null,
      scared: g.phase === 'mattina' || g.phase === 'giorno' ? scaredToday(g) : null,
      penance: ((g.phase === 'mattina' || g.phase === 'giorno') && g.morning?.penance) || null,
      day: g.day,
      winner: g.winner,
      fool: g.fool ?? null,
      timer: room.timer,
      canNext: narrator && !nextErr,
      nextBlock: narrator ? nextErr : null,
      waiting: waitingText(room, g, seesAll),
      choices: room.choices ?? [],
    };
  }

  return {
    code: room.code,
    serverNow: now,
    config: room.config,
    members,
    me: {
      manages: manage(room, m.id),
      id: m.id,
      pid: p?.id,
      name: m.name,
      host: room.hostId === m.id,
      canRestart: canRestart(room, m),
      narrator,
      role: p?.role,
      wolf: meWolf,
      became: g && p ? becameOf(g, p) : null,
      alive: p?.alive,
      ghost: !!g && !!p && !p.alive && ghostsOf(g).includes(p),
      struck: !!g && !!p && isStruck(g, p.id),
      seesAll,
      // Le stanze aperte prima dell'aggiornamento hanno appunti di solo testo.
      notes: p ? (room.notes[p.id] ?? []).filter((n) => typeof n === 'object') : [],
    },
    stage: room.stage,
    startBlock: room.stage === 'lobby' ? startBlock(room) : null,
    game,
    task,
    full: seesAll && g ? g : null,
    table: table && narrator && g ? { seq: room.seq ?? 0, undo: room.past?.length ?? 0 } : null,
    reminders: narrator && g && !ended ? reminders(g) : [],
    log: seesAll && g ? g.log : [],
    claims: manage(room, m.id) ? (room.claims ?? []).map((c) => ({ id: c.id, name: room.members.find((x) => x.id === c.id)?.name ?? '' })) : [],
    notice: room.notice ?? null,
    error,
  };
}

export function setOnline(room0: Room, memberId: string, online: boolean, now = Date.now(), rand: Rand = Math.random): Room {
  const room = clone(room0);
  onPresence(room, memberId, online, now);
  return room.game ? sync(room, now, rand) : room;
}
