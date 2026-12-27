# Battute da registrare

Frasi del narratore automatico scritte ma non ancora registrate. Finché manca anche un solo pezzo, tutto quello che il
narratore dice in quella schermata lo legge la voce del telefono.

- File: `online/voce/<chiave>.m4a`, AAC mono a 24 kHz. La chiave viene dal testo (`clipId` in `src/online/voice-text.ts`):
  se cambia una virgola, cambia anche la chiave.
- «…» in fondo: subito dopo arriva un nome, quindi la voce resta sospesa. Le frasi che iniziano in minuscolo seguono un nome.
- Con la voce M5 di sempre: `VOCE=/tmp/testi.json npx vitest run voce`, poi `scripts/generate-voce.py`, che registra solo i
  file mancanti e aggiorna da solo `src/online/client/voce.json` e `src/online/durations.json`. Con registrazioni fatte in
  altro modo, la chiave e la durata in millisecondi vanno aggiunte a mano in quei due file.
- A lavoro finito si tolgono da qui le righe registrate: il test `voce` controlla che elenco e registrazioni combacino.

## Chiamate dei ruoli

| Chiave | Battuta |
| --- | --- |
| `a564166c` | Buongiorno burattinaio, a chi tocca la penitenza? |
| `7452366d` | Buongiorno pettegola, di chi vuoi sparlare? |
| `a6508af9` | Buongiorno fantasma, chi vuoi spaventare? |
| `c8ab8f05` | Buongiorno Cupido, vuoi scoccare le tue frecce? |
| `8c41c7d5` | Buongiorno scemo del villaggio. |
| `1d30322e` | Buongiorno truccavoti, vuoi scambiare i voti di qualcuno? |
| `27d74e0f` | Buongiorno fantasmi, chi volete spaventare? |

## Buonanotte ai ruoli

| Chiave | Battuta |
| --- | --- |
| `81c99212` | Buonanotte burattinaio. |
| `a4ae95fd` | Buonanotte pettegola. |
| `48cf20bf` | Buonanotte fantasma. |
| `699d9066` | Buonanotte Cupido. |
| `9beed816` | Buonanotte scemo del villaggio. |
| `adbc1d5e` | Buonanotte truccavoti. |
| `e8bb01e7` | Buonanotte fantasmi. |

## Penitenze del burattinaio (seguono il nome)

| Chiave | Battuta |
| --- | --- |
| `68f1277a` | oggi deve parlare in rima. |
| `44757609` | oggi deve parlare solo sottovoce. |
| `63068a92` | oggi deve parlare di sé in terza persona. |
| `5c0d0f53` | oggi deve finire ogni frase con eccì. |
| `e8ae2691` | oggi deve fare il verso del lupo prima di parlare. |
| `0f61ab8c` | oggi deve parlare cantando. |
| `cd0975ba` | oggi deve parlare al rallentatore. |
| `604669a5` | oggi deve rispondere solo con altre domande. |
| `c133bc2d` | oggi deve chiamare tutti maestà. |
| `fde922f0` | oggi deve ripetere due volte l’ultima parola di ogni frase. |
| `6086623f` | oggi deve parlare senza mai dire sì o no. |
| `24b5729e` | oggi deve fare un complimento a chiunque nomini. |

## Mattino: pettegola e fantasma

| Chiave | Battuta |
| --- | --- |
| `6ee3bb3f` | La pettegola ha confrontato… |
| `a8107854` | stessa fazione. |
| `f8c96173` | fazioni diverse. |
| `55726f98` | ha visto un fantasma: oggi non vota. |

## Esito del voto e vittoria

| Chiave | Battuta |
| --- | --- |
| `b58c5f0c` | Attenzione, voti truccati! Si scambiano quelli di… |
| `635a2055` | Era lo scemo del villaggio, e ha vinto! La partita continua per tutti gli altri. |
| `1759bf5b` | Il legame di Cupido si porta via anche… |
| `15027b72` | Ha vinto anche lo scemo del villaggio. |

## Atmosfera, prima delle chiamate

| Chiave | Battuta | Ruolo |
| --- | --- | --- |
| `e650efb7` | Un filo pende dal soffitto. All’altro capo, qualcosa si muove. | burattinaio |
| `7636fe76` | In soffitta una marionetta gira la testa. Nessuno tiene i fili. | burattinaio |
| `9390b31c` | Una tenda si scosta di un dito. Qualcuno prende nota. | pettegola |
| `56cf1af0` | Due finestre bisbigliano tra loro, da un lato all’altro della strada. | pettegola |
| `1b95801d` | Una candela si spegne. Poi si riaccende da sola. | fantasma |
| `050bffa3` | Nel corridoio vuoto, un passo trascina una catena. | fantasma |
| `25fcf759` | Una corda si tende nel buio. Il fischio arriva dopo. | Cupido |
| `1b6dd4b0` | Due cuori saltano un battito, nello stesso istante. | Cupido |
| `fabbb411` | In piazza qualcuno ride da solo, e saluta il pozzo. | scemo del villaggio |
| `6fe0d399` | Un sonaglio tintinna per strada. A quest’ora non c’è nessuno. | scemo del villaggio |
| `09ff0a0f` | Nell’urna vuota si sente frusciare la carta. | truccavoti |
| `4b54ed89` | Una mano cancella un nome. Un’altra lo riscrive. | truccavoti |
