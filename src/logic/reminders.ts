import {
  deadPlayers,
  ghostsOf,
  awakeWolves,
  bracciaAvailability,
  coinsOn,
  falseTrailAvailability,
  identifyRole,
  isLupettoTransformed,
  lupettoWillTransform,
  manyGhosts,
  nameOf,
  mediumAnswer,
  mythoMustCopy,
  cupidLeft,
  gossipLeft,
  playerById,
  playersWithRole,
  rigLeft,
  revivesLeft,
  roleAlive,
  roleCount,
  roleInGame,
  rolesToIdentify,
  scaredLine,
  scaredToday,
  swappedPair,
  trailOn,
} from './rules';
import { penanceLine } from './penances';
import { ROLES, SUSPECT_ROLES } from './roles';
import type { GameState, Role } from './types';
import { capital, inUniverse, isFeminine, onCard, type UniverseId } from './universes';

/** Il criceto mannaro è in gioco e vivo (o ancora coperto)? */
function hamsterAround(state: GameState): boolean {
  if (!roleInGame(state, 'criceto')) return false;
  const known = playersWithRole(state, 'criceto');
  return !known.length || known.some((p) => p.alive);
}

function deadRoleLine(state: GameState, role: Role, label: string): string | null {
  const ps = playersWithRole(state, role);
  if (ps.length && ps.every((p) => !p.alive)) return `${label} è ${isFeminine(state.settings.universe, role) ? 'morta' : 'morto'}: chiama comunque, aspetta qualche secondo, poi chiudi.`;
  return null;
}

/** A che punto è la coppia del truccavoti, nella notte in cui lo si chiama. */
export function rigLine(state: GameState): string {
  if (state.rigged)
    return `La coppia è già pronta: ${listNames(state.rigged.map((id) => nameOf(state, id)))}. Resta finché lo scambio non viene annunciato o uno dei due esce. Stanotte non indica nessuno, ma va chiamato lo stesso per non farlo capire.`;
  if (!rigLeft(state)) return 'Ha già indicato tutti quelli in gioco, ma va chiamato lo stesso per non farlo capire.';
  return state.rigFirst
    ? `La persona di stanotte farà coppia con ${nameOf(state, state.rigFirst)}.`
    : 'È la prima persona della coppia: lo scambio parte quando avrà indicato anche la seconda.';
}

/** Cosa registra chi narra per Cupido, a seconda di quale freccia gli tocca. */
export function arrowLine(state: GameState): string {
  if (state.lovers) return `La coppia c’è già: ${listNames(state.lovers.map((id) => nameOf(state, id)))}. Ne forma un’altra quando il legame finisce. Stanotte non scocca frecce, ma va chiamato lo stesso per non farlo capire.`;
  if (!cupidLeft(state)) return 'Ha già colpito tutti quelli in gioco, ma va chiamato lo stesso per non farlo capire.';
  return state.cupidFirst
    ? `${nameOf(state, state.cupidFirst)} ha la prima freccia. Se Cupido vuole scoccare la seconda tocca il nome, altrimenti «Non stanotte», e conferma. Il legame parte subito. Non far capire chi è stato colpito.`
    : 'Se Cupido vuole scoccare la prima freccia tocca il nome, altrimenti «Non stanotte», e conferma. Il legame parte con la seconda, in un’altra notte. Non far capire chi è stato colpito.';
}

export function bracciaLine(state: GameState): string | null {
  if (!coinsOn(state)) return null;
  if (state.used.braccia) return 'Braccia incrociate: già usate.';
  const a = bracciaAvailability(state);
  return a.ok ? `Braccia incrociate: disponibili (${state.coins === 1 ? '1 moneta' : `${state.coins} monete`}).` : 'Braccia incrociate: non disponibili (0 monete).';
}

