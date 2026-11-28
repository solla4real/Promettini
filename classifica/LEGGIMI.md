# Classifica di Flappy Bar

La classifica sta in un Foglio Google. Chi apre il gioco dal link gioca ed entra in classifica senza account.

## Attivarla (una volta sola)

1. Apri **script.google.com** (dal telefono attiva "Sito desktop" nel browser) e crea un **Nuovo progetto**.
2. Cancella il codice che c'è, incolla tutto `Code.gs` e salva.
3. Nel menu delle funzioni in alto scegli **setup** e premi **▶ Esegui**. Autorizza l'accesso: Google avvisa che l'app non è verificata, scegli **Avanzate → Vai a … (non sicura)**, perché lo script è tuo. Lo script crea il Foglio "Classifica Flappy Bar" nel tuo Drive e ci copia il record fatto sulla versione Claude.
4. **Esegui il deployment → Nuovo deployment**. Come tipo scegli **Applicazione web**:
   - Esegui come: **Me**
   - Chi ha accesso: **Chiunque**
5. Copia l'**URL dell'applicazione web** (finisce con `/exec`) e mettilo in `flappy-bar.html` alla riga `const LEADERBOARD_URL = "";`.

Funziona anche incollando lo script in **Estensioni → Apps Script** di un Foglio già esistente: in quel caso usa quel Foglio.

## Da sapere

- Se modifichi `Code.gs`, pubblica le modifiche con **Esegui il deployment → Gestisci deployment → Modifica → Nuova versione**. Così l'URL resta lo stesso.
- Per togliere un punteggio sospetto basta cancellare la sua riga nel foglio.
- Lo script rifiuta punteggi sopra 5000 e più di un invio ogni 2 secondi per giocatore. Sono controlli di base, non un antitruffa.
