// Dati di gioco: tutti i numeri da bilanciare stanno qui.
// Unità: pixel del mondo, secondi. Nomi provvisori.
window.RG = window.RG || {};

const pctOf = (v) => Math.round(v * 100);   // 0.15 → 15 (per i testi)

RG.CONFIG = {
  world: { w: 2400, h: 2400 },

  hero: {
    name: 'Julius GoldSun',
    radius: 14,
    speed: 160,              // px/s
    maxHp: 100,
    invuln: 0.7,             // secondi di invulnerabilità dopo un colpo
    knockback: 260,
    // Attacco base: raffica di pugni a corto raggio verso dove si guarda.
    attack: {
      damage: 12,
      cooldown: 0.16,        // un pugno ogni 0,16 s tenendo premuto
      range: 52,             // distanza dal centro dell'eroe
      halfArc: 1.05,         // mezzo angolo del cono, in radianti (~60°)
      knockback: 170,
      hitstop: 0.03,         // pausa d'impatto quando il pugno va a segno (s)
      hitstopEvery: 0.4,     // al massimo una pausa ogni 0,4 s, per non rallentare le raffiche
    },
  },

  enemies: {
    // xp: esperienza lasciata alla morte. Gli hp crescono con le ondate (vedi waves.hpGrowth).
    vampire: {
      name: 'Vampiro',
      radius: 13,
      speed: 92,
      hp: 36,
      contactDamage: 12,
      contactCooldown: 0.8,
      xp: 2,
      coin: { chance: 0.35, value: 1 },  // probabilità di lasciare una moneta e quanto vale
    },
    zombie: {
      name: 'Zombie',          // lento, resistente, arriva in massa
      radius: 14,
      speed: 52,
      hp: 70,
      contactDamage: 10,
      contactCooldown: 1.0,
      xp: 3,
      coin: { chance: 0.5, value: 2 },  // probabilità di lasciare una moneta e quanto vale
    },
    bat: {
      name: 'Pipistrello',     // fragile e velocissimo, arriva a sciami
      radius: 9,
      speed: 150,
      hp: 12,
      contactDamage: 5,
      contactCooldown: 0.7,
      xp: 1,
      coin: { chance: 0.15, value: 1 },  // probabilità di lasciare una moneta e quanto vale
    },
  },

  spawn: {
    distMin: 430,            // spawn fuori dallo schermo, attorno all'eroe
    distMax: 580,
    safeTime: 2,             // secondi senza nemici a inizio partita
  },

  // Ondate: ne inizia una nuova ogni `length` secondi e ognuna è più dura.
  // Per l'ondata n (da 1): intervallo tra gli spawn, nemici per spawn,
  // tetto di nemici vivi e moltiplicatore degli hp.
  waves: {
    length: 30,
    startInterval: 1.4, intervalDecay: 0.88, minInterval: 0.22,
    batchEvery: 2,           // +1 nemico per spawn ogni 2 ondate
    startMax: 8, maxPerWave: 14, maxCap: 220,
    hpGrowth: 0.12,          // +12% hp dei nemici a ogni ondata
    // Pesi dei tipi di nemico: dalla riga con `from` più alto ≤ n.
    mix: [
      { from: 1, vampire: 1 },
      { from: 2, vampire: 3, bat: 2 },
      { from: 3, vampire: 3, bat: 2, zombie: 3 },
      { from: 6, vampire: 4, bat: 3, zombie: 3 },
    ],
    // Eventi a inizio ondata: sciame di pipistrelli e accerchiamento di zombie.
    swarmFrom: 2, swarmEvery: 2, swarmBase: 6, swarmPerWave: 2,
    ringFrom: 5, ringEvery: 3, ringBase: 14, ringPerWave: 1.5, ringDist: 360,
  },

  // Esperienza e livelli (valgono solo per la partita in corso).
  xp: {
    first: 5,                // esperienza per passare dal livello 1 al 2
    add: 4,                  // ogni livello ne chiede `add` in più…
    growth: 1.08,            // …e poi l'8% in più
    magnet: 80,              // raggio di raccolta delle gemme
    maxGems: 260,            // oltre, le nuove gemme si fondono con quelle vecchie
    levelUpPush: 150,        // all'uscita dal level up i nemici vicini vengono respinti
  },

  // Potenziamenti del level up: se ne propongono 3 a caso tra quelli non al massimo.
  // `per` è l'effetto di ogni livello. Nomi e testi provvisori.
  upgrades: [
    { id: 'hp',     icon: '❤', name: 'Cuore saldo',       max: 5, per: 20,    desc: (v) => `+${v} salute massima, e la recuperi` },
    { id: 'damage', icon: '👊', name: "Pugni d'acciaio",   max: 6, per: 0.2,  desc: (v) => `+${Math.round(v * 100)}% danno dei pugni` },
    { id: 'rate',   icon: '💨', name: 'Raffica',           max: 5, per: 0.12, desc: (v) => `+${Math.round(v * 100)}% velocità dei pugni` },
    { id: 'reach',  icon: '🥊', name: 'Braccia lunghe',    max: 4, per: 0.15, desc: (v) => `+${Math.round(v * 100)}% portata dei pugni` },
    { id: 'speed',  icon: '👢', name: 'Passo leggero',     max: 4, per: 0.1,  desc: (v) => `+${Math.round(v * 100)}% velocità di movimento` },
    { id: 'magnet', icon: '✦', name: "Richiamo dell'alba", max: 4, per: 0.4,  desc: (v) => `+${Math.round(v * 100)}% raggio di raccolta` },
    { id: 'regen',  icon: '☀', name: 'Respiro profondo',  max: 4, per: 0.6,  desc: (v) => `Recuperi ${String(v).replace('.', ',')} salute al secondo` },
    { id: 'armor',  icon: '🛡', name: 'Pelle temprata',    max: 4, per: 0.1,  desc: (v) => `-${Math.round(v * 100)}% danni subiti` },
  ],
  // Se tutti i potenziamenti sono al massimo si offre questa.
  fallbackUpgrade: { id: 'heal', icon: '🍷', name: 'Tè caldo', max: Infinity, per: 0.4, desc: () => 'Recuperi il 40% della salute' },

  zones: [
    {
      id: 'borgo',
      name: 'Borgo di campagna',
      // Campagna vittoriana con rovine medievali.
      houses: 9, ruins: 7, trees: 70, fields: 6, lamps: 14,
    },
  ],

  // Monete: cadono dai nemici (vedi `coin` di ogni nemico), si raccolgono
  // come le gemme e si spendono nella bottega dopo la morte.
  coins: {
    maxOnGround: 150,        // oltre, le nuove monete si sommano a quelle a terra
  },

  // Bottega: potenziamenti PERMANENTI comprati con le monete tra una partita e l'altra.
  // Prezzo del livello n (da 0) = cost × growth^n, arrotondato a 5.
  // `per` è l'effetto di ogni livello; si somma ai potenziamenti del level up.
  // Nomi e testi provvisori.
  shop: {
    growth: 1.6,
    items: [
      { id: 'hp',     icon: '❤', name: 'Vigore',           max: 5, per: 10,   cost: 40,  desc: (v) => `+${v} salute massima` },
      { id: 'damage', icon: '👊', name: 'Nocche dure',      max: 5, per: 0.05, cost: 60,  desc: (v) => `+${pctOf(v)}% danno dei pugni` },
      { id: 'rate',   icon: '💨', name: 'Mani svelte',      max: 5, per: 0.04, cost: 60,  desc: (v) => `+${pctOf(v)}% velocità dei pugni` },
      { id: 'speed',  icon: '👢', name: 'Gambe allenate',   max: 3, per: 0.05, cost: 50,  desc: (v) => `+${pctOf(v)}% velocità di movimento` },
      { id: 'magnet', icon: '✦', name: 'Occhio attento',   max: 3, per: 0.15, cost: 40,  desc: (v) => `+${pctOf(v)}% raggio di raccolta` },
      { id: 'coins',  icon: '💰', name: 'Borsa capiente',   max: 5, per: 0.1,  cost: 50,  desc: (v) => `+${pctOf(v)}% monete raccolte` },
      { id: 'xp',     icon: '📜', name: 'Mente sveglia',    max: 5, per: 0.08, cost: 50,  desc: (v) => `+${pctOf(v)}% esperienza` },
      { id: 'revive', icon: '🕯', name: 'Rinascita',        max: 1, per: 1,    cost: 300, desc: () => 'Ti rialzi una volta a partita' },
    ],
  },

  reviveHp: 0.5,              // la rinascita riporta a questa frazione della salute
  restartDelay: 1.3,          // secondi prima di poter ripartire dopo la morte
  levelUpDelay: 0.35,         // secondi prima che la scelta del level up accetti input
};
