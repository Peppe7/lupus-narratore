/** Quanti messaggi si confrontano: di più è più stabile, di meno segue prima un orologio del telefono corretto a mano. */
const SAMPLES = 20;

/**
 * Differenza fra l'orologio del server e il nostro. Ogni messaggio la dà diminuita del proprio viaggio: fra gli ultimi
 * vale il più rapido, così una rete che oscilla non sposta il tempo (e non fa ripartire la musica).
 * `seen` sono i valori già letti; viene aggiornato.
 */
export function clockOffset(seen: number[], serverNow: number, now: number): number {
  seen.push(serverNow - now);
  if (seen.length > SAMPLES) seen.shift();
  return Math.max(...seen);
}
