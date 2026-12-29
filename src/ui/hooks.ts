import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toRecord, type GameState } from '../logic';
import { reopenFinished, saveFinished } from './storage';

/** La pagina torna in cima ogni volta che `scene` cambia. */
export function useScrollTop(scene: string) {
  useLayoutEffect(() => {
    document.querySelector('.main')?.scrollTo({ top: 0 });
  }, [scene]);
}

/** Il secondo tocco di un doppio tocco arriva entro questo tempo. */
const DOUBLE_TAP_MS = 400;

/**
 * Dice se quello che si ha davanti c'è da abbastanza tempo da averlo potuto scegliere. Il primo tocco cambia la schermata
 * in pochi istanti: il secondo, dato nello stesso gesto, finirebbe sul pulsante arrivato al suo posto.
 */
export function useSettled(scene: string): () => boolean {
  const since = useRef(0);
  useLayoutEffect(() => {
    since.current = performance.now();
  }, [scene]);
  return useCallback(() => performance.now() - since.current > DOUBLE_TAP_MS, []);
}

/**
 * Finestra sopra tutto il resto: finché è aperta quello che c'è dietro non si tocca, non si raggiunge da tastiera e
 * non lo leggono i lettori di schermo; chiudendosi restituisce il fuoco a chi l'ha aperta.
 */
export function useModal() {
  const dialog = useRef<HTMLDialogElement>(null);
  // Chi l'ha aperta, prima che un autoFocus sposti il fuoco dentro la finestra: chiudendosi lo riprende.
  const [opener] = useState(() => document.activeElement);
  useLayoutEffect(() => {
    const node = dialog.current!;
    // Il pulsante che la finestra vuole già scelto (autoFocus): aprendosi il dialogo sceglierebbe il primo.
    const first = document.activeElement;
    node.showModal();
    if (first instanceof HTMLElement && node.contains(first)) first.focus();
    return () => {
      node.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [opener]);
  return dialog;
}

/** Mette nello storico la partita conclusa; se si annulla la fine, la toglie. */
export function useArchive(game: GameState | null, enabled = true) {
  const id = enabled ? game?.id : undefined;
  const finished = game?.phase === 'fine';
  useEffect(() => {
    if (!game || !id) return;
    if (finished) void saveFinished(toRecord(game, new Date().toISOString())).catch(() => undefined);
    else void reopenFinished(id).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, finished]);
}

type WakeLockSentinelLike = { release: () => Promise<void>; released: boolean };

/** Tiene acceso lo schermo finché `active` è vero, se il browser supporta la Wake Lock API. */
export function useWakeLock(active: boolean): 'attivo' | 'non-supportato' | 'inattivo' {
  const [status, setStatus] = useState<'attivo' | 'non-supportato' | 'inattivo'>('inattivo');
  const sentinel = useRef<WakeLockSentinelLike | null>(null);

  useEffect(() => {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelLike> } })
      .wakeLock;
    if (!wl) {
      setStatus('non-supportato');
      return;
    }
    if (!active) {
      setStatus('inattivo');
      return;
    }
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      if (sentinel.current && !sentinel.current.released) return;
      try {
        const s = await wl.request('screen');
        if (cancelled) {
          void s.release();
          return;
        }
        sentinel.current = s;
        setStatus('attivo');
      } catch {
        setStatus('inattivo');
      }
    };
    void acquire();
    const onVis = () => void acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      if (sentinel.current) void sentinel.current.release().catch(() => undefined);
      sentinel.current = null;
    };
  }, [active]);

  return status;
}
