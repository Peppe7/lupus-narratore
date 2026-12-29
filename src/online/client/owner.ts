import { local } from '../../ui/safeStorage';
import { signal } from '../../ui/signal';
import { isOwnerKey } from '../owner';

/** Codice di chi ha creato l'app, conservato solo su questo dispositivo (vedi ../owner.ts). */
const KEY = 'lupus.creatore';

export const looksLikeOwnerKey = (s: string) => /^CAPO(-[A-Z2-9]{4}){4}$/i.test(s.trim());
export const ownerKey = () => local.get(KEY);

/** Questo è il dispositivo di chi ha creato l'app? Null finché il codice salvato non è stato controllato. */
const owner = signal<boolean | null>(ownerKey() ? null : false);
export const useOwner = owner.use;

/** Salva il codice, ma solo se è quello giusto. */
export async function activateOwner(key: string): Promise<boolean> {
  if (!(await isOwnerKey(key))) return false;
  local.set(KEY, key.trim().toUpperCase());
  // Chiede al telefono di non cancellarlo quando fa pulizia.
  void navigator.storage?.persist?.().catch(() => undefined);
  owner.set(true);
  return true;
}

/** All'avvio: legge il codice dal link personale «/?capo=CODICE», che sparisce dall'indirizzo, o quello già salvato. */
export async function checkOwner() {
  const q = new URLSearchParams(location.search);
  const link = q.get('capo');
  if (link) {
    q.delete('capo');
    history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}`);
    if (await activateOwner(link)) return;
  }
  owner.set(await isOwnerKey(ownerKey()));
}
