import { useCallback, useEffect, useRef, useState } from 'react';
import { clockOffset } from './clock';
import { checkMaintenance } from './maintenance';
import type { UniverseId } from '../../logic';
import { isRecord, local } from '../../ui/safeStorage';
import { ownerKey } from './owner';
import { applyPatch } from '../patch';
import { ROOM_HOURS, type ClientMsg, type RoomView, type ServerMsg } from '../protocol';

/**
 * Giocatore in più sullo stesso computer (?g=2-ab12cd34): ha un codice e un nome suoi,
 * altrimenti due schede dello stesso browser sarebbero la stessa persona.
 */
const G = new URLSearchParams(location.search).get('g');
export const GUEST = G && /^\d{1,3}-[a-z0-9]{4,12}$/.test(G) ? G : null;
export const guestKey = (key: string) => (GUEST ? `${key}.${GUEST}` : key);

const KEY_TOKEN = guestKey('lupus.online.token');
const KEY_NAME = guestKey('lupus.online.nome');

/** Indirizzo di questa scheda, dentro o fuori da una stanza. */
export function pageUrl(code: string | null): string {
  const q = new URLSearchParams();
  if (code) q.set('s', code);
  if (GUEST) q.set('g', GUEST);
  return q.size ? `?${q}` : location.pathname;
}

export function openGuest(code: string, n: number) {
  window.open(`/?s=${code}&g=${n}-${crypto.randomUUID().slice(0, 8)}`, '_blank', 'noopener');
}

let token: string | null = null;
/**
 * Codice segreto di questo telefono: serve per rientrare nella stanza dopo una disconnessione. Finché la pagina è
 * aperta non cambia, anche se il telefono non lo salva o ne svuota la memoria: con un altro si sarebbe un'altra persona.
 */
export function deviceToken(): string {
  token ??= local.get(KEY_TOKEN) || crypto.randomUUID();
  if (local.get(KEY_TOKEN) !== token) local.set(KEY_TOKEN, token);
  return token;
}

export const savedName = () => local.get(KEY_NAME) ?? (GUEST ? `Giocatore ${GUEST.split('-')[0]}` : '');
export const saveName = (n: string) => local.set(KEY_NAME, n);

/* L'ultima stanza resta sul telefono: chiudendo l'app per sbaglio si torna in partita con un tocco. */
const KEY_ROOM = guestKey('lupus.online.ultima');

export function lastRoom(): string | null {
  const r = local.json(KEY_ROOM);
  if (!isRecord(r) || typeof r.code !== 'string' || typeof r.at !== 'number') return null;
  return Date.now() - r.at < ROOM_HOURS * 3600_000 ? r.code : null;
}
export const rememberRoom = (code: string) => local.set(KEY_ROOM, JSON.stringify({ code, at: Date.now() }));
export const forgetRoom = () => local.remove(KEY_ROOM);

/** Questa pagina, finché resta aperta: il server riconosce che si è ricollegata. */
const PAGE = crypto.randomUUID();
/** Quanto si aspetta la conferma di un'uscita prima di dire che non è arrivata. */
const LEAVE_MS = 6000;

const joinMsg = (name: string, back: boolean): ClientMsg => ({
  t: 'join',
  name,
  token: deviceToken(),
  back: back || undefined,
  key: ownerKey() ?? undefined,
  patch: true,
  page: PAGE,
});

export type Status = 'connessione' | 'online' | 'offline';

export interface RoomConn {
  view: RoomView | null;
  status: Status;
  latency: number | null;
  feedback: string | null;
  /** Errore prima di entrare (nome già usato, partita iniziata…). */
  joinError: string | null;
  /** Il nome è già nella stanza: chi entra può dire «sono io» e riprendersi il posto. */
  canReturn: boolean;
  takeSeat: () => void;
  /** Ha chiesto di riprendersi il posto e aspetta la conferma di chi gestisce la stanza. */
  waiting: boolean;
  /** Non è più in questa stanza (tolto dal tavolo, o uscito da un'altra scheda). */
  out: string | null;
  /** Differenza fra l'orologio del server e il nostro. */
  offset: number;
  /** Falso se non è partito: manca la connessione. */
  send: (msg: ClientMsg) => boolean;
  /** Uscita chiesta: si aspetta che il server la confermi, o la conferma non è arrivata. */
  leaving: 'attesa' | 'senza-risposta' | null;
  /** Lascia la stanza. Quando il server conferma, `out` non è più vuoto. */
  leave: () => void;
  /** Ci ripensa: un'uscita non ancora partita non parte più. */
  stay: () => void;
}

