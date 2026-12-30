# Regole condivise

Per un voto o un potere cerca il tipo di azione in src/logic/types.ts e i relativi rami di validateAction e gameReducer in src/logic/reducer.ts. Controlla src/logic/rules.ts se cambia il risultato della partita.

Per il voto esegui `npm test -- src/logic/__tests__/voto.test.ts`. Per le monete verifica entrambe le modalità con `npm test -- src/logic/__tests__/monete.test.ts src/online/__tests__/monete-online.test.ts`. Per transizioni trasversali includi src/logic/__tests__/invarianti.test.ts.