export function falseTrailLine(state: GameState): string | null {
  if (!trailOn(state)) return null;
  return state.used.falsaTraccia ? 'Falsa traccia già usata.' : 'Falsa traccia ancora disponibile (una volta a partita).';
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
        (unknown === 'lupo' || unknown === 'fantasma') && roleCount(state, unknown) > 1
          ? `Carte coperte: tocca i ${roleCount(state, unknown)} giocatori che aprono gli occhi.`
          : 'Carte coperte: tocca chi apre gli occhi.',
      );
      if (rolesToIdentify(state).length === 1) push(inUniverse(state.settings.universe, 'Dopo questo ruolo, tutti quelli rimasti sono cittadini.'));
      if (unknown === 'criceto') push('Il criceto mannaro non ha poteri di notte: si sveglia solo adesso per farsi riconoscere.');
      if (unknown === 'scemo') push('Lo scemo del villaggio non ha poteri di notte: si sveglia solo adesso per farsi riconoscere.');
      if (unknown === 'indemoniato') push('L’indemoniato non ha poteri e non conosce i lupi: si sveglia solo adesso per farsi riconoscere.');
      if (unknown === 'medium' || unknown === 'guaritrice') push('Il suo potere comincia dalla seconda notte.');
      return r;
    }
    switch (state.nightStep) {
      case 'intro':
        push('Chiama ogni ruolo anche se è morto, per non rivelarlo.');
        if (isLupettoTransformed(state)) push('Il lupetto è trasformato: stanotte si sveglia con i lupi.');
        if (state.shield) push(`Scudo attivo su ${nameOf(state, state.shield)} per questa notte.`);
        if (deadPlayers(state).length)
          push(`Anche chi è fuori dorme tutta la notte e non scopre i ruoli fino alla fine.${ghostsOf(state).length ? ' Solo i fantasmi aprono gli occhi, quando li chiami.' : ''}`);
        if (state.coinsHeld) push('Monete rimandate: restano 2, stanotte non se ne aggiungono.');
        break;
      case 'sospetti': {
        push(`Chiama tutti i vivi, ma per le monete contano solo ${suspectRolesText((r) => roleCount(state, r), state.settings.universe)}.`);
        if (state.discovering) {
          push('Non conosci ancora i ruoli: segna il sospettato di tutti, l’app conterà solo i voti validi a fine notte.');
        } else {
          const valid = state.draft.aliveAtStart.filter((id) => {
            const role = playerById(state, id)?.role;
            return !!role && SUSPECT_ROLES.includes(role);
          });
          push(`Voti validi stanotte: ${valid.length}.`);
        }
        if (state.coins >= 2) push('Monete già al massimo (2): un lupo fiutato non ne aggiunge.');
        break;
      }
      case 'lupi': {
        const w = awakeWolves(state).map((p) => p.name);
        push(`Si svegliano: ${w.join(', ')}.`);
        push('Non possono scegliere un lupo come vittima.');
        push(bracciaLine(state));
        push(falseTrailLine(state));
        if (falseTrailAvailability(state).ok) push('I lupi possono indicare un non lupo vivo. Sul veggente e sul mitomane già veggente la traccia si consuma senza effetto. Non rivelarlo al branco.');
        if (state.shield) push(`${nameOf(state, state.shield)} ha lo scudo: blocca solo il morso e la conseguente trasformazione.`);
        if (hamsterAround(state)) push('Se scelgono il criceto mannaro non sbranano nessuno: non far capire niente.');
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
          if (state.draft.falseTrail)
            push(`Falsa traccia stanotte su ${nameOf(state, state.draft.falseTrail)}: se interrogato risulta SÌ.`);
          if (lupettoWillTransform(state)) push('Il lupetto si trasforma stanotte: per il veggente risulta ancora NO.');
          if (hamsterAround(state))
            push(`Il criceto mannaro risulta NO${trailOn(state) ? ' salvo falsa traccia' : ''}. Muore a fine notte se il tenente non lo protegge.`);
        }
        break;
      case 'gufo':
        push(deadRoleLine(state, 'gufo', 'Il gufo'));
        if (roleAlive(state, 'gufo')) {
          push('Non può indicare se stesso. Domattina annuncerai il nome, senza dire chi è il gufo.');
          push('L’indicato va al ballottaggio, a meno che abbia già più voti di tutti.');
        }
        break;
      case 'medium': {
        push(deadRoleLine(state, 'medium', 'Il medium'));
        const m = mediumAnswer(state);
        if (roleAlive(state, 'medium'))
          push(m ? `${nameOf(state, m.id)} ${m.wolf ? 'era un lupo: fai SÌ.' : 'non era un lupo: fai NO.'}` : 'Ieri non è uscito nessuno al voto: nessun segno.');
        break;
      }
      case 'burattinaio':
        push(deadRoleLine(state, 'burattinaio', 'Il burattinaio'));
        if (roleAlive(state, 'burattinaio')) push('La penitenza la estrae l’app: domattina annuncerai il nome e cosa deve fare, senza dire chi è il burattinaio.');
        break;
      case 'pettegola':
        push(deadRoleLine(state, 'pettegola', capital(onCard(state.settings.universe, 'pettegola').the)));
        if (roleAlive(state, 'pettegola'))
          push(
            !gossipLeft(state)
              ? 'Ha già indicato tutti quelli in gioco: chiama comunque, aspetta qualche secondo, poi chiudi.'
              : state.lastGossip
                ? `La persona di stanotte si confronta con ${nameOf(state, state.lastGossip)}: domattina dirai a tutti se stanno nella stessa fazione.`
                : 'È la prima persona della coppia: il confronto si fa quando avrà indicato anche la seconda.',
          );
        break;
      case 'fantasma': {
        const ghosts = ghostsOf(state);
        if (!ghosts.length) {
          push('Nessuno di chi è fuori è un fantasma: chiama comunque, aspetta qualche secondo, poi chiudi.');
          break;
        }
        push(
          ghosts.length > 1
            ? `Si svegliano ${ghosts.map((p) => p.name).join(', ')}: indicano insieme una persona sola.`
            : `Tocca a ${ghosts[0].name}${ghosts[0].alive ? '' : ', anche se è fuori dal gioco'}.`,
        );
        push('Con tre vivi o meno all’alba lo spavento si annulla. Altrimenti annuncia chi oggi non parla e non vota.');
        break;
      }
      case 'cupido':
        push(deadRoleLine(state, 'cupido', 'Cupido'));
        break;
      case 'truccavoti':
        push(deadRoleLine(state, 'truccavoti', 'Il truccavoti'));
        break;
      case 'guaritrice':
        push(deadRoleLine(state, 'guaritrice', 'La guaritrice'));
        if (roleAlive(state, 'guaritrice')) {
          const n = revivesLeft(state);
          push(n ? `Risurrezioni rimaste: ${n}. Può anche non usarle.` : 'Risurrezioni finite: chiama comunque, aspetta qualche secondo, poi chiudi.');
          push('Domattina annuncerai solo il nome di chi torna.');
          if (n) push('Chi torna conserva il ruolo che aveva alla morte, tranne il mitomane: torna quello dell’inizio e la notte dopo sceglie di nuovo chi imitare.');
        }
        break;
      case 'mitomane':
        push(deadRoleLine(state, 'mitomane', 'Il mitomane'));
        if (roleAlive(state, 'mitomane')) {
          if (state.mythoAgain && mythoMustCopy(state)) push('È tornato in vita: sceglie di nuovo, come la prima notte.');
          if (mythoMustCopy(state)) push('Se imita un lupo diventa lupo, se imita il veggente diventa veggente; altrimenti non cambia niente.');
          else if (state.mythoman === 'veggente') push('È diventato veggente: ogni notte indica una persona e riceve SÌ o NO.');
          else if (state.night > 1) push('Stanotte non ha niente da fare: chiama e chiudi per copertura.');
        }
        break;
      case 'giro':
        push('Aspetta che tutti abbiano gli occhi chiusi, poi annuncia il mattino.');
        break;
    }
  } else if (state.phase === 'mattina') {
    push('Non rivelare mai il motivo per cui qualcuno si è salvato.');
    if (morningDeaths(state).length || state.morning?.revived) push('Di chi esce o torna in vita annuncia solo il nome, mai il ruolo.');
    push(newGhostsLine(state));
    if (state.coins >= 2 && !state.morning?.coinDecision)
      push('Per potere e destinatario votano tutti i vivi, tranne chi è spaventato. Serve la maggioranza assoluta. Se manca anche al ballottaggio, si rimanda.');
  } else if (state.phase === 'giorno') {
    if (state.day?.step === 'esito' && state.day.eliminated) push('Chi esce tiene la carta segreta: non annunciare il suo ruolo, qualunque sia.');
    if (state.day?.step === 'esito') push(newGhostsLine(state));
    const penance = state.morning?.penance;
    if (penance && state.players.find((p) => p.id === penance.id)?.alive) push(penanceLine(nameOf(state, penance.id), penance.what));
    const scared = scaredToday(state);
    if (scared) push(scaredLine(nameOf(state, scared)));
    const swapped = state.day?.step === 'voto' && swappedPair(state);
    if (swapped)
      push(`Truccavoti: se ${nameOf(state, swapped[0])} e ${nameOf(state, swapped[1])} ricevono almeno un voto a testa, i loro voti si scambiano. Segna quelli veri, li inverte l’app. Annuncialo solo dopo il voto e solo se te lo dice l’app: se l’esito non cambia, il trucco resta segreto.`);
    if (state.doubleVote) push(`${nameOf(state, state.doubleVote)} ha il doppio voto: vale 2 (contato in automatico).`);
    if (state.owlToday && state.day?.round === 1 && state.players.find((p) => p.id === state.owlToday)?.alive)
      push(`Il gufo ha indicato ${nameOf(state, state.owlToday)}. Va al ballottaggio, a meno che abbia già più voti di tutti. Ci va anche se tutti si astengono.`);
    if (state.day?.decisive)
      push('Terzo giorno senza morti né risurrezioni: oggi esce qualcuno. In parità al ballottaggio si sorteggia tra i primi, anche con zero voti.');
    else if (state.day?.round === 2 && state.day.candidates)
      push(`Ballottaggio per ${state.day.candidates.map((id) => nameOf(state, id)).join(', ')}. ${state.day.candidates.length > 1 ? 'Basta un voto in più degli altri. Se resta la parità non esce nessuno.' : 'Esce se i voti sono più delle astensioni.'}`);
    else push('Esce chi ha più voti di tutti: ne basta uno in più. In parità si rivota una volta, solo tra i pari.');
  }
  return r;
}

