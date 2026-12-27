import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toRecord, type GameState } from '../logic';
import { reopenFinished, saveFinished } from './storage';

/** La pagina torna in cima ogni volta che `scene` cambia. */
export function useScrollTop(scene: string) {
  useLayoutEffect(() => {
    document.querySelector('.main')?.scrollTo({ top: 0 });
  }, [scene]);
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

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}
