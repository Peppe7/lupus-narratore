/** Codice di chi ha creato l'app, conservato solo su questo dispositivo (vedi ../owner.ts). */
const KEY = 'lupus.creatore';

export const looksLikeOwnerKey = (s: string) => /^CAPO(-[A-Z2-9]{4}){4}$/i.test(s.trim());
export const ownerKey = () => localStorage.getItem(KEY);
export function saveOwnerKey(key: string) {
  localStorage.setItem(KEY, key.trim().toUpperCase());
  // Chiede al telefono di non cancellarlo quando fa pulizia.
  void navigator.storage?.persist?.().catch(() => undefined);
}

/** Link personale «/?capo=CODICE»: salva il codice e lo toglie dall'indirizzo. Vero se c'era. */
export function takeOwnerLink(): boolean {
  const q = new URLSearchParams(location.search);
  const key = q.get('capo');
  if (!key) return false;
  q.delete('capo');
  history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}`);
  if (!looksLikeOwnerKey(key)) return false;
  saveOwnerKey(key);
  return true;
}
