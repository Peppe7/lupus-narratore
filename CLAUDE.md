# Lupus Narratore

- Parti dal percorso, testo o simbolo indicato. Se il punto di intervento è incerto, cerca la voce in PROJECT_MAP.md. Apri solo la guida pertinente se serve.
- Narratore locale in src/ui, stanze in src/online, regole condivise in src/logic, sito in src/site. Distingui la modalità prima di modificare schermate omonime.
- Usa ricerche mirate (es. `rg -n 'function Lobby' src/online/client/OnlineApp.tsx`) e leggi il blocco interessato. Riutilizza il contesto già raccolto. Evita scansioni complete, asset, lockfile e rapporti QA salvo necessità.
- Segui import, chiamanti o test quando emerge una dipendenza concreta. Limita la patch alla richiesta e preserva le modifiche esistenti.
- Verifica il diff e usa `npm test -- percorso/del/test` per i casi mirati. Amplia i test per cambi condivisi. Riporta in breve esito e verifiche mancanti.
- Se sposti un punto di ingresso o cambi un comando documentato, correggi solo le voci coinvolte nella mappa o nelle guide. Per modifiche cosmetiche lascia la documentazione invariata.