/** Chi è appena uscito ed è diventato fantasma: da stanotte va svegliato anche lui. */
function newGhostsLine(state: GameState): string | null {
  const fallen = state.phase === 'mattina' ? morningDeaths(state) : [state.day?.eliminated, state.day?.heartbroken];
  const names = (state.ghosts ?? []).filter((id) => fallen.includes(id)).map((id) => nameOf(state, id));
  if (!names.length) return null;
  const secret = 'Non annunciarlo a tutti: chi sta con i lupi non lo diventa.';
  return names.length > 1
    ? `${listNames(names)} diventano fantasmi: dalla prossima notte aprono gli occhi quando chiami i fantasmi. ${secret}`
    : `${names[0]} diventa un fantasma: dalla prossima notte apre gli occhi quando chiami ${manyGhosts(state) ? 'i fantasmi' : 'il fantasma'}. ${secret}`;
}

/** Morti della notte, nell'ordine del tavolo: così l'ordine non rivela chi è morto per cosa. */
export function morningDeaths(state: GameState): string[] {
  const m = state.morning;
  if (!m) return [];
  const ids = [m.dead, m.seerDead, m.heartbroken].filter((x): x is string => !!x);
  return state.players.filter((p) => ids.includes(p.id)).map((p) => p.id);
}

