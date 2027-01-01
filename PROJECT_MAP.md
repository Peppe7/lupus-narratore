# Lupus • dove intervenire

| Richiesta | Primo file da consultare |
|---|---|
| Home del sito, stile | src/site/Landing.tsx · src/site/landing.css |
| Percorsi e modalità | src/links.ts · src/site/main.tsx |
| Navigazione narratore locale | src/App.tsx |
| Preparazione, notte, partita locale | src/ui/screens/Setup.tsx · src/ui/screens/Night.tsx · src/ui/screens/Game.tsx |
| Stile comune, atmosfera | src/styles.css · src/atmosphere.css |
| Fine partita, chi era chi, notti e giorni | src/ui/Finale.tsx · src/ui/finale.css |
| Riepilogo notte (storico) | src/ui/NightRecap.tsx · src/ui/night-recap.css |
| Salvataggi, storico | src/ui/storage.ts · src/ui/screens/History.tsx |
| Ruoli, regole, azioni | src/logic/roles.ts · src/logic/rules.ts · src/logic/reducer.ts |
| Preparazione e universi | src/logic/setup.ts · src/logic/universes.ts |
| Lobby, partita online, carta personale | src/online/client/OnlineApp.tsx (Lobby, GameScreen, MyCard) |
| Carta chiamata di notte, addio a chi esce | src/online/client/Cards.tsx · src/online/client/Farewell.tsx · src/online/client/cards.css |
| Appunti dei giocatori | src/ui/Notes.tsx · src/ui/noteSections.ts · src/online/choices.ts |
| Comandi stanza e stile | src/online/client/RoomControls.tsx · src/online/client/room-controls.css |
| Messaggi e stato stanza | src/online/protocol.ts · src/online/room.ts |
| Bot difficili: cosa sanno, cosa dicono, chi votano | src/online/bots.ts · src/online/room.ts (mindOf, speakers, botMsg) |
| Frasi dei bot, secondo l'umore | src/online/bot-lines.ts |
| Pulsanti per parlare ai bot | src/online/say.ts · src/online/client/SayPanel.tsx |
| Ruoli in partita, con le schede | src/online/client/RolesInPlay.tsx · src/logic/rules.ts (rolesInPlay) |
| Voce online | src/online/client/voice.ts · src/online/voice-text.ts |
| Registrazioni della voce, versione, uso senza rete | scripts/generate-voce-elevenlabs.py · src/online/voce-versione.json · src/ui/offlineVoice.ts |
| Superadmin | src/site/Superadmin.tsx · worker/superadmin.ts |
| Backend Cloudflare | worker/index.ts · wrangler.jsonc |

Per approfondire scegli una guida in docs/claude/ fra locale.md, motore.md e online.md.
