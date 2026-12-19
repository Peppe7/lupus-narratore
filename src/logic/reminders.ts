import {
  awakeWolves,
  bracciaAvailability,
  identifyRole,
  isLupettoTransformed,
  lupettoWillTransform,
  nameOf,
  playersWithRole,
  roleAlive,
  roleCount,
  silenceAvailability,
} from './rules';
import type { GameState, Role } from './types';

function deadRoleLine(state: GameState, role: Role, label: string): string | null {
  const ps = playersWithRole(state, role);
  if (ps.length && ps.every((p) => !p.alive)) return `${label} è morto: chiama comunque, aspetta qualche secondo, poi chiudi.`;
  return null;
}

export function silenceLine(state: GameState): string {
  const a = silenceAvailability(state);
  const already = state.silencedEver.map((id) => nameOf(state, id));
  const tail = already.length ? `già zittiti: ${already.join(', ')}` : 'nessuno zittito finora';
  if (!a.ok) return `Stanotte niente silenzio (${a.reason!.replace(/\.$/, '')}); ${tail}.`;
  return `Stanotte i lupi possono zittire; ${tail}.`;
}

export function bracciaLine(state: GameState): string {
  if (state.used.braccia) return 'Braccia incrociate: già usate.';
  const a = bracciaAvailability(state);
  return a.ok ? `Braccia incrociate: disponibili (${state.coins} monete).` : 'Braccia incrociate: non disponibili (0 monete).';
}

export function falseTrailLine(state: GameState): string {
  return state.used.falsaTraccia ? 'Falsa traccia già usata.' : 'Falsa traccia ancora disponibile (una volta a partita).';
}

export function doubleVisionLine(state: GameState): string {
  return state.used.doppiaVisione ? 'Doppia visione già usata.' : 'Doppia visione ancora disponibile.';
}

/** Riquadro "Ricorda": regole valide in questo momento, calcolate dallo stato. */
export function reminders(state: GameState): string[] {
  const r: string[] = [];
  const push = (x: string | null | undefined) => {
    if (x) r.push(x);
  };

  if (state.phase === 'notte') {
    const unknown = identifyRole(state);
    if (unknown) {
      push(
        unknown === 'lupo'
          ? `Carte coperte: tocca i ${roleCount(state, 'lupo')} giocatori che aprono gli occhi.`
          : 'Carte coperte: tocca chi apre gli occhi.',
      );
      if (unknown === 'veggente') push('Dopo il veggente, tutti quelli rimasti sono cittadini.');
      return r;
    }
    switch (state.nightStep) {
      case 'intro':
        push('Chiama ogni ruolo anche se è morto, per non rivelarlo.');
        if (isLupettoTransformed(state)) push('Il lupetto è trasformato: stanotte si sveglia con i lupi.');
        if (state.shield) push(`Scudo attivo su ${nameOf(state, state.shield)} per questa notte.`);
        if (state.coinsHeld) push('Monete rimandate: restano 2, stanotte non se ne aggiungono.');
        break;
      case 'sospetti': {
        push('Chiama tutti i vivi, ma per le monete contano solo i cittadini semplici.');
        if (state.discovering) {
          push('Non sai ancora chi è cittadino: segna il sospettato di tutti, l’app conterà solo i cittadini a fine notte.');
        } else {
          const citt = state.draft.aliveAtStart.filter((id) => state.players.find((p) => p.id === id)?.role === 'cittadino');
          push(`Cittadini semplici vivi che contano: ${citt.length}.`);
        }
        if (state.coins >= 2) push('Monete già al massimo (2): un lupo fiutato non ne aggiunge.');
        break;
      }
      case 'lupi': {
        const w = awakeWolves(state).map((p) => p.name);
        push(`Si svegliano: ${w.join(', ')}.`);
        push('Non possono scegliere un lupo come vittima.');
        push(bracciaLine(state));
        push(silenceLine(state));
        push(falseTrailLine(state));
        if (!state.used.falsaTraccia) push('La falsa traccia va su un non lupo vivo, mai sul veggente (il lupetto non trasformato è ammesso).');
        if (state.shield) push(`${nameOf(state, state.shield)} ha lo scudo: stanotte non può essere ucciso né trasformato.`);
        break;
      }
      case 'tenente':
        push(deadRoleLine(state, 'tenente', 'Il tenente'));
        if (roleAlive(state, 'tenente')) {
          if (state.lastProtected)
            push(`Il tenente non può proteggere ${nameOf(state, state.lastProtected)} (protetto ieri).`);
          push('Può proteggere anche se stesso.');
        }
        break;
      case 'lupetto': {
        const ps = playersWithRole(state, 'lupetto');
        if (ps.length && !ps[0].alive) push('Il lupetto è morto: chiama comunque, aspetta qualche secondo, poi chiudi.');
        else if (isLupettoTransformed(state)) push('Il lupetto è già lupo: passo solo di copertura, chiama e chiudi.');
        else if (lupettoWillTransform(state)) push('Il lupetto è stato attaccato senza protezione: stanotte si trasforma. Fagli SÌ.');
        else push('Il lupetto non si trasforma stanotte: fagli NO.');
        break;
      }
      case 'veggente':
        push(deadRoleLine(state, 'veggente', 'Il veggente'));
        if (roleAlive(state, 'veggente')) {
          push(doubleVisionLine(state));
          if (state.draft.falseTrail)
            push(`Falsa traccia stanotte su ${nameOf(state, state.draft.falseTrail)}: se interrogato risulta SÌ.`);
          if (lupettoWillTransform(state)) push('Il lupetto si trasforma stanotte: per il veggente risulta ancora NO.');
        }
        break;
      case 'giro':
        push('Passa dietro a tutti allo stesso modo, così nessuno capisce chi hai toccato.');
        if (!state.draft.silence) push('Nessuno da zittire stanotte: fai comunque il giro completo.');
        break;
    }
  } else if (state.phase === 'mattina') {
    push('Non rivelare mai il motivo per cui qualcuno si è salvato.');
    if (state.coins >= 2 && !state.morning?.coinDecision)
      push('Con 2 monete il tavolo sceglie a maggioranza potere e destinatario; in caso di parità si rimanda.');
    if (state.silencedToday) push(`${nameOf(state, state.silencedToday)} è zittito: non parla e non fa segni, ma vota.`);
  } else if (state.phase === 'giorno') {
    if (state.silencedToday) push(`${nameOf(state, state.silencedToday)} è zittito: non parla e non fa segni, ma vota.`);
    if (state.doubleVote) push(`${nameOf(state, state.doubleVote)} ha il doppio voto: vale 2 (contato in automatico).`);
    if (state.day?.round === 2 && state.day.candidates)
      push(`Ballottaggio solo tra: ${state.day.candidates.map((id) => nameOf(state, id)).join(', ')}. Se resta la parità non esce nessuno.`);
    else push('Il più votato è eliminato; con la parità si rivota solo tra i pari.');
  }
  return r;
}

/** Testo del mattino da leggere ad alta voce. */
export function morningLines(state: GameState): string[] {
  const m = state.morning;
  if (!m) return [];
  const lines = [
    m.dead
      ? `Buongiorno villaggio. Stanotte ci ha lasciato ${nameOf(state, m.dead)}.`
      : 'Buongiorno villaggio. Stanotte non ci ha lasciato nessuno.',
  ];
  if (m.outcome === 'fiutato') lines.push('Il villaggio ha fiutato qualcosa.');
  else if (m.outcome === 'diviso') lines.push('Il villaggio è diviso.');
  else if (m.outcome === 'sparite') lines.push('Le monete sono sparite.');
  return lines;
}
