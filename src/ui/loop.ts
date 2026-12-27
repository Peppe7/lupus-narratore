/** Durata (secondi) delle dissolvenze della musica: ingresso, uscita e giuntura del loop. */
export const MUSIC_FADE = 2;

/**
 * Sfuma la coda di un brano nel suo inizio, direttamente nei campioni: chi lo ripete suona fino a `end` e riprende
 * da `start + fade`, dove la dissolvenza è già finita. Così la giuntura non dipende da timer (che in secondo piano
 * rallentano) e non c'è niente da ripulire. Potenza costante: il volume non cala a metà del passaggio.
 * Posizioni in campioni. Restituisce i campioni usati per la dissolvenza (meno, se il brano è corto).
 */
export function crossfadeLoop(channels: Float32Array[], start: number, end: number, fade: number): number {
  const n = Math.min(fade, Math.floor((end - start) / 4));
  for (const ch of channels)
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * (Math.PI / 2);
      ch[end - n + i] = ch[end - n + i] * Math.cos(x) + ch[start + i] * Math.sin(x);
    }
  return Math.max(0, n);
}

/** Da dove suonare un brano cominciato `elapsed` secondi fa: la prima volta dall'inizio, poi dal punto di ripresa. */
export function loopOffset(start: number, resume: number, end: number, elapsed: number): number {
  return elapsed < end - start ? start + elapsed : resume + ((start + elapsed - resume) % (end - resume));
}
