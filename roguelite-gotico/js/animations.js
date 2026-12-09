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
      attack: { frames: 6, fps: 36, loop: false, impactFrame: 3, ghostFrame: 1, lock: true, interruptBy: ['attack', 'defeat', 'dash', 'parry'], next: 'idle' },
      // contraccolpo, spinto indietro, si rimette
      hurt:   { frames: 3, fps: 15, loop: false, lock: true, interruptBy: ['attack', 'defeat', 'dash', 'parry'], next: 'idle' },
      // colpo, barcolla, caduta, crollo (polvere), rimbalzo, a terra
      defeat: { frames: 6, fps: 10, loop: false, lock: true, interruptBy: [], hold: true, landFrame: 3 },
      // Difesa (fotogrammi da tools/julius-difesa.py, provvisori).
      // scatto: si abbassa, parte inclinato in avanti (1-3, scia dorata), frena, si rimette
      dash:     { frames: 6, fps: 24, loop: false, lock: true, interruptBy: ['defeat'], next: 'idle', ghostFrames: [1, 2, 3] },
      // parata: alza la guardia, il disco solare si accende davanti ai pugni (1-4), la abbassa
      parry:    { frames: 6, fps: 14, loop: false, lock: true, interruptBy: ['parryHit', 'hurt', 'defeat', 'dash'], next: 'idle' },
      // parata riuscita: il colpo si infrange sul disco (0), il disco esplode (1-2), grido, torna in guardia
      parryHit: { frames: 6, fps: 14, loop: false, lock: true, interruptBy: ['attack', 'defeat', 'dash', 'parry'], next: 'idle' },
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

  // ---------- nemici ----------
  // Fotogrammi generati da tools/vampiro.js e tools/nemici.js con
  // tools/genera-nemici.html: si possono ritoccare o rifare a mano tenendo
  // tela, nomi e piedi uguali. Se ne manca uno il gioco usa per quel nemico lo
  // sprite piccolo disegnato dal codice.
  // Per ogni nemico: move = animazione di quando si sposta; chest = di quanti
  // pixel del mondo alzare le scintille dei colpi; shadow = [larghezza, altezza]
  // dell'ombra. Gli attacchi non vanno a tempo fisso: seguono i tempi di
  // js/config.js (melee o ranged) e scorrono i fotogrammi indicati da
  // windup (preavviso), strike (colpo) e recover (recupero).

  // Vampiro: artigliata, 4 = la scia degli artigli.
  vampire: {
    move: 'walk', chest: 26, shadow: [16, 5],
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

  // Zombie: afferrata a due mani (4 = scia delle braccia); rise = esce dal terreno.
  zombie: {
    path: 'assets/sprites/zombie/',
    frameW: 160, frameH: 144, pivot: { x: 70, y: 134 },
    move: 'walk', chest: 22, shadow: [16, 5],
    anims: {
      idle:   { frames: 4, fps: 5, loop: true },
      walk:   { frames: 8, fps: 9, loop: true },
      attack: { frames: 9, windup: [0, 3], strike: [4, 5], recover: [6, 8] },
      rise:   { frames: 8 },
      hurt:   { frames: 3, fps: 16 },
      death:  { frames: 6, fps: 14 },
    },
  },

  // Mastino: balzo col morso (3-4 in volo, 4 = morso con la scia).
  hound: {
    path: 'assets/sprites/hound/',
    frameW: 160, frameH: 112, pivot: { x: 80, y: 104 },
    move: 'run', chest: 10, shadow: [22, 6],
    anims: {
      idle:   { frames: 4, fps: 6, loop: true },
      run:    { frames: 8, fps: 16, loop: true },
      attack: { frames: 8, windup: [0, 2], strike: [3, 5], recover: [6, 7] },
      hurt:   { frames: 3, fps: 16 },
      death:  { frames: 5, fps: 12 },
    },
  },

  // Maggiordomo: lancio dei coltelli. Il coltello parte all'inizio di strike (5).
  butler: {
    path: 'assets/sprites/butler/',
    frameW: 160, frameH: 144, pivot: { x: 70, y: 134 },
    move: 'walk', chest: 28, shadow: [16, 5],
    anims: {
      idle:   { frames: 4, fps: 5, loop: true },
      walk:   { frames: 8, fps: 11, loop: true },
      throw:  { frames: 8, windup: [0, 4], strike: [5, 5], recover: [6, 7] },
      hurt:   { frames: 3, fps: 16 },
      death:  { frames: 5, fps: 14 },
    },
  },

  // Pipistrello: vola sempre, il punto dei piedi è l'ombra a terra.
  bat: {
    path: 'assets/sprites/bat/',
    frameW: 96, frameH: 96, pivot: { x: 48, y: 92 },
    move: 'fly', chest: 22, shadow: [8, 3],
    anims: {
      fly:    { frames: 6, fps: 16, loop: true },
      hurt:   { frames: 2, fps: 16 },
      death:  { frames: 4, fps: 12 },
    },
  },
};
