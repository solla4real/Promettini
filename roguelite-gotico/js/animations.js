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
window.RG = window.RG || {};

RG.ANIMATIONS = {
  julius: {
    path: 'assets/sprites/julius/',
    frameW: 130, frameH: 126,
    pivot: { x: 51, y: 114 },
    anims: {
      idle:   { frames: 4, fps: 5,  loop: true },
      run:    { frames: 4, fps: 10, loop: true },
      // carica, spinta, impatto col lampo dorato, recupero
      attack: { frames: 4, fps: 24, loop: false, impactFrame: 2, lock: true, interruptBy: ['attack', 'defeat'], next: 'idle' },
      hurt:   { frames: 1, fps: 5,  loop: false, lock: true, interruptBy: ['attack', 'defeat'], next: 'idle' },
      // colpo, caduta, crollo, a terra
      defeat: { frames: 4, fps: 7,  loop: false, lock: true, interruptBy: [], hold: true },
    },
  },
};
