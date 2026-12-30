/**
 * Registro di stanze e partite per il pannello del Superadmin.
 * Ci va solo quello che serve a riconoscerle: mai ruoli, scelte o altro che in partita è segreto.
 */
import type { NarratorMode } from './protocol';
import type { Room } from './room';

export type RoomState = 'sala' | 'gioco' | 'finita' | 'chiusa';
export type MatchState = 'corso' | 'pausa' | 'finita' | 'interrotta';

export interface MatchRow {
  id: string;
  code: string;
  mode: NarratorMode;
  started: number;
  updated: number;
  ended: number | null;
  /** Giocatori, compresi quelli di prova. */
  players: number;
  bots: number;
  night: number;
  state: MatchState;
  winner: string | null;
}

export interface RoomRow {
  id: string;
  code: string;
  created: number;
  used: number;
  mode: NarratorMode;
  host: string | null;
  /** Persone nella stanza e, fra loro, quelle collegate. I bot non contano. */
  people: number;
  online: number;
  state: RoomState;
  closed: number | null;
}

export interface Page<T, S extends string> {
  rows: T[];
  /** Quante ce ne sono per ogni stato, in tutto il registro. */
  counts: Partial<Record<S, number>>;
  more: boolean;
}
export type RoomPage = Page<RoomRow, RoomState>;
export type MatchPage = Page<MatchRow, MatchState>;

export const ROOM_STATES: readonly RoomState[] = ['sala', 'gioco', 'finita', 'chiusa'];
export const MATCH_STATES: readonly MatchState[] = ['corso', 'pausa', 'interrotta', 'finita'];
/** Righe per pagina, e quante se ne possono eliminare con una richiesta. */
export const PAGE = 50;

/** I codici si riusano: per distinguere le stanze conta anche quando sono nate. */
export const roomId = (room: Room): string => `${room.code}-${(room.createdAt ?? 0).toString(36)}`;
export const matchId = (room: Room): string | null => room.game && `${roomId(room)}-${room.game.id}`;
export const ROOM_ID = /^[A-Z2-9]{4,8}-[0-9a-z]+$/;
export const MATCH_ID = /^([A-Z2-9]{4,8}-[0-9a-z]+)-[A-Za-z0-9-]{1,40}$/;

export interface Report {
  room: RoomRow;
  match: MatchRow | null;
}

/** Com'è adesso la stanza, con la sua partita. */
export function report(room: Room): Report {
  const g = room.game;
  const people = room.members.filter((m) => !m.bot);
  const used = room.usedAt ?? 0;
  const { code } = room;
  const { mode } = room.config;
  const over = g?.phase === 'fine';
  return {
    room: {
      id: roomId(room),
      code,
      created: room.createdAt ?? used,
      used,
      mode,
      host: room.members.find((m) => m.id === room.hostId)?.name ?? null,
      people: people.length,
      online: people.filter((m) => m.online).length,
      state: !g ? 'sala' : over ? 'finita' : 'gioco',
      closed: null,
    },
    match: g && {
      id: matchId(room)!,
      code,
      mode,
      started: Date.parse(g.startedAt) || used,
      updated: used,
      ended: over ? Date.parse(g.endedAt ?? '') || used : null,
      players: g.players.length,
      bots: room.members.filter((m) => m.bot && room.seat[m.id]).length,
      night: g.night,
      state: over ? 'finita' : room.pausedAt != null ? 'pausa' : 'corso',
      winner: g.winner,
    },
  };
}

/** Cambia quando c'è qualcosa di nuovo da scrivere: l'ultimo uso conta a passi di dieci minuti, non a ogni tocco. */
export function reportKey({ room, match }: Report): string {
  const step = (t: number) => Math.floor(t / 600_000);
  return JSON.stringify([{ ...room, used: step(room.used) }, match && { ...match, updated: step(match.updated), ended: !!match.ended }]);
}
