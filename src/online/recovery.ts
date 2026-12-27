import { validateAction } from '../logic';
import { hasNarrator, type ClientMsg } from './protocol';
import type { Room } from './room';

const GRACE = 60_000;
export const NOT_AT_TABLE = 'Si gioca al tavolo: la partita la porta avanti chi narra.';
type Control = Extract<ClientMsg, { t: 'pause' | 'substitute' | 'endPoll' | 'endVote' }>;

/** I permessi temporanei non danno mai accesso alle carte. */
export function manage(room: Room, id: string): boolean {
  const host = room.members.find((m) => m.id === room.hostId && m.online);
  return id === (host ?? room.members.find((m) => !m.bot && m.online))?.id;
}

export const autoNarrating = (room: Room) => !hasNarrator(room.config.mode) || !!room.narratorAway;

/** Si gioca dal vivo: fa tutto chi narra, a mano, e i telefoni degli altri mostrano solo carta e appunti. */
export const atTable = (room: Room) => room.config.mode === 'tavolo';

export function shortDiscussion(room: Room): boolean {
  const g = room.game;
  return !!room.config.antiStall && !atTable(room) && (room.quietCycles ?? 0) >= 2 && g?.phase === 'giorno' &&
    g.day?.step === 'discussione' && !g.morning?.dead && !g.morning?.seerDead;
}

/** L'orologio di gioco si ferma anche quando si scollega l'intero tavolo. */
function resume(room: Room, now: number) {
  if (room.pausedAt == null) return;
  const delta = Math.max(0, now - room.pausedAt);
  if (room.pending.openAt != null) room.pending.openAt += delta;
  if (room.pending.deadline) room.pending.deadline.at += delta;
  if (room.timer?.endsAt != null) room.timer.endsAt += delta;
  if (room.botMove) room.botMove.at += delta;
  if (room.scheduled) room.scheduled.at += delta;
  delete room.pausedAt;
  delete room.emptyPause;
}

export function onPresence(room: Room, id: string, online: boolean, now: number) {
  const m = room.members.find((x) => x.id === id);
  if (!m || m.bot) return;
  m.online = online;
  if (online) {
    delete m.offlineSince;
    delete m.substitute;
    delete m.left;
    if (room.emptyPause) resume(room, now);
    if (id === room.narratorId) delete room.narratorAway;
  } else {
    m.offlineSince ??= now;
    if (room.game && room.game.phase !== 'fine' && room.pausedAt == null && !room.members.some((x) => x.online && !x.bot)) {
      room.pausedAt = now;
      room.emptyPause = true;
    }
  }
}

/** Il voto di interruzione riguarda le persone al tavolo, anche chi narra e chi è fuori dal gioco. */
export function pollStatus(room: Room, id: string) {
  if (!room.endPoll) return null;
  const { votes, expires } = room.endPoll;
  const humans = room.members.filter((m) => !m.bot && !m.left);
  return { expires, mine: votes[id], yes: humans.filter((m) => votes[m.id]).length, required: Math.floor(humans.length / 2) + 1 };
}

export function control(room: Room, id: string, msg: Control, now: number): string | null {
  if (!room.game || room.game.phase === 'fine') return 'Nessuna partita in corso.';
  if (msg.t !== 'endVote' && !manage(room, id)) return 'Solo chi gestisce la stanza può farlo.';
  if (atTable(room) && (msg.t === 'pause' || msg.t === 'substitute')) return NOT_AT_TABLE;
  switch (msg.t) {
    case 'pause':
      if (msg.paused === true) room.pausedAt ??= now;
      else if (msg.paused === false) resume(room, now);
      else return 'Comando non valido.';
      return null;
    case 'substitute': {
      const m = room.members.find((x) => x.id === msg.id);
      if (!m || m.bot || m.online || !room.seat[m.id] || m.offlineSince == null || m.offlineSince + GRACE > now)
        return 'Il sostituto è disponibile dopo un minuto di assenza.';
      m.substitute = true;
      room.notice = { at: now, text: 'Un bot prende il posto di ' + m.name + ' fino al suo rientro.' };
      return null;
    }
    case 'endPoll':
      if (room.endPoll && room.endPoll.expires > now) return 'Votazione già aperta.';
      room.endPoll = { expires: now + GRACE, votes: { [id]: true } };
      break;
    case 'endVote':
      if (!room.endPoll || room.endPoll.expires <= now || typeof msg.yes !== 'boolean') return 'Votazione non disponibile.';
      room.endPoll.votes[id] = msg.yes;
      break;
  }
  return pollPassed(room, id, now) ? 'lobby' : null;
}

export function pollPassed(room: Room, id: string, now: number): boolean {
  const poll = pollStatus(room, id);
  if (!poll || poll.expires <= now || poll.yes < poll.required) return false;
  room.notice = { at: now, text: 'La maggioranza ha scelto di tornare in sala.' };
  return true;
}

/** La scadenza resta fissa tra risposte e riconnessioni. Potere e destinatario hanno tempi distinti. */
export function scheduleDeadline(room: Room, now: number) {
  const g = room.game!;
  const p = room.pending;
  if (p.held || !validateAction(g, { type: 'NEXT' })) {
    delete p.deadline;
    return;
  }
  const kind = p.coinTargetRunoff ? 'ballottaggio-destinatario' : p.coinWinner ? 'destinatario'
    : p.coinPowerRunoff ? 'ballottaggio-potere' : 'scelta';
  if (p.deadline?.kind === kind) return;
  const seconds = g.phase === 'notte' ? (g.nightStep === 'lupi' ? 90 : 30) : 45;
  p.deadline = { kind, at: Math.max(now, p.openAt ?? 0) + seconds * (room.config.relaxed ? 2000 : 1000) };
}

export function narratorFallbackAt(room: Room): number | undefined {
  // Al tavolo il telefono di chi narra può anche spegnersi: la partita lo aspetta.
  if (autoNarrating(room) || atTable(room)) return;
  const since = room.members.find((m) => m.id === room.narratorId && !m.online)?.offlineSince;
  if (since != null) return since + GRACE;
}

export function recoveryWake(room: Room): number | null {
  if (!room.game || room.game.phase === 'fine') return null;
  const timers = room.pausedAt != null ? [] : [
    room.scheduled?.at, room.botMove?.at, room.pending.deadline?.at, narratorFallbackAt(room),
  ];
  const at = [...timers, room.endPoll?.expires].filter((x): x is number => x != null);
  return at.length ? Math.min(...at) : null;
}
