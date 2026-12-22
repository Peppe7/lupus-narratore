import {
  awakeWolves,
  bracciaAvailability,
  identifyRole,
  isLupettoTransformed,
  lupettoWillTransform,
  nameOf,
  mediumAnswer,
  mythoMustCopy,
  playersWithRole,
  reviveStillPossible,
  revivesLeft,
  roleAlive,
  roleCount,
  roleInGame,
  rolesToIdentify,
  silenceAvailability,
  visionsLeft,
  type SeerKind,
} from './rules';
import type { GameState, Role } from './types';

/** Il criceto mannaro è in gioco e vivo (o ancora coperto)? */
function hamsterAround(state: GameState): boolean {
  if (!roleInGame(state, 'criceto')) return false;
  const known = playersWithRole(state, 'criceto');
  return !known.length || known.some((p) => p.alive);
}

function deadRoleLine(state: GameState, role: Role, label: string): string | null {
  const ps = playersWithRole(state, role);
  if (ps.length && ps.every((p) => !p.alive)) return `${label} è ${role === 'puttana' ? 'morta' : 'morto'}: chiama comunque, aspetta qualche secondo, poi chiudi.`;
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

export function visionsLine(state: GameState, who: SeerKind = 'veggente'): string {
  const n = visionsLeft(state, who);
  return n ? `Visioni rimaste: ${n}. Può anche tenersele.` : 'Visioni finite: chiama comunque, aspetta qualche secondo, poi chiudi.';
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
      if (rolesToIdentify(state).length === 1) push('Dopo questo ruolo, tutti quelli rimasti sono cittadini.');
      if (unknown === 'criceto') push('Il criceto mannaro non ha poteri di notte: si sveglia solo adesso per farsi riconoscere.');
      if (unknown === 'indemoniato') push('L’indemoniato non ha poteri e non conosce i lupi: si sveglia solo adesso per farsi riconoscere.');
      if (unknown === 'medium' || unknown === 'puttana') push('Il suo potere comincia dalla seconda notte.');
      return r;
    }
    switch (state.nightStep) {
      case 'intro':
        push('Chiama ogni ruolo anche se è morto, per non rivelarlo.');
        if (isLupettoTransformed(state)) push('Il lupetto è trasformato: stanotte si sveglia con i lupi.');
        if (state.shield) push(`Scudo attivo su ${nameOf(state, state.shield)} per questa notte.`);
        if (reviveStillPossible(state)) push('C’è la puttana: chi muore può tornare, quindi non svelare i ruoli a chi è fuori.');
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
        if (hamsterAround(state)) push('Se scelgono il criceto mannaro non muore nessuno: non far capire niente.');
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
          push(visionsLine(state));
          if (state.draft.falseTrail)
            push(`Falsa traccia stanotte su ${nameOf(state, state.draft.falseTrail)}: se interrogato risulta SÌ.`);
          if (lupettoWillTransform(state)) push('Il lupetto si trasforma stanotte: per il veggente risulta ancora NO.');
          if (hamsterAround(state))
            push('Se interroga il criceto mannaro risulta NO, ma il criceto muore a fine notte.');
        }
        break;
      case 'gufo':
        push(deadRoleLine(state, 'gufo', 'Il gufo'));
        if (roleAlive(state, 'gufo')) {
          push('Non può indicare se stesso. Domattina annuncerai il nome, senza dire chi è il gufo.');
          push('L’indicato va al ballottaggio insieme al più votato del primo voto.');
        }
        break;
      case 'medium': {
        push(deadRoleLine(state, 'medium', 'Il medium'));
        const m = mediumAnswer(state);
        if (roleAlive(state, 'medium'))
          push(m ? `${nameOf(state, m.id)} ${m.wolf ? 'era un lupo: fai SÌ.' : 'non era un lupo: fai NO.'}` : 'Ieri non è uscito nessuno al voto: nessun segno.');
        break;
      }
      case 'puttana':
        push(deadRoleLine(state, 'puttana', 'La puttana'));
        if (roleAlive(state, 'puttana')) {
          const n = revivesLeft(state);
          push(n ? `Risurrezioni rimaste: ${n}. Può anche non usarle.` : 'Risurrezioni finite: chiama comunque, aspetta qualche secondo, poi chiudi.');
          push('Domattina annuncerai solo il nome di chi torna.');
        }
        break;
      case 'mitomane':
        push(deadRoleLine(state, 'mitomane', 'Il mitomane'));
        if (roleAlive(state, 'mitomane')) {
          if (mythoMustCopy(state)) push('Se imita un lupo diventa lupo, se imita il veggente diventa veggente; altrimenti non cambia niente.');
          else if (state.mythoman === 'veggente') push(visionsLine(state, 'mitomane'));
          else if (state.night > 1) push('Stanotte non ha niente da fare: chiama e chiudi per copertura.');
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
    if (state.owlToday && state.day?.round === 1 && state.players.find((p) => p.id === state.owlToday)?.alive)
      push(`Il gufo ha indicato ${nameOf(state, state.owlToday)}: va al ballottaggio con il più votato (se il più votato è proprio questa persona, esce subito).`);
    if (state.day?.round === 2 && state.day.candidates)
      push(`Ballottaggio solo tra: ${state.day.candidates.map((id) => nameOf(state, id)).join(', ')}. Se resta la parità non esce nessuno.`);
    else push('Il più votato è eliminato; con la parità si rivota solo tra i pari.');
  }
  return r;
}

/** Morti della notte, nell'ordine del tavolo: così l'ordine non rivela chi è morto per cosa. */
export function morningDeaths(state: GameState): string[] {
  const m = state.morning;
  if (!m) return [];
  const ids = [m.dead, m.seerDead].filter((x): x is string => !!x);
  return state.players.filter((p) => ids.includes(p.id)).map((p) => p.id);
}

/** Testo del mattino da leggere ad alta voce. */
export function morningLines(state: GameState): string[] {
  const m = state.morning;
  if (!m) return [];
  const deaths = morningDeaths(state).map((id) => nameOf(state, id));
  const lines = [
    deaths.length > 1
      ? `Buongiorno villaggio. Stanotte ci hanno lasciato ${deaths.join(' e ')}.`
      : deaths.length
        ? `Buongiorno villaggio. Stanotte ci ha lasciato ${deaths[0]}.`
        : 'Buongiorno villaggio. Stanotte non ci ha lasciato nessuno.',
  ];
  if (m.revived) lines.push(`Un miracolo: ${nameOf(state, m.revived)} è di nuovo tra noi.`);
  if (m.outcome === 'fiutato') lines.push('Il villaggio ha fiutato qualcosa.');
  else if (m.outcome === 'diviso') lines.push('Il villaggio è diviso.');
  else if (m.outcome === 'sparite') lines.push('Le monete sono sparite.');
  if (m.owl && state.phase !== 'fine') lines.push(`Il gufo ha indicato ${nameOf(state, m.owl)}: oggi andrà comunque al ballottaggio.`);
  return lines;
}
