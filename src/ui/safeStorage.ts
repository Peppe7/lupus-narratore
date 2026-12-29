import { signal } from './signal';

/**
 * Tutta la memoria del telefono passa da qui. Il browser può negarla del tutto (cookie bloccati, navigazione privata,
 * pagina incorporata), lasciarla solo leggere o finire lo spazio: anche il semplice accesso a `localStorage` può
 * lanciare un errore. In quei casi i valori restano nella scheda aperta, che continua a funzionare.
 */
type Area = 'localStorage' | 'sessionStorage';

/** Falso da quando qualcosa non si è potuto salvare: lo si perde chiudendo o ricaricando la pagina. */
const persistent = signal(true);
export const usePersistent = persistent.use;

function store(area: Area) {
  /** Quello che il telefono non ha voluto salvare (null = tolto), e cosa aveva al suo posto in quel momento. */
  const kept = new Map<string, { value: string | null; was: string | null }>();
  // Si chiede ogni volta: il permesso può cambiare mentre l'app è aperta.
  const phone = () => globalThis[area];
  const read = (key: string): string | null => {
    try {
      return phone().getItem(key);
    } catch {
      return null;
    }
  };

  const write = (key: string, value: string | null): boolean => {
    try {
      if (value === null) phone().removeItem(key);
      else phone().setItem(key, value);
      kept.delete(key);
      return true;
    } catch {
      kept.set(key, { value, was: read(key) });
      if (persistent.get()) persistent.set(false);
      return false;
    }
  };

  return {
    get(key: string): string | null {
      const saved = read(key);
      const mine = kept.get(key);
      // Se nel frattempo ha scritto un'altra scheda, vale lei.
      return mine && (saved === null || saved === mine.was) ? mine.value : saved;
    },
    /** Falso se resta solo in memoria. */
    set: (key: string, value: string) => write(key, value),
    remove: (key: string) => write(key, null),
    /** Il valore salvato, o null se manca o è illeggibile. La forma la controlla chi legge. */
    json(key: string): unknown {
      try {
        return JSON.parse(this.get(key) ?? 'null') as unknown;
      } catch {
        return null;
      }
    },
  };
}

export const local = store('localStorage');
export const session = store('sessionStorage');

/** Un oggetto con dei campi: né elenco né valore semplice. */
export const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** I campi di `v` che hanno lo stesso tipo di quelli di partenza; il resto è rovinato e vale quello di partenza. */
export function withDefaults<T extends object>(base: T, v: unknown): T {
  const out = { ...base } as Record<string, unknown>;
  if (isRecord(v))
    for (const [k, was] of Object.entries(base)) {
      const x = v[k];
      if (typeof x === typeof was && x !== null && Array.isArray(x) === Array.isArray(was) && !(typeof x === 'number' && !Number.isFinite(x))) out[k] = x;
    }
  return out as T;
}
