Illustrazioni delle carte: `<universo>/<ruolo>.webp`, verticali 2:3 (es. `pirati/veggente.webp`).
Universi: classico, harrypotter, pirati (One Piece). Ruoli: lupo, veggente, lupetto, tenente, medium, gufo, burattinaio, pettegola, fantasma, guaritrice, cupido, criceto, scemo, indemoniato, truccavoti, mitomane, cittadino.
Le carte di `classico` hanno il nome del ruolo nel cartiglio in basso: si mostrano intere e le scene ne usano la parte sopra (y < 806 su 1080).
Le carte di `harrypotter` sono 3:4, con il ruolo scritto in alto e il personaggio in basso: si mostrano intere, con il ritaglio delle scene in `src/ui/art/photos.ts` (`crops` lo corregge per un singolo ruolo).
Quelle di `pirati` hanno già disegnati ruolo e personaggio: anche queste si mostrano intere.
Le immagini mancanti sono sostituite dal disegno (classico) o dallo stemma del ruolo (altri universi).
Sotto ogni immagine la carta aggiunge una fascia con il nome (il personaggio o, nel classico, il ruolo) e la squadra.
Tutti gli universi sono completi. Per Harry Potter e One Piece il personaggio di ogni ruolo è in `src/logic/universes.ts` (`characters`); i ruoli che in un universo hanno un altro nome (contadino nel classico; babbano e pettegolo in Harry Potter; marinaio nei pirati) sono in `words`, ma il file si chiama sempre con il ruolo di gioco. I prompt per il classico sono in `docs/prompt-carte.md`.
