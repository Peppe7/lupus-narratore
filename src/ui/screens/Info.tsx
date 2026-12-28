import { Chronicle } from '../Chronicle';
import { useState } from 'react';
import type { GameState } from '../../logic';
import {
  CAST,
  EXTRA_ROLES,
  MAX_GHOSTS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PENANCES,
  ROLE_ORDER,
  UNIVERSES,
  coinsOn,
  inUniverse,
  listNames,
  maxExtras,
  nameOf,
  onCard,
  revivesLeft,
  roleInGame,
  roleInfo,
} from '../../logic';
import { RoleCard } from '../art/RoleCard';
import { UniversePicker, useUniverse, Worded } from '../art/universe';
import { RoleList } from './Game';

/* ---------- Scheda Ruoli ---------- */

export function RolesScreen({ coins = true }: { coins?: boolean }) {
  const [id, setId] = useState(useUniverse().id);
  const [role, setRole] = useState(ROLE_ORDER[0]);
  const info = roleInfo(role, coins, id);
  const character = UNIVERSES[id].characters?.[role];
  return (
    <div className="screen">
      <h1 className="title">Ruoli</h1>
      <UniversePicker value={id} onChange={setId} />
      <div className="role-picker" role="group" aria-label="Scegli una carta">
        {ROLE_ORDER.map(r => (
          <button key={r} aria-label={onCard(id, r).name} aria-pressed={role === r} onClick={() => setRole(r)}>
            <RoleCard role={r} width={78} universe={id} />
          </button>
        ))}
      </div>
      <article key={role + id} aria-live="polite" className="role-card card-panel">
        <div className="role-head">
          <RoleCard role={role} width={190} universe={id} />
          <div>
            <h2>{onCard(id, role).name}</h2>
            {character && <p><strong>{character.name}</strong></p>}
            <p className="role-who">{character?.who ?? CAST[role].who}</p>
            <p className="muted">
              Squadra: <strong>{info.team === 'lupi' ? 'lupi' : info.team === 'villaggio' ? 'villaggio' : 'gioca da solo'}</strong>
              {info.optional && ' · facoltativo'}
            </p>
            <p>{info.power}</p>
          </div>
        </div>
        <h3>Limiti</h3>
        <ul>
          {info.limits.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        {info.special.length > 0 && (
          <>
            <h3>Casi particolari</h3>
            <ul>
              {info.special.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </>
        )}
      </article>
    </div>
  );
}

/* ---------- Regolamento ---------- */

export function RulesScreen({ coins = true }: { coins?: boolean }) {
  const all = EXTRA_ROLES.length;
  return (
    <Worded className="screen prose">
      <h1 className="title">Regolamento</h1>
      {!coins && (
        <p className="callout">
          Monete spente: non valgono le regole su sospetti, monete, doppio voto, scudo e braccia incrociate.
        </p>
      )}

      <ol className="quick-start">
        <li><strong>Distribuite le carte</strong>Al tavolo, una persona guida il gioco dal telefono. Online, condividete il codice e scegliete chi narra: una persona da lontano, una persona al tavolo con voi o l’app.</li>
        <li><strong>Di notte</strong>Tenete segreto il vostro ruolo. Quando venite chiamati, fate la vostra scelta. I lupi decidono insieme chi attaccare.</li>
        <li><strong>Di giorno</strong>Discutete e votate. Serve più della metà dei voti disponibili per eliminare qualcuno. Online usate una chiamata di gruppo per parlarvi.</li>
      </ol>
      <h2>Lo spirito del gioco</h2>
      <p>
        In un villaggio medievale si nascondono alcuni lupi travestiti da cittadini. Di notte sbranano qualcuno, di
        giorno il villaggio discute e vota per eliminare chi ritiene un lupo. Il narratore non gioca: conduce la
        partita, chiama i ruoli e custodisce i segreti. I ruoli vengono distribuiti a carte coperte: il narratore li
        scopre nella prima notte, quando ogni ruolo apre gli occhi, e li segna nell’app. I sospetti della prima notte
        vengono contati alla fine della notte, quando si conoscono i ruoli.
      </p>

      <h2>I giocatori e i ruoli</h2>
      <p>
        Si gioca da {MIN_PLAYERS} a {MAX_PLAYERS} persone, narratore escluso. In {MIN_PLAYERS} ci stanno un lupo, il veggente e il
        tenente, ma in pochi la partita può finire già alla prima alba. Il numero di lupi lo sceglie il narratore prima
        di cominciare: quelli suggeriti sono uno fino a 7 giocatori, due da 8 a 13, tre da 14 a 19 e così via, uno in più
        ogni sei. Si può giocare con più o meno lupi, sempre meno di tutti gli altri. Veggente e tenente sono sempre uno
        ciascuno; finiti i ruoli, tutti gli altri sono cittadini semplici. L’app controlla che la composizione sia esatta.
      </p>

      <h2>Ruoli facoltativi</h2>
      <p>
        Prima di distribuire le carte si possono aggiungere {listNames(EXTRA_ROLES.map((r) => (r === 'cupido' ? CAST[r].name : CAST[r].name.toLowerCase())))}.
        Ognuno prende il posto di un cittadino. Con 10 giocatori e 2 lupi puoi sceglierne fino a {maxExtras(10, 2)}; per
        averli tutti e {all} bisogna essere almeno in {all + 3}. All’inizio è meglio aggiungerne pochi alla volta.
      </p>
      <p>
        Il lupetto gioca con il villaggio finché i lupi non lo attaccano: allora non muore, diventa un lupo e dalla notte
        dopo si sveglia con il branco. Le regole che lo nominano valgono solo se è in partita.
      </p>
      <p>
        Il medium gioca con il villaggio: dalla seconda notte scopre se chi è uscito al voto il giorno prima era un
        lupo. Il lupetto trasformato e il mitomane diventato lupo risultano lupi, l’indemoniato no.
      </p>
      <p>
        La guaritrice gioca con il villaggio: due volte a partita, dalla seconda notte, può riportare in vita una persona
        che la sera era già fuori, al massimo una per notte e mai se stessa. Chi torna riprende il suo ruolo; al
        mattino si annuncia solo il nome. Per questo, finché può ancora farlo, chi è fuori non deve scoprire i ruoli
        degli altri.
      </p>
      <p>
        L’indemoniato è un umano che vince con i lupi, senza sapere chi sono. Per veggente e medium non è un lupo e nel
        conto dei vivi vale come un abitante qualsiasi.
      </p>
      <p>
        Il mitomane nella prima notte sceglie chi imitare. Se è un lupo diventa lupo e dalla notte dopo si sveglia con
        il branco; se è il veggente diventa veggente e dalla notte dopo interroga una persona a notte; altrimenti resta un abitante senza poteri.
      </p>
      <p>
        Il Gufo gioca con il villaggio. Ogni notte indica una persona. Se è ancora viva al mattino,
        il narratore ne annuncia il nome senza rivelare il Gufo. Se riceve la maggioranza assoluta esce subito.
        Altrimenti va al ballottaggio con chi è in testa, anche se un altro ha già la maggioranza.
        Se tutti si astengono, il villaggio vota solo sull’indicato e chi vuole salvarlo si astiene.
      </p>
      <p>
        Il criceto mannaro gioca da solo. I lupi non possono ucciderlo: se lo scelgono, non sbranano
        nessuno. Se il veggente lo interroga risulta NO salvo falsa traccia e muore a fine notte salvo protezione del tenente. Se è ancora vivo quando lupi o
        villaggio vincono, la vittoria è sua. Di notte non si sveglia; con le carte coperte apre gli occhi solo nella
        prima notte, per farsi riconoscere.
      </p>

      <h3>Burattinaio</h3>
      <p>
        Gioca con il villaggio. Ogni notte indica una persona, mai se stesso, e l’app estrae la penitenza che dovrà fare il
        giorno dopo, per tutta la discussione. Al mattino il narratore dice a tutti chi la fa e quale, ma non chi è il
        burattinaio. Se la persona scelta muore nella notte, la penitenza si perde. Le penitenze possibili sono:{' '}
        {PENANCES.join('; ')}.
      </p>
      <h3>Pettegola</h3>
      <p>
        Gioca con il villaggio. Ogni notte indica un’altra persona, mai quella della notte prima. La prima notte non
        succede altro; dalla seconda il nome nuovo si confronta con quello della notte precedente, e al mattino il narratore
        dice a tutti i due nomi e se stanno nella stessa fazione. Le fazioni sono lupi (con indemoniato e truccavoti),
        villaggio, criceto mannaro e scemo del villaggio. Le trasformazioni e i cambi di potere valgono dall’alba. Per il confronto conta la fazione di inizio notte. Il
        confronto si annuncia anche se nella notte muore una delle due persone, o la pettegola.
      </p>
      <h3>Fantasma</h3>
      <p>
        Gioca con il villaggio e continua anche dopo essere uscito. Ogni notte, da vivo o da morto, indica una persona viva da
        spaventare: al mattino il narratore lo annuncia e per quel giorno quella persona non vota, nemmeno al ballottaggio.
        Può parlare, può essere votata e sceglie ancora sulle monete. Chi non vota non si conta nella maggioranza. In partita
        possono esserci fino a {MAX_GHOSTS} fantasmi: si svegliano insieme e indicano una persona sola, mai un altro fantasma.
        Da morto il fantasma non parla e non scopre i ruoli degli altri.
      </p>
      <h3>Cupido</h3>
      <p>
        Gioca con il villaggio. Una volta sola, nella notte che preferisce, lega due persone diverse da lui. I due scoprono di
        essere stati frecciati, ma non da chi né con chi: online lo leggono sulla loro carta, con le carte vere il narratore
        li tocca sulla spalla mentre tutti dormono. Se uno dei due muore, di notte o al voto, muore anche l’altro, e né il
        tenente né lo scudo possono evitarlo. Il legame non cambia le squadre e finisce con la morte dei due.
      </p>
      <h3>Scemo del villaggio</h3>
      <p>
        Se esce al voto si gioca la notte successiva. Se all’alba è ancora morto, vince da solo e la partita finisce.
        Se la guaritrice lo riporta in vita, valgono le normali condizioni di vittoria. Se invece muore di notte, o per il legame di Cupido, ha
        perso. Di notte non si sveglia; con le carte coperte apre gli occhi solo nella prima notte, per farsi riconoscere.
      </p>
      <h3>Truccavoti</h3>
      <p>
        Vince con i lupi, ma non è un lupo: per veggente e medium risulta NO, e lui e i lupi non si conoscono. Una volta sola,
        di notte, sceglie due persone. Quando si trovano insieme al ballottaggio, i voti dell’una passano all’altra: se finisce
        25 a 0, esce chi aveva zero voti. Il narratore svela lo scambio solo dopo il voto. Se i due non arrivano mai insieme al
        ballottaggio, il trucco resta inutilizzato. Una risurrezione non lo annulla.
      </p>

      <h2>Quando i ruoli si incontrano</h2>
      <ul>
        <li>Anche lo scemo eliminato per lo scambio del truccavoti deve restare fuori fino all’alba per vincere.</li>
        <li>Se al voto esce uno dei due legati da Cupido, muore anche l’altro. Se l’altro è lo scemo, non vince.</li>
        <li>Se i lupi attaccano un frecciato protetto dal tenente o con lo scudo, non muore nessuno dei due.</li>
        <li>Il lupetto attaccato si trasforma e non muore: il suo legame resta.</li>
        <li>Se muore per lo sguardo del veggente, il criceto porta con sé la persona a cui è legato.</li>
        <li>Chi è spaventato non vota neanche se il burattinaio gli ha dato una penitenza o i voti sono truccati.</li>
        <li>Il doppio voto non si può dare a chi quel giorno è spaventato. Con lo scambio si spostano anche i voti doppi.</li>
        <li>Chi è indicato dal gufo può finire al ballottaggio anche se è spaventato, e lì il truccavoti vale come sempre.</li>
        <li>Chi torna in vita grazie alla guaritrice non è più legato, ma se era il fantasma, Cupido o il truccavoti riprende il suo ruolo; i poteri già usati non tornano.</li>
        <li>Il mitomane che imita uno di questi ruoli non ne prende i poteri.</li>
      </ul>

      <h2>Universi</h2>
      <p>
        Prima di cominciare si sceglie l’ambientazione: Villaggio, Harry Potter o One Piece. Cambiano
        illustrazioni, luoghi e frasi del narratore; regole, poteri e frasi delle monete restano gli stessi. Anche i ruoli si chiamano
        sempre allo stesso modo, tranne due in Harry Potter: lì ci sono il babbano e il pettegolo.
      </p>

      <h2>Come si vince</h2>
      <p>
        Il villaggio vince quando non resta vivo nessun lupo. Attenzione: il lupetto che non è stato trasformato non è
        un lupo. I lupi vincono quando i lupi vivi, compreso il lupetto trasformato, sono almeno quanti tutti gli altri
        vivi. La vittoria si controlla dopo ogni mattina e dopo ogni votazione.
      </p>
      <p>
        Il criceto vivo sottrae la vittoria ai lupi o al villaggio. Ha precedenza lo scemo eliminato al voto che resta morto fino all’alba successiva.
      </p>

      <h2>La notte</h2>
      <p>
        Il narratore dice «Buonanotte villaggio, chiudete gli occhi». Poi chiama tutti i vivi, in ordine casuale, a indicare un sospettato. Lo fanno tutti
        per non tradire il proprio ruolo, ma contano soltanto le indicazioni di cittadini, medium, gufo, guaritrice, burattinaio,
        pettegola, fantasma e Cupido.
      </p>
      <p>
        Poi si svegliano i lupi e scelgono una vittima, che non può essere un altro lupo. In alternativa, una sola
        volta a partita e solo se il villaggio possiede almeno una moneta, possono incrociare le braccia: quella notte
        non sbranano nessuno ma le monete del villaggio spariscono. Una volta a partita possono anche posare una falsa traccia su un innocente vivo
        per farlo apparire come lupo a chi lo interroga quella notte. Sul veggente stesso la traccia si consuma senza effetto.
      </p>
      <p>
        Il tenente protegge una persona, anche se stesso, ma mai la stessa della notte precedente. Il lupetto viene
        chiamato ogni notte e il narratore gli fa SÌ se è appena stato trasformato o se è già lupo, NO altrimenti. Il
        veggente indica un nome ogni notte e riceve SÌ o NO. Quando un ruolo ha finito, il narratore gli dà la buonanotte.
      </p>
      <p>
        I ruoli morti vanno chiamati comunque: il narratore li chiama, aspetta qualche secondo e chiude, così nessuno
        capisce chi è uscito di scena. Solo il fantasma sceglie davvero anche da morto. Cupido e truccavoti si chiamano ogni
        notte anche dopo aver usato il loro potere.
      </p>

      <h2>Cosa succede all’alba</h2>
      <p>
        Se i lupi hanno incrociato le braccia non sbranano nessuno, le monete tornano a zero e quella notte non se ne
        guadagnano. Altrimenti si guarda la vittima: se è protetta dal tenente o ha lo scudo non succede nulla; se è
        il lupetto non ancora trasformato non muore ma diventa lupo, e dalla notte successiva si sveglia con il
        branco. Il criceto sopravvive al morso, ma se viene visto dal veggente muore anche con lo scudo. Il tenente può salvarlo anche dallo sguardo del mitomane veggente. Negli altri casi la vittima muore.
      </p>
      <p>
        Se muore uno dei due legati da Cupido, muore anche l’altro.
      </p>
      <p>
        Poi si contano i sospetti di chi vale per le monete ed era vivo all’inizio della notte, anche di chi è morto proprio
        quella notte. Se il più indicato è uno solo ed è un lupo, il villaggio guadagna una moneta (al massimo due).
        Se c’è parità al primo posto il villaggio è diviso e non guadagna nulla. Se il più indicato è innocente (e il
        lupetto trasformato quella stessa notte conta come innocente) o nessuno ha indicato, non si dice niente.
      </p>
      <p>
        Il narratore annuncia chi ci ha lasciato, oppure che non è morto nessuno, senza mai spiegare il motivo. Poi,
        a seconda dei casi, dice «Il villaggio ha fiutato qualcosa», «Il villaggio è diviso» o «Le monete sono
        sparite». Alla fine annuncia l’indicato dal gufo, il confronto della pettegola, chi è spaventato dal fantasma e la
        penitenza del burattinaio.
      </p>

      <h2>La maggioranza assoluta</h2>
      <p>
        Per le monete e le eliminazioni servono più della metà dei voti disponibili. Con 10 voti ne servono
        6, con 9 ne servono 5. Astenersi non abbassa la soglia. Se nessuno la raggiunge, si rivota una sola
        volta fra i due più votati, includendo i pari merito. Se c’è un solo nome si vota per confermarlo.
        Senza voti si chiude subito, salvo l’indicazione del Gufo. Chi è spaventato dal fantasma non vota e non si conta.
      </p>

      <h2>Le monete</h2>
      <p>
        Si possono togliere prima di distribuire le carte. Senza monete la notte comincia dai lupi: non ci sono sospetti da
        indicare, doppio voto, scudo né braccia incrociate, e i cittadini dormono fino al mattino. Il resto non cambia.
      </p>
      <p>
        Con due monete si sceglie prima il potere e poi chi lo riceve. Ogni scelta richiede la maggioranza
        assoluta dei vivi. Se la maggioranza decide di rimandare o manca dopo un ballottaggio, le due monete
        restano fino al mattino successivo. Il doppio voto vale in entrambi i turni di eliminazione del giorno.
        Lo scudo impedisce l’uccisione e la trasformazione da parte dei lupi per la notte seguente.
        Dopo l’uso le monete tornano a zero.
      </p>

      <h2>Il giorno</h2>
      <p>
        Il villaggio discute e poi vota. Chi riceve la maggioranza assoluta è eliminato, salvo l’intervento del Gufo.
        Il doppio voto conta due volte anche nel calcolo della soglia. Se manca la maggioranza al ballottaggio non
        esce nessuno. Se al ballottaggio ci sono i due scelti dal truccavoti, i loro voti si scambiano prima di decidere chi esce.
        Dopo la votazione si controlla la vittoria, il doppio voto si azzera e scende una nuova notte.
      </p>

      <h2>Taratura</h2>
      <p>
        Se dopo almeno dieci partite una squadra vince più del 70% delle volte, si può cambiare il numero di
        lupi: uno in meno se dominano loro, uno in più se domina il villaggio.
      </p>
    </Worded>
  );
}

/* ---------- Riepilogo segreto ---------- */

export function SummaryScreen({ game }: { game: GameState | null }) {
  if (!game) {
    return (
      <div className="screen">
        <h1 className="title">Riepilogo</h1>
        <p className="muted">Nessuna partita in corso.</p>
      </div>
    );
  }
  const g = game;
  const coins = coinsOn(g);
  const lastGossip = inUniverse(g.settings.universe, 'Ultima persona indicata dalla pettegola');
  return (
    <div className="screen">
      <h1 className="title">Riepilogo segreto</h1>
      <p className="warn">Contiene tutti i segreti: usa «copri schermo» se qualcuno guarda.</p>
      <h2>Giocatori</h2>
      <RoleList g={g} />
      <h2>Stato</h2>
      <ul className="facts">
        <li>Monete: {coins ? `${g.coins}${g.coinsHeld ? ' (rimandate)' : ''}` : 'non si usano'}</li>
        {roleInGame(g, 'lupetto') && (
          <li>
            Lupetto:{' '}
            {g.lupettoTransformedNight !== null ? `trasformato nella notte ${g.lupettoTransformedNight}` : 'non trasformato'}
          </li>
        )}
        <li>Ultimo protetto dal tenente: {g.lastProtected ? nameOf(g, g.lastProtected) : 'nessuno'}</li>
        {coins && (
          <>
            <li>Doppio voto: {g.doubleVote ? nameOf(g, g.doubleVote) : 'nessuno'}</li>
            <li>Scudo: {g.shield ? nameOf(g, g.shield) : 'nessuno'}</li>
            <li>Braccia incrociate: {g.used.braccia ? 'usate' : 'disponibili'}</li>
          </>
        )}
        <li>Falsa traccia: {g.used.falsaTraccia ? 'usata' : 'disponibile'}</li>
        {roleInGame(g, 'guaritrice') && <li>Risurrezioni rimaste: {revivesLeft(g)}</li>}
        {roleInGame(g, 'pettegola') && <li>{lastGossip}: {g.lastGossip ? nameOf(g, g.lastGossip) : 'nessuna'}</li>}
        {roleInGame(g, 'cupido') && <li>Legati da Cupido: {g.lovers ? listNames(g.lovers.map((id) => nameOf(g, id))) : g.used.cupido ? 'nessuno, legame finito' : 'nessuno'}</li>}
        {roleInGame(g, 'truccavoti') && <li>Scelti dal truccavoti: {g.rigged ? listNames(g.rigged.map((id) => nameOf(g, id))) : g.used.truccavoti ? 'nessuno, trucco finito' : 'nessuno'}</li>}
        {g.fool && <li>Scemo del villaggio: ha vinto</li>}
      </ul>
      <h2>Cronaca</h2>
      <Chronicle log={g.log} universe={g.settings.universe} />
    </div>
  );
}
