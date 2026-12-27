import { useSyncExternalStore } from 'react';

/** Un valore condiviso fra schermate e codice senza interfaccia: chi lo mostra si aggiorna da solo. */
export function signal<T>(value: T) {
  const listeners = new Set<() => void>();
  const get = () => value;
  const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  };
  return {
    get,
    set(next: T) {
      value = next;
      for (const fn of listeners) fn();
    },
    use: () => useSyncExternalStore(subscribe, get),
  };
}
