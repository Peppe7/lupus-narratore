import { Chronicle } from '../Chronicle';
import { useState } from 'react';
import type { GameState } from '../../logic';
import { CAST, EXTRA_ROLES, MAX_PLAYERS, MIN_PLAYERS, ROLES, ROLE_ORDER, UNIVERSES, nameOf, revivesLeft, roleInGame, suggestedComposition } from '../../logic';
import { RoleCard } from '../art/RoleCard';
import { UniversePicker, useUniverse } from '../art/universe';
import { RoleList } from './Game';

/* ---------- Scheda Ruoli ---------- */

export function RolesScreen() {
  const [id, setId] = useState(useUniverse().id);
  const [role, setRole] = useState(ROLE_ORDER[0]);
  const info = ROLES[role];
  const character = UNIVERSES[id].characters?.[role];
  return (
    <div className="screen">
      <h1 className="title">Ruoli</h1>
      <UniversePicker value={id} onChange={setId} />
      <div className="role-picker" role="group" aria-label="Scegli una carta">
        {ROLE_ORDER.map(r => (
          <button key={r} aria-label={CAST[r].name} aria-pressed={role === r} onClick={() => setRole(r)}>
            <RoleCard role={r} width={78} universe={id} />
          </button>
        ))}
      </div>
      <article key={role + id} aria-live="polite" className="role-card card-panel">
        <div className="role-head">
          <RoleCard role={role} width={190} universe={id} />
          <div>
            <h2>{CAST[role].name}</h2>
            {character && <p><strong>{character.name}</strong></p>}
            <p className="role-who">{(character ?? CAST[role]).who}</p>
            <p className="muted">
              Squadra: <strong>{info.team === 'lupi' ? 'lupi' : info.team === 'criceto' ? 'gioca da solo' : 'villaggio'}</strong>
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
        <h3>Casi particolari</h3>
        <ul>
          {info.special.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </article>
    </div>
  );
}

/* ---------- Regolamento ---------- */

export function RulesScreen() {
  const c10 = suggestedComposition(10);
  return (
    <div className="screen prose">
      <h1 className="title">Regolamento</h1>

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
        Prima di distribuire le carte si possono aggiungere lupetto, medium, gufo, guaritrice, criceto mannaro,
        indemoniato e mitomane; ognuno prende il posto di un cittadino. Con 10 giocatori e 2 lupi puoi sceglierne fino
        a {c10.cittadino}, con 10 giocatori e un solo lupo puoi usarli tutti e {EXTRA_ROLES.length}.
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
        nessuno. Se il veggente lo interroga risulta NO salvo falsa traccia e muore a fine notte. Se è ancora vivo quando lupi o
        villaggio vincono, la vittoria è sua. Di notte non si sveglia; con le carte coperte apre gli occhi solo nella
        prima notte, per farsi riconoscere.
      </p>

      <h2>Universi</h2>
      <p>
        Prima di cominciare si sceglie l’ambientazione: Villaggio, Mitologia greca, Harry Potter o One Piece. Cambiano
        illustrazioni, luoghi e frasi del narratore. Nomi dei ruoli, regole, poteri e frasi delle monete restano gli stessi.
      </p>

      <h2>Come si vince</h2>
      <p>
        Il villaggio vince quando non resta vivo nessun lupo. Attenzione: il lupetto che non è stato trasformato non è
        un lupo. I lupi vincono quando i lupi vivi, compreso il lupetto trasformato, sono almeno quanti tutti gli altri
        vivi. La vittoria si controlla dopo ogni mattina e dopo ogni votazione.
      </p>

      <h2>La notte</h2>
      <p>
        Il narratore dice «Buonanotte villaggio, chiudete gli occhi». Poi chiama tutti i vivi, in ordine casuale, a indicare un sospettato. Lo fanno tutti
        per non tradire il proprio ruolo, ma contano soltanto le indicazioni di cittadini, medium, gufo e guaritrice.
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
        capisce chi è uscito di scena.
      </p>

      <h2>Cosa succede all’alba</h2>
      <p>
        Se i lupi hanno incrociato le braccia non sbranano nessuno, le monete tornano a zero e quella notte non se ne
        guadagnano. Altrimenti si guarda la vittima: se è protetta dal tenente o ha lo scudo non succede nulla; se è
        il lupetto non ancora trasformato non muore ma diventa lupo, e dalla notte successiva si sveglia con il
        branco. Il criceto sopravvive al morso, ma se viene visto dal veggente muore anche con lo scudo o la protezione del tenente. Negli altri casi la vittima muore.
      </p>
      <p>
        Poi si contano i sospetti di cittadini, medium, gufo e guaritrice vivi all’inizio della notte, anche di chi è morto proprio
        quella notte. Se il più indicato è uno solo ed è un lupo, il villaggio guadagna una moneta (al massimo due).
        Se c’è parità al primo posto il villaggio è diviso e non guadagna nulla. Se il più indicato è innocente (e il
        lupetto trasformato quella stessa notte conta come innocente) o nessuno ha indicato, non si dice niente.
      </p>
      <p>
        Il narratore annuncia chi ci ha lasciato, oppure che non è morto nessuno, senza mai spiegare il motivo. Poi,
        a seconda dei casi, dice «Il villaggio ha fiutato qualcosa», «Il villaggio è diviso» o «Le monete sono
        sparite».
      </p>

      <h2>La maggioranza assoluta</h2>
      <p>
        Per le monete e le eliminazioni servono più della metà dei voti disponibili. Con 10 voti ne servono
        6, con 9 ne servono 5. Astenersi non abbassa la soglia. Se nessuno la raggiunge, si rivota una sola
        volta fra i due più votati, includendo i pari merito. Se c’è un solo nome si vota per confermarlo.
        Senza voti si chiude subito, salvo l’indicazione del Gufo.
      </p>

      <h2>Le monete</h2>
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
        esce nessuno. Dopo la votazione si controlla la vittoria, il doppio voto si azzera e scende una nuova notte.
      </p>

      <h2>Taratura</h2>
      <p>
        Se dopo almeno dieci partite una squadra vince più del 70% delle volte, si può cambiare il numero di
        lupi: uno in meno se dominano loro, uno in più se domina il villaggio.
      </p>
    </div>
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
  return (
    <div className="screen">
      <h1 className="title">Riepilogo segreto</h1>
      <p className="warn">Contiene tutti i segreti: usa «copri schermo» se qualcuno guarda.</p>
      <h2>Giocatori</h2>
      <RoleList g={g} />
      <h2>Stato</h2>
      <ul className="facts">
        <li>Monete: {g.coins}{g.coinsHeld ? ' (rimandate)' : ''}</li>
        {roleInGame(g, 'lupetto') && (
          <li>
            Lupetto:{' '}
            {g.lupettoTransformedNight !== null ? `trasformato nella notte ${g.lupettoTransformedNight}` : 'non trasformato'}
          </li>
        )}
        <li>Ultimo protetto dal tenente: {g.lastProtected ? nameOf(g, g.lastProtected) : 'nessuno'}</li>
        <li>Doppio voto: {g.doubleVote ? nameOf(g, g.doubleVote) : 'nessuno'}</li>
        <li>Scudo: {g.shield ? nameOf(g, g.shield) : 'nessuno'}</li>
        <li>Braccia incrociate: {g.used.braccia ? 'usate' : 'disponibili'}</li>
        <li>Falsa traccia: {g.used.falsaTraccia ? 'usata' : 'disponibile'}</li>
        {roleInGame(g, 'guaritrice') && <li>Risurrezioni rimaste: {revivesLeft(g)}</li>}
      </ul>
      <h2>Cronaca</h2>
      <Chronicle log={g.log} />
    </div>
  );
}
