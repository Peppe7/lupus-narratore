# Narratore locale

Per un pulsante cerca il testo in src/ui/screens. Se usa un componente condiviso, controlla src/ui/components.tsx e restringi il selettore alla schermata richiesta.

- Timer visivo in src/ui/screens/Timer.tsx, logica in src/ui/timer.ts. Verifica con `npm test -- src/ui/__tests__/timer.test.ts`.
- Preferenze audio in src/ui/AudioMenu.tsx, effetti in src/ui/sounds.ts. Test in src/ui/__tests__/suoni.test.ts.
- Per problemi al ripristino segui src/ui/storage.ts e src/ui/safeStorage.ts. Verifica con `npm test -- src/ui/__tests__/salvataggio.test.ts`.

Per verificare il layout locale avvia `npm run dev`. Usa `npm run build` per tipi e bundle locale.
