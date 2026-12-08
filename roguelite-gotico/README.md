# Alba Cremisi — prototipo (passi 1, 2 e 3)

Apri `index.html` nel browser (anche direttamente dal disco) o da GitHub Pages.

- **Computer**: WASD o frecce per muoversi, J, Z o clic tenuto per la raffica di pugni, Invio per iniziare e ricominciare.
- **Telefono**: pollice sinistro per muoversi (joystick che compare dove tocchi), tieni premuto a destra per i pugni.
- **Level up**: 1, 2, 3 oppure frecce e Invio oppure clic; da telefono tocca una carta.

## Passo 2: progressione nella partita

- I nemici sconfitti lasciano **gemme d'esperienza** (azzurre, dorate e rosse in base al valore) che vengono attirate quando ti avvicini. Barra dell'esperienza in alto.
- A ogni **livello** il tempo si ferma e scegli 1 potenziamento tra 3 a caso: salute, danno, velocità dei pugni, portata, velocità di movimento, raggio di raccolta, rigenerazione, riduzione dei danni. Ognuno ha un livello massimo; se sono tutti al massimo esce una cura. Valgono solo per la partita in corso. Alla ripresa un'onda dorata respinge i nemici vicini.
- **Ondate**: una nuova ogni 30 secondi, con più nemici, spawn più fitti e nemici più resistenti. Dall'ondata 2 arrivano i **pipistrelli** (fragili e veloci, anche a sciami), dalla 3 gli **zombie** (lenti e resistenti), dalla 5 gli accerchiamenti di zombie. Tetto di 220 nemici vivi.
- Tutti i numeri (curva dell'esperienza, potenziamenti, ondate, nemici) sono in `js/config.js`.

## Passo 3: monete e bottega

- I nemici possono lasciare **monete** (vampiri 35% da 1, zombie 50% da 2, pipistrelli 15% da 1), attirate come le gemme. Contatore in alto a destra.
- Alla morte le monete vanno in banca e si torna al **menu principale** (lì in futuro si sceglierà il personaggio). Dal menu si apre la **Bottega**: 8 potenziamenti **permanenti** a livelli con prezzo crescente (×1,6 a livello): Vigore, Nocche dure, Mani svelte, Gambe allenate, Occhio attento, Borsa capiente (+% monete), Mente sveglia (+% esperienza), Rinascita (una volta a partita ti rialzi con metà salute). Si sommano ai potenziamenti del level up, che invece si azzerano a ogni partita.
- **Rimborsa**: restituisce tutte le monete spese (serve un secondo tocco per confermare).
- Da tastiera: frecce per spostarsi, Invio per comprare.
- **Salvataggio** in `localStorage` (chiave `albaCremisi.salvataggio`): monete, livelli, partite giocate, record. Se la memoria non è disponibile o è piena il gioco continua e avvisa; un salvataggio danneggiato viene copiato in `albaCremisi.salvataggio.danneggiato` e si riparte da zero. Prezzi ed effetti in `js/config.js` (`shop`, `coin` di ogni nemico).

## Moduli (script classici, namespace globale `RG`)

| File | Contenuto |
|---|---|
| `js/config.js` | Tutti i numeri da bilanciare: eroe, vampiro, spawn, zona |
| `js/meta.js` | Progressi permanenti: monete in banca, bottega (acquisto, rimborso, prezzi), salvataggio con gestione degli errori. Non disegna nulla |
| `js/sim.js` | Regole e stato del gioco (`newGame`, `step`), generazione della zona, collisioni. Non disegna nulla: emette `state.events` |
| `js/input.js` | Tastiera, mouse e touch → comando `{ mx, my, attack, confirm }` |
| `js/pixelart.js` | Motore per pixel art dal codice: arti a capsula con luce e ombra, poligoni, griglie a mano, contorni |
| `js/animations.js` | Configurazione delle animazioni: fotogrammi, fps, loop, fotogramma d'impatto, blocchi, pivot |
| `js/animator.js` | Caricamento dei PNG e macchina a stati delle animazioni (idle, run, attack, hurt, defeat) con eventi di impatto e di fine |
| `assets/sprites/julius/` | Fotogrammi di Julius GoldSun: un PNG trasparente per fotogramma, `<animazione>_<n>.png`, tutti 130×126 con i piedi in (51, 114) |
| `js/sprites.js` | Carica i fotogrammi di Julius; personaggi a scheletro per vampiro, zombie, pipistrello, gemme (e un Julius di riserva disegnato dal codice) |
| `js/tiles.js` | Scenario in pixel art: terreno, strade, campi, case a graticcio, alberi, rovine, archi, recinti, lampioni |
| `js/renderer.js` | Disegno su canvas: il mondo su un canvas piccolo ingrandito a pixel netti, poi effetti, HUD e schermate a piena risoluzione |
| `js/main.js` | Ciclo a passo fisso 60/s e `requestAnimationFrame` |

## Ipotesi del passo 1 (da confermare)

- Script classici invece di ES modules: con gli ES modules il gioco non parte aprendo il file dal disco.
- L'attacco va verso l'ultima direzione di movimento (8 direzioni), lo sprite si specchia solo a destra o a sinistra.
- I nemici inseguono in linea retta e scivolano lungo gli ostacoli, senza pathfinding.
- La separazione tra nemici usa una griglia spaziale (passo 2), così regge 200 nemici a 60 fps.

## Stile grafico

Pixel art a risoluzione doppia: 1 pixel = 0,75 pixel del mondo, circa 760 pixel di gioco sul lato corto dello schermo, la stessa densità del foglio di Julius. Julius viene dal suo foglio; nemici e scenario sono generati dal codice alla stessa risoluzione. I personaggi sono manichini a ossa: ogni fotogramma è una posa (angoli di braccia, gambe e busto), e gli arti vengono disegnati con luce dall'alto a sinistra e contorno scuro. Per aggiungere un fotogramma basta aggiungere una posa in `js/sprites.js`. Personaggi originali (nessun personaggio di opere esistenti). Testi col carattere VT323 di Google Fonts; senza rete si usa un monospaziato.

## Animazioni di Julius

- I fotogrammi stanno in `assets/sprites/julius/`, uno per file: `idle_0.png` … `idle_3.png`, `run_0..3`, `attack_0..3`, `hurt_0`, `defeat_0..3`.
- Ogni PNG è 130×126 px, sfondo trasparente, con i piedi nel pixel (51, 114) e Julius che guarda a destra. Per sostituire un fotogramma basta sovrascrivere il file; per cambiarne il numero o la velocità si modifica `js/animations.js`.
- La macchina a stati (`js/animator.js`) non lascia che idle o run interrompano il pugno o la sconfitta. Il pugno si può ripetere (raffica); la sconfitta resta sull'ultimo fotogramma.
- Il fotogramma d'impatto dell'attacco (`impactFrame`) è anche il momento in cui la simulazione colpisce i nemici e fa la pausa d'impatto; il renderer aggiunge onda d'urto e scossa. La scritta "Sei caduto" arriva quando finisce l'animazione di sconfitta.
