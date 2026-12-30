import { useEffect, useState, useSyncExternalStore } from 'react';
import { isRecord, session } from './safeStorage';
import { playSound } from './sounds';

/**
 * Timer della discussione. Vive fuori da React, così continua a contare (e suona)
 * anche se si apre un'altra sezione dell'app. Salvato in sessionStorage per sopravvivere
 * a un ricaricamento; il conteggio si basa sull'orario di fine, non sugli intervalli.
 */

export interface TimerState {
  /** Partita e giorno a cui si riferisce: un giorno nuovo riparte da zero. */
  key: string;
  totalMs: number;
  /** Orario di fine quando sta contando, altrimenti null. */
  endAt: number | null;
  /** Tempo rimasto quando è in pausa o non ancora partito. */
  remainingMs: number;
  warned: boolean;
  rung: boolean;
}

const STORAGE = 'lupus.timer.v1';
const WARN_MS = 60_000;

let state: TimerState | null = read();
const listeners = new Set<() => void>();
let timeouts: number[] = [];
/** Rintocchi ancora da suonare. */
let strokes: number[] = [];

function read(): TimerState | null {
  const t = session.json(STORAGE);
  if (!isRecord(t) || typeof t.key !== 'string') return null;
  const time = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
  return time(t.totalMs) && time(t.remainingMs) && (t.endAt === null || time(t.endAt)) ? (t as unknown as TimerState) : null;
}

function set(next: TimerState | null) {
  state = next;
  if (next) session.set(STORAGE, JSON.stringify(next));
  else session.remove(STORAGE);
  schedule();
  listeners.forEach((l) => l());
}

export function remainingOf(t: TimerState, now = Date.now()): number {
  return t.endAt === null ? t.remainingMs : Math.max(0, t.endAt - now);
}

/** Tre rintocchi di campana e, dove si può, una vibrazione. */
export function ringBell(times = 3, volume = 1, preview = false) {
  stopBell();
  void playSound('campana', volume, preview);
  for (let i = 1; i < times; i++) strokes.push(window.setTimeout(() => void playSound('campana', volume, preview), i * 1700));
  try {
    navigator.vibrate?.(times > 1 ? [400, 200, 400, 200, 400] : 200);
  } catch {
    /* non supportato */
  }
}

/** I rintocchi che mancano non suonano più. */
export function stopBell() {
  strokes.forEach((t) => window.clearTimeout(t));
  strokes = [];
}

/** Controlla avviso e fine (anche al ritorno nell'app) e programma i prossimi. */
function schedule() {
  timeouts.forEach((t) => window.clearTimeout(t));
  timeouts = [];
  const t = state;
  if (!t || t.endAt === null) return;
  const left = t.endAt - Date.now();
  if (left <= 0) {
    if (!t.rung) {
      ringBell(3);
      set({ ...t, endAt: null, remainingMs: 0, rung: true, warned: true });
    }
    return;
  }
  if (!t.warned && t.totalMs > 2 * WARN_MS) {
    if (left <= WARN_MS) {
      ringBell(1, 0.55);
      state = { ...t, warned: true };
    } else timeouts.push(window.setTimeout(schedule, left - WARN_MS));
  }
  timeouts.push(window.setTimeout(schedule, left + 30));
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') schedule();
});
schedule();

/* ---------------- Comandi ---------------- */

export function startTimer(key: string, minutes: number) {
  const totalMs = minutes * 60_000;
  set({ key, totalMs, endAt: Date.now() + totalMs, remainingMs: totalMs, warned: false, rung: false });
}

/** Riprende il timer che la stanza ha ancora, quando questo telefono non lo ricorda più. */
export function adoptTimer(key: string, totalMs: number, left: number, running: boolean) {
  set({ key, totalMs, endAt: running && left > 0 ? Date.now() + left : null, remainingMs: left, warned: left <= WARN_MS, rung: left <= 0 });
}

export function pauseTimer() {
  stopBell();
  if (!state || state.endAt === null) return;
  set({ ...state, remainingMs: remainingOf(state), endAt: null });
}

export function resumeTimer() {
  if (!state || state.endAt !== null || state.remainingMs <= 0) return;
  set({ ...state, endAt: Date.now() + state.remainingMs });
}

export function addMinute() {
  stopBell();
  if (!state) return;
  const extra = 60_000;
  const totalMs = state.totalMs + extra;
  if (state.endAt !== null) set({ ...state, totalMs, endAt: state.endAt + extra, warned: false });
  else set({ ...state, totalMs, remainingMs: state.remainingMs + extra, rung: false, warned: false });
}

export function resetTimer() {
  stopBell();
  set(null);
}

/* ---------------- React ---------------- */

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Stato del timer per questa chiave (null se non è partito): cambia solo con i comandi e alla fine, non a ogni secondo. */
export function useTimerState(key: string): TimerState | null {
  const t = useSyncExternalStore(subscribe, () => state);
  return t && t.key === key ? t : null;
}

/** Il timer e il tempo rimasto, aggiornato 4 volte al secondo. */
export function useTimer(key: string): { timer: TimerState | null; left: number } {
  const timer = useTimerState(key);
  const [, tick] = useState(0);
  const running = timer?.endAt != null;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => tick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, [running]);
  return { timer, left: timer ? remainingOf(timer) : 0 };
}
