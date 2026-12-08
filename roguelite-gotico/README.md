# Alba Cremisi — prototipo (passo 1)

Apri `index.html` nel browser (anche direttamente dal disco) o da GitHub Pages.

- **Computer**: WASD o frecce per muoversi, J, Z o clic tenuto per la raffica di pugni, Invio per iniziare e ricominciare.
- **Telefono**: pollice sinistro per muoversi (joystick che compare dove tocchi), tieni premuto a destra per i pugni.

## Moduli (script classici, namespace globale `RG`)

| File | Contenuto |
|---|---|
| `js/config.js` | Tutti i numeri da bilanciare: eroe, vampiro, spawn, zona |
| `js/sim.js` | Regole e stato del gioco (`newGame`, `step`), generazione della zona, collisioni. Non disegna nulla: emette `state.events` |
| `js/input.js` | Tastiera, mouse e touch → comando `{ mx, my, attack, confirm }` |
| `js/renderer.js` | Disegno su canvas, effetti dagli eventi, HUD, schermate titolo e morte |
| `js/main.js` | Ciclo a passo fisso 60/s e `requestAnimationFrame` |

## Ipotesi del passo 1 (da confermare)

- Script classici invece di ES modules: con gli ES modules il gioco non parte aprendo il file dal disco.
- L'attacco va verso l'ultima direzione di movimento (8 direzioni), lo sprite si specchia solo a destra o a sinistra.
- I nemici inseguono in linea retta e scivolano lungo gli ostacoli, senza pathfinding.
- Separazione tra nemici O(n²) con tetto di 45 nemici: per le ondate del passo 2 servirà una griglia spaziale.
