# Stanze online

Per la grafica cerca il componente in src/online/client/OnlineApp.tsx e la relativa classe in src/online/client/online.css. Per il narratore al tavolo parti da src/online/client/TableNarrator.tsx.

Per un comando segui il messaggio da src/online/client/connection.ts a src/online/protocol.ts e al ramo di handle in src/online/room.ts. Nello stesso file tick gestisce il tempo e viewFor costruisce la vista del destinatario.

Per riconnessioni controlla src/online/recovery.ts e src/online/__tests__/recovery.test.ts. Per tempi e voce scegli rispettivamente src/online/__tests__/orologio.test.ts o src/online/__tests__/voce.test.ts. Usa `npm run build:online` per tipi e bundle online.
