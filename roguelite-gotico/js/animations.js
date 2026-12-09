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
    frameW: 288, frameH: 208,
    pivot: { x: 144, y: 196 },
    // i fotogrammi sono a risoluzione doppia (piu' dettaglio): in gioco 1 px = 0.66 px mondo
    scale: 0.66,
    anims: {
      // guardia con il respiro
      idle:   { frames: 4, fps: 3,  loop: true },
      // camminata mentre insegue l'eroe
      run:    { frames: 8, fps: 10, loop: true },
      // pugno con fendente: carica, colpo (impatto), scia, recupero
      punch:  { frames: 8, impactFrame: 2 },
      // lancio dei coltelli: i coltelli partono su impactFrame
      throw:  { frames: 8, impactFrame: 4 },
      // scatto: accovacciato, poi lo slancio con l'aura (ripetuto durante lo scatto)
      dash:   { frames: 3, impactFrame: 1 },
      // pugni carichi, montante, esplosione (impatto): la usa la corona di sangue;
      // gli ultimi due fotogrammi chiudono anche lo scatto
      blast:  { frames: 5, impactFrame: 2 },
      // evocazione: urlo, il portale si apre su impactFrame
      summon: { frames: 3, impactFrame: 1 },
      // esplosione ad area: occhi rossi, si accovaccia, scoppio su impactFrame
      burst:  { frames: 8, impactFrame: 5 },
    },
  },

};
