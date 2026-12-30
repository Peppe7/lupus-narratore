---
paths:
  - "src/logic/**/*"
---
Quando cambi una regola, verifica sia le azioni ammesse sia quelle respinte. Se cambia lo stato persistito, considera le partite già salvate e upgradeRoom in src/online/room.ts per le stanze online.
