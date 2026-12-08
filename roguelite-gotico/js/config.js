// Dati di gioco: tutti i numeri da bilanciare stanno qui.
// Unità: pixel del mondo, secondi. Nomi provvisori.
window.RG = window.RG || {};

RG.CONFIG = {
  world: { w: 2400, h: 2400 },

  hero: {
    name: 'Edmund Ashford',  // nome in bozza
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
    },
  },

  enemies: {
    vampire: {
      name: 'Vampiro',
      radius: 13,
      speed: 92,
      hp: 36,
      contactDamage: 12,
      contactCooldown: 0.8,
    },
  },

  spawn: {
    startInterval: 1.6,      // secondi tra uno spawn e l'altro all'inizio
    minInterval: 0.45,
    rampTime: 150,           // secondi per arrivare all'intervallo minimo
    startMax: 6,             // nemici vivi massimi all'inizio
    maxCap: 45,              // tetto per il passo 1 (le ondate vere arrivano al passo 2)
    distMin: 430,            // spawn fuori dallo schermo, attorno all'eroe
    distMax: 580,
    safeTime: 2,             // secondi senza nemici a inizio partita
  },

  zones: [
    {
      id: 'borgo',
      name: 'Borgo di campagna',
      // Campagna vittoriana con rovine medievali.
      houses: 9, ruins: 7, trees: 70, fields: 6, lamps: 14,
    },
  ],

  restartDelay: 1.0,          // secondi prima di poter ripartire dopo la morte
};
