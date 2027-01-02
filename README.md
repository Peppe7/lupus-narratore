# Lupus

Un solo sito con due modi di giocare, stessa grafica, stessi ruoli e stesse regole:
**https://lupus-online.giuseppe-federica.workers.dev** → «Gioca al tavolo» (`/narratore`, assistente) o
«Gioca online» (`/online`, gioco a stanze). Codice d'ingresso: `src/site/main.tsx`. La copia dell'assistente su
GitHub Pages resta attiva e rimanda al sito unico.

## Assistente del narratore

Progressive Web App per iPhone che assiste il **narratore** di una variante di lupi e villaggio.
La usa solo il narratore, su un unico telefono, durante la partita dal vivo: i ruoli si distribuiscono
in segreto e nell’app si annota chi ha quale ruolo.

- **Carte coperte**: si inseriscono solo i nomi; nella prima notte, quando un ruolo apre gli occhi, si tocca chi è.
  I sospetti della prima notte si contano a fine notte, quando i ruoli sono noti. Chi preferisce può assegnare i
  ruoli prima di cominciare.
- **Composizione a scelta**: da 3 a 30 giocatori, narratore escluso; numero di lupi deciso dal narratore; veggente e tenente
  sempre uno; ruoli facoltativi **lupetto**, **medium**, **gufo**, **burattinaio** (una penitenza al giorno), **pettegola**
  (un nome a notte: ogni due ne confronta le fazioni), **guaritrice** (riporta in vita,
  2 volte a partita; chi torna conserva il ruolo che aveva alla morte, tranne il mitomane), **Cupido** (lega due destini), **scemo del villaggio** (se esce al voto, vince con il villaggio), **criceto mannaro**
  (se è vivo, vince con i lupi),
  **indemoniato**, **truccavoti** (un nome a notte: ogni due formano una coppia che si scambia i voti) e **mitomane**.
- **Fantasmi** a scelta, senza carta: nessuno lo è all’inizio, lo diventano i primi tre che escono, tranne chi sta con i lupi, e ogni notte
  tolgono il voto a una persona. Chi lo è non si annuncia. Conservano ruolo e fazione; se uno torna in vita, il suo posto va a chi esce dopo.
- **Falsa traccia** a scelta: senza, i lupi non possono ingannare il veggente. Utile a bilanciare quando si è in pochi o con pochi ruoli.
- Notte passo per passo, con la frase da dire in grande e il riquadro **Ricorda** con le regole valide in quel momento.
- Scelte non valide bloccate con il motivo; ruoli morti chiamati comunque.
- Di chi esce si annuncia solo il nome: il ruolo resta segreto fino a fine partita, qualunque sia.
- Con i telefoni, sia con il Narratore Automatico sia al tavolo, tutti vedono i **ruoli in partita** e cosa fanno. L'elenco è
  quello delle carte distribuite e non cambia quando qualcuno esce, altrimenti si capirebbe che carta aveva.
- **Classica** senza monete oppure **Party** con sospetti notturni, monete, doppio voto, scudo e braccia incrociate.
  Scegliete prima della distribuzione delle carte, al tavolo o nella stanza online. Tutti i ruoli restano disponibili.
- Mattina con il testo da leggere, monete e poteri; giorno con votazione, doppio voto e ballottaggio.
- **Togli un giocatore** se qualcuno deve andare via: esce senza svelare il ruolo e la partita continua.
- Guida in tre schede, **Regolamento**, **Ruoli** e **FAQ**, con una ricerca unica.
- **Annulla ultima azione**, **Riprendi partita** (la partita è salvata sul telefono), **copri schermo**.
- Storico, statistiche, indicatore di equilibrio, backup JSON condivisibile.
- Musica notturna inquietante e versi reali di gufo, lupo e gallo (facoltativi, dalle Opzioni).
- Funziona **offline** e tiene lo schermo acceso durante la partita (dove supportato).

## Installazione da iPhone (tutto da telefono)

### 1. Attiva GitHub Pages (una volta sola)

1. Apri il repository su GitHub da Safari (o dall’app GitHub → «Apri nel browser»).
2. Vai su **Settings → Pages**.
3. In **Build and deployment → Source** scegli **GitHub Actions**.

> Il repository è privato: GitHub Pages su repository privati richiede un piano a pagamento (Pro, Team o
> Enterprise). Con un account gratuito rendi il repository pubblico in **Settings → General → Danger Zone →
> Change visibility**, oppure il deploy fallirà.

### 2. Avvia (o rilancia) la pubblicazione

Ogni push su `main` esegue test, build e pubblicazione. Se hai attivato Pages dopo l’ultimo push:

