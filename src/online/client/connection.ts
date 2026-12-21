import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMsg, RoomView, ServerMsg } from '../protocol';

const KEY_TOKEN = 'lupus.online.token';
const KEY_NAME = 'lupus.online.nome';

/** Codice segreto di questo telefono: serve per rientrare nella stanza dopo una disconnessione. */
export function deviceToken(): string {
  let t = localStorage.getItem(KEY_TOKEN);
  if (!t) {
    t = crypto.randomUUID();
    localStorage.setItem(KEY_TOKEN, t);
  }
  return t;
}

export const savedName = () => localStorage.getItem(KEY_NAME) ?? '';
export const saveName = (n: string) => localStorage.setItem(KEY_NAME, n);

export type Status = 'connessione' | 'online' | 'offline';

export interface RoomConn {
  view: RoomView | null;
  status: Status;
  /** Errore prima di entrare (nome già usato, partita iniziata…). */
  joinError: string | null;
  /** Differenza fra l'orologio del server e il nostro. */
  offset: number;
  send: (msg: ClientMsg) => void;
}

export function useRoom(code: string, name: string): RoomConn {
  const [view, setView] = useState<RoomView | null>(null);
  const [status, setStatus] = useState<Status>('connessione');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    let closed = false;
    let retry = 0;
    let ping: number | undefined;
    let timer: number | undefined;

    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}/api/stanza/${code}`);
      wsRef.current = ws;
      setStatus('connessione');
      ws.onopen = () => {
        retry = 0;
        setStatus('online');
        ws.send(JSON.stringify({ t: 'join', name, token: deviceToken() } satisfies ClientMsg));
        ping = window.setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ t: 'ping' })), 25_000);
      };
      ws.onmessage = (e) => {
        const msg = JSON.parse(String(e.data)) as ServerMsg;
        if (msg.t === 'view') {
          setJoinError(null);
          setOffset(msg.view.serverNow - Date.now());
          setView(msg.view);
        } else if (msg.t === 'error') setJoinError(msg.message);
      };
      ws.onclose = () => {
        window.clearInterval(ping);
        if (closed) return;
        setStatus('offline');
        retry = Math.min(retry + 1, 6);
        timer = window.setTimeout(connect, 500 * 2 ** retry);
      };
    };
    connect();
    // Tornando sull'app (telefono sbloccato) si riconnette subito.
    const onVisible = () => {
      if (document.visibilityState === 'visible' && wsRef.current?.readyState !== 1 && !closed) {
        window.clearTimeout(timer);
        connect();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      closed = true;
      window.clearTimeout(timer);
      window.clearInterval(ping);
      document.removeEventListener('visibilitychange', onVisible);
      wsRef.current?.close();
    };
  }, [code, name]);

  const send = useCallback((msg: ClientMsg) => {
    const ws = wsRef.current;
    if (ws?.readyState === 1) ws.send(JSON.stringify(msg));
  }, []);

  return { view, status, joinError, offset, send };
}

export async function createRoomCode(): Promise<string> {
  const r = await fetch('/api/nuova', { method: 'POST' });
  if (!r.ok) throw new Error('Il server non risponde.');
  return ((await r.json()) as { code: string }).code;
}
