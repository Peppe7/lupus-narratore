/**
 * Differenze fra due viste della stessa persona: a ogni scelta cambiano pochi numeri, e rimandare tutto a tutti
 * vorrebbe dire milioni di caratteri per ogni votazione in trenta.
 * Valgono le regole del JSON: una voce `undefined` è come se non ci fosse.
 */
export interface Patch {
  /** Voci nuove o cambiate del tutto. */
  s?: Record<string, unknown>;
  /** Voci cambiate solo in parte. */
  d?: Record<string, Patch>;
  /** Voci tolte. */
  r?: string[];
}
type Fields = Record<string, unknown>;

const isTree = (v: unknown): v is Fields => !!v && typeof v === 'object';

/** Cosa cambia da `a` a `b` (undefined = niente). Vuole due oggetti, o due elenchi di cui il secondo non più corto. */
export function diff(a: object, b: object): Patch | undefined {
  if (a === b) return undefined;
  const [was, is] = [a as Fields, b as Fields];
  const out: Patch = {};
  for (const k of Object.keys(is)) {
    const [x, y] = [was[k], is[k]];
    if (x === y || y === undefined) continue;
    if (isTree(x) && isTree(y) && Array.isArray(x) === Array.isArray(y) && !(Array.isArray(x) && x.length > (y as unknown as unknown[]).length)) {
      const inner = diff(x, y);
      if (inner) (out.d ??= {})[k] = inner;
    } else (out.s ??= {})[k] = y;
  }
  for (const k of Object.keys(was)) if (was[k] !== undefined && is[k] === undefined) (out.r ??= []).push(k);
  return out.s || out.d || out.r ? out : undefined;
}

/** La vista nuova. Quella vecchia non si tocca, e le parti che non cambiano restano gli stessi oggetti. */
export function applyPatch<T extends object>(value: T, patch: Patch | undefined): T {
  if (!patch) return value;
  const out = (Array.isArray(value) ? [...value] : { ...value }) as unknown as Fields;
  for (const [k, v] of Object.entries(patch.s ?? {})) out[k] = v;
  for (const [k, p] of Object.entries(patch.d ?? {})) out[k] = applyPatch(out[k] as object, p);
  for (const k of patch.r ?? []) delete out[k];
  return out as T;
}
