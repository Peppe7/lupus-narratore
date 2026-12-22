# Lupus

Un solo sito con due modi di giocare, stessa grafica, stessi ruoli e stesse regole:
**https://lupus-online.giuseppe-federica.workers.dev** → «Siamo insieme» (`/narratore`, assistente) o
«Siamo lontani» (`/online`, gioco a stanze). Codice d'ingresso: `src/site/main.tsx`. La copia dell'assistente su
GitHub Pages resta attiva e rimanda al sito unico.

## Assistente del narratore

Progressive Web App per iPhone che assiste il **narratore** di una variante di lupi e villaggio.
La usa solo il narratore, su un unico telefono, durante la partita dal vivo: i ruoli si distribuiscono
in segreto e nell’app si annota chi ha quale ruolo.

- **Carte coperte**: si inseriscono solo i nomi; nella prima notte, quando un ruolo apre gli occhi, si tocca chi è.
  I sospetti della prima notte si contano a fine notte, quando i ruoli sono noti. Chi preferisce può assegnare i
  ruoli prima di cominciare.
- **Composizione a scelta**: numero di lupi deciso dal narratore; veggente, lupetto e tenente sempre uno; ruoli
  facoltativi **medium**, **gufo**, **puttana** (riporta in vita, 2 volte a partita), **criceto mannaro**,
  **indemoniato** e **mitomane**.
- Notte passo per passo, con la frase da dire in grande e il riquadro **Ricorda** con le regole valide in quel momento.
- Scelte non valide bloccate con il motivo; ruoli morti chiamati comunque.
- Mattina con il testo da leggere, monete e poteri; giorno con votazione, doppio voto e ballottaggio.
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
public/icons/     icona SVG originale e PNG generate
scripts/          generazione delle icone PNG dall’SVG (npm run icons)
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

Illustrazioni e icone sono originali (SVG disegnati a mano). I font Cinzel e Inter sono inclusi nel progetto
(pacchetti `@fontsource`, licenza SIL OFL).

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
| `public/sounds/campana.m4a` | «Church Bell» (rintocco del timer) | Ulrich Metzner (tagliato da qubodup) | opengameart.org/content/church-bell |

Tutti i file sono CC0 (dominio pubblico) tranne `campana.m4a`, distribuito con licenza
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) (© 2008-2010 Ulrich Metzner).
I versi provengono dalla raccolta CC0 del pacchetto [AntumMT/mod-sounds](https://github.com/AntumMT/mod-sounds).
Tutti i file sono stati normalizzati e convertiti in AAC per la compatibilità con iPhone.

## Universi

Villaggio, Mitologia greca, Fiaba, Pirati e Giganti cambiano luoghi, illustrazioni, frasi, racconto e colori; i ruoli si chiamano uguale ovunque (`src/logic/universes.ts`);
regole e frasi delle monete restano uguali. Le illustrazioni vanno in `src/assets/carte/<universo>/<ruolo>.webp`;
i prompt per generarle sono in `docs/prompt-carte.md`.

## Due versioni

| | Assistente narratore | Online |
|---|---|---|
| Quando | siete nella stessa stanza | siete lontani |
| Chi ha lo schermo | solo chi narra | tutti |
| Indirizzo | GitHub Pages (PWA, anche senza rete) | Cloudflare |

Regole, universi e carte sono gli stessi; ogni ingresso rimanda all'altro (`src/links.ts`).

## Gioco online (con gli amici su Discord)

**Voce del narratore.** Le frasi sono registrate in `online/voce` con Kokoro-82M (Apache 2.0, voce `im_nicola`, pronuncia
italiana di espeak-ng), intere, tagliate solo attorno ai nomi, e ricomposte nel telefono con un riverbero (`src/online/client/voice.ts`). Se cambi
una frase, il test `voce` segnala le registrazioni mancanti: si rifanno con `scripts/generate-voce.py`. I nomi
stanno in `scripts/voce-nomi.txt`; quelli che mancano li legge la voce del telefono.

Per provarlo in pochi, chi crea la stanza può aggiungere giocatori di prova: scelgono a caso e lasciano il
posto a chi entra. Da computer può anche aprire altri giocatori, ognuno in una scheda (`?g=…` dà a ogni scheda
un'identità sua). Gli sfondi in `src/online/client/sfondi` si rigenerano con
`python3 scripts/generate-sfondi.py` (numpy e Pillow).

Oltre all’app del narratore c’è una versione **online**: ognuno gioca dal proprio telefono, la voce resta su
Discord. Gira su **Cloudflare** (piano gratuito): un piccolo server tiene la partita e manda a ogni telefono solo
quello che quella persona può sapere.

- **Sala d’attesa**: chi crea la stanza riceve un codice e un link da incollare su Discord.
- **Due modi di gioco**, a scelta di chi crea la stanza:
  - *Narratore in carne e ossa*: una persona conduce, vede tutto, legge le frasi e decide quando andare avanti;
  - *Narratore automatico*: l’app chiama i ruoli da sola, con voce, suoni e tempi; giocano tutti.
- Di notte lo schermo di chi dorme è nero e uguale per tutti; si “sveglia” solo il telefono del ruolo chiamato.
  I lupi scelgono insieme (si va avanti quando sono tutti d’accordo), sospetti, monete e voti si danno sul telefono.
- I morti diventano fantasmi e vedono tutto. A fine partita: ruoli di tutti e racconto.
- Stesse regole dell’app del narratore (stesso codice e stessi test), con un’eccezione: la falsa traccia posata sul
  veggente non viene rifiutata (lo rivelerebbe ai lupi), semplicemente va sprecata.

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
