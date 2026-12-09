// Animazioni dei personaggi: tutti i numeri in un posto.
//
// Ogni fotogramma è un PNG con sfondo trasparente in `path`, chiamato
// <animazione>_<numero>.png e numerato da 0 (idle_0.png, idle_1.png, ...).
// Tutti i PNG di un personaggio hanno la stessa misura (frameW × frameH) e i
// piedi nello stesso punto (pivot): così il personaggio non "balla" tra un
// fotogramma e l'altro e si può specchiare a sinistra senza spostarsi.
// 1 pixel del PNG = RG.SPRITE_SCALE pixel del mondo. I personaggi guardano a destra.
//
// Per ogni animazione:
//   frames       quanti fotogrammi
//   fps          fotogrammi al secondo
//   loop         true: ricomincia; false: si ferma all'ultimo
//   impactFrame  (attacco) il fotogramma in cui il pugno colpisce: lì parte
//                l'evento di impatto (colpo ai nemici, pausa d'impatto, scossa)
//   lock         true: idle e run non la interrompono finché non è finita
//   interruptBy  le sole animazioni che possono interromperla prima della fine
//   next         dove andare a fine animazione (se non è loop)
//   hold         resta sull'ultimo fotogramma (sconfitta)
//   dustFrames, ghostFrame, landFrame   fotogrammi in cui partono polvere dei passi,
//                scia dorata del pugno e polvere dell'atterraggio
window.RG = window.RG || {};

RG.ANIMATIONS = {
  julius: {
    path: 'assets/sprites/julius/',
    frameW: 130, frameH: 126,
    pivot: { x: 51, y: 114 },
    anims: {
      // calmo, respiro, scariche, grido, scariche, respiro
      idle:   { frames: 6, fps: 6,  loop: true },
      // 4 passi del foglio con le pose intermedie; polvere quando il piede tocca
      run:    { frames: 8, fps: 14, loop: true, dustFrames: [0, 4] },
      // carica, spinta, spinta in avanti, impatto col lampo dorato, 2 di recupero
      attack: { frames: 6, fps: 36, loop: false, impactFrame: 3, ghostFrame: 1, lock: true, interruptBy: ['attack', 'defeat'], next: 'idle' },
      // contraccolpo, spinto indietro, si rimette
      hurt:   { frames: 3, fps: 15, loop: false, lock: true, interruptBy: ['attack', 'defeat'], next: 'idle' },
      // colpo, barcolla, caduta, crollo (polvere), rimbalzo, a terra
      defeat: { frames: 6, fps: 10, loop: false, lock: true, interruptBy: [], hold: true, landFrame: 3 },
    },
  },

  // Boss della zona 1 (Lord Silas Thorne, nome provvisorio). Finché in
  // assets/sprites/baron/ non ci sono TUTTI i PNG elencati qui, il gioco usa lo
  // sprite provvisorio disegnato dal codice. Numero di fotogrammi e tempi
  // presi dal foglio di riferimento di andrea.
  // Le animazioni d'attacco non vanno a tempo fisso: si allungano o accorciano
  // per stare nel preavviso deciso in js/config.js. Fino a impactFrame è il
  // preavviso, impactFrame è l'istante del colpo, il resto è il recupero.
  baron: {
    path: 'assets/sprites/baron/',
    frameW: 192, frameH: 192,
    pivot: { x: 96, y: 180 },
    anims: {
      idle:   { frames: 10, fps: 8,  loop: true },
      // corsa mentre insegue l'eroe
      run:    { frames: 10, fps: 12, loop: true },
      // pugno con fendente: carica, colpo (impatto), scia del fendente, recupero
      punch:  { frames: 13, impactFrame: 9 },
      // lancio dei coltelli: il coltello parte su impactFrame
      throw:  { frames: 9,  impactFrame: 5 },
      // evocazione: mano alzata, il portale si apre su impactFrame
      summon: { frames: 5,  impactFrame: 4 },
      // carica: si concentra (aura), poi lo scatto parte su impactFrame;
      // durante lo scatto restano gli ultimi fotogrammi. La usa anche la corona di sangue.
      charge: { frames: 8,  impactFrame: 6 },
    },
  },

  // Vampiro (nemico base). Fotogrammi generati da tools/vampiro.js con
  // tools/genera-vampiro.html: si possono ritoccare o rifare a mano tenendo
  // tela, nomi e piedi uguali. Se ne manca uno il gioco usa il vampiro piccolo
  // disegnato dal codice. L'artigliata non va a tempo fisso: segue i tempi di
  // js/config.js (enemies.vampire.claw): fotogrammi 0-3 durante il preavviso,
  // 4-6 durante il colpo (4 = la scia degli artigli), 7-9 durante il recupero.
  vampire: {
    path: 'assets/sprites/vampire/',
    frameW: 160, frameH: 144,
    pivot: { x: 70, y: 134 },
    anims: {
      idle:   { frames: 6, fps: 8, loop: true },
      walk:   { frames: 8, fps: 12, loop: true },
      attack: { frames: 10, windup: [0, 3], strike: [4, 6], recover: [7, 9] },
      hurt:   { frames: 3, fps: 16 },
      // poi il corpo si sbriciola in cenere (effetto del codice)
      death:  { frames: 5, fps: 14 },
    },
  },
};