1. Vai nella scheda **Actions**.
2. Apri il workflow **«Test, build e pubblicazione su GitHub Pages»**.
3. Tocca **Run workflow** (oppure apri l’ultima esecuzione fallita e scegli **Re-run all jobs**).

Se i test falliscono, la pubblicazione non parte.

### 3. Trova l’URL

L’indirizzo è `https://<tuo-utente>.github.io/lupus-narratore/` (per questo repository:
**https://peppe7.github.io/lupus-narratore/**). Lo trovi anche in **Settings → Pages** («Your site is live at…»)
e nel riepilogo dell’ultima esecuzione in **Actions**, sotto il job «Pubblica».

### 4. Aggiungi alla schermata Home

1. Apri l’URL in **Safari** (non in un altro browser né nell’anteprima dell’app GitHub).
2. Tocca **Condividi** (il quadrato con la freccia).
3. Scegli **Aggiungi alla schermata Home** e conferma.
4. Apri l’app dall’icona: parte a schermo intero e funziona anche senza rete.

Gli aggiornamenti arrivano da soli: alla successiva apertura con la rete, l’app scarica la nuova versione e si
ricarica. Una partita in corso riprende dal punto in cui era.

## Dati

Tutto resta sul telefono: partita in corso, rubrica e impostazioni in `localStorage`, storico in IndexedDB.
Nessun account, nessun server. Dalla scheda **Storico** puoi esportare un backup JSON (condivisibile con il
foglio di condivisione di iOS, per esempio su File o via messaggio) e reimportarlo.

> Se cancelli i dati di Safari o rimuovi l’app dalla Home, iOS cancella anche questi dati: esporta il backup
> ogni tanto.

## Sviluppo

Stack: Vite, React, TypeScript, Vitest, vite-plugin-pwa. Nessun backend.

```
src/logic/        logica di gioco pura (reducer, regole, promemoria, statistiche) + test
src/ui/           componenti, schermate, illustrazioni SVG, suoni Web Audio, archiviazione
public/icons/     icone dell'app: `cronache-*` (`lupus*` e `narratore*` sono quelle di prima, non più usate)
scripts/          disegno e generazione delle icone (npm run icons)
.github/workflows deploy su GitHub Pages
```

Comandi (servono solo se lavori da computer):

```bash
npm ci
```

```bash
npm test
```

```bash
npm run build
```

Il base path di Vite è `/lupus-narratore/`; il workflow lo imposta dal nome del repository tramite
`BASE_PATH`, quindi resta corretto anche se rinomini il repository.

I font Cinzel e Inter sono inclusi nel progetto (pacchetti `@fontsource`, licenza SIL OFL).

### Illustrazioni

- **Originali del progetto**: icona, stemmi e disegni SVG dei ruoli (usati quando manca l'immagine della carta) e
  sfondi del gioco online, prodotti da `scripts/generate-sfondi.py`.
- **Generate con l'IA**: tutte le carte illustrate (parte dei prompt è in `docs/prompt-carte.md`) e lo sfondo della
  pagina iniziale (`src/assets/bosco.webp`). Le carte di Harry Potter e One Piece raffigurano personaggi di opere
  esistenti (vedi [Universi](#universi)). La prima versione della carta del veggente di Harry
  Potter riportava la firma «© Kristina Vardazaryan, www.kristinavart.com», assente in quella attuale.

### Audio

| File | Contenuto | Autore | Fonte |
| --- | --- | --- | --- |
| `public/sounds/ululato.m4a` | ululato di lupo | killyourpepe | freesound.org/s/395192 |
| `public/sounds/gufo.m4a` | gufo | Anthousai | freesound.org/s/398734 |
| `public/sounds/gallo.m4a` | gallo | poorenglishjuggler | freesound.org/s/269496 |
| `public/sounds/grilli.m4a` | grilli (loop) | GB01 | freesound.org/s/530477 |
| `public/sounds/notte-inquietante.m4a` | «Creepy Ambient Loop» | epb9000 | opengameart.org/content/creepy-ambient-loop |
| `public/sounds/notte-orrore.m4a` | «Ambient Horror Track 01» | Cleyton Kauffman | opengameart.org/content/ambient-horror-track-01 |
| `public/sounds/notte-insistente.m4a` | «Insistent: background loop» | yd | opengameart.org/content/insistent-background-loop |
| `public/sounds/giorno.m4a` | «Medieval: Exploration», «Harvest Season» | RandomMind | opengameart.org |
| `public/sounds/attesa.m4a` | «Medieval: The Old Tower Inn», «The Bard’s Tale» | RandomMind | opengameart.org |
| `public/sounds/campana.m4a` | «Church Bell» (rintocco del timer) | Ulrich Metzner (tagliato da qubodup) | opengameart.org/content/church-bell |

I file della tabella sono CC0 (dominio pubblico) tranne `campana.m4a`, distribuito con licenza
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) (© 2008-2010 Ulrich Metzner).
**Non sono liberi** i brani `harrypotter-*` e `onepiece-*`: secondo i loro metadati `harrypotter-giorno.m4a` e
`harrypotter-notte.m4a` vengono dalla colonna sonora del film (John Williams, ℗ 2001 Warner Records); degli altri non è
annotata la provenienza. Prima di una diffusione pubblica serve una licenza, o vanno sostituiti.
I versi provengono dalla raccolta CC0 del pacchetto [AntumMT/mod-sounds](https://github.com/AntumMT/mod-sounds).
I file della tabella sono stati normalizzati e convertiti in AAC per la compatibilità con iPhone.

## Universi

Villaggio, Harry Potter e One Piece cambiano luoghi, illustrazioni, frasi, racconto e colori (`src/logic/universes.ts`);
regole e frasi delle monete restano uguali. I ruoli si chiamano allo stesso modo ovunque, tranne due, nei testi e
nella voce: il cittadino è il **contadino** nel Villaggio, il **marinaio** in One Piece e il **babbano** in Harry Potter, dove la
pettegola è il **pettegolo**. I nomi cambiati sono in `words` e li applica `inUniverse`. Harry Potter e One Piece hanno musiche proprie
prima della partita, di giorno e di notte (`public/sounds/<universo>-<attesa|giorno|notte>.m4a`). Le illustrazioni
vanno in `src/assets/carte/<universo>/<ruolo>.webp`; in `docs/prompt-carte.md` ci sono prompt per generarne di nuove. Sotto ogni carta ci sono il nome e la squadra: in Harry Potter e One Piece il
nome è quello del personaggio associato al ruolo (`characters`), ma la voce chiama sempre il ruolo. Nomi e personaggi di
Harry Potter e i personaggi raffigurati nelle carte di One Piece appartengono ai rispettivi titolari: il progetto è
amatoriale, non affiliato e non approvato da loro.

## Due versioni

| | Assistente narratore | Online |
|---|---|---|
| Quando | siete nella stessa stanza, con le carte vere | siete lontani, o insieme senza carte |
| Chi ha lo schermo | solo chi narra | tutti |
| Indirizzo | GitHub Pages (PWA, anche senza rete) | Cloudflare |

Regole, universi e carte sono gli stessi; ogni ingresso rimanda all'altro (`src/links.ts`).

## Voce e scene sonore

Entrambe le versioni usano le registrazioni italiane della voce «Lupus - Basso profondo», creata e generata con
[ElevenLabs](https://elevenlabs.io) (`eleven_v4_turbo`). La prima notte classica si apre con «La porta». Per ascoltarla prima della partita
vai in **Opzioni**, attiva gli effetti sonori e premi **Ascolta «La porta»**. Il browser crea gli effetti
in stereo e conserva in cache le battute già ascoltate. Per un nome sconosciuto o una registrazione
non disponibile offline interviene la sintesi vocale del dispositivo, se disponibile.

L’assistente scarica con calma anche le registrazioni non ancora ascoltate, circa 17 MB: poi la voce c’è tutta senza rete.
La musica resta costante mentre parla il narratore, circa 12 LU sotto: i guadagni dei brani sono in `MIX` (`src/ui/sounds.ts`)
e si misurano con `node scripts/qa/mix.mjs`.

### Voce ElevenLabs

`scripts/generate-voce-elevenlabs.py` registra, controlla e pubblica la voce «Lupus - Basso profondo». Voce, modello e impostazioni sono in
`scripts/voce-elevenlabs.json`. Servono numpy, FFmpeg (nel PATH o da `imageio-ffmpeg`) e la chiave nella sola variabile
d’ambiente `ELEVENLABS_API_KEY`. In PowerShell, dalla cartella del progetto:

```powershell
python -m pip install numpy imageio-ffmpeg
$env:ELEVENLABS_API_KEY = [Net.NetworkCredential]::new('', (Read-Host 'Chiave ElevenLabs' -AsSecureString)).Password
python scripts/generate-voce-elevenlabs.py verifica
python scripts/generate-voce-elevenlabs.py prova --conferma
Remove-Item Env:ELEVENLABS_API_KEY
```

- `verifica` legge voce, modelli e saldo senza generare. `prova` confronta v4 e v4 Turbo e non supera mai 150 crediti.
- `genera` registra prima le frasi, poi con `--solo nomi` i nomi, anche scelti con `--nomi "Marco, Giulia"`; `--max-crediti` è il tetto.
  Senza `--conferma` mostra solo il piano. Interrotto, riparte da dov’era: quello che è pagato resta in `.voce-elevenlabs`, da non cancellare.
- `ascolto` apre il confronto con la voce in uso, `controlla` elenca cosa manca e cosa riascoltare, `genera --rifai ID` registra un’altra versione.
- Le pronunce sbagliate si correggono in `scripts/voce-pronunce-elevenlabs.json`: `parole` per una parola ovunque, `testi` per una battuta intera.
- `pubblica --conferma` salva la voce in uso e la sostituisce, con durate e versione della cache; `ripristina --conferma` torna indietro.

Le registrazioni attuali sono state fatte con il piano gratuito di ElevenLabs: solo uso non commerciale, citando ElevenLabs
(nell’app è in **Impostazioni → Crediti audio**). Il titolo «Voce del narratore · elevenlabs.io» sta nel menu dei suoni, anche
nelle stanze (`VOICE_TITLE`, `src/ui/sounds.ts`), e in ogni file audio (`TITLE` nello script).

Lo script si prova senza spendere con `python -m unittest scripts/test_voce_elevenlabs.py`, la voce senza rete con
`node scripts/qa/offline.mjs` dopo le due build.

### Voce Supertonic

Le registrazioni di prima (voce M5 di [Supertonic 3](https://huggingface.co/Supertone/supertonic-3)) vengono da
`scripts/generate-voce.py`, con pronunce in `scripts/voce-pronunce.json` e semi in
`scripts/voce-semi.json`. Se con quello script sostituisci file esistenti, aumenta la versione in `src/online/voce-versione.json`:
la leggono il lettore, il service worker e lo scaricamento.

In entrambi i casi il test `voce` controlla la copertura, e si pubblicano insieme gli audio in `online/voce`, il catalogo
`src/online/client/voce.json`, i tempi `src/online/durations.json` e la versione. Le pause fra le battute sono in `PAUSES`,
l’attacco e il volume dei nomi dentro una frase in `JOIN` e `JOINED_LEVEL` (`src/online/voice-text.ts`).

## Gioco online (con gli amici su Discord)

Per provarlo in pochi, chi crea la stanza può aggiungere giocatori di prova: scelgono a caso e lasciano il
posto a chi entra. Con il Narratore Automatico possono anche essere **difficili**: ragionano su quello che la loro carta
può sapere, lo scrivono a tutti durante la discussione e, se stanno con i lupi, mentono (`src/online/bots.ts`, senza servizi
esterni). Parlano finché le persone discutono: rispondono, fanno domande, litigano e fanno pace. Ognuno ha un carattere e si
arrabbia se lo accusano troppo; l'umore dipende solo da ciò che hanno sentito tutti, così non tradisce la carta. Le frasi sono in
`src/online/bot-lines.ts`. Non sentono cosa dite a voce, ma si può parlare con loro con i **pulsanti** della discussione: frasi pronte per accusare,
difendere, fare domande o sfogarsi, e per ogni ruolo in partita, vere o di bluff (`PHRASES`, `src/online/say.ts`). Compaiono solo se c'è
almeno un bot difficile in gioco; il testo lo scrive il server. Da computer può anche aprire altri giocatori, ognuno in una scheda (`?g=…` dà a ogni scheda
un'identità sua). Gli sfondi in `src/online/client/sfondi` si rigenerano con
`python3 scripts/generate-sfondi.py` (numpy e Pillow).

Oltre all’app del narratore c’è una versione **online**: ognuno gioca dal proprio telefono, la voce resta su
Discord. Gira su **Cloudflare** (piano gratuito): un piccolo server tiene la partita e manda a ogni telefono solo
quello che quella persona può sapere.

- **Sala d’attesa**: chi crea la stanza riceve un codice e un link da incollare su Discord. La partita si prepara in cinque
  schermate (Gruppo, Narra, Gioco, Ruoli, Avvio): chi aspetta segue in diretta quella aperta da chi gestisce (`lobbyPage`),
  può guardarne un’altra e poi tornare a seguire. Dopo una partita la sala riparte da «Avvio».
- **Due modi di gioco**, a scelta di chi crea la stanza:
  - *Narratore Automatico*: l’app chiama i ruoli da sola, con voce, suoni e tempi; giocano tutti, ognuno dal proprio telefono;
  - *Narratore al Tavolo*: siete insieme, senza carte vere. Vedi [sotto](#narratore-al-tavolo).
- In tutte le modalità, assistente compreso, toccare un nome lo seleziona soltanto: la mossa parte con il pulsante di conferma.
- Con il Narratore Automatico, di notte tutti vedono girarsi la carta del ruolo chiamato (`NightCard` in `src/online/client/Cards.tsx`).
- Chi esce vede una volta l’addio a schermo intero, poi una riga con quando è successo (`src/online/client/Farewell.tsx`). La sua carta
  resta coperta e la causa di una morte notturna non si dice.
- Di notte ogni persona vede solo le proprie scelte. Il branco concorda la vittima e l’eventuale falsa traccia.
- Chi è fuori dal gioco dorme tutte le notti e non vede le carte degli altri, anche se non può più tornare in vita. Chi diventa
  fantasma sceglie ancora ogni notte, senza vedere i ruoli né chi sono gli altri fantasmi: dei loro voti vede solo i nomi proposti,
  e la scelta vale quando propongono tutti lo stesso. Con il Narratore Automatico i lupi morti vedono ancora i nomi del branco, compresi i nuovi lupi. A fine partita si rivelano tutti i ruoli.
- Chi è stato colpito dalle frecce di Cupido non lo sa: nessun telefono glielo dice, in nessuna modalità.
- La falsa traccia sul veggente o sul mitomane già veggente si consuma senza effetto in tutte le modalità. Chi narra non ne svela l’esito ai lupi.
  Una traccia riesce se altera almeno una visione. Altrimenti conta come sprecata.

### Narratore al Tavolo

L’app distribuisce le carte sui telefoni e chi narra conduce a voce, con le stesse schermate dell’assistente
(`Game` in `src/ui/screens/Game.tsx`, usata da `src/online/client/TableNarrator.tsx`). Chi gioca vede solo la propria
carta, da scoprire e coprire, e i propri [appunti](#gli-appunti), anche quando è fuori dal gioco. A partita finita vedono tutti
chi ha vinto e il resoconto (`src/ui/Finale.tsx`, lo stesso dell’assistente e del Narratore Automatico): «Chi era chi», con le carte
scoperte, e «Notti e giorni», che si sfoglia una notte o un giorno alla volta. Se chi narra annulla l’ultima mossa, si richiude.

- Chi narra lavora sulla **plancia** (`Board` in `src/ui/components.tsx`): tutti i giocatori, sempre nello stesso ordine, con ruolo,
  vivo o fuori ed effetti in corso (vittima, protetto, risposta del veggente, frecciato, ballottaggio, voti…), più monete e poteri
  rimasti. Per registrare una mossa tocca lì il nome. Effetti e poteri vengono da `src/logic/board.ts`.
- Di notte, mentre un ruolo sceglie, chi è chiamato sparisce dalla plancia se non può indicare se stesso (i lupi, per esempio);
  il tenente resta, perché può scegliersi.
- Chi gioca, oltre alla carta e agli appunti, ha solo la scheda del proprio ruolo.
- Ogni mossa parte dal telefono di chi narra come messaggio `table`: il server la applica con le regole dell’assistente
  e la scrive negli appunti di chi l’ha fatta. Le mosse che arrivano dagli altri telefoni sono rifiutate.
- **Annulla ultima azione** riporta indietro partita e appunti, fino a 60 mosse. Con il voto rapido, contato per alzata
  di mano, negli appunti resta solo chi esce, senza i singoli voti.
- Musica e versi escono dal telefono di chi narra. Quelli di chi gioca partono muti, così non suonano tutti insieme: ognuno può
  accendere il suo dall’altoparlante in alto e regolarne i volumi con ♪, e la scelta resta su quel telefono.
  Con l’audio acceso lo schermo non si spegne.
- Il timer della discussione lo tiene il telefono di chi narra e la stanza lo ripete su quelli di chi gioca (messaggio `tableTimer`):
  l’ultimo minuto è in evidenza, con una vibrazione dove il telefono la consente. Allo scadere la partita non va avanti da sola.
- Sotto la barra in alto chi narra vede sempre chi è in linea e il codice della stanza (`src/online/client/Presence.tsx`). Toccandola
  trova l’elenco e il link da mandare a chi deve rientrare. Con il Narratore Automatico la stessa riga la vede chi gestisce la stanza.
- Non ci sono voce registrata, tempi per le mosse, pause né subentri: se chi narra si scollega, la partita aspetta il suo rientro.
- Per provarla da un telefono solo si aggiungono i giocatori di prova dalla sala, come con il Narratore Automatico. Qui le mosse sono
  tutte di chi narra: al turno di un bot (sospetti, notte, monete, voto) compare un pulsante che fa scegliere a caso l’app
  (`src/logic/bots.ts`). Le persone vere si registrano come sempre, e le prove con i bot non finiscono nello storico.

### Gli appunti

In tutte le modalità «I tuoi appunti» mette insieme, notte per notte e giorno per giorno, le proprie mosse («Hai protetto…») e le **scelte del tavolo**:
chi è uscito nella notte o è tornato in gioco, gli annunci del mattino, le monete, il proprio voto e chi esce. Finché si è in gioco
ogni notte ha la sua scheda, anche se non si è fatto niente. Le risposte a lupetto e medium si segnano a fine turno, che le abbiano confermate o no.

- Le scelte del tavolo sono le stesse per tutti e dicono solo ciò che è già stato annunciato: mai un ruolo, una mossa della notte o
  la causa di una morte. Le prepara il server (`src/online/choices.ts`) quando la partita va avanti, e un annullamento le riporta indietro.
- Con il Narratore al Tavolo, dove ci si indica davanti a tutti, resta scritto anche chi ha votato chi. Con l’Automatico c’è solo
  il proprio voto (`src/ui/noteSections.ts`): chi ha votato chi si scopre a fine partita, nella cronaca.
- Una partita cominciata prima di questa versione li segna da quel momento in poi.

### Come si vota

**Per eliminare** basta la maggioranza relativa: esce chi ha più voti di tutti, anche uno solo in più. Se in testa c'è parità si
rivota una volta, solo tra i pari; se resta la parità non esce nessuno. Chi si astiene lascia decidere gli altri, tranne quando
al ballottaggio c'è un nome solo (l'indicato del gufo dopo un'astensione totale): lì servono più voti che astensioni. Il doppio voto
vale due, anche al ballottaggio. Con il Gufo si applica la regola speciale descritta nella sua scheda. Nella modalità rapida al
tavolo il narratore indica chi ha più voti, contati a voce.

**Per le monete** serve ancora più della metà dei voti disponibili, e le astensioni non abbassano la soglia. Per potere e
destinatario ogni persona viva ha un voto, tranne chi è spaventato. Senza maggioranza si rivota una volta fra i primi due, inclusi
i pari merito; se manca ancora, le monete si conservano.

### Regole per le partite complete

- Il lupetto conserva il ruolo che aveva alla morte. Il mitomane che torna in vita è di nuovo quello dell’inizio: la notte dopo sceglie ancora chi imitare.
- Pettegola, truccavoti e Cupido formano coppie allo stesso modo: un nome a notte, mai lo stesso due volte in tutta la partita. Finita una coppia se ne forma un’altra con due persone nuove; se una delle due esce prima, l’altra aspetta il nome seguente. La coppia della pettegola finisce con il confronto, quella del truccavoti quando si annuncia lo scambio, quella di Cupido con la morte dei due.
- Con tre vivi o meno all’alba, dopo le risurrezioni, lo spavento si annulla. Chi è spaventato per quel giorno non parla e non vota, né per eliminare né sulle monete, ma può essere votato. Le penitenze si fanno con la voce: se tocca alla stessa persona, la penitenza si perde.
- Il gufo può imporre il ballottaggio anche contro chi ha già più voti di tutti. Il truccavoti indica una persona a notte, mai la stessa due volte: due nomi formano una coppia, che si scambia i totali pesati in ogni scrutinio in cui entrambi ricevono almeno un voto. Lo scambio si annuncia solo se ha cambiato l’esito, e da quella notte la coppia si scioglie. Fino ad allora il truccavoti non indica nessuno. Se uno dei due esce, l’altro aspetta un nuovo nome.
- Lo scudo ferma il morso e la trasformazione, ma non lo sguardo sul criceto né il legame di Cupido.
- Cupido scocca al massimo una freccia a notte e può sempre aspettare. Il legame parte con la seconda e ce n’è uno alla volta. Se chi ha ricevuto la prima esce prima della seconda, Cupido sceglie un’altra persona; se esce Cupido non si forma nessun legame.
- Al terzo giorno consecutivo senza morti né risurrezioni qualcuno esce di sicuro. Le trasformazioni
  non interrompono il conto, altrimenti si scoprirebbero. Al primo turno, se nessuno vota, passano al ballottaggio tutti i vivi;
  se però il gufo ha indicato una persona viva, passa da sola ed esce. Al ballottaggio decisivo si registrano
  i singoli voti. Dopo eventuali scambi esce il più votato, con sorteggio tra i primi in parità, anche a zero voti.
  La regola vale in tutte le modalità e non riguarda le monete.

Il Narratore Remoto, una persona che conduceva a distanza, non c’è più. Le stanze di prima passano al Narratore Automatico quando il
server le rilegge (`upgradeRoom` in `src/online/room.ts`): le partite in corso vanno avanti da dov’erano e chi narrava resta a guardare.

### Tempi e recupero online

Valgono per il Narratore Automatico.

Il turno di un ruolo dura almeno da 5 a 8 secondi dopo la chiamata, a caso, anche se è fuori: così non si capisce chi è vivo.
Le frasi d’atmosfera si sentono solo ai lupi e all’alba. Di giorno si vota anche mentre il narratore parla. Le attese fisse sono
costanti in `src/online/room.ts` (da `TURN_MS`), le scadenze in `src/online/recovery.ts`.

I sospetti e le azioni notturne durano al massimo 20 secondi, il turno del branco 60 e ciascuno
scrutinio 30. La sala consente di raddoppiare questi tempi. Chi non risponde si astiene.
Per le azioni obbligatorie il server sorteggia un bersaglio valido senza spendere poteri facoltativi.
Per il branco sceglie tra le vittime proposte, oppure fra tutti i bersagli validi se mancano proposte.
Con l’opzione antistallo, dopo due cicli senza eliminazioni e un’altra notte senza vittime, si vota entro
un minuto. Questa opzione cambia solo il tempo della discussione.

Chi gestisce la stanza può mettere in pausa e prolungare la discussione ordinaria. Se si scollega subentra temporaneamente la
prima persona connessa, che può solo proporre di interrompere: serve il sì di oltre metà delle persone, comprese quelle fuori
dal gioco, esclusi i bot. Dopo un minuto di assenza si può affidare un posto a un bot fino al rientro.
Chi si scollega ritrova il suo posto dallo stesso dispositivo; da un altro, a partita iniziata, serve la conferma di chi gestisce o di chi narra.
Una stanza senza nessuno collegato si cancella dopo dodici ore. Se si scollegano tutti, la partita si ferma fino al primo rientro.

### Terminare, espellere, chiudere

Dalla stanza non si esce da soli: chi vuole andare via lo chiede a chi conduce, che trova i comandi in **Gestisci stanza**.

| | Narratore Automatico | Narratore al Tavolo |
| --- | --- | --- |
| **Termina partita** | l’host | chi narra |
| **Espelli un giocatore** | l’host; un bot prende la carta fino alla fine | chi narra; la persona esce dalla partita e nessuno la sostituisce |
| **Chiudi stanza** | l’host | chi narra e l’host |

Senza sostituto (al tavolo e nell’assistente) chi è espulso conta come fuori: il ruolo resta segreto, non diventa un fantasma e non può
tornare in vita, un legame di Cupido si scioglie senza far uscire l’altra persona e la vittoria si ricontrolla subito. A carte
coperte si può fare dalla prima alba. In sala basta la ✕ accanto al nome. Finita la partita, chi è stato espulso può rientrare con il codice.

### Superadmin

Il pannello è su **`/superadmin`** e non compare in nessun menu. Elenca tutte le stanze (in attesa, in gioco, finite, chiuse) e tutte
le partite, comprese quelle in pausa, ferme o interrotte, e le elimina per sempre, una alla volta o tutte quelle elencate. Chi è
collegato a una stanza eliminata esce subito; eliminando una partita aperta si torna in sala. L’elenco non contiene ruoli né scelte.
Quando chi la gestisce chiude una stanza, spariscono da sole anche le sue righe: fra le «chiuse» restano solo quelle scadute.

Nome utente e password sono segreti del Worker: non stanno nel codice, nel repository o nelle pagine. Si impostano una volta sola e
le pubblicazioni successive non li toccano:

```bash
npx wrangler secret put SUPERADMIN_USER
npx wrangler secret put SUPERADMIN_PASSWORD
```

Da telefono: **dash.cloudflare.com → Workers e Pages → lupus-online → Settings → Variables and Secrets → Add**, tipo **Secret**. La
password deve avere almeno 12 caratteri, altrimenti l’accesso resta chiuso. In locale si mettono in `.dev.vars`, che Git ignora:

```
SUPERADMIN_USER="…"
SUPERADMIN_PASSWORD="…"
```

L’accesso dura dodici ore in un cookie che le pagine non possono leggere; cinque errori in un quarto d’ora bloccano i tentativi da
quell’indirizzo. Cambiando la password le sessioni aperte decadono. Le stanze nate prima di questa versione entrano nell’elenco
quando qualcuno le usa. Il codice è in `worker/superadmin.ts`, `worker/site.ts` e `src/site/Superadmin.tsx`.

### Manutenzione

Nel pannello del Superadmin c’è l’interruttore **App in manutenzione**.
Quando è acceso tutti gli altri vedono un avviso al posto dell’app, entro un minuto anche se stavano giocando: vale per il
gioco online, per l’assistente e per la copia su GitHub Pages. Le partite restano ferme e si riprendono alla riapertura.
Lo stato sta nel server (`SiteDO` in `worker/site.ts`), che rifiuta stanze e ingressi a tutti tranne il Superadmin. Chi è senza
rete resta all’ultimo stato conosciuto. La pagina è in `src/site/Maintenance.tsx`.

### Simulazioni locali

Con `npm run simulate -- 125 1` si simulano 2.500 partite in venti configurazioni da dieci bot (quindici con tutti i ruoli), due senza monete.
Il primo numero indica le partite per scenario, il secondo è il seme iniziale. Il comando usa
il motore delle stanze, anticipando l’orologio alla prossima azione. Non contatta il sito.
Vittorie, notti medie e trasformazioni si riferiscono alle sole partite concluse. Una partita senza
altre azioni programmate o ancora aperta oltre 60 notti o 3.000 passi conta come stallo.
I bot non simulano strategie sociali, quindi i risultati vanno confrontati con lo storico reale.

### Controlli prima di pubblicare

`npm test` copre logica, stanza, contenuti e salvataggi. Gli script in `scripts/qa/` provano l’app vera e finiscono con un errore se
qualcosa non torna. Quelli con le pagine usano Chromium tramite [Playwright](https://playwright.dev), che non è una dipendenza del
progetto: va installato a parte (se non si trova da solo, il suo percorso va in `PLAYWRIGHT`). Quelli con `--base` parlano con
`npx wrangler dev` e rifiutano gli indirizzi che non sono del computer in uso, così il sito pubblico non riceve carichi.

| Script | Cosa prova |
| --- | --- |
| `motore.mjs` | migliaia di partite a caso, con le regole ricontrollate a ogni mossa |
| `rete.mjs`, `tavoli.mjs` | partite fino a 30 persone con WebSocket veri; doppioni, cadute, rientri, pause, sostituti. Conviene il server accelerato: `npx wrangler dev scripts/qa/veloce.mjs` |
| `automatica.mjs` | una partita con i tempi veri del Narratore Automatico; `--riavvii 60` spegne e riaccende il server mentre si gioca |
| `interfaccia.mjs`, `interfaccia-online.mjs` | ogni schermata nei tre universi: sbordi, pulsanti coperti, contrasto, finestre da tastiera |
| `schermate.mjs`, `chat.mjs`, `assistente.mjs` | nomi lunghi, chat dei lupi, doppi tocchi e timer |
| `gestione.mjs` | espulsioni, partita terminata, stanza chiusa, pannello Superadmin, falsa traccia e guida |
| `archivio.mjs`, `ripresa.mjs` | telefono che non salva o con dati rovinati, ripresa, uso senza rete, aggiornamento, backup |
| `audio.mjs`, `risorse.mjs` | l’audio misurato mentre suona; ogni file si apre, nessuno manca o avanza |

In testa a ogni script ci sono comando e opzioni.

### Attivarlo (una volta sola, da telefono)

1. Crea un account gratuito su **dash.cloudflare.com**. Apri **Workers e Pages** una volta: ti chiede di scegliere
   un sottodominio `*.workers.dev` (es. `peppe`).
2. Copia l’**Account ID**: è nella pagina **Workers e Pages**, colonna a destra (oppure nell’indirizzo del pannello).
3. Crea un token: **Profilo (icona in alto a destra) → API Tokens → Create Token → modello «Edit Cloudflare
   Workers» → Use template**; in *Account Resources* scegli il tuo account, poi **Continue → Create Token** e copialo.
4. Su GitHub apri il repository → **Settings → Secrets and variables → Actions → New repository secret** e crea:
   - `CLOUDFLARE_API_TOKEN` con il token;
   - `CLOUDFLARE_ACCOUNT_ID` con l’Account ID.
5. Rilancia il workflow (**Actions → Test, build e pubblicazione → Run workflow**). Il gioco sarà su
   `https://lupus-online.<tuo-sottodominio>.workers.dev`.

Senza i due segreti il workflow salta questa parte e pubblica solo l’app del narratore.

### Sviluppo

```bash
npm run dev:online      # build delle pagine e server locale su http://localhost:8787
npm run deploy:online   # pubblicazione manuale (serve aver fatto `npx wrangler login`)
```
