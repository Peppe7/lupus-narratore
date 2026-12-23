/**
 * Chi ha creato l'app può fermare o ricominciare una partita in corso. Si riconosce da un codice conservato
 * sul suo dispositivo; qui c'è solo l'impronta SHA-256, da cui il codice non si ricava.
 */
const OWNER_HASH = '3e009b77195e732c6be8572ea99c0054d9707b2256e2ad607c5f0cc42a45fbb7';

export async function isOwnerKey(key: unknown): Promise<boolean> {
  if (typeof key !== 'string' || key.length > 64) return false;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key.trim().toUpperCase()));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('') === OWNER_HASH;
}
