// Dati di gioco: tutti i numeri da bilanciare stanno qui.
// Unità: pixel del mondo, secondi. Nomi provvisori.
window.RG = window.RG || {};

const pctOf = (v) => Math.round(v * 100);   // 0.15 → 15 (per i testi)

RG.CONFIG = {
  world: { w: 2400, h: 2400 },
  // Effetti: flash = lampo e linee di velocità del colpo finale (false per toglierli)
  effects: { flash: true },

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
      // Combo: ogni `every` pugni di fila parte il colpo finale, più forte e
      // più scenico (onda solare, lampo, scossa). Si azzera se smetti di colpire.
      finisher: {
        every: 3,
        damageMult: 1.6,
        knockbackMult: 2.2,
        rangeMult: 1.15,
        hitstop: 0.075,       // pausa d'impatto del colpo finale (sempre, se va a segno)
        comboWindow: 0.45,    // secondi senza pugni dopo cui la combo ricomincia
      },
    },
    // Difesa (barra spaziatrice, K, Maiusc o tasto destro; pulsante sul telefono).
    // In movimento: SCATTO nella direzione in cui vai. Da fermo: PARATA del solstizio.
    // Le due mosse condividono la ricarica.
    defense: {
      cooldown: 1.2,           // secondi tra una difesa e l'altra (dall'inizio della mossa)
      buffer: 0.12,            // se premi un attimo prima che sia pronta, parte appena può
      dodge: {
        speed: 540,            // px/s: in 0,2 s fa ~110 px, quasi un corpo e mezzo di nemico
        time: 0.2,             // durata del movimento
        iframes: 0.28,         // invulnerabile per 0,28 s (un po' più dello scatto: perdona l'arrivo)
        // Schivata perfetta: se un ATTACCO (artigliata, morso, coltello, colpo del
        // boss) ti avrebbe preso durante lo scatto, il mondo rallenta e tu no.
        perfectSlow: 0.5,      // secondi (veri) di rallentatore
        slowFactor: 0.3,       // il mondo va al 30% della velocità
        perfectCooldown: 0.4,  // e la ricarica scende a 0,4 s: puoi subito rispondere
        nearMiss: 36,          // vale anche se l'attacco ti manca di poco (px): scattare via all'ultimo conta
      },
      parry: {
        stance: 0.42,          // quanto dura la guardia (Julius resta fermo)
        window: 0.2,           // i primi 0,2 s sono la parata perfetta
        guard: 0.5,            // colpito dopo la finestra: blocchi il 50% del danno
        stun: 1.4,             // nemico parato: stordito per 1,4 s
        bossStun: 0.9,         // boss parato (fendente o scatto): barcolla per 0,9 s
        push: 160,             // spinta che ricevono i nemici vicini all'onda della parata
        pushRadius: 70,
        hitstop: 0.12,         // pausa d'impatto della parata riuscita
        reflectMult: 1.6,      // i coltelli e i dardi parati tornano indietro più veloci…
        reflectDamage: 2,      // …e fanno il doppio del danno ai nemici
        counterTime: 1.0,      // dopo una parata hai 1 s per il CONTRATTACCO:
        counterMult: 2.5,      // il pugno successivo è un colpo finale ×2,5
        successCooldown: 0.3,  // parata riuscita: ricarica a 0,3 s (puoi parare anche il colpo dopo)
      },
    },
  },

  enemies: {
    // xp: esperienza lasciata alla morte. Gli hp crescono con le ondate (vedi waves.hpGrowth).
    vampire: {
      name: 'Vampiro',
      radius: 13,
      speed: 92,
      hp: 36,
      contactDamage: 0,        // non fa danno toccandoti: attacca con gli artigli
      contactCooldown: 0.8,
      // Attacco corpo a corpo (anche zombie e mastino): si ferma e si carica
      // (preavviso), poi colpisce scattando in avanti, poi recupera. Il colpo
      // va a segno una volta sola, se l'eroe è nel ventaglio davanti durante lo scatto.
      // Vampiro: artigliata (occhi e mano rossi, fendente a ventaglio).
      melee: {
        trigger: 58,           // distanza dall'eroe a cui inizia l'attacco
        reach: 54,             // portata del fendente dal centro del vampiro
        halfArc: 1.0,          // mezzo angolo del ventaglio (radianti)
        windup: 0.42,
        strike: 0.12,
        recover: 0.42,
        cooldown: 1.1,
        lunge: 260,            // velocità del balzo durante il colpo (px/s)
        damage: 12,
      },
      xp: 2,
      coin: { chance: 0.35, value: 1 },  // probabilità di lasciare una moneta e quanto vale
    },
    zombie: {
      name: 'Zombie',          // lento, resistente, arriva in massa
      radius: 14,
      speed: 52,
      hp: 70,
      contactDamage: 0,        // non fa danno toccandoti: afferra a due mani
      contactCooldown: 1.0,
      rise: 0.9,               // secondi per uscire dal terreno quando compare (non si muove)
      // Afferrata: alza le due braccia (preavviso lungo) e le cala davanti a sé.
      melee: { trigger: 52, reach: 50, halfArc: 1.1, windup: 0.6, strike: 0.16, recover: 0.6, cooldown: 1.5, lunge: 90, damage: 14 },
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
    // Zona 2 (La Magione)
    hound: {
      name: 'Mastino',         // cane da guardia della villa: velocissimo, arriva in branco
      radius: 12,
      speed: 172,
      hp: 22,
      contactDamage: 0,        // non fa danno toccandoti: morde saltando
      contactCooldown: 0.6,
      // Balzo col morso: si abbassa ringhiando, poi salta in avanti a fauci aperte.
      melee: { trigger: 120, reach: 34, halfArc: 1.2, windup: 0.38, strike: 0.26, recover: 0.42, cooldown: 1.2, lunge: 430, damage: 9 },
      xp: 2,
      coin: { chance: 0.25, value: 1 },
    },
    butler: {
      name: 'Maggiordomo',     // vampiro élite: resta a distanza e lancia coltelli
      radius: 13,
      speed: 78,
      hp: 85,
      contactDamage: 12,
      contactCooldown: 0.9,
      xp: 6,
      coin: { chance: 0.6, value: 3 },
      ranged: {
        keepMin: 190, keepMax: 290,   // distanza a cui cerca di stare dall'eroe
        every: 2.6,                   // secondi tra un lancio e l'altro
        windup: 0.45,                 // il braccio si alza (preavviso) prima del lancio
        speed: 270, damage: 9, radius: 6,
      },
    },
  },

  // Proiettili (coltelli, dardi di sangue): spariscono contro muri e ostacoli.
  shots: { maxAlive: 160 },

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
    { id: 'xp',     icon: '📜', name: 'Sete di sapere',    max: 4, per: 0.15, desc: (v) => `Esperienza raccolta ×${(1 + v).toFixed(2).replace(/0$/, '').replace('.', ',')}` },
  ],
  // Se tutti i potenziamenti sono al massimo si offre questa.
  fallbackUpgrade: { id: 'heal', icon: '🍷', name: 'Tè caldo', max: Infinity, per: 0.4, desc: () => 'Recuperi il 40% della salute' },

  // Le zone sono in fila: ognuna ha il suo terreno (`layout`), i suoi nemici
  // (`mix`, righe con `from` = ondata globale) e un boss facoltativo che arriva
  // quando l'orologio delle ondate raggiunge `bossAt` secondi.
  zones: [
    {
      id: 'borgo',
      name: 'Borgo di campagna',
      layout: 'borgo',
      // Campagna vittoriana con rovine medievali.
      houses: 9, ruins: 7, trees: 70, fields: 6, lamps: 14,
      boss: 'baron',
      bossAt: 300,            // 5 minuti: fine dell'ondata 10
    },
    {
      id: 'magione',
      name: 'La Magione',
      layout: 'magione',
      // Interni di una villa nobiliare: stanze collegate da porte.
      cols: 5, rows: 5,       // griglia di stanze (il mondo è diviso in parti uguali)
      merge: 0.22,            // probabilità che un muro interno sparisca (saloni più grandi)
      extraDoors: 0.45,       // porte in più oltre a quelle che collegano tutto
      door: 170,              // larghezza delle porte
      mix: [
        { from: 1, vampire: 3, bat: 2, hound: 3, butler: 1 },
        { from: 13, vampire: 3, bat: 2, hound: 3, butler: 2, zombie: 1 },
        { from: 16, vampire: 4, bat: 2, hound: 4, butler: 3, zombie: 2 },
      ],
      // il branco di mastini sostituisce lo sciame di pipistrelli
      swarmType: 'hound', swarmScale: 0.7,
      ringType: 'vampire',    // nella villa l'accerchiamento lo fanno i vampiri, non gli zombie
      boss: null,             // il boss della Magione arriverà con il passo 6
    },
  ],

  // Boss. Tempi in secondi, danni prima della riduzione dell'armatura. Nomi provvisori.
  bosses: {
    baron: {
      name: 'Lord Silas Thorne',
      title: "Il Barone dell'Abbazia",
      radius: 22,
      hp: 2200,
      speed: 78, speedPhase2: 96,
      contactDamage: 8, contactCooldown: 1.2,
      knockbackTaken: 0.08,          // quanto lo spostano i pugni (1 = come un vampiro)
      intro: 2.2,                    // entrata in scena, invulnerabile
      phase2At: 0.5,                 // sotto metà salute si infuria
      rage: 1.4,                     // pausa invulnerabile del cambio di fase
      gap: [1.8, 2.6], gapPhase2: [1.2, 1.8],   // inseguimento tra un attacco e l'altro
      // Scatto d'ombra: una linea rossa a terra mostra dove passerà
      dash: { windup: 0.95, windupPhase2: 0.75, chainWindup: 0.55, speed: 700, length: 400, damage: 14, chainPhase2: 2 },
      // Ventaglio di coltelli: lanciati a ventaglio verso l'eroe
      fan: { windup: 0.8, count: 5, countPhase2: 7, spread: 0.9, speed: 210, damage: 7, radius: 7, volleysPhase2: 2 },
      // Evocazione: apre un portale e ne escono zombie
      summon: { windup: 0.95, type: 'zombie', count: 3, countPhase2: 5, cooldown: 14 },
      // Pugno con fendente: se l'eroe è vicino, un arco rosso a terra mostra dove colpirà
      slash: { windup: 0.75, windupPhase2: 0.6, trigger: 110, range: 110, halfArc: 1.05, damage: 12, cooldown: 4,
              // fase 2: dopo il primo fendente ne carica un secondo, piu' grande
              big: { windup: 0.7, range: 165, halfArc: 1.4, damage: 15 } },
      // Esplosione di sangue: un cerchio a terra si riempie, poi scoppia tutto intorno al boss
      burst: { windup: 1.3, windupPhase2: 1.05, radius: 140, damage: 15, knockback: 1.8 },
      // Corona di sangue (solo fase 2): cerchio a terra, poi un anello di dardi
      nova: { windup: 1.1, count: 14, speed: 150, damage: 7, radius: 7 },
      drop: { gems: 14, gemValue: 6, coins: 12, coinValue: 4, heal: 0.3 },
    },
  },
  bossCalmDown: 1.2,          // all'arrivo del boss i nemici della zona si dissolvono in questi secondi
  exitRadius: 46,             // raggio del passaggio verso la zona successiva
  transition: 1.8,            // durata del passaggio tra due zone (dissolvenza)
  zoneSafeTime: 3,            // secondi senza nemici all'ingresso di una nuova zona
  zoneRamp: [0.3, 45],        // in una zona nuova il tetto di nemici parte dal 30% e torna pieno in 45 s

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

  // Casse: compaiono a caso attorno all'eroe (mai durante il boss) e si aprono
  // a pugni o toccandole. Dentro: monete, esperienza o un potenziamento di
  // statistica per tutta la partita (oltre i massimi del level up).
  chests: {
    first: 40,                 // secondi prima della prima cassa
    every: [50, 80],           // poi una ogni 50-80 s (a caso)
    maxAlive: 2,               // casse chiuse sulla mappa allo stesso tempo
    distMin: 240, distMax: 400, // distanza dall'eroe: al bordo dello schermo o poco fuori
    radius: 16,
    fade: 1.6,                 // secondi in cui la cassa aperta resta a terra
    loot: {
      stat: 0.15,              // probabilità base del potenziamento…
      statPity: 0.08,          // …+8% per ogni cassa aperta di fila senza…
      statMax: 0.6,            // …fino al 60%
      coins: 55, xp: 45,       // altrimenti: monete o esperienza, con questi pesi
    },
    // monete: (base + perWave × ondata) ± spread, in 4-10 monete che saltano fuori
    coins: { base: 6, perWave: 1, spread: 0.2 },
    // esperienza: questa frazione di quanto serve per il livello successivo
    xp: { frac: 0.6 },
    // Potenziamenti (uno a caso). Circa metà di un livello dello stesso
    // potenziamento del level up, ma senza tetto: si sommano a tutto.
    stats: [
      { id: 'damage', value: 0.1 },    // +10% danno dei pugni
      { id: 'rate',   value: 0.08 },   // +8% velocità dei pugni
      { id: 'reach',  value: 0.1 },    // +10% portata
      { id: 'speed',  value: 0.06 },   // +6% velocità di movimento
      { id: 'hp',     value: 15 },     // +15 salute massima (e la recuperi)
      { id: 'magnet', value: 0.25 },   // +25% raggio di raccolta
      { id: 'regen',  value: 0.3 },    // +0,3 salute al secondo
      { id: 'armor',  value: 0.05 },   // -5% danni subiti (in tutto al massimo -75%)
      { id: 'xp',     value: 0.2 },    // esperienza raccolta ×1,2 (si somma agli altri bonus)
    ],
    rare: { chance: 0.2, mult: 2 },    // "Benedizione dell'alba": valore doppio
    // animazione del potenziamento (tempo fermo): la luce entra in Julius
    // ad absorbAt, il gioco riparte a life con un'onda che respinge i nemici
    reward: { life: 3.2, absorbAt: 2.45, push: 200 },
  },

  reviveHp: 0.5,              // la rinascita riporta a questa frazione della salute
  restartDelay: 1.3,          // secondi prima di poter ripartire dopo la morte
  levelUpDelay: 0.35,         // secondi prima che la scelta del level up accetti input
  // Audio (js/audio.js). Musica ed effetti sono generati dal gioco; per usare
  // un tuo file al posto di uno generato, mettilo in assets/audio/ e scrivilo qui.
  // Nomi dei brani: musica.title (menu), musica.borgo (zona 1), musica.boss,
  // musica.magione (zona 2). Effetti: vedi l'elenco nel README.
  audio: {
    style: 'sigla',           // 'sigla' = rock da sigla anime, 'gotico' = organo e clavicembalo
    music: 0.75,              // volume iniziale della musica (0-1), poi si cambia dal menu (passi del 25%)
    sfx: 0.75,                // volume iniziale degli effetti
    files: {
      // 'musica.boss': 'assets/audio/boss.mp3',
      // 'effetto.pugno': 'assets/audio/pugno.wav',
    },
  },
  testButtons: true,          // pulsanti "Prova boss" e "Zona 2" nel menu principale (solo per i test)
};
