# Classifica di Flappy Bar

La classifica sta in un Foglio Google. Chi apre il gioco dal link gioca ed entra in classifica senza account.

## Attivarla (una volta sola)

1. Crea un Foglio Google nuovo, per esempio "Classifica Flappy Bar".
2. Apri **Estensioni → Apps Script**, cancella quello che c'è e incolla tutto `Code.gs`. Salva.
3. Clicca **Esegui il deployment → Nuovo deployment**. Come tipo scegli **Applicazione web**:
   - Esegui come: **Me**
   - Chi ha accesso: **Chiunque**
4. Clicca **Esegui il deployment** e autorizza l'accesso. Google avvisa che l'app non è verificata: scegli **Avanzate → Vai a … (non sicura)**, perché lo script è tuo.
5. Copia l'**URL dell'applicazione web** (finisce con `/exec`) e mettilo in `flappy-bar.html` alla riga `const LEADERBOARD_URL = "";`.

Al primo accesso lo script crea il foglio "Classifica" e ci copia il record fatto sulla versione Claude.

## Da sapere

- Se modifichi `Code.gs`, pubblica le modifiche con **Esegui il deployment → Gestisci deployment → Modifica → Nuova versione**. Così l'URL resta lo stesso.
- Per togliere un punteggio sospetto basta cancellare la sua riga nel foglio.
- Lo script rifiuta punteggi sopra 5000 e più di un invio ogni 2 secondi per giocatore. Sono controlli di base, non un antitruffa.
