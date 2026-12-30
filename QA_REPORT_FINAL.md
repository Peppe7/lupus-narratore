# Lupus in Fabula: report finale di QA

Commit di partenza: `48b5df74e3961784c19cc30dd21921bcb49af6f5` (nessuna modifica successiva all'audit, albero pulito).
Branch di lavoro: `claude/kind-lamport-w8k0ci`. Nessun deploy, nessuna pull request, nessuno stress test sul sito pubblico.

Gli allegati citati nell'incarico (`REPORT.md`, `Prove-Lupus.zip`) non erano disponibili: ogni segnalazione è stata verificata da
zero sul codice.

Nel testo, **riprodotto** significa visto accadere eseguendo il codice originale.

---

## 1. Verdetto: GO CON RISERVE

Il software è pronto. Le riserve sono tre, e la prima va chiusa **prima** della pubblicazione.

1. **Brani protetti da copyright (bloccante per un lancio pubblico, decisione tua).**
   `public/sounds/harrypotter-giorno.m4a` e `harrypotter-notte.m4a` riportano nei propri metadati «Hedwig's Theme» e «Prologue»,
   John Williams, colonna sonora originale del film, con l'indirizzo YouTube di provenienza. Di `onepiece-giorno`, `onepiece-notte`,
   `harrypotter-attesa` e `onepiece-attesa` non è annotata l'origine. Anche i nomi e i personaggi di Harry Potter e One Piece usati
   nelle carte sono di terzi. Non ho rimosso nulla, come da incarico.
2. **Nessun dispositivo fisico provato.** Tutto è stato verificato in Chromium. Safari su iPhone può comportarsi in modo diverso
   proprio su audio, blocco schermo e app installata.
3. **Nessuna misura su Cloudflare reale.** Tempi e traffico vengono dal server locale (`wrangler dev`).

Perché non NO-GO, con le prove:

| Criterio | Prova |
| --- | --- |
| 16 segnalazioni | 16 affrontate: 15 corrette nel codice, 1 (B5) risultata comportamento voluto e corretta nei testi |
| Suite automatica | 500 test su 500 (313 originali + 187 nuovi) |
| Build | entrambe riuscite |
| Motore | 28.000 partite casuali con regole ricontrollate a ogni mossa: 0 fallite, 0 stalli |
| Stanze con bot | 2.500 partite simulate: 0 stalli |
| Rete vera, da 3 a 30 persone | partite complete senza errori, senza stati divergenti e senza informazioni a chi non deve averle |
| Stanze già avviate | 5 iniziate sul server originale e finite sul nuovo: nessuna differenza in nessuna delle 50 viste |
| Schermate | 4.068 viste nei tre universi: 0 problemi nell'ultimo giro |

Questo non equivale a dire che l'app sia priva di bug: vuol dire che non ne sono rimasti di noti fra quelli correggibili senza una
tua decisione (vedi §8).

---

## 2. I 16 bug originali

| Id | Severità | Sull'originale | Causa | Correzione | File principali | Test di regressione | Esito |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **C1** Schermata bianca senza storage | Critica | Riprodotto (11 casi su 34) | `localStorage` letto e scritto senza protezione, anche al caricamento dei moduli; salvataggi rovinati passati alle schermate | Un solo accesso protetto con copia in memoria; controllo della forma dei salvataggi; schermata di errore al posto del bianco | `ui/safeStorage.ts`, `logic/playable.ts`, `ui/storage.ts`, `site/Crash.tsx`, `main.tsx`, `site/main.tsx`, `owner.ts`, `maintenance.ts` | `archivio.test.ts`, `qa/archivio.mjs` | Corretto |
| **A1** Voto contato anche al ballottaggio | Alta | Riprodotto sul server originale | Il messaggio non diceva a quale scrutinio apparteneva | Ogni scelta porta l'identificativo del momento, generato dal server (partita, giorno, tipo, turno); fuori momento viene ignorata e chi l'ha mandata riceve lo stato aggiornato | `online/protocol.ts`, `online/room.ts`, `worker/index.ts`, `OnlineApp.tsx` | `doppioni.test.ts` (18), `qa/tavoli.mjs` | Corretto |
| **A2** Doppio tocco salta la discussione | Alta | Riprodotto sul server originale | `next` del Narratore Remoto senza riferimento al momento; «Sono pronto» era un interruttore | Stesso identificativo su `next`; «Sono pronto» dice esplicitamente sì o no | come A1, più `ui/hooks.ts`, `TableNarrator.tsx` | `doppioni.test.ts` | Corretto |
| **A3** Finestra degli assenti tagliata | Alta | Riprodotto | Finestra senza altezza massima né scorrimento | Il contenuto scorre, i pulsanti restano sempre in vista | `Sheet.tsx`, `online.css` | `qa/schermate.mjs`, `qa/interfaccia-online.mjs` | Corretto |
| **A4** Vittoria alla prima alba | Alta | Riprodotto (8 combinazioni su 16) | `maxWolves` non contava la morte del Criceto Mannaro né le combinazioni con Cupido, Lupetto e Mitomane | Limite ricalcolato sulla prima notte peggiore. La condizione di vittoria è invariata; le vecchie partite mantengono i loro lupi | `logic/setup.ts`, `logic/rules.ts`, `App.tsx` | `prima-alba.test.ts` (23): confronto con tutte le prime notti possibili | Corretto |
| **M1** Timer dopo l'abbandono | Media | Riprodotto | L'abbandono non cancellava timer, rintocchi e chiave salvata | Pulizia completa ad abbandono e nuova partita | `ui/timer.ts`, `App.tsx` | `timer.test.ts`, `qa/assistente.mjs` | Corretto |
| **M2** Senza grilli tace la musica | Media | Riprodotto (3 casi su 8) | `Promise.all` su brano e grilli | Caricamenti indipendenti, con gli stessi controlli contro le partenze in ritardo | `ui/sounds.ts` | `suoni.test.ts` (8), `qa/audio.mjs` | Corretto |
| **M3** Traffico nelle votazioni | Media | Riprodotto e misurato | Vista intera ricostruita e inviata a tutti a ogni voto | Conferma immediata a chi vota; per gli altri i conteggi arrivano raggruppati (80 ms) e solo come differenze rispetto alla **propria** vista | `online/patch.ts`, `worker/index.ts`, `connection.ts` | `aggiornamenti.test.ts` (11), `segretezza.test.ts`, `qa/rete.mjs` | Corretto (§5) |
| **M4** Ballottaggio con troppi nomi | Media | Riprodotto | Elenco completo nella frase del narratore, prima dei pulsanti | Oltre 5 nomi: frase breve («Ballottaggio: i nomi sono sullo schermo.», con registrazione propria) ed elenco apribile | `online/narration.ts`, `ui/NameList.tsx`, `Game.tsx`, `OnlineApp.tsx`, `online/voce/` | `voce.test.ts` (esistente), `qa/schermate.mjs` | Corretto |
| **M5** La migrazione cambia i nomi | Media | Riprodotto (4 casi su 5) | Sostituzione di testo su tutto il salvataggio | La migrazione tocca solo i campi che contengono ruoli | `logic/renamed.ts` | `nomi-vecchi.test.ts` (5) | Corretto |
| **M6** Uscita non confermata | Media | Riprodotto (5 controlli falliti) | L'app mostrava «uscito» senza attendere il server | Si esce alla conferma; se manca, lo si dice e si può riprovare o restare | `connection.ts`, `OnlineApp.tsx`, `worker/index.ts`, `protocol.ts` | `aggiornamenti.test.ts`, `qa/uscita.mjs` | Corretto |
| **B1** Nomi tagliati su desktop | Bassa | Riprodotto | Una riga sola con puntini | Il nome va a capo per intero | `online.css`, `styles.css` | `qa/schermate.mjs` | Corretto |
| **B2** Chat dei lupi oltre 60 messaggi | Bassa | Riprodotto (4 controlli falliti) | Lo scorrimento dipendeva dal numero di messaggi, fermo a 60 | Messaggi numerati | `room.ts`, `protocol.ts`, `OnlineApp.tsx` | `chat.test.ts` (4), `qa/chat.mjs` | Corretto |
| **B3** Guida del Lupetto | Bassa | Confermato (testo) | La scheda prometteva un segnale che non arriva più | Testo allineato al motore, anche nel PDF | `logic/roles.ts`, `matchGuide.ts`, PDF | `lupetto.test.ts` | Corretto |
| **B4** Chi risorge resta fra i fantasmi | Bassa | Riprodotto | Pulizia solo alla morte seguente | Rimozione nel momento in cui risorge | `logic/reducer.ts` | `fantasmi.test.ts`, invarianti | Corretto |
| **B5** Gufo e ballottaggio decisivo | Bassa | Comportamento coerente, regola non scritta | Con il gufo, al ballottaggio decisivo non vanno «tutti i vivi» | **Logica invariata**; eccezione scritta in guida, domande frequenti, README e PDF | `faq.ts`, `matchGuide.ts`, `README.md`, `scripts/generate-regole.py` | `voto.test.ts` (tutti i casi) | Documentato |

I percorsi sono relativi a `src/` (`worker/`, `scripts/` e `online/voce/` alla radice).

**Un test esistente è stato modificato**, ed è giusto che tu lo sappia: `ruoli-facoltativi.test.ts` fissava
`maxWolves(11, tutti i ruoli)` a 4, cioè proprio il valore difettoso di A4. Ora è 3. Gli altri test originali sono intatti.

---

## 3. Nuovi problemi trovati

### Critici

Nessuno nel codice. Vedi la riserva sui brani protetti (§1).

### Alti

Nessuno.

### Medi (tutti corretti)

- **Assistente aperto in due schede:** quella rimasta indietro cancellava le mosse dell'altra. Ora se ne accorge e si riallinea.
- **Vittoria annullata mentre si archiviava:** la partita non entrava più nello storico.
- **Backup con registro rovinato:** bloccava la schermata Storico. Ora la voce si ripara o si rifiuta con un messaggio in italiano.
- **Tocco su «Invia» nella chat dei lupi:** andava perso quando la barra di conferma si spostava.
- **Voce al ballottaggio:** con 30 nomi lunghi durava fino a 230 secondi. Risolto insieme a M4.
- **Doppi tocchi rimasti fuori da A1 e A2:** «Mostrami la risposta» seguito da «Ho visto, buonanotte» senza leggere, e «avanti»
  nell'assistente locale.
- **«Racconto» e «Copri schermo» non erano finestre vere:** con la tastiera si raggiungevano i comandi e i segreti dietro.

### Bassi (tutti corretti)

- Ripetere una scelta notturna identica mostrava un errore immeritato.
- Dopo alcune finestre il fuoco della tastiera si perdeva.
- Al Tavolo, con il telefono in orizzontale, il dorso della carta era più alto dello schermo.
- «Chiudi» del Racconto quasi illeggibile (contrasto 1,24); poco leggibili anche i ruoli di chi è fuori nel tema di giorno.
- Testi che uscivano dai bordi a 320 px e con nomi lunghi; alcune etichette da 10 px.
- Singolari sbagliati («1 lupi», «1 monete», «1 volte», «1 notti»).
- Un errore di importazione in inglese.
- Rifare una vecchia partita con la carta Fantasma non riusciva.
- Il README dichiarava liberi (CC0) tutti i file audio: non è vero per i brani di Harry Potter e One Piece.

---

## 4. Test eseguiti

### Suite standard

| | Originale | Finale |
| --- | --- | --- |
| `npm test` | 313 su 313 | **500 su 500** |
| `npm run build` | riuscita | riuscita |
| `npm run build:online` | riuscita | riuscita |
| `npm run simulate` | `25 1`: 500 partite, 0 stalli | `125 1`: **2.500 partite, 0 stalli** (20 configurazioni) |

### Solo motore, senza rete (`motore.mjs`)

| Semi | Partite | Tavoli diversi | Mosse | Fallite | Notti (media, massimo) |
| --- | --- | --- | --- | --- | --- |
| 100001–120000 | 20.000 | 18.610 | 2.879.159 | 0 | 6,6 e 21 |
| 300001–308000 (codice finale) | 8.000 | 7.587 | 1.141.013 | 0 | 6,6 e 21 |

Da 3 a 30 giocatori, tutti i ruoli, i tre universi, Classica e Party, carte scoperte e coperte. A ogni mossa si
ricontrollano stato, voti, turni e vittorie; se una partita fallisse, lo script salva seme, tavolo, stato prima e dopo e la sequenza minima.

### Rete con WebSocket veri su server locale

- **Partite intere (`rete.mjs`)**: 3, 4, 5, 6, 7, 8, 10, 12, 15, 18, 20, 25 e 30 persone, con e senza ruoli aggiuntivi, nei tre
  universi; più 12 bot, 29 persone e 1 bot, 15 e 15, 30 bot. Tutte concluse: un solo stato finale, 0 errori, 0 segreti trapelati,
  0 risincronizzazioni. Sul codice finale ripetute con 3, 5, 8, 15, 20 e 30 persone.
- **Situazioni (`tavoli.mjs`)**: 14 scenari, 43 controlli, ripetuti con tre semi, tutti superati: doppioni, messaggi in ritardo, due schede, rientro da un altro
  telefono, pausa, tutti usciti, scadenze, sostituto e rientro, caduta di chi narra e di chi gestisce, tre partite nella stessa
  stanza, 30 rientri intermittenti.
- **Narratore Automatico a tempi veri (`automatica.mjs`)**: 6, 7, 8 e 12 giocatori (la più lunga: 6 notti in 20,6 minuti).
  Quella da 7 è arrivata in fondo con **6 riavvii reali del server e 126 ricollegamenti**.
- **Aggiornamento a partite in corso**: 5 stanze iniziate sul server originale (turno dei lupi, voto a metà, ballottaggio,
  discussione, seconda notte) e finite sul nuovo, metà persone con l'app vecchia e metà con la nuova. 0 differenze, 0 errori.

**Fallimenti durante la campagna finale**, tutti indagati e nessuno dovuto al gioco:
- due scenari di `tavoli.mjs` dipendevano dalle carte estratte a caso (la partita finiva legittimamente prima del momento atteso) e
  uno leggeva la vista di una persona che si stava ricollegando;
- `chat.mjs` mandava «avanti» nel vecchio formato;
- tre test nuovi superavano i 5 secondi predefiniti con tre processi in parallelo: hanno ora un limite esplicito.

Gli script sono stati corretti e ripetuti fino a esito stabile.

### App vera in Chromium

| Prova | Esito |
| --- | --- |
| Schermate online (`interfaccia-online.mjs`): 202 momenti × 3 universi, 3 misure, 30 nomi difficili | 3.588 viste, 0 problemi |
| Schermate assistente (`interfaccia.mjs`): da 320 px, orizzontale, ingrandimento 200% | 480 viste, 0 problemi |
| Finestre, ballottaggio e nomi con server vero (`schermate.mjs`) | 62 controlli, 0 errori in console |
| Telefono che non salva, memoria piena, dati rovinati (`archivio.mjs`) | 34 casi superati |
| Ripresa da 22 momenti, uso senza rete, aggiornamento dell'app, due schede, backup (`ripresa.mjs`) | 12 controlli superati |
| Uscita senza rete (`uscita.mjs`), chat (`chat.mjs`), timer e doppi tocchi (`assistente.mjs`) | superati |
| Audio misurato mentre suona (`audio.mjs`) | dissolvenze, arresto a 2,06 s, 12 brani senza stacchi, musica al 28% sotto la voce, rete lenta, sospensione |
| Risorse (`risorse.mjs`) | 877 file audio e 77 immagini per build si aprono; nessuno manca o avanza; 861 voci a volume uniforme |

### I test funzionano davvero?

Ho introdotto apposta 10 errori (fughe di segreti, regole sbagliate, testi sbagliati): **tutti e 10 rilevati**.

---

## 5. Prestazioni prima e dopo

Partita da 30 giocatori con narratore, tutti i ruoli, Party, seme 1, stesso computer, server appena avviati, una dopo l'altra. Le
carte le distribuisce il server a caso, quindi le due partite non sono identiche (21 e 18 notti): il confronto corretto è per
scrutinio o per notte.

| Misura | Prima | Dopo | Differenza |
| --- | --- | --- | --- |
| Distribuzione carte | 23 ms, 187.047 caratteri | 29 ms, 84.261 caratteri | tempo simile, −55% dati |
| Risoluzione di un passo notturno (mediana) | 18 ms | 18 ms | uguale |
| Votazione, tutti aggiornati (mediana, massimo) | 232 e 336 ms | **80 e 91 ms** | −66% |
| Votazione, messaggi | 598 | **51** | −91% |
| Votazione, dati | 6.708.496 caratteri | **37.631 caratteri** | −99,4% |
| Ballottaggio (mediana, massimo) | 233 e 289 ms | **80 e 93 ms** | −66% |
| Ballottaggio, messaggi e dati | 598 e 6.614.904 | **51 e 47.472** | −91% e −99,3% |
| Messaggi WebSocket per notte | 3.367 | 1.192 | −65% |
| Volume per notte | 37,0 milioni di caratteri | 0,68 milioni | −98% |
| Rendering di uno scrutinio (CPU rallentata 4×) | 585 ms di lavoro, 122 ms di JavaScript | 363 ms, 27 ms | −38% e −78% |
| Riconnessione | 56 ms, 161.921 caratteri | 62 ms, 139.125 caratteri | uguale: serve la vista intera |
| Stato salvato della stanza (massimo osservato) | 186.869 byte | 222.051 byte | dipende dalla durata; il limite è 2 MB |
| Memoria del server locale a fine partita | 510 MB (da 267) | 432 MB (da 271) | indicativa: è tutto l'ambiente locale |
| Memoria del telefono dopo lo scrutinio | 3,9 MB | 3,7 MB | uguale |

Le differenze si calcolano **per ogni persona sulla sua vista già filtrata**: nessun dato condiviso fra giocatori. Lo stato si salva
prima dell'attesa di 80 ms, quindi se il server si ferma in quel momento non si perde nessun voto: chi si ricollega riceve la vista
intera. Le app non ancora aggiornate continuano a ricevere viste intere (provato).

---

## 6. Schermate e prove

Immagini in [`docs/qa/`](docs/qa/).

Problemi corretti, prima e dopo:

| | |
| --- | --- |
| C1, memoria del telefono negata: prima la pagina restava vuota | [c1-memoria-negata.webp](docs/qa/c1-memoria-negata.webp) |
| A3, finestra degli assenti | [telefono](docs/qa/a3-assenti.webp), [desktop](docs/qa/a3-assenti-desktop.webp) |
| M4, ballottaggio affollato | [telefono](docs/qa/m4-ballottaggio.webp), [desktop](docs/qa/m4-ballottaggio-desktop.webp) |
| B1, nomi al tavolo | [desktop](docs/qa/b1-nomi-desktop.webp) |

Partite da 30 giocatori, versione finale:

![Otto momenti di una partita da 30 su telefono](docs/qa/trenta-telefono.webp)

![Quattro momenti di una partita da 30 su desktop](docs/qa/trenta-desktop.webp)

---

## 7. Modifiche

95 file, elencati per area; il dettaglio è nei commit del branch. Nessuna dipendenza aggiunta, nessuna modifica a pubblicazione o configurazione, nessun file audio
esistente sostituito (una sola registrazione nuova).

**Logica**
- `src/logic/setup.ts`, `rules.ts`: limite dei lupi (A4), singolari.
- `src/logic/reducer.ts`: fantasma che risorge (B4).
- `src/logic/renamed.ts`: migrazione limitata ai ruoli (M5).
- `src/logic/playable.ts` (nuovo), `index.ts`: forma minima di un salvataggio apribile (C1).
- `src/logic/stats.ts`, `story.ts`: backup rovinati, singolari.
- `src/logic/roles.ts`, `reminders.ts`, `types.ts`: testi e commenti (B3).

**Online**
- `src/online/room.ts`, `protocol.ts`: identificativo del momento, doppioni, uscita, chat numerata (A1, A2, M4, M6, B2).
- `src/online/patch.ts` (nuovo), `worker/index.ts`: differenze fra viste e raggruppamento (M3), conferma di uscita (M6).
- `src/online/narration.ts`, `durations.json`, `client/voce.json`, `online/voce/c2bba015.m4a` (nuovo): ballottaggio affollato (M4).
- `src/online/client/connection.ts`: aggiornamenti parziali, uscita confermata.
- `src/online/client/OnlineApp.tsx`, `Sheet.tsx`, `Shell.tsx`, `RoomControls.tsx`, `TableNarrator.tsx`, `online.css`: interfaccia.
- `src/online/client/owner.ts`, `maintenance.ts`: memoria protetta (C1).

**Interfaccia e assistente**
- `src/App.tsx`: abbandono, archiviazione, due schede.
- `src/ui/safeStorage.ts` (nuovo), `storage.ts`, `timer.ts`: memoria protetta, timer (C1, M1).
- `src/ui/sounds.ts`: caricamenti indipendenti (M2).
- `src/ui/hooks.ts`: finestre da tastiera, doppi tocchi.
- `src/ui/NameList.tsx` (nuovo), `components.tsx`, `Guide.tsx`, `screens/*`, `styles.css`: nomi, contrasto, schermi piccoli, testi.
- `src/site/Crash.tsx` (nuovo), `src/main.tsx`, `src/site/main.tsx`: niente schermata bianca (C1).

**Documentazione**
- `README.md`, `scripts/generate-regole.py`, `public/regole-lupus.pdf`: gufo e ballottaggio decisivo, licenze audio, controlli.

**Prove**
- 15 file di test nuovi e 3 ampliati in `src/**/__tests__/`, più `invarianti.ts` (regole verificate a ogni mossa).
- 16 script in `scripts/qa/`, elencati nel README. Quelli di carico accettano solo indirizzi locali.

---

## 8. Rischi residui

**Non provato**
- iPhone, Safari, Android fisico, lettori di schermo reali, installazione dalla schermata Home di iOS.
- Cloudflare in produzione: latenza, costi, ibernazione reale dei Durable Objects (in locale ho provato riavvii completi).
- Persone vere al tavolo: le partite automatiche giocano a caso, quindi **le percentuali di vittoria non misurano il bilanciamento**.
- La nuova registrazione vocale è stata controllata con una trascrizione automatica, non all'ascolto.

**Decisioni di game design (non ho cambiato nulla)**
1. **Prima alba con pochissimi giocatori.** Un tavolo ha sempre almeno un lupo, quindi la partita può ancora finire alla prima
   alba con 3 giocatori; con 4 se c'è Cupido, il Lupetto o il Criceto; con 4 o 5 se c'è il Mitomane; al massimo con 8 se ci sono
   tutti e quattro. Possibili rimedi: un avviso, oppure un minimo di giocatori.
2. **Gufo e ballottaggio decisivo (B5).** L'indicato può andare al ballottaggio senza che ci vadano tutti i vivi. Ora è scritto: va
   confermato che è ciò che vuoi.
3. **Mitomane.** Se imita un lupo ed è ucciso la stessa notte, quando risorge è un lupo. Il regolamento non lo dice.

**Compatibilità**
- Finché qualcuno tiene aperta la pagina vecchia, il server riconosce i doppioni di voti e «avanti» dal tempo (un secondo), perché
  quell'app non dice a quale momento si riferisce. Per le scelte sulle monete questa protezione vale solo con l'app nuova: basta
  ricaricare la pagina.
- Le stanze iniziate con la versione precedente proseguono. Il percorso inverso (tornare alla versione vecchia con stanze iniziate
  sulla nuova) non è stato provato.
- Una partita già preparata con un numero di lupi oggi oltre il limite si può rifare; prepararne una nuova uguale no.

**Minori, lasciati così**
- Tre frasi finali usano la voce del telefono perché non hanno una registrazione.
- Con lo schermo più piccolo provato online (360×640) e nomi lunghi, il primo nome del ballottaggio sta poco sotto il bordo: serve
  un breve scorrimento.

**Trasparenza.** Aprendo in locale le pagine dell'assistente, alcune normali richieste di lettura dello stato di manutenzione
(`/api/stato`) sono arrivate al sito pubblico prima che le bloccassi negli script. Nessun carico, nessuna stanza creata.

---

## 9. Checklist prima del lancio

- [ ] Sostituire o autorizzare i brani di Harry Potter e One Piece; valutare nomi e personaggi delle carte.
- [ ] Confermare le tre decisioni di game design (§8).
- [ ] iPhone con Safari: musica, voce, blocco e sblocco dello schermo, silenzioso, app installata, senza rete.
- [ ] Un Android fisico: le stesse prove.
- [ ] Una partita vera con 8–10 persone sul Narratore Automatico, una con il Narratore al Tavolo.
- [ ] Ascoltare la frase «Ballottaggio: i nomi sono sullo schermo.»
- [ ] Rivedere le modifiche e unirle a `main`. **Attenzione: ogni push su `main` pubblica da solo** su GitHub Pages e, se i segreti
      sono presenti, su Cloudflare.
- [ ] Farlo quando non ci sono partite in corso (non è obbligatorio: le stanze proseguono, ma le connessioni cadono per un attimo).
- [ ] Dopo la pubblicazione: aprire una stanza vera, votare, uscire; controllare gli errori del Worker nel primo giorno.
