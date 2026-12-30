import { IN_SITE, SITE_URL } from '../../links';
import { local } from '../../ui/safeStorage';
import { signal } from '../../ui/signal';
import { setMaintenance } from './superadmin';

/**
 * Manutenzione: la accende e la spegne il Superadmin, e vale per tutti. Lo stato vero è sul server;
 * qui resta l'ultimo conosciuto, che vale anche senza rete.
 */
const KEY = 'lupus.manutenzione';
const API = `${IN_SITE ? '/' : SITE_URL}api/stato`;

const closed = signal(local.get(KEY) === '1');
export const useMaintenance = closed.use;
/** Quante volte l'ha cambiata questo dispositivo: una risposta partita prima non conta più. */
let changes = 0;

function update(on: boolean) {
  if (on) local.set(KEY, '1');
  else local.remove(KEY);
  if (on !== closed.get()) closed.set(on);
}

export async function checkMaintenance() {
  const before = changes;
  try {
    const r = await fetch(API, { cache: 'no-store' });
    if (!r.ok) return;
    const { maintenance } = (await r.json()) as { maintenance: boolean };
    if (before === changes) update(maintenance);
  } catch {
    /* senza rete vale l'ultimo stato conosciuto */
  }
}

export async function switchMaintenance(on: boolean) {
  const { maintenance } = await setMaintenance(on);
  changes++;
  update(maintenance);
}
