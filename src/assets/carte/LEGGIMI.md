Illustrazioni delle carte: `<universo>/<ruolo>.webp`, verticali 2:3 (es. `pirati/veggente.webp`).
Universi: classico, harrypotter, pirati (One Piece). Ruoli: lupo, veggente, lupetto, tenente, medium, gufo, burattinaio, pettegola, fantasma, guaritrice, cupido, criceto, scemo, indemoniato, truccavoti, mitomane, cittadino.
Le carte di `classico` hanno il nome del ruolo nel cartiglio in basso: si mostrano intere e le scene ne usano la parte sopra (y < 806 su 1080).
Le carte di `harrypotter` sono 3:4 con cornice e nome già disegnati: si mostrano intere, con il ritaglio delle scene in `src/ui/art/photos.ts`.
Quelle di `pirati` hanno già disegnati ruolo e personaggio: anche queste si mostrano intere.
Le immagini mancanti sono sostituite dal disegno (classico) o dallo stemma del ruolo (altri universi).
`classico` e `pirati` sono completi. In `harrypotter` mancano ancora burattinaio, pettegola, fantasma, cupido, scemo e truccavoti: basta aggiungere il file con il nome del ruolo. Per Harry Potter il personaggio si aggiunge in `src/logic/universes.ts` (`characters`). I prompt per il classico sono in `docs/prompt-carte.md`.