export function useRoom(code: string, name: string): RoomConn {
  const [view, setView] = useState<RoomView | null>(null);
  const [status, setStatus] = useState<Status>('connessione');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [canReturn, setCanReturn] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [out, setOut] = useState<string | null>(null);
  /** Dopo aver detto «sono io» la richiesta si ripete a ogni riconnessione. */
  const claiming = useRef(false);
  const [offset, setOffset] = useState(0);
  const clock = useRef<number[]>([]);
  const [latency, setLatency] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const hide = useRef<number | undefined>(undefined);
  const notify = useCallback((message: string | null) => {
    window.clearTimeout(hide.current);
    setFeedback(message);
    if (message) hide.current = window.setTimeout(() => setFeedback(null), 1900);
  }, []);
  const wsRef = useRef<WebSocket | null>(null);
  const [leaving, setLeaving] = useState<RoomConn['leaving']>(null);
  /** Uscita chiesta: se la connessione cade prima della conferma, si richiede appena torna. */
  const quitting = useRef(false);
  const patience = useRef<number | undefined>(undefined);
  const reconnect = useRef<() => void>(() => undefined);

  useEffect(() => {
    let closed = false;
    let retry = 0;
    let ping: number | undefined;
    let timer: number | undefined;
    let proof: number | undefined;
    let hiddenAt = 0;
    /** Ultima vista ricevuta su questa connessione, con il suo numero. */
    let last: { rev: number; view: RoomView } | null = null;

    let sentAt: number | null = null;
    const measure = (ws: WebSocket) => {
      if (ws !== wsRef.current || ws.readyState !== WebSocket.OPEN || sentAt !== null) return;
      sentAt = performance.now();
      ws.send(JSON.stringify({ t: 'ping' }));
      window.clearTimeout(proof);
      proof = window.setTimeout(connect, 8000);
    };
    const connect = () => {
      sentAt = null;
      setLatency(null);
      window.clearTimeout(timer);
      window.clearTimeout(proof);
      window.clearInterval(ping);
      // La connessione di prima, se c'è, non deve più dire la sua.
      const old = wsRef.current;
      wsRef.current = null;
      old?.close();
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}/api/stanza/${code}`);
      wsRef.current = ws;
      last = null;
      setStatus('connessione');
      proof = window.setTimeout(connect, 12_000);
      ws.onopen = () => {
        if (ws !== wsRef.current) return ws.close();
        retry = 0;
        window.clearTimeout(proof);
        ws.send(JSON.stringify(joinMsg(name, claiming.current)));
        measure(ws);
        ping = window.setInterval(() => measure(ws), 25_000);
      };
      ws.onmessage = (e) => {
        if (ws !== wsRef.current) return;
        const msg = JSON.parse(String(e.data)) as ServerMsg;
        if (msg.t === 'pong' && sentAt !== null) {
          window.clearTimeout(proof);
          setLatency(Math.round(performance.now() - sentAt));
          sentAt = null;
        } else if (msg.t === 'view' || msg.t === 'patch') {
          // Se manca un pezzo si chiede la vista intera, che arriva subito dopo.
          if (msg.t === 'patch' && msg.base !== last?.rev) return ws.send(JSON.stringify({ t: 'sync' } satisfies ClientMsg));
          // Ogni risposta è una vista nuova, anche quando non è cambiato niente: chi aspettava sa che è arrivata.
          const next = msg.t === 'view' ? msg.view : { ...applyPatch(last!.view, msg.patch) };
          const entered = !last;
          last = { rev: msg.rev ?? 0, view: next };
          if (entered && quitting.current) ws.send(JSON.stringify({ t: 'leave' } satisfies ClientMsg));
          setStatus('online');
          if (next.error) notify(null);
          else if (msg.received && ['vote', 'coinPower', 'coinTarget', 'endVote'].includes(msg.received)) notify('Voto ricevuto');
          else if (msg.received && ['suspect', 'wolfPick', 'wolfReady', 'wolfTrail', 'protect', 'see', 'revive', 'owl', 'copy', 'puppet', 'gossip', 'scare', 'pair', 'readyToVote'].includes(msg.received)) notify('Scelta ricevuta');
          setJoinError(null);
          setCanReturn(false);
          setWaiting(false);
          claiming.current = false;
          setOffset(clockOffset(clock.current, next.serverNow, Date.now()));
          setView(next);
        } else if (msg.t === 'error' && quitting.current) {
          // Al rientro la stanza non c'è più, o il posto non è più suo: è già fuori.
          closed = true;
          setOut(msg.message);
        } else if (msg.t === 'error') {
          setJoinError(msg.message);
          setCanReturn(!!msg.back);
          setWaiting(!!msg.waiting);
          claiming.current = !!msg.waiting;
        } else if (msg.t === 'out') {
          // Niente riconnessione: rientrerebbe da solo nella stanza da cui è stato tolto.
          closed = true;
          window.clearInterval(ping);
          window.clearTimeout(proof);
          if (!quitting.current) forgetRoom();
          setOut(msg.message);
        } else if (msg.t === 'maintenance') void checkMaintenance();
        else if (msg.t === 'check') ws.send(JSON.stringify({ t: 'ping' }));
      };
      ws.onclose = () => {
        if (closed || ws !== wsRef.current) return;
        window.clearInterval(ping);
        window.clearTimeout(proof);
        setStatus('offline');
        retry = Math.min(retry + 1, 6);
        timer = window.setTimeout(connect, 500 * 2 ** retry);
      };
    };
    connect();
    reconnect.current = connect;
    // Tornando sull'app: il telefono può aver chiuso la connessione senza dirlo, anche se sembra ancora aperta.
    const back = () => {
      if (closed || document.visibilityState !== 'visible') return;
      const ws = wsRef.current;
      const away = hiddenAt ? Date.now() - hiddenAt : 0;
      hiddenAt = 0;
      if (ws?.readyState === 0 && away < 5000) return;
      if (ws?.readyState !== 1 || away > 15_000) return connect();
      measure(ws);
    };
    const onVisible = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else back();
    };
    const offline = () => {
      if (closed) return;
      setStatus('offline');
      wsRef.current?.close();
    };
    window.addEventListener('offline', offline);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', back);
    window.addEventListener('online', back);
    return () => {
      closed = true;
      reconnect.current = () => undefined;
      window.clearTimeout(patience.current);
      window.clearTimeout(hide.current);
      window.removeEventListener('offline', offline);
      window.clearTimeout(timer);
      window.clearTimeout(proof);
      window.clearInterval(ping);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', back);
      window.removeEventListener('online', back);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [code, name, notify]);

  const send = useCallback((msg: ClientMsg) => {
    const ws = wsRef.current;
    if (ws?.readyState === 1) {
      ws.send(JSON.stringify(msg));
      return true;
    }
    notify('Connessione assente. Riprova tra poco.');
    return false;
  }, [notify]);

  const takeSeat = useCallback(() => {
    setJoinError(null);
    claiming.current = true;
    send(joinMsg(name, true));
  }, [send, name]);

  const leave = useCallback(() => {
    quitting.current = true;
    window.clearTimeout(patience.current);
    const ws = wsRef.current;
    const sent = ws?.readyState === 1;
    if (sent) ws.send(JSON.stringify({ t: 'leave' } satisfies ClientMsg));
    else reconnect.current();
    setLeaving(sent ? 'attesa' : 'senza-risposta');
    patience.current = window.setTimeout(() => setLeaving('senza-risposta'), LEAVE_MS);
  }, []);
  const stay = useCallback(() => {
    quitting.current = false;
    window.clearTimeout(patience.current);
    setLeaving(null);
  }, []);

  return { view, status, latency, feedback, joinError, canReturn, takeSeat, waiting, out, offset, send, leaving, leave, stay };
}

export async function createRoomCode(universe: UniverseId = 'classico'): Promise<string> {
  const r = await fetch('/api/nuova', { method: 'POST', body: JSON.stringify({ key: ownerKey(), universe }) }).catch(() => null);
  if (r?.status === 423) {
    void checkMaintenance();
    throw new Error('L’app è in manutenzione. Riprova più tardi.');
  }
  if (r?.status === 429) throw new Error('Hai creato troppe stanze. Riprova tra un minuto.');
  if (!r?.ok) throw new Error('Il server non risponde. Controlla la connessione e riprova.');
  return ((await r.json()) as { code: string }).code;
}