/** «Anna», «Anna e Bruno», «Anna, Bruno e Carla». */
export const listNames = (names: string[]): string => names.join(', ').replace(/, ([^,]*)$/, ' e $1');

/** I ruoli in partita il cui sospetto vale per le monete: «cittadini, medium e gufo». */
export function suspectRolesText(count: (role: Role) => number, universe?: UniverseId): string {
  const roles = listNames(
    SUSPECT_ROLES.filter((r) => r === 'cittadino' || count(r)).map((r) =>
      r === 'cittadino' ? ROLES[r].plural.toLowerCase() : r === 'cupido' ? 'Cupido' : r,
    ),
  );
  return inUniverse(universe, roles);
}

/** Testo del mattino da leggere ad alta voce. */
export function morningLines(state: GameState): string[] {
  const m = state.morning;
  if (!m) return [];
  const deaths = morningDeaths(state).map((id) => nameOf(state, id));
  const lines = [
    deaths.length > 1
      ? `Buongiorno villaggio. Stanotte ci hanno lasciato ${listNames(deaths)}.`
      : deaths.length
        ? `Buongiorno villaggio. Stanotte ci ha lasciato ${deaths[0]}.`
        : 'Buongiorno villaggio. Stanotte non ci ha lasciato nessuno.',
  ];
  if (m.revived) lines.push(`Un miracolo: ${nameOf(state, m.revived)} è di nuovo tra noi.`);
  if (m.outcome === 'fiutato') lines.push('Il villaggio ha fiutato qualcosa.');
  else if (m.outcome === 'diviso') lines.push('Il villaggio è diviso.');
  else if (m.outcome === 'sparite') lines.push('Le monete sono sparite.');
  if (state.phase === 'fine') return lines;
  if (m.owl) lines.push(`Il gufo ha indicato ${nameOf(state, m.owl)}.`);
  if (m.gossip) {
    const [a, b] = m.gossip.pair.map((id) => nameOf(state, id));
    lines.push(`${capital(onCard(state.settings.universe, 'pettegola').the)} ha confrontato ${a} e ${b}: ${m.gossip.same ? 'stessa fazione' : 'fazioni diverse'}.`);
  }
  if (m.scared) lines.push(scaredLine(nameOf(state, m.scared)));
  if (m.penance) lines.push(penanceLine(nameOf(state, m.penance.id), m.penance.what));
  return lines;
}
