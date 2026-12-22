import { useState } from 'react';
import type { GameState, LogEntry } from '../../logic';
import { CAST, ROLES, ROLE_ORDER, nameOf, revivesLeft, roleInGame, visionsLeft, suggestedComposition } from '../../logic';
import { RoleCard } from '../art/RoleCard';
import { UniversePicker, useUniverse } from '../art/universe';
import { RoleList } from './Game';

/* ---------- Scheda Ruoli ---------- */

export function RolesScreen() {
  const [id, setId] = useState(useUniverse().id);
  return (
    <div className="screen">
      <h1 className="title">Ruoli</h1>
      <UniversePicker value={id} onChange={setId} />
      {ROLE_ORDER.map((r) => {
        const info = ROLES[r];
        return (
          <article key={r} className="role-card card-panel">
            <div className="role-head">
              <RoleCard role={r} width={110} universe={id} />
              <div>
                <h2>{CAST[r].name}</h2>
                <p className="role-who">{CAST[r].who}</p>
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
        );
      })}
    </div>
  );
}

/* ---------- Regolamento ---------- */

export function RulesScreen() {
  const c10 = suggestedComposition(10);
  const c14 = suggestedComposition(14);
  return (
    <div className="screen prose">
      <h1 className="title">Regolamento</h1>

      <h2>Lo spirito del gioco</h2>
      <p>
        In un villaggio medievale si nascondono alcuni lupi travestiti da cittadini. Di notte sbranano qualcuno, di
        giorno il villaggio discute e vota per eliminare chi ritiene un lupo. Il narratore non gioca: conduce la
        partita, chiama i ruoli e custodisce i segreti. I ruoli vengono distribuiti a carte coperte: il narratore li
        scopre nella prima notte, quando ogni ruolo apre gli occhi, e li segna nell’app. I sospetti della prima notte
        vengono contati alla fine della notte, quando si sa chi è cittadino.
      </p>

      <h2>I giocatori e i ruoli</h2>
      <p>
        Si gioca da 10 a 15 persone, narratore escluso. Il numero di lupi lo sceglie il narratore prima di
        cominciare: quelli suggeriti sono {c10.lupo} fino a 13 giocatori e {c14.lupo} con 14 o 15, ma si può giocare
        con più o meno lupi (sempre meno di tutti gli altri). Veggente, lupetto e tenente sono sempre uno ciascuno;
        tutti gli altri sono cittadini semplici. L’app controlla che la composizione sia esatta.
      </p>

      <h2>Ruoli facoltativi</h2>
      <p>
        Prima di distribuire le carte si possono aggiungere medium, gufo, puttana, criceto mannaro, indemoniato e
        mitomane; ognuno prende il posto di un cittadino. Con 10 giocatori se ne possono scegliere al massimo quattro,
        da 12 in su anche tutti.
      </p>
      <p>
        Il medium gioca con il villaggio: dalla seconda notte scopre se chi è uscito al voto il giorno prima era un
        lupo. Il lupetto trasformato e il mitomane diventato lupo risultano lupi, l’indemoniato no.
      </p>
      <p>
        La puttana gioca con il villaggio: due volte a partita, dalla seconda notte, può riportare in vita una persona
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
        il branco; se è il veggente diventa veggente, con due visioni sue; altrimenti resta un abitante senza poteri.
      </p>
      <p>
        Il gufo gioca con il villaggio: ogni notte, dopo il veggente, indica una persona che il giorno
        dopo va comunque al ballottaggio insieme al più votato (se il più votato è proprio quella persona, esce
        subito). Il narratore lo annuncia al mattino senza dire chi è il gufo.
      </p>
      <p>
        Il criceto mannaro gioca da solo. I lupi non possono ucciderlo: se lo scelgono, quella notte non muore
        nessuno. Se il veggente lo interroga risulta NO, ma muore a fine notte. Se è ancora vivo quando lupi o
        villaggio vincono, la vittoria è sua. Di notte non si sveglia; con le carte coperte apre gli occhi solo nella
        prima notte, per farsi riconoscere.
      </p>

      <h2>Universi</h2>
      <p>
        Prima di cominciare si sceglie l’ambientazione: Villaggio, Mitologia greca, Fiaba, Pirati o Giganti. Cambiano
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
        Il narratore dice «Buonanotte villaggio, chiudete gli occhi e tamburellate piano»: il tamburellare copre i
        rumori di chi si muove. Poi chiama tutti i vivi, in ordine casuale, a indicare un sospettato. Lo fanno tutti
        per non tradire il proprio ruolo, ma contano soltanto le indicazioni dei cittadini semplici.
      </p>
      <p>
        Poi si svegliano i lupi e scelgono una vittima, che non può essere un altro lupo. In alternativa, una sola
        volta a partita e solo se il villaggio possiede almeno una moneta, possono incrociare le braccia: quella notte
        non muore nessuno ma le monete del villaggio spariscono. Nelle notti dispari (1, 3, 5…) i lupi possono anche
        zittire una persona, chiunque sia, purché non sia già stata zittita: il silenzio si aggiunge all’uccisione o
        alle braccia incrociate. Una volta a partita possono infine posare una falsa traccia su un innocente vivo
        che non sia il veggente: se quella notte il veggente lo interroga, lo vedrà come lupo.
      </p>
      <p>
        Il tenente protegge una persona, anche se stesso, ma mai la stessa della notte precedente. Il lupetto viene
        chiamato ogni notte e il narratore gli fa SÌ se è appena stato trasformato o se è già lupo, NO altrimenti. Il
        veggente ha due visioni in tutta la partita, al massimo una per notte: quando vuole usarne una indica un nome e
        riceve SÌ o NO. Finite le visioni viene chiamato lo stesso. Infine il
        narratore fa il giro del tavolo e tocca sulla spalla chi è stato zittito.
      </p>
      <p>
        I ruoli morti vanno chiamati comunque: il narratore li chiama, aspetta qualche secondo e chiude, così nessuno
        capisce chi è uscito di scena.
      </p>

      <h2>Cosa succede all’alba</h2>
      <p>
        Se i lupi hanno incrociato le braccia non muore nessuno, le monete tornano a zero e quella notte non se ne
        guadagnano. Altrimenti si guarda la vittima: se è protetta dal tenente o ha lo scudo non succede nulla; se è
        il lupetto non ancora trasformato non muore ma diventa lupo, e dalla notte successiva si sveglia con il
        branco; in tutti gli altri casi muore.
      </p>
      <p>
        Poi si contano i sospetti dei cittadini semplici vivi all’inizio della notte, anche di chi è morto proprio
        quella notte. Se il più indicato è uno solo ed è un lupo, il villaggio guadagna una moneta (al massimo due).
        Se c’è parità al primo posto il villaggio è diviso e non guadagna nulla. Se il più indicato è innocente (e il
        lupetto trasformato quella stessa notte conta come innocente) o nessuno ha indicato, non si dice niente.
      </p>
      <p>
        Il narratore annuncia chi ci ha lasciato, oppure che non è morto nessuno, senza mai spiegare il motivo. Poi,
        a seconda dei casi, dice «Il villaggio ha fiutato qualcosa», «Il villaggio è diviso» o «Le monete sono
        sparite».
      </p>

      <h2>Le monete</h2>
      <p>
        Con due monete il tavolo decide a maggioranza un potere e il suo destinatario. Il doppio voto fa valere doppio
        il voto di quella persona nella votazione del giorno. Lo scudo la rende intoccabile la notte seguente: non può
        essere uccisa né trasformata. Se il tavolo è in parità si rimanda: le due monete restano fino al mattino dopo,
        senza aggiungerne altre. Dopo l’uso le monete tornano a zero.
      </p>

      <h2>Il giorno</h2>
      <p>
        Chi è stato zittito non può parlare né fare segni, ma vota. Il villaggio discute e poi vota: chi riceve più
        voti è eliminato. In caso di parità si rivota solo tra i pari; se la parità resta, quel giorno non esce
        nessuno. Dopo la votazione si controlla la vittoria, il silenzio e il doppio voto si azzerano e scende una
        nuova notte.
      </p>

      <h2>Taratura</h2>
      <p>
        Se dopo almeno dieci partite una squadra vince più del 70% delle volte, si può cambiare la regola del
        silenzio: solo due volte a partita se dominano i lupi, ogni notte se domina il villaggio. L’opzione si trova
        nelle impostazioni.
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
  const byNight = new Map<number, LogEntry[]>();
  for (const e of g.log) byNight.set(e.n, [...(byNight.get(e.n) ?? []), e]);
  const phaseLabel = { notte: 'Notte', mattina: 'Mattina', giorno: 'Giorno' } as const;
  return (
    <div className="screen">
      <h1 className="title">Riepilogo segreto</h1>
      <p className="warn">Contiene tutti i segreti: usa «copri schermo» se qualcuno guarda.</p>
      <h2>Giocatori</h2>
      <RoleList g={g} />
      <h2>Stato</h2>
      <ul className="facts">
        <li>Monete: {g.coins}{g.coinsHeld ? ' (rimandate)' : ''}</li>
        <li>
          Lupetto:{' '}
          {g.lupettoTransformedNight !== null ? `trasformato nella notte ${g.lupettoTransformedNight}` : 'non trasformato'}
        </li>
        <li>Ultimo protetto dal tenente: {g.lastProtected ? nameOf(g, g.lastProtected) : 'nessuno'}</li>
        <li>
          Già zittiti: {g.silencedEver.length ? g.silencedEver.map((id) => nameOf(g, id)).join(', ') : 'nessuno'}
        </li>
        <li>Zittito oggi: {g.silencedToday ? nameOf(g, g.silencedToday) : 'nessuno'}</li>
        <li>Doppio voto: {g.doubleVote ? nameOf(g, g.doubleVote) : 'nessuno'}</li>
        <li>Scudo: {g.shield ? nameOf(g, g.shield) : 'nessuno'}</li>
        <li>Braccia incrociate: {g.used.braccia ? 'usate' : 'disponibili'}</li>
        <li>Falsa traccia: {g.used.falsaTraccia ? 'usata' : 'disponibile'}</li>
        <li>Visioni del veggente rimaste: {visionsLeft(g)}</li>
        {g.mythoman === 'veggente' && <li>Visioni del mitomane rimaste: {visionsLeft(g, 'mitomane')}</li>}
        {roleInGame(g, 'puttana') && <li>Risurrezioni rimaste: {revivesLeft(g)}</li>}
        <li>
          Silenzio: {{ dispari: 'notti dispari', ogni: 'ogni notte', max2: 'massimo 2 volte' }[g.settings.silenceMode]} (usato{' '}
          {g.silenceCount} volte)
        </li>
      </ul>
      <h2>Registro</h2>
      {[...byNight.entries()].map(([n, entries]) => (
        <section key={n} className="log-night">
          <h3>Notte e giorno {n}</h3>
          <ul>
            {entries.map((e, i) => (
              <li key={i}>
                <span className="log-phase">{phaseLabel[e.phase]}</span> {e.text}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!g.log.length && <p className="muted">Il registro è ancora vuoto.</p>}
    </div>
  );
}
