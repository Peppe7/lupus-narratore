---
paths:
  - "src/online/**/*"
  - "worker/**/*"
---
Per modifiche ai dati inviati ai giocatori controlla viewFor in src/online/room.ts. Mantieni i segreti fuori dai messaggi destinati agli altri giocatori. Esegui `npm test -- src/online/__tests__/segretezza.test.ts` quando cambia la visibilità.
