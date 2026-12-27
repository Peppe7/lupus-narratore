/**
 * Chi ha creato l'app può fermare o ricominciare una partita in corso. Si riconosce da un codice conservato
 * sul suo dispositivo; qui ci sono solo le impronte SHA-256, da cui i codici non si ricavano.
 */
const OWNER_HASHES = [
  '3e009b77195e732c6be8572ea99c0054d9707b2256e2ad607c5f0cc42a45fbb7',
  // Rifatto perché il primo era andato perso; il primo vale ancora dove è già attivo.
  'ad7db81a60c18a5da87931a00002a82a32ef07a4d796ca5abcfb7677338d41b7',
  // Terzo codice: anche il secondo era andato perso. I precedenti valgono ancora dove sono già attivi.
  '02b1047cc634511630283fba30beac50e74a94e651fd834ff8e527e545a85c28',
];

export async function isOwnerKey(key: unknown): Promise<boolean> {
  if (typeof key !== 'string' || key.length > 64) return false;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key.trim().toUpperCase()));
  return OWNER_HASHES.includes(Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join(''));
}
