// Simulazione: regole del gioco in coordinate del mondo.
// Non sa nulla di canvas, schermo o input fisico: riceve un comando
// { mx, my, attack } e avanza di dt. Il renderer legge lo stato e
// consuma state.events per gli effetti visivi.
(function (RG) {
  'use strict';
  const C = RG.CONFIG;

  // ---------- utilità ----------
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  function rectsOverlap(a, b, pad) {
    return a.x - pad < b.x + b.w && a.x + a.w + pad > b.x &&
           a.y - pad < b.y + b.h && a.y + a.h + pad > b.y;
  }

  // ---------- generazione della zona ----------
  // Ogni partita genera un borgo diverso: una strada principale, una
  // traversa, case lungo le strade, campi recintati, rovine e alberi.
  function generateZone(rng, zoneDef) {
    return zoneDef.layout === 'magione' ? generateMansion(rng, zoneDef) : generateBorgo(rng, zoneDef);
  }

  function generateBorgo(rng, zoneDef) {
    const W = C.world.w, H = C.world.h;
    const cx = W / 2, cy = H / 2;
    const roadY = cy - 35 + Math.round((rng() - 0.5) * 120);
    const roadX = cx - 35 + Math.round((rng() - 0.5) * 600);
    const roads = [
      { x: 0, y: roadY, w: W, h: 70 },
      { x: roadX, y: 0, w: 70, h: H },
    ];
    const obstacles = [];   // rettangoli {kind,x,y,w,h} e cerchi {kind,x,y,r}
    const fields = [];
    const lamps = [];
    const taken = roads.slice();
    const spawn = { x: roadX + 35, y: roadY + 35 };
    const safe = { x: spawn.x - 140, y: spawn.y - 140, w: 280, h: 280 };
    taken.push(safe);

    function free(r, pad) {
      if (r.x < 40 || r.y < 40 || r.x + r.w > W - 40 || r.y + r.h > H - 40) return false;
      for (const t of taken) if (rectsOverlap(r, t, pad)) return false;
      return true;
    }
    function place(w, h, pad, near, tries) {
      for (let i = 0; i < (tries || 60); i++) {
        let x, y;
        if (near) {
          // vicino a una strada
          const road = roads[(rng() * 2) | 0];
          if (road.w > road.h) {
            x = rng() * (W - w);
            y = rng() < 0.5 ? road.y - h - 18 - rng() * 30 : road.y + road.h + 18 + rng() * 30;
          } else {
            y = rng() * (H - h);
            x = rng() < 0.5 ? road.x - w - 18 - rng() * 30 : road.x + road.w + 18 + rng() * 30;
          }
        } else {
          x = rng() * (W - w); y = rng() * (H - h);
        }
        const r = { x: Math.round(x), y: Math.round(y), w, h };
        if (free(r, pad)) { taken.push(r); return r; }
      }
      return null;
    }

    for (let i = 0; i < zoneDef.houses; i++) {
      // il tetto si disegna 46 px sopra la pianta: si riserva anche quello spazio
      const r = place(90 + ((rng() * 50) | 0), 60 + 50 + ((rng() * 25) | 0), 30, true);
      if (r) obstacles.push({ kind: 'house', shape: 'rect', x: r.x, y: r.y + 50, w: r.w, h: r.h - 50, hue: (rng() * 3) | 0 });
    }
    for (let i = 0; i < zoneDef.fields; i++) {
      const r = place(200 + ((rng() * 140) | 0), 130 + ((rng() * 90) | 0), 40, false);
      if (!r) continue;
      fields.push({ ...r, crop: (rng() * 2) | 0 });
      // recinto sopra e sotto, con un varco
      const gap = r.x + 30 + rng() * (r.w - 90);
      obstacles.push({ kind: 'fence', shape: 'rect', x: r.x, y: r.y - 4, w: gap - r.x, h: 8 });
      obstacles.push({ kind: 'fence', shape: 'rect', x: gap + 60, y: r.y - 4, w: r.x + r.w - gap - 60, h: 8 });
      obstacles.push({ kind: 'fence', shape: 'rect', x: r.x, y: r.y + r.h - 4, w: r.w, h: 8 });
    }
    for (let i = 0; i < zoneDef.ruins; i++) {
      // rovina medievale: due o tre spezzoni di muro e un arco
      const r = place(150, 110, 30, false);
      if (!r) continue;
      obstacles.push({ kind: 'ruin', shape: 'rect', x: r.x, y: r.y, w: 60 + ((rng() * 40) | 0), h: 18, tall: 40 + rng() * 25 });
      obstacles.push({ kind: 'ruin', shape: 'rect', x: r.x + r.w - 18, y: r.y + 20, w: 18, h: 60 + ((rng() * 30) | 0), tall: 30 + rng() * 30 });
      if (rng() < 0.6) obstacles.push({ kind: 'arch', shape: 'rect', x: r.x + 10, y: r.y + r.h - 18, w: 70, h: 18, tall: 70 });
    }
    for (let i = 0; i < zoneDef.trees; i++) {
      const rad = 14 + rng() * 8;
      const r = place(rad * 2, rad * 2, 14, false, 20);
      if (r) obstacles.push({ kind: 'tree', shape: 'circle', x: r.x + rad, y: r.y + rad, r: rad, size: 0.85 + rng() * 0.5 });
    }
    for (let i = 0; i < zoneDef.lamps; i++) {
      // lampioni ai bordi delle strade
      const road = roads[i % 2];
      const t = (i + 0.5) / zoneDef.lamps;
      const lx = road.w > road.h ? t * W : road.x + (i % 4 < 2 ? -10 : road.w + 10);
      const ly = road.w > road.h ? road.y + (i % 4 < 2 ? -10 : road.h + 10) : t * H;
      if (Math.hypot(lx - spawn.x, ly - spawn.y) < 60) continue;
      const lamp = { kind: 'lamp', shape: 'circle', x: lx, y: ly, r: 5 };
      obstacles.push(lamp);
      lamps.push(lamp);
    }
    return { def: zoneDef, w: W, h: H, roads, fields, obstacles, lamps, spawn, seed: 0 };
  }

  // La Magione: una griglia di stanze con muri, porte e arredi. Prima si
  // collegano tutte le stanze con un albero casuale (ogni stanza è raggiungibile),
  // poi si aprono porte in più e si abbattono alcuni muri per fare saloni.
  const WALL = 24;
  function generateMansion(rng, Z) {
    const W = C.world.w, H = C.world.h, cols = Z.cols, rows = Z.rows;
    const cw = W / cols, chh = H / rows;
    const obstacles = [], lamps = [], doors = [];
    const sc = (cols / 2) | 0, sr = (rows / 2) | 0;
    const spawn = { x: (sc + 0.5) * cw, y: (sr + 0.5) * chh };
    // stato di ogni muro interno: 'wall' | 'door' | 'open'
    const hEdge = [], vEdge = [];      // hEdge[r][c]: muro sotto la stanza (c,r); vEdge[r][c]: a destra
    for (let r = 0; r < rows; r++) { hEdge.push(new Array(cols).fill('wall')); vEdge.push(new Array(cols).fill('wall')); }
    // albero casuale (visita in profondità) dalla stanza centrale
    const seen = new Set([sr * cols + sc]);
    const stack = [[sc, sr]];
    while (stack.length) {
      const [c, r] = stack[stack.length - 1];
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [c + dx, r + dy, dx, dy])
        .filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows && !seen.has(y * cols + x));
      if (!nb.length) { stack.pop(); continue; }
      const [x, y, dx, dy] = nb[(rng() * nb.length) | 0];
      if (dx) vEdge[r][Math.min(c, x)] = 'door'; else hEdge[Math.min(r, y)][c] = 'door';
      seen.add(y * cols + x);
      stack.push([x, y]);
    }
    const loosen = (e) => (rng() < Z.merge ? 'open' : e === 'wall' && rng() < Z.extraDoors ? 'door' : e);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { hEdge[r][c] = loosen(hEdge[r][c]); vEdge[r][c] = loosen(vEdge[r][c]); }
    // la stanza di partenza ha sempre quattro uscite larghe
    if (sr > 0) hEdge[sr - 1][sc] = 'open';
    hEdge[sr][sc] = 'open';
    if (sc > 0) vEdge[sr][sc - 1] = 'door';
    vEdge[sr][sc] = 'door';

    const T = WALL;
    // muro orizzontale da x0 a x1 alla quota y, con un'eventuale porta
    function hWall(x0, x1, y, state) {
      if (state === 'open') return;
      if (state === 'door') {
        const g = Z.door, mid = x0 + (x1 - x0) * (0.3 + rng() * 0.4);
        const a = Math.round(mid - g / 2), b = Math.round(mid + g / 2);
        obstacles.push({ kind: 'wallH', shape: 'rect', x: x0, y: y - T / 2, w: a - x0, h: T });
        obstacles.push({ kind: 'wallH', shape: 'rect', x: b, y: y - T / 2, w: x1 - b, h: T });
        doors.push({ x: a, y: y - 90, w: b - a, h: 180 });
      } else obstacles.push({ kind: 'wallH', shape: 'rect', x: x0, y: y - T / 2, w: x1 - x0, h: T });
    }
    function vWall(x, y0, y1, state) {
      if (state === 'open') return;
      if (state === 'door') {
        const g = Z.door, mid = y0 + (y1 - y0) * (0.3 + rng() * 0.4);
        const a = Math.round(mid - g / 2), b = Math.round(mid + g / 2);
        obstacles.push({ kind: 'wallV', shape: 'rect', x: x - T / 2, y: y0, w: T, h: a - y0 });
        obstacles.push({ kind: 'wallV', shape: 'rect', x: x - T / 2, y: b, w: T, h: y1 - b });
        doors.push({ x: x - 90, y: a, w: 180, h: b - a });
      } else obstacles.push({ kind: 'wallV', shape: 'rect', x: x - T / 2, y: y0, w: T, h: y1 - y0 });
    }
    // muri esterni
    obstacles.push({ kind: 'wallH', shape: 'rect', x: 0, y: 0, w: W, h: T, outer: true });
    obstacles.push({ kind: 'wallH', shape: 'rect', x: 0, y: H - T, w: W, h: T, outer: true });
    obstacles.push({ kind: 'wallV', shape: 'rect', x: 0, y: 0, w: T, h: H, outer: true });
    obstacles.push({ kind: 'wallV', shape: 'rect', x: W - T, y: 0, w: T, h: H, outer: true });
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (r < rows - 1) hWall(c * cw + (c ? T / 2 : T), (c + 1) * cw - (c < cols - 1 ? T / 2 : T), (r + 1) * chh, hEdge[r][c]);
      if (c < cols - 1) vWall((c + 1) * cw, r * chh + (r ? -T / 2 : T), (r + 1) * chh + (r < rows - 1 ? T / 2 : -T), vEdge[r][c]);
    }
    // pilastri agli incroci dei muri
    for (let r = 1; r < rows; r++) for (let c = 1; c < cols; c++)
      obstacles.push({ kind: 'pillar', shape: 'rect', x: c * cw - T / 2 - 4, y: r * chh - T / 2 - 4, w: T + 8, h: T + 8 });

    // stanze: tipo, pavimento e arredi
    const ROOMS = ['salone', 'biblioteca', 'pranzo', 'galleria'];
    const rooms = [];
    const taken = doors.slice();
    taken.push({ x: spawn.x - 150, y: spawn.y - 150, w: 300, h: 300 });
    function free(r, pad) {
      for (const t of taken) if (rectsOverlap(r, t, pad)) return false;
      return true;
    }
    function put(o, pad) {
      const r = o.shape === 'rect' ? o : { x: o.x - o.r, y: o.y - o.r, w: o.r * 2, h: o.r * 2 };
      if (!free(r, pad == null ? 16 : pad)) return false;
      taken.push(r); obstacles.push(o); return true;
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const start = r === sr && c === sc;
      const type = start ? 'atrio' : ROOMS[(rng() * ROOMS.length) | 0];
      const x0 = c * cw + T, y0 = r * chh + T, x1 = (c + 1) * cw - T, y1 = (r + 1) * chh - T;
      const room = { c, r, type, x: c * cw, y: r * chh, w: cw, h: chh };
      rooms.push(room);
      const iw = x1 - x0, ih = y1 - y0;
      // candelabri negli angoli: sono anche le luci della stanza
      for (const [fx, fy] of [[0.12, 0.16], [0.88, 0.16], [0.12, 0.88], [0.88, 0.88]]) {
        if (rng() < 0.35) continue;
        const o = { kind: 'candelabra', shape: 'circle', x: x0 + iw * fx, y: y0 + ih * fy, r: 7 };
        if (put(o, 6)) lamps.push({ x: o.x, y: o.y, h: 52, r: 120 });
      }
      if (type === 'biblioteca') {
        // scaffali lungo il muro in alto e due file in mezzo
        for (let x = x0 + 16; x + 96 < x1 - 10; x += 104) put({ kind: 'bookshelf', shape: 'rect', x, y: y0 + 2, w: 96, h: 22 }, 4);
        for (const fy of [0.45, 0.72]) for (let x = x0 + 70; x + 120 < x1 - 60; x += 170)
          put({ kind: 'bookshelf', shape: 'rect', x, y: y0 + ih * fy, w: 120, h: 22, double: true }, 30);
      } else if (type === 'pranzo') {
        const tw = Math.round(iw * 0.55), th = 56;
        put({ kind: 'table', shape: 'rect', x: Math.round(x0 + (iw - tw) / 2), y: Math.round(y0 + ih * 0.46), w: tw, h: th }, 20);
        put({ kind: 'cabinet', shape: 'rect', x: Math.round(x0 + iw * 0.5 - 40), y: y0 + 2, w: 80, h: 22 }, 4);
      } else if (type === 'salone') {
        put({ kind: 'fireplace', shape: 'rect', x: Math.round(x0 + iw / 2 - 50), y: y0 + 2, w: 100, h: 22 }, 4) &&
          lamps.push({ x: x0 + iw / 2, y: y0 + 30, h: 10, r: 170, warm: true });
        put({ kind: 'sofa', shape: 'rect', x: Math.round(x0 + iw / 2 - 60), y: Math.round(y0 + ih * 0.42), w: 120, h: 30 }, 20);
        if (rng() < 0.6) put({ kind: 'piano', shape: 'rect', x: Math.round(x0 + iw * (rng() < 0.5 ? 0.15 : 0.62)), y: Math.round(y0 + ih * 0.66), w: 92, h: 44 }, 20);
      } else if (type === 'galleria') {
        // armature e busti lungo le pareti
        for (let i = 0; i < 4; i++) {
          const fx = 0.2 + i * 0.2;
          put({ kind: rng() < 0.6 ? 'armor' : 'bust', shape: 'circle', x: x0 + iw * fx, y: y0 + 30, r: 11 }, 8);
          put({ kind: rng() < 0.6 ? 'armor' : 'bust', shape: 'circle', x: x0 + iw * fx, y: y1 - 26, r: 11 }, 8);
        }
      } else if (type === 'atrio') {
        put({ kind: 'clock', shape: 'rect', x: Math.round(x0 + iw / 2 - 16), y: y0 + 2, w: 32, h: 20 }, 4);
      }
      // piante in vaso dove c'è spazio
      for (let i = 0; i < 2; i++) {
        const o = { kind: 'plant', shape: 'circle', x: x0 + 40 + rng() * (iw - 80), y: y0 + 40 + rng() * (ih - 80), r: 9 };
        put(o, 30);
      }
    }
    return { def: Z, w: W, h: H, roads: [], fields: [], rooms, obstacles, lamps, spawn, seed: 0, indoor: true };
  }

  // ---------- collisioni ----------
  function pushOutOfObstacles(e, zone) {
    for (const o of zone.obstacles) {
      if (o.shape === 'rect') {
        const nx = clamp(e.x, o.x, o.x + o.w), ny = clamp(e.y, o.y, o.y + o.h);
        let dx = e.x - nx, dy = e.y - ny;
        const d2 = dx * dx + dy * dy;
        if (d2 >= e.r * e.r) continue;
        if (d2 > 0.0001) {
          const d = Math.sqrt(d2), k = (e.r - d) / d;
          e.x += dx * k; e.y += dy * k;
        } else {
          // centro dentro il rettangolo: esci dal lato più vicino
          const l = e.x - o.x, r = o.x + o.w - e.x, t = e.y - o.y, b = o.y + o.h - e.y;
          const m = Math.min(l, r, t, b);
          if (m === l) e.x = o.x - e.r; else if (m === r) e.x = o.x + o.w + e.r;
          else if (m === t) e.y = o.y - e.r; else e.y = o.y + o.h + e.r;
        }
      } else {
        const dx = e.x - o.x, dy = e.y - o.y, min = e.r + o.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2), k = (min - d) / d;
        e.x += dx * k; e.y += dy * k;
      }
    }
    e.x = clamp(e.x, e.r, C.world.w - e.r);
    e.y = clamp(e.y, e.r, C.world.h - e.r);
  }

  // ---------- creazione ----------
  function makeHero(x, y) {
    const H = C.hero;
    return {
      x, y, r: H.radius, hp: H.maxHp, maxHp: H.maxHp,
      vx: 0, vy: 0, kx: 0, ky: 0,          // velocità di movimento e di spinta
      aimX: 1, aimY: 0, facing: 1,
      moving: false, walkTime: 0,
      attackCd: 0, attacking: 0, attackDur: 0, impactAt: 0, impactDone: true, punchCount: 0,
      invuln: 0, hurtTime: 0, alive: true,
      // difesa: ricarica, tasto tenuto in memoria, scatto, guardia, contrattacco
      defCd: 0, defBuf: 0, dodgeT: 0, dodgeI: 0, dodgeX: 1, dodgeY: 0, perfectUsed: false,
      parryT: 0, parryAge: 0, counterT: 0, counter: false,
      st: null,                            // statistiche correnti, da heroStats()
    };
  }

  // Statistiche dell'eroe: valori base del config più i potenziamenti presi.
  function heroStats(s) {
    // I bonus della bottega (s.perks) si sommano a quelli del level up.
    const H = C.hero, A = H.attack, u = s.upg, pk = s.perks;
    const lv = (id) => u[id] || 0;
    const per = (id) => upgradeDef(id).per;
    const chest = (id) => (s.chestBonus && s.chestBonus[id]) || 0;   // casse (js/chests.js)
    const bonus = (id) => lv(id) * per(id) + (pk[id] || 0) + chest(id);
    const st = {
      maxHp: H.maxHp + bonus('hp'),
      damage: A.damage * (1 + bonus('damage')),
      cooldown: A.cooldown / (1 + bonus('rate')),
      range: A.range * (1 + bonus('reach')),
      speed: H.speed * (1 + bonus('speed')),
      magnet: C.xp.magnet * (1 + bonus('magnet')),
      regen: lv('regen') * per('regen') + chest('regen'),
      xpMult: 1 + bonus('xp'),            // level up + bottega + casse
      armor: Math.min(0.75, lv('armor') * per('armor') + chest('armor')),
    };
    s.hero.st = st;
    s.hero.maxHp = st.maxHp;
  }

  function upgradeDef(id) {
    if (id === C.fallbackUpgrade.id) return C.fallbackUpgrade;
    for (const u of C.upgrades) if (u.id === id) return u;
    return null;
  }

  function xpForLevel(level) {
    // esperienza per passare da `level` a `level + 1`
    const X = C.xp;
    return Math.round((X.first + (level - 1) * X.add) * Math.pow(X.growth, level - 1));
  }

  function makeEnemy(type, x, y, id, hpMult) {
    const d = C.enemies[type];
    const hp = Math.round(d.hp * (hpMult || 1));
    return {
      id, type, x, y, r: d.radius, hp, maxHp: hp,
      kx: 0, ky: 0, facing: 1, contactCd: 0, flash: 0, walkTime: Math.random() * 10,
      throwCd: d.ranged ? d.ranged.every * (0.5 + Math.random() * 0.6) : 0, windup: 0,
      strafe: Math.random() < 0.5 ? -1 : 1, banish: 0,
      act: null, actT: 0, clawCd: Math.random() * 0.6, aimX: 1, aimY: 0, hurtT: 0, lastFin: false, struck: false,
      rise: d.rise || 0, thrown: 0,
    };
  }

  // perks: bonus permanenti della bottega (RG.meta.perks), facoltativi.
  // opts.start: 'boss' (prova: subito prima del boss, con qualche livello) o
  // 'zona2' (prova: direttamente nella Magione). Servono solo per i test.
  function newGame(seed, perks, opts) {
    seed = seed == null ? (Date.now() & 0xffffffff) : seed;
    const rng = mulberry32(seed);
    const zone = generateZone(rng, C.zones[0]);
    zone.seed = seed;
    const s = {
      mode: 'playing',            // 'playing' | 'levelup' | 'dead' | 'transition'
      time: 0, deadTime: 0,
      rng, zone, zoneIndex: 0, seed,
      waveClock: 0,               // orologio delle ondate: si ferma durante il boss
      zoneTime: 0,                // secondi passati nella zona attuale (senza il boss)
      hero: makeHero(zone.spawn.x, zone.spawn.y),
      enemies: [], nextId: 1,
      shots: [],                  // proiettili {x,y,vx,vy,r,dmg,life,kind}
      boss: null,                 // boss in scena (vedi spawnBoss)
      bossDone: {},               // zone il cui boss è già stato battuto
      bossesBeaten: 0,
      exit: null,                 // passaggio verso la zona successiva {x,y,t}
      transT: 0, transSwapped: false,
      flow: null,                 // campo di percorso verso l'eroe (vedi updateFlow)
      gems: [],                   // gemme d'esperienza a terra {x,y,v,pull,vx,vy}
      coinDrops: [],              // monete a terra, come le gemme
      coins: 0,                   // monete raccolte in questa partita (vanno in banca alla morte)
      perks: perks || {},
      revives: (perks && perks.revive) || 0,
      spawnTimer: C.spawn.safeTime,
      wave: 0,                    // ondata in corso (parte da 1 al primo spawn)
      level: 1, xp: 0, xpNext: xpForLevel(1), pendingLevels: 0,
      upg: {},                    // livello di ogni potenziamento preso {id: n}
      choices: null,              // 3 id di potenziamenti durante il level up
      kills: 0, damageDealt: 0,
      events: [],                 // effetti per il renderer, svuotati da lui
    };
    RG.chests.init(s, opts && opts.start === 'casse');   // casse casuali (js/chests.js)
    heroStats(s);
    s.hero.hp = s.hero.maxHp;
    if (opts && (opts.start === 'boss' || opts.start === 'zona2')) {
      // partenza di prova: livelli presi a caso, come dopo 5 minuti di gioco
      for (let i = 0; i < 14; i++) {
        const pool = C.upgrades.filter((u) => (s.upg[u.id] || 0) < u.max);
        const u = pool[(rng() * pool.length) | 0];
        s.upg[u.id] = (s.upg[u.id] || 0) + 1;
        s.level++;
      }
      s.xpNext = xpForLevel(s.level);
      heroStats(s);
      s.hero.hp = s.hero.maxHp;
      s.waveClock = C.zones[0].bossAt - (opts.start === 'boss' ? 4 : 0);
      s.wave = 1 + Math.floor((s.waveClock - C.spawn.safeTime) / C.waves.length);
      if (opts.start === 'zona2') { s.bossDone[0] = true; s.bossesBeaten = 1; enterZone(s, 1); }
    }
    return s;
  }

  // Entra nella zona `idx`: nuova mappa, l'eroe tiene livelli e salute.
  function enterZone(s, idx) {
    const def = C.zones[idx];
    const zone = generateZone(s.rng, def);
    zone.seed = (s.seed + idx * 7919) >>> 0;
    s.zone = zone; s.zoneIndex = idx;
    const h = s.hero;
    h.x = zone.spawn.x; h.y = zone.spawn.y; h.kx = h.ky = 0;
    s.enemies.length = 0; s.shots.length = 0;
    s.boss = null; s.exit = null; s.flow = null;
    // gemme e monete rimaste nella zona vecchia vengono raccolte
    for (const g of s.gems) gainXp(s, g.v * s.hero.st.xpMult);
    for (const c of s.coinDrops) s.coins += c.v * (1 + (s.perks.coins || 0));
    s.gems.length = 0; s.coinDrops.length = 0;
    s.chests.length = 0;
    s.spawnTimer = C.zoneSafeTime;
    s.zoneTime = 0;
    s.events.push({ type: 'zone', index: idx, name: def.name });
  }

  // ---------- passo ----------
  function step(s, cmd, dt) {
    if (s.mode === 'dead') { s.deadTime += dt; updateEnemiesIdle(s, dt); return; }
    if (s.mode === 'levelup') return;          // tempo fermo finché non si sceglie
    if (s.mode === 'transition') { updateTransition(s, dt); return; }
    if (s.mode === 'reward') { RG.chests.updateReward(s, dt); return; }   // potenziamento da una cassa: tempo fermo
    if (s.hitstop > 0) { s.hitstop -= dt; return; }
    // rallentatore della schivata perfetta: il mondo va piano, Julius no
    const wdt = s.slowmo > 0 ? dt * C.hero.defense.dodge.slowFactor : dt;
    if (s.slowmo > 0) s.slowmo = Math.max(0, s.slowmo - dt);
    s.time += wdt;
    updateFlow(s, wdt);
    updateHero(s, cmd, dt);
    updateWaves(s, wdt);
    updateBoss(s, wdt);
    updateEnemies(s, wdt);
    updateShots(s, wdt);
    updatePickups(s, dt);
    RG.chests.update(s, dt);
    updateExit(s, dt);
    if (s.hero.hp <= 0 && s.revives > 0) revive(s);
    if (s.hero.hp > 0 && s.pendingLevels > 0 && s.mode === 'playing') openLevelUp(s);
    if (s.hero.hp <= 0) {
      s.hero.hp = 0; s.hero.alive = false;
      s.mode = 'dead'; s.deadTime = 0;
      s.events.push({ type: 'heroDied', x: s.hero.x, y: s.hero.y });
    }
  }

  // Danno all'eroe da qualsiasi fonte (contatto, proiettili, scatto del boss).
  // src dice da dove arriva il colpo, per la difesa:
  //   { kind: 'melee', e } artigliata/morso/afferrata, { kind: 'contact', e|b },
  //   { kind: 'shot', p } proiettile, { kind: 'boss', b, attack } fendente o scatto.
  // Restituisce true solo se Julius ha preso il colpo.
  function hurtHero(s, amount, fromX, fromY, kb, src) {
    const h = s.hero;
    if (!h.alive) return false;
    if (h.dodgeI > 0) { dodged(s, src); return false; }
    let guarded = false;
    if (h.parryT > 0) {
      const P = C.hero.defense.parry;
      if (h.parryAge <= P.window) { parried(s, fromX, fromY, src); return false; }
      // guardia alzata ma in ritardo sul tempo: blocchi solo una parte
      if (h.invuln > 0) return false;
      amount *= 1 - P.guard; guarded = true;
      kb = (kb == null ? C.hero.knockback : kb) * 0.3;
    }
    if (h.invuln > 0) return false;
    const dmg = Math.max(1, Math.round(amount * (1 - h.st.armor)));
    h.hp -= dmg;
    h.invuln = C.hero.invuln;
    h.hurtTime = 0.25;
    const dx = h.x - fromX, dy = h.y - fromY, d = Math.hypot(dx, dy) || 1;
    const k = kb == null ? C.hero.knockback : kb;
    h.kx += dx / d * k; h.ky += dy / d * k;
    s.events.push({ type: 'heroHurt', x: h.x, y: h.y - 24, amount: dmg, guarded });
    if (guarded) h.parryT = 0;
    return true;
  }

  // ---------- difesa ----------
  // Colpo arrivato durante lo scatto: se era un attacco (non un semplice
  // contatto) è una schivata perfetta, una volta per scatto.
  function dodged(s, src) {
    const h = s.hero, D = C.hero.defense.dodge;
    if (src && src.kind === 'melee') src.e.struck = true;
    if (src && src.kind === 'shot') src.p.dodged = true;
    if (src && src.kind === 'boss' && src.attack === 'dash') src.b.dashHit = true;
    if (!src || src.kind === 'contact' || h.perfectUsed) return;
    h.perfectUsed = true;
    s.slowmo = D.perfectSlow;
    h.defCd = Math.min(h.defCd, D.perfectCooldown);
    s.events.push({ type: 'perfectDodge', x: h.x, y: h.y });
  }

  // Parata perfetta: il colpo si infrange sul disco solare. Chi ha attaccato
  // resta stordito, i proiettili tornano indietro, il boss barcolla; Julius
  // ha un secondo per il contrattacco.
  function parried(s, fromX, fromY, src) {
    const h = s.hero, P = C.hero.defense.parry;
    h.parryT = 0;
    h.counterT = P.counterTime;
    h.defCd = Math.min(h.defCd, P.successCooldown);
    h.invuln = Math.max(h.invuln, 0.15);
    let ax = fromX - h.x, ay = fromY - h.y;
    const al = Math.hypot(ax, ay) || 1; ax /= al; ay /= al;
    if (Math.abs(ax) > 0.05) h.facing = ax > 0 ? 1 : -1;
    h.aimX = ax; h.aimY = ay;
    s.hitstop = Math.max(s.hitstop || 0, P.hitstop);
    let what = 'enemy';
    if (src && src.e) stunEnemy(s, src.e, ax, ay, P.stun);
    if (src && src.kind === 'shot') {
      const p = src.p;
      p.reflected = true; p.vx = -p.vx * P.reflectMult; p.vy = -p.vy * P.reflectMult;
      // torna verso chi l'ha lanciato: il nemico (o il boss) più vicino davanti
      const sp = Math.hypot(p.vx, p.vy), ux = p.vx / sp, uy = p.vy / sp;
      let best = null, bestD = 700;
      const cands = s.boss && s.boss.state !== 'dead' ? s.enemies.concat([s.boss]) : s.enemies;
      for (const e of cands) {
        const dx = e.x - p.x, dy = e.y - 24 - p.y, d = Math.hypot(dx, dy) || 1;
        if ((dx * ux + dy * uy) / d < 0.85 || d >= bestD) continue;
        best = e; bestD = d;
      }
      if (best) { const dx = best.x - p.x, dy = best.y - 24 - p.y, d = Math.hypot(dx, dy) || 1; p.vx = dx / d * sp; p.vy = dy / d * sp; }
      p.dmg *= P.reflectDamage; p.life = Math.max(p.life, 1.6);
      what = 'shot';
    }
    if (src && src.b) {
      const b = src.b;
      what = 'boss';
      if (src.kind === 'boss') {
        b.state = 'stagger'; b.t = b.tMax = P.bossStun; b.dashLeft = 0; b.chain = 0; b.volleys = 0;
        b.kx += ax * 180; b.ky += ay * 180;
        s.events.push({ type: 'bossStagger', x: b.x, y: b.y });
      } else { b.kx += ax * 120; b.ky += ay * 120; b.contactCd = Math.max(b.contactCd, 0.8); }
    }
    // l'onda della parata spinge via chi è troppo vicino
    for (const e of s.enemies) {
      const dx = e.x - h.x, dy = e.y - h.y, d = Math.hypot(dx, dy) || 1;
      if (d > P.pushRadius || (src && e === src.e)) continue;
      e.kx += dx / d * P.push; e.ky += dy / d * P.push;
    }
    s.events.push({ type: 'parry', x: h.x, y: h.y, ax, ay, what });
  }

  function stunEnemy(s, e, ax, ay, time) {
    e.stun = time;
    e.act = null; e.windup = 0;
    e.clawCd = Math.max(e.clawCd || 0, 0.6);
    e.contactCd = Math.max(e.contactCd || 0, time);
    e.kx += ax * 90; e.ky += ay * 90;
    e.flash = 0.12;
    s.events.push({ type: 'stun', x: e.x, y: e.y, id: e.id, enemy: e.type, time });
  }

  // Tasto difesa: in movimento scatto, da fermo parata.
  function startDefense(s, mx, my) {
    const h = s.hero, DF = C.hero.defense;
    h.defBuf = 0; h.defCd = DF.cooldown;
    // annulla il pugno in corso
    h.attacking = 0; h.attackDur = 0; h.impactDone = true;
    if (h.moving) {
      const l = Math.hypot(mx, my) || 1;
      h.dodgeX = mx / l; h.dodgeY = my / l;
      h.dodgeT = DF.dodge.time; h.dodgeI = DF.dodge.iframes; h.perfectUsed = false;
      s.events.push({ type: 'dodge', x: h.x, y: h.y, ax: h.dodgeX, ay: h.dodgeY });
    } else {
      h.parryT = DF.parry.stance; h.parryAge = 0;
      s.events.push({ type: 'parryStart', x: h.x, y: h.y });
    }
  }

  function updateHero(s, cmd, dt) {
    const h = s.hero, H = C.hero, DF = H.defense;
    let mx = cmd.mx || 0, my = cmd.my || 0;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    // difesa: il tasto resta in memoria per un attimo (buffer)
    h.defCd = Math.max(0, h.defCd - dt);
    h.dodgeI = Math.max(0, h.dodgeI - dt);
    h.counterT = Math.max(0, h.counterT - dt);
    h.defBuf = cmd.defend ? DF.buffer : Math.max(0, h.defBuf - dt);
    if (h.dodgeT <= 0 && h.parryT <= 0) h.moving = len > 0.15;
    if (h.defBuf > 0 && h.defCd <= 0 && h.dodgeT <= 0 && h.parryT <= 0 && h.alive) startDefense(s, mx, my);
    if (h.dodgeT > 0) {
      // scatto: velocità piena, poi frena nell'ultimo 30%
      const D = DF.dodge;
      h.dodgeT = Math.max(0, h.dodgeT - dt);
      const k = h.dodgeT > D.time * 0.3 ? 1 : 0.35 + 0.65 * h.dodgeT / (D.time * 0.3);
      mx = h.dodgeX * D.speed * k / h.st.speed; my = h.dodgeY * D.speed * k / h.st.speed;
      h.aimX = h.dodgeX; h.aimY = h.dodgeY;
      if (Math.abs(h.dodgeX) > 0.1) h.facing = h.dodgeX > 0 ? 1 : -1;
      h.moving = true;
    } else if (h.parryT > 0) {
      // guardia: fermo sul posto
      h.parryT = Math.max(0, h.parryT - dt); h.parryAge += dt;
      mx = my = 0; h.moving = false;
    } else if (h.moving) {
      const l = Math.hypot(mx, my);
      h.aimX = mx / l; h.aimY = my / l;
      if (Math.abs(mx) > 0.1) h.facing = mx > 0 ? 1 : -1;
      h.walkTime += dt * (0.6 + Math.min(1, len));
    }
    h.vx = mx * h.st.speed; h.vy = my * h.st.speed;
    if (h.st.regen > 0) h.hp = Math.min(h.maxHp, h.hp + h.st.regen * dt);
    h.x += (h.vx + h.kx) * dt; h.y += (h.vy + h.ky) * dt;
    const damp = Math.exp(-10 * dt);
    h.kx *= damp; h.ky *= damp;
    pushOutOfObstacles(h, s.zone);

    h.invuln = Math.max(0, h.invuln - dt);
    h.hurtTime = Math.max(0, h.hurtTime - dt);
    h.attackCd = Math.max(0, h.attackCd - dt);
    h.attacking = Math.max(0, h.attacking - dt);

    if (cmd.attack && h.attackCd <= 0 && h.dodgeT <= 0 && h.parryT <= 0) {
      // il pugno dura quanto l'animazione (js/animations.js), accorciata se i
      // pugni sono più veloci; il colpo ai nemici parte sul fotogramma d'impatto
      const T = RG.attackTiming(RG.ANIMATIONS.julius);
      const dur = Math.min(T.duration, h.st.cooldown);
      h.attackCd = h.st.cooldown;
      h.attacking = dur; h.attackDur = dur;
      h.impactAt = T.impact * dur / T.duration; h.impactDone = false;
      h.punchCount++;
      // combo: dopo una pausa ricomincia da capo; ogni `every` pugni il colpo finale
      const F = H.attack.finisher;
      h.combo = (s.time - (h.lastPunchAt == null ? -9 : h.lastPunchAt) > h.st.cooldown + F.comboWindow) ? 1 : (h.combo || 0) + 1;
      h.lastPunchAt = s.time;
      h.finisher = h.combo % F.every === 0;
      // contrattacco dopo una parata: il pugno è un colpo finale potenziato
      h.counter = h.counterT > 0;
      if (h.counter) { h.finisher = true; h.counterT = 0; }
      s.events.push({ type: 'attackStart', n: h.punchCount, dur, speed: T.duration / dur, fin: h.finisher, combo: h.combo, counter: h.counter });
    }
    if (h.attackDur > 0 && !h.impactDone && h.attackDur - h.attacking >= h.impactAt - 1e-6) {
      h.impactDone = true;
      punch(s);
    }
  }

  function punch(s) {
    const h = s.hero, A = C.hero.attack, F = A.finisher, fin = !!h.finisher;
    const mult = h.counter ? C.hero.defense.parry.counterMult : fin ? F.damageMult : 1;
    const dmg = Math.round(h.st.damage * mult), range = h.st.range * (fin ? F.rangeMult : 1);
    const kbHit = A.knockback * (fin ? F.knockbackMult : 1);
    const cosArc = Math.cos(A.halfArc);
    let hits = 0;
    const px = h.x + h.aimX * 26, py = h.y + h.aimY * 26;
    s.events.push({ type: 'punch', x: px, y: py, ax: h.aimX, ay: h.aimY, n: h.punchCount, reach: range / A.range, fin });
    for (const e of s.enemies) {
      const dx = e.x - h.x, dy = e.y - h.y;
      const d = Math.hypot(dx, dy);
      if (d - e.r > range) continue;
      // dentro il cono, oppure praticamente addosso all'eroe
      if (d > h.r + e.r && (dx * h.aimX + dy * h.aimY) / d < cosArc) continue;
      e.hp -= dmg;
      s.damageDealt += dmg;
      e.flash = 0.1;
      const nx = d > 0 ? dx / d : h.aimX, ny = d > 0 ? dy / d : h.aimY;
      e.kx += nx * kbHit; e.ky += ny * kbHit;
      e.hurtT = 0.2; e.lastFin = fin;
      // il colpo finale interrompe la carica dell'artigliata
      if (fin && e.act === 'windup') { e.act = null; e.clawCd = 0.5; }
      if (fin && e.windup > 0) { e.windup = 0; e.throwCd = 0.8; }
      if (e.stun > 0 && h.counter) e.stun = 0;    // il contrattacco sveglia (e scaraventa) lo stordito
      s.events.push({ type: 'hit', x: e.x, y: e.y - e.r - 5, amount: dmg, fin, ax: nx, ay: ny, enemy: e.type, id: e.id, counter: h.counter });
      hits++;
    }
    const b = s.boss;
    if (b && b.state !== 'dead') {
      const dx = b.x - h.x, dy = b.y - h.y, d = Math.hypot(dx, dy) || 1;
      if (d - b.r <= range && (d <= h.r + b.r || (dx * h.aimX + dy * h.aimY) / d >= cosArc)) {
        if (bossVulnerable(b)) {
          b.hp -= dmg; s.damageDealt += dmg; b.flash = 0.1;
          const kb = kbHit * b.def.knockbackTaken;
          b.kx += dx / d * kb; b.ky += dy / d * kb;
          s.events.push({ type: 'hit', x: b.x + (h.x - b.x) * 0.3, y: b.y - 60, amount: dmg, boss: true, fin, ax: dx / d, ay: dy / d });
        } else s.events.push({ type: 'blocked', x: b.x, y: b.y - 50 });
        hits++;
      }
    }
    hits += RG.chests.punch(s, range, cosArc);
    // pausa d'impatto: il mondo si ferma un istante quando il pugno va a segno
    if (hits > 0 && fin) { s.hitstop = F.hitstop; s.lastHitstop = s.time; }
    else if (hits > 0 && s.time - (s.lastHitstop || -9) >= A.hitstopEvery) {
      s.hitstop = A.hitstop; s.lastHitstop = s.time;
    }
    if (hits > 0) s.events.push({ type: 'punchHit', x: px, y: py, ax: h.aimX, ay: h.aimY, fin, hits, counter: h.counter });
  }

  // ---------- ondate ----------
  function waveParams(n, zoneDef) {
    const W = C.waves;
    const rows = (zoneDef && zoneDef.mix) || W.mix;
    let mix = rows[0];
    for (const m of rows) if (m.from <= n) mix = m;
    return {
      interval: Math.max(W.minInterval, W.startInterval * Math.pow(W.intervalDecay, n - 1)),
      batch: 1 + Math.floor((n - 1) / W.batchEvery),
      max: Math.min(W.maxCap, W.startMax + W.maxPerWave * (n - 1)),
      hpMult: 1 + W.hpGrowth * (n - 1),
      mix,
    };
  }

  function pickType(s, mix) {
    let total = 0;
    for (const k in mix) if (k !== 'from') total += mix[k];
    let r = s.rng() * total;
    for (const k in mix) {
      if (k === 'from') continue;
      r -= mix[k];
      if (r < 0) return k;
    }
    return 'vampire';
  }

  function updateWaves(s, dt) {
    const W = C.waves, Z = s.zone.def;
    // durante il boss e finché non si prende il passaggio le ondate si fermano
    if (s.boss || s.exit) return;
    s.waveClock += dt;
    s.zoneTime += dt;
    if (s.waveClock < C.spawn.safeTime) return;
    if (Z.boss && !s.bossDone[s.zoneIndex] && s.waveClock >= Z.bossAt) { spawnBoss(s, Z.boss); return; }
    const n = 1 + Math.floor((s.waveClock - C.spawn.safeTime) / W.length);
    if (n !== s.wave) startWave(s, n);
    s.spawnTimer -= dt;
    if (s.spawnTimer > 0) return;
    const p = waveParams(n, Z);
    s.spawnTimer = p.interval;
    // entrando in una zona nuova l'orda cresce in fretta ma non tutta subito
    const ramp = s.zoneIndex > 0 ? Math.min(1, C.zoneRamp[0] + s.zoneTime / C.zoneRamp[1]) : 1;
    const max = Math.round(p.max * ramp);
    for (let i = 0; i < p.batch && s.enemies.length < max; i++) {
      spawnAround(s, pickType(s, p.mix), p.hpMult);
    }
  }

  function startWave(s, n) {
    const W = C.waves;
    s.wave = n;
    const p = waveParams(n, s.zone.def);
    const Z = s.zone.def;
    let special = null;
    const room = Math.max(0, W.maxCap + 40 - s.enemies.length);   // gli eventi possono sforare un po' il tetto
    if (n >= W.ringFrom && (n - W.ringFrom) % W.ringEvery === 0) {
      // accerchiamento: un anello di zombie attorno all'eroe
      const count = Math.min(room, Math.round(W.ringBase + W.ringPerWave * (n - W.ringFrom)));
      const a0 = s.rng() * Math.PI * 2;
      for (let i = 0; i < count; i++) {
        const a = a0 + (i / count) * Math.PI * 2;
        spawnAt(s, Z.ringType || 'zombie', s.hero.x + Math.cos(a) * W.ringDist, s.hero.y + Math.sin(a) * W.ringDist, p.hpMult);
      }
      special = 'ring';
    } else if (n >= W.swarmFrom && (n - W.swarmFrom) % W.swarmEvery === 0) {
      // sciame: pipistrelli (o il branco di mastini della zona) tutti dallo stesso lato
      const type = Z.swarmType || 'bat';
      const count = Math.min(room, Math.round((W.swarmBase + W.swarmPerWave * (n - W.swarmFrom)) * (Z.swarmScale || 1)));
      const a = s.rng() * Math.PI * 2;
      const d = C.spawn.distMin;
      for (let i = 0; i < count; i++) {
        const spread = (s.rng() - 0.5) * 0.9, dd = d + s.rng() * 90;
        spawnAt(s, type, s.hero.x + Math.cos(a + spread) * dd, s.hero.y + Math.sin(a + spread) * dd, p.hpMult);
      }
      special = type === 'hound' ? 'pack' : 'swarm';
    }
    s.events.push({ type: 'wave', n, special });
  }

  function spawnAt(s, type, x, y, hpMult) {
    const e = makeEnemy(type, x, y, s.nextId, hpMult);
    if (e.x < e.r || e.y < e.r || e.x > C.world.w - e.r || e.y > C.world.h - e.r) return false;
    const bx = e.x, by = e.y;
    pushOutOfObstacles(e, s.zone);
    if (Math.abs(e.x - bx) + Math.abs(e.y - by) > 0.01) return false; // nato dentro un ostacolo
    s.nextId++;
    s.enemies.push(e);
    s.events.push({ type: 'spawn', x: e.x, y: e.y });
    return true;
  }

  function spawnAround(s, type, hpMult) {
    const S = C.spawn, h = s.hero;
    for (let tries = 0; tries < 8; tries++) {
      const a = s.rng() * Math.PI * 2;
      const d = S.distMin + s.rng() * (S.distMax - S.distMin);
      if (spawnAt(s, type, h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, hpMult)) return;
    }
  }

  // Direzione verso l'eroe: dritta se è vicino, altrimenti lungo il campo di percorso
  // (così i nemici girano attorno a case e muri invece di restarci incastrati).
  function chaseDir(s, e, dx, dy, dist) {
    const f = s.flow;
    if (f && dist > 90) {
      const gx = (e.x / f.cell) | 0, gy = (e.y / f.cell) | 0;
      const nx = f.next(gx, gy);
      if (nx) {
        const tx = nx[0] - e.x, ty = nx[1] - e.y, tl = Math.hypot(tx, ty) || 1;
        return [tx / tl, ty / tl];
      }
    }
    return [dx / dist, dy / dist];
  }

  function updateEnemies(s, dt) {
    const h = s.hero;
    const damp = Math.exp(-8 * dt);
    const list = s.enemies;
    for (const e of list) {
      const d = C.enemies[e.type];
      e.flash = Math.max(0, e.flash - dt);
      if (e.banish > 0) {
        // all'arrivo del boss i nemici si dissolvono nella nebbia
        e.banish -= dt; e.walkTime += dt * 0.4;
        if (e.banish <= 0) e.hp = -1e9;
        continue;
      }
      if (e.stun > 0) {
        // stordito dalla parata: non si muove e non attacca
        e.stun -= dt; e.hurtT = Math.max(0, e.hurtT - dt);
        e.x += e.kx * dt; e.y += e.ky * dt; e.kx *= damp; e.ky *= damp;
        continue;
      }
      const dx = h.x - e.x, dy = h.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      // l'inseguimento rallenta mentre il nemico è spinto via da un colpo
      const stun = Math.min(1, Math.hypot(e.kx, e.ky) / 120);
      let sp = d.speed * (1 - 0.8 * stun);
      let [ux, uy] = chaseDir(s, e, dx, dy, dist);
      const R = d.ranged;
      if (R) {
        // tiene le distanze e lancia coltelli
        if (dist < R.keepMin) { ux = -dx / dist; uy = -dy / dist; }
        else if (dist < R.keepMax) { ux = -dy / dist * e.strafe; uy = dx / dist * e.strafe; sp *= 0.45; }
        if (e.windup > 0) {
          sp = 0;
          e.windup -= dt;
          if (e.windup <= 0) {
            fireShot(s, e.x + e.facing * 8, e.y - 34, h.x, h.y - 20, R.speed, R.damage, R.radius, 'knife');
            e.thrown = 0.3;
            s.events.push({ type: 'throw', x: e.x, y: e.y - 34 });
            e.throwCd = R.every * (0.85 + s.rng() * 0.3);
          }
        } else {
          e.throwCd -= dt;
          if (e.throwCd <= 0 && dist < 460) { e.windup = R.windup; s.events.push({ type: 'windup', x: e.x, y: e.y - 40, enemy: e.type }); }
          if (e.throwCd <= 0 && dist >= 460) e.throwCd = 0.3;
        }
      }
      e.hurtT = Math.max(0, e.hurtT - dt);
      e.thrown = Math.max(0, e.thrown - dt);
      if (e.rise > 0) {
        // sta uscendo dal terreno: non si muove e non attacca
        e.rise -= dt; e.kx *= damp; e.ky *= damp;
        continue;
      }
      const CL = d.melee;
      if (CL) {
        // artigliata: preavviso fermo, balzo col fendente, recupero
        e.clawCd -= dt;
        if (e.act) {
          e.actT -= dt;
          sp = 0;
          if (e.act === 'strike') {
            ux = e.aimX; uy = e.aimY; sp = CL.lunge;
            // il colpo: va a segno una volta, se l'eroe è nel ventaglio davanti
            const hx = h.x - e.x, hy = h.y - e.y, hd = Math.hypot(hx, hy) || 1;
            if (!e.struck && h.dodgeI > 0 && hd - h.r <= CL.reach + C.hero.defense.dodge.nearMiss) dodged(s, { kind: 'melee', e });
            if (!e.struck && hd - h.r <= CL.reach && (hd < e.r + h.r || (hx * e.aimX + hy * e.aimY) / hd >= Math.cos(CL.halfArc))) {
              e.struck = true;
              hurtHero(s, CL.damage, e.x, e.y, undefined, { kind: 'melee', e });
            }
          }
          if (e.actT <= 0) {
            if (e.act === 'windup') {
              e.act = 'strike'; e.actT = CL.strike; e.struck = false;
              s.events.push({ type: 'enemyStrike', x: e.x, y: e.y, ax: e.aimX, ay: e.aimY, facing: e.facing, id: e.id, enemy: e.type });
            } else if (e.act === 'strike') { e.act = 'recover'; e.actT = CL.recover; }
            else { e.act = null; e.clawCd = CL.cooldown * (0.8 + s.rng() * 0.4); }
          }
        } else if (e.clawCd <= 0 && dist < CL.trigger && h.alive) {
          e.act = 'windup'; e.actT = CL.windup; sp = 0;
          e.aimX = dx / dist; e.aimY = dy / dist;
          e.facing = dx >= 0 ? 1 : -1;
          s.events.push({ type: 'enemyWindup', x: e.x, y: e.y, id: e.id, enemy: e.type });
        }
      }
      e.x += (ux * sp + e.kx) * dt;
      e.y += (uy * sp + e.ky) * dt;
      e.kx *= damp; e.ky *= damp;
      if (Math.abs(dx) > 2 && !e.act) e.facing = dx > 0 ? 1 : -1;
      e.walkTime += dt * (sp > 1 ? 1 : 0.35);
      e.contactCd = Math.max(0, e.contactCd - dt);

      if (d.contactDamage > 0 && dist < e.r + h.r + 2 && e.contactCd <= 0 && h.invuln <= 0) {
        if (hurtHero(s, d.contactDamage, e.x, e.y, undefined, { kind: 'contact', e })) e.contactCd = d.contactCooldown;
      }
    }
    const b = s.boss;
    if (b && b.state !== 'dead') {
      // i nemici non passano attraverso il boss
      for (const e of list) {
        const dx = e.x - b.x, dy = e.y - b.y, min = e.r + b.r, d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2), k = (min - d) / d;
        e.x += dx * k; e.y += dy * k;
      }
    }
    separate(list);
    for (const e of list) pushOutOfObstacles(e, s.zone);
    // morti
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].hp > 0) continue;
      const e = list[i];
      list.splice(i, 1);
      if (e.banish !== 0) { s.events.push({ type: 'banish', x: e.x, y: e.y, enemy: e.type }); continue; }
      s.kills++;
      const def = C.enemies[e.type];
      dropGem(s, e.x, e.y, def.xp);
      if (def.coin && s.rng() < def.coin.chance) dropCoin(s, e.x + 6, e.y + 2, def.coin.value);
      s.events.push({ type: 'kill', x: e.x, y: e.y, facing: e.facing, enemy: e.type, fin: e.lastFin, kx: e.kx, ky: e.ky });
    }
  }

  // ---------- campo di percorso ----------
  // Una griglia di celle: da quella dell'eroe si calcola, a ondata (BFS), la
  // distanza di ogni cella libera. Un nemico va verso la cella vicina più vicina
  // all'eroe. Si ricalcola 5 volte al secondo.
  const FLOW_CELL = 40;
  function buildBlocked(zone) {
    const cols = Math.ceil(zone.w / FLOW_CELL), rows = Math.ceil(zone.h / FLOW_CELL);
    const blocked = new Uint8Array(cols * rows);
    const pad = 10;
    for (const o of zone.obstacles) {
      if (o.kind === 'lamp') continue;
      const x0 = o.shape === 'rect' ? o.x - pad : o.x - o.r - pad, x1 = o.shape === 'rect' ? o.x + o.w + pad : o.x + o.r + pad;
      const y0 = o.shape === 'rect' ? o.y - pad : o.y - o.r - pad, y1 = o.shape === 'rect' ? o.y + o.h + pad : o.y + o.r + pad;
      for (let gy = Math.max(0, (y0 / FLOW_CELL) | 0); gy <= Math.min(rows - 1, (y1 / FLOW_CELL) | 0); gy++)
        for (let gx = Math.max(0, (x0 / FLOW_CELL) | 0); gx <= Math.min(cols - 1, (x1 / FLOW_CELL) | 0); gx++) {
          const cx = (gx + 0.5) * FLOW_CELL, cy = (gy + 0.5) * FLOW_CELL;
          if (cx > x0 && cx < x1 && cy > y0 && cy < y1) blocked[gy * cols + gx] = 1;
        }
    }
    return { cols, rows, blocked };
  }

  function updateFlow(s, dt) {
    const z = s.zone;
    if (!z.grid) z.grid = buildBlocked(z);
    let f = s.flow;
    if (!f || f.zone !== z) {
      const n = z.grid.cols * z.grid.rows;
      f = s.flow = { zone: z, cell: FLOW_CELL, dist: new Int32Array(n), queue: new Int32Array(n), timer: 0, next: null };
      const { cols, rows, blocked } = z.grid, dist = f.dist;
      const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      f.next = (gx, gy) => {
        if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) return null;
        let best = dist[gy * cols + gx], bx = -1, by = -1;
        if (best < 0) best = 1e9;
        for (const [ox, oy] of DIRS) {
          const x = gx + ox, y = gy + oy;
          if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
          const v = dist[y * cols + x];
          if (v < 0 || v >= best) continue;
          // in diagonale solo se non si taglia un angolo
          if (ox && oy && (blocked[gy * cols + x] || blocked[y * cols + gx])) continue;
          best = v; bx = x; by = y;
        }
        return bx < 0 ? null : [(bx + 0.5) * FLOW_CELL, (by + 0.5) * FLOW_CELL];
      };
    }
    f.timer -= dt;
    if (f.timer > 0) return;
    f.timer = 0.2;
    const { cols, rows, blocked } = z.grid, dist = f.dist, q = f.queue;
    dist.fill(-1);
    const hx = Math.min(cols - 1, Math.max(0, (s.hero.x / FLOW_CELL) | 0)), hy = Math.min(rows - 1, Math.max(0, (s.hero.y / FLOW_CELL) | 0));
    let head = 0, tail = 0;
    dist[hy * cols + hx] = 0; q[tail++] = hy * cols + hx;
    while (head < tail) {
      const i = q[head++], x = i % cols, y = (i / cols) | 0, v = dist[i] + 1;
      if (x > 0 && dist[i - 1] < 0 && !blocked[i - 1]) { dist[i - 1] = v; q[tail++] = i - 1; }
      if (x < cols - 1 && dist[i + 1] < 0 && !blocked[i + 1]) { dist[i + 1] = v; q[tail++] = i + 1; }
      if (y > 0 && dist[i - cols] < 0 && !blocked[i - cols]) { dist[i - cols] = v; q[tail++] = i - cols; }
      if (y < rows - 1 && dist[i + cols] < 0 && !blocked[i + cols]) { dist[i + cols] = v; q[tail++] = i + cols; }
    }
  }

  // ---------- proiettili ----------
  function fireShot(s, x, y, tx, ty, speed, dmg, r, kind) {
    if (s.shots.length >= C.shots.maxAlive) return;
    const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy) || 1;
    s.shots.push({ x, y, vx: dx / d * speed, vy: dy / d * speed, r, dmg, life: 4, kind, age: 0 });
  }
  function fireShotDir(s, x, y, ang, speed, dmg, r, kind) {
    if (s.shots.length >= C.shots.maxAlive) return;
    s.shots.push({ x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r, dmg, life: 4, kind, age: 0 });
  }

  function pointBlocked(zone, x, y) {
    for (const o of zone.obstacles) {
      if (o.kind === 'lamp' || o.kind === 'fence' || o.kind === 'plant' || o.kind === 'candelabra') continue;   // si passa sopra
      if (o.shape === 'rect') { if (x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h) return true; }
      else if ((x - o.x) ** 2 + (y - o.y) ** 2 < o.r * o.r) return true;
    }
    return x < 0 || y < 0 || x > zone.w || y > zone.h;
  }

  function updateShots(s, dt) {
    const h = s.hero;
    for (let i = s.shots.length - 1; i >= 0; i--) {
      const p = s.shots[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; p.age += dt;
      // i proiettili volano all'altezza del busto: l'ostacolo si controlla ai piedi
      const fx = p.x, fy = p.y + 24;
      if (p.life <= 0 || pointBlocked(s.zone, fx, fy)) {
        s.events.push({ type: 'shotGone', x: p.x, y: p.y, kind: p.kind });
        s.shots.splice(i, 1); continue;
      }
      if (p.reflected) {
        // proiettile parato: ora colpisce i nemici e il boss
        if (reflectedHit(s, p, fx, fy)) { s.events.push({ type: 'shotGone', x: p.x, y: p.y, kind: p.kind, hit: true }); s.shots.splice(i, 1); }
        continue;
      }
      const dx = h.x - fx, dy = h.y - fy;
      if (!p.dodged && h.dodgeI > 0 && dx * dx + dy * dy < (p.r + h.r + C.hero.defense.dodge.nearMiss) ** 2) dodged(s, { kind: 'shot', p });
      if (!p.dodged && dx * dx + dy * dy < (p.r + h.r) ** 2 && h.alive) {
        if (hurtHero(s, p.dmg, p.x - p.vx, p.y - p.vy, C.hero.knockback * 0.5, { kind: 'shot', p })) {
          s.events.push({ type: 'shotGone', x: p.x, y: p.y, kind: p.kind, hit: true });
          s.shots.splice(i, 1);
        }
      }
    }
  }

  function reflectedHit(s, p, fx, fy) {
    const l = Math.hypot(p.vx, p.vy) || 1, nx = p.vx / l, ny = p.vy / l;
    for (const e of s.enemies) {
      if (e.hp <= 0 || e.banish > 0) continue;
      if ((e.x - fx) ** 2 + (e.y - fy) ** 2 > (e.r + p.r + 4) ** 2) continue;
      const dmg = Math.round(p.dmg);
      e.hp -= dmg; s.damageDealt += dmg; e.flash = 0.1; e.hurtT = 0.2;
      e.kx += nx * 200; e.ky += ny * 200;
      s.events.push({ type: 'hit', x: e.x, y: e.y - e.r - 5, amount: dmg, fin: true, ax: nx, ay: ny, enemy: e.type, id: e.id });
      return true;
    }
    const b = s.boss;
    if (b && b.state !== 'dead' && (b.x - fx) ** 2 + (b.y - fy) ** 2 < (b.r + p.r + 6) ** 2) {
      if (bossVulnerable(b)) {
        const dmg = Math.round(p.dmg);
        b.hp -= dmg; s.damageDealt += dmg; b.flash = 0.1;
        s.events.push({ type: 'hit', x: b.x, y: b.y - 60, amount: dmg, boss: true, fin: true, ax: nx, ay: ny });
      } else s.events.push({ type: 'blocked', x: b.x, y: b.y - 50 });
      return true;
    }
    return false;
  }

  // ---------- boss ----------
  function bossVulnerable(b) {
    return b.state !== 'intro' && b.state !== 'rage' && b.state !== 'dying' && b.state !== 'dead';
  }

  function spawnBoss(s, id) {
    const def = C.bosses[id], h = s.hero;
    // appare a un po' di distanza dall'eroe, in un punto libero
    let x = h.x, y = h.y - 210;
    for (let i = 0; i < 24; i++) {
      const a = -Math.PI / 2 + (i % 2 ? 1 : -1) * Math.floor((i + 1) / 2) * 0.5, d = 210 - (i > 12 ? 70 : 0);
      const tx = h.x + Math.cos(a) * d, ty = h.y + Math.sin(a) * d;
      const probe = { x: tx, y: ty, r: def.radius + 6 };
      pushOutOfObstacles(probe, s.zone);
      if (Math.abs(probe.x - tx) + Math.abs(probe.y - ty) < 0.5) { x = tx; y = ty; break; }
    }
    s.boss = {
      id, def, x, y, r: def.radius, hp: def.hp, maxHp: def.hp, kx: 0, ky: 0,
      state: 'intro', t: def.intro, phase: 1, facing: x < h.x ? 1 : -1, flash: 0,
      bag: [], attack: null, aimX: 0, aimY: 1, chain: 0, volleys: 0, dashLeft: 0, dashHit: false,
      summonCd: 4, slashCd: 0, contactCd: 0, walkTime: 0, castT: 0, moving: false,
    };
    for (const e of s.enemies) e.banish = C.bossCalmDown * (0.3 + s.rng() * 0.7);
    s.shots.length = 0;
    s.events.push({ type: 'bossIntro', x, y, name: def.name, title: def.title });
  }

  function nextBossAttack(s, b) {
    if (!b.bag.length) {
      b.bag = b.phase === 1 ? ['dash', 'fan', 'summon', 'burst', 'dash', 'fan'] : ['dash', 'fan', 'nova', 'summon', 'burst', 'dash', 'nova'];
      for (let i = b.bag.length - 1; i > 0; i--) { const j = (s.rng() * (i + 1)) | 0; [b.bag[i], b.bag[j]] = [b.bag[j], b.bag[i]]; }
      if (b.bag[0] === b.attack) b.bag.push(b.bag.shift());   // niente due attacchi uguali di fila
    }
    let a = b.bag.shift();
    if (a === 'summon' && b.summonCd > 0) a = 'fan';
    return a;
  }

  function bossWindup(s, b, attack, time) {
    const D = b.def, h = s.hero;
    b.state = 'windup'; b.attack = attack; b.t = time; b.tMax = time;
    const dx = h.x - b.x, dy = h.y - b.y, d = Math.hypot(dx, dy) || 1;
    b.aimX = dx / d; b.aimY = dy / d;
    if (attack === 'dash') b.dashLen = D.dash.length;
    s.events.push({ type: 'bossWindup', attack, x: b.x, y: b.y, big: attack === 'slash' ? !!b.bigSlash : b.phase === 2 });
  }

  function updateBoss(s, dt) {
    const b = s.boss;
    if (!b) return;
    const D = b.def, h = s.hero, p2 = b.phase === 2;
    b.flash = Math.max(0, b.flash - dt);
    b.contactCd = Math.max(0, b.contactCd - dt);
    b.summonCd = Math.max(0, b.summonCd - dt);
    b.slashCd = Math.max(0, b.slashCd - dt);
    b.walkTime += dt;
    const dx = h.x - b.x, dy = h.y - b.y, dist = Math.hypot(dx, dy) || 1;
    if (b.state !== 'dash' && Math.abs(dx) > 4) b.facing = dx > 0 ? 1 : -1;
    let moveX = 0, moveY = 0;
    b.t -= dt;

    if (b.state !== 'dying' && b.state !== 'dead' && b.hp <= 0) {
      b.hp = 0; b.state = 'dying'; b.t = 2.4; s.shots.length = 0;
      for (const e of s.enemies) e.banish = 0.4 + s.rng() * 0.6;
      s.events.push({ type: 'bossDying', x: b.x, y: b.y });
    }
    if (b.phase === 1 && b.hp > 0 && b.hp <= b.maxHp * D.phase2At && b.state !== 'dash') {
      b.phase = 2; b.state = 'rage'; b.t = D.rage; b.bag = [];
      s.shots.length = 0;
      // urlo: respinge l'eroe e i nemici vicini
      const d = Math.hypot(h.x - b.x, h.y - b.y) || 1;
      if (d < 240) { h.kx += (h.x - b.x) / d * 520; h.ky += (h.y - b.y) / d * 520; }
      s.events.push({ type: 'bossRage', x: b.x, y: b.y });
    }

    switch (b.state) {
      case 'intro':
        if (b.t <= 0) { b.state = 'chase'; b.t = 0.6; }
        break;
      case 'rage':
        if (b.t <= 0) { b.state = 'chase'; b.t = 0.4; }
        break;
      case 'stagger':
        // parato da Julius: barcolla, poi torna a inseguire
        if (b.t <= 0) { b.state = 'chase'; b.t = 0.5; }
        break;
      case 'chase': {
        const [ux, uy] = chaseDir(s, b, dx, dy, dist);
        const sp = p2 ? D.speedPhase2 : D.speed;
        if (dist > b.r + h.r + 4) { moveX = ux * sp; moveY = uy * sp; }
        // eroe a portata: pugno con fendente, prima degli altri attacchi
        if (dist < D.slash.trigger && b.slashCd <= 0 && b.t < (p2 ? 0.9 : 1.4)) {
          b.chain = 0; b.volleys = 0;
          b.bigSlash = false;
          bossWindup(s, b, 'slash', p2 ? D.slash.windupPhase2 : D.slash.windup);
          break;
        }
        if (b.t <= 0) {
          const a = nextBossAttack(s, b);
          const w = (a === 'dash' || a === 'burst') && p2 ? D[a].windupPhase2 : D[a].windup;
          b.chain = a === 'dash' && p2 ? D.dash.chainPhase2 - 1 : 0;
          b.volleys = a === 'fan' && p2 ? D.fan.volleysPhase2 - 1 : 0;
          bossWindup(s, b, a, w);
        }
        break;
      }
      case 'windup':
        // la mira segue l'eroe per i primi due terzi del preavviso, poi si blocca
        if (b.t > b.tMax / 3) { b.aimX = dx / dist; b.aimY = dy / dist; }
        if (b.attack === 'dash') b.facing = b.aimX >= 0 ? 1 : -1;
        if (b.t <= 0) bossRelease(s, b);
        break;
      case 'dash': {
        const sp = D.dash.speed;
        const step = Math.min(b.dashLeft, sp * dt);
        b.x += b.aimX * step; b.y += b.aimY * step;
        b.dashLeft -= step;
        const bx = b.x, by = b.y;
        pushOutOfObstacles(b, s.zone);
        const stuck = Math.abs(b.x - bx) + Math.abs(b.y - by) > step * 0.6;
        if (!b.dashHit && h.dodgeI > 0 && Math.hypot(h.x - b.x, h.y - b.y) < b.r + h.r + 6 + C.hero.defense.dodge.nearMiss) dodged(s, { kind: 'boss', b, attack: 'dash' });
        if (!b.dashHit && Math.hypot(h.x - b.x, h.y - b.y) < b.r + h.r + 6) {
          if (hurtHero(s, D.dash.damage, b.x - b.aimX * 20, b.y - b.aimY * 20, C.hero.knockback * 1.6, { kind: 'boss', b, attack: 'dash' })) b.dashHit = true;
        }
        if (b.dashLeft <= 0 || stuck) {
          if (stuck) s.events.push({ type: 'bossCrash', x: b.x + b.aimX * b.r, y: b.y + b.aimY * b.r });
          if (b.chain > 0) { b.chain--; bossWindup(s, b, 'dash', D.dash.chainWindup); }
          else { b.state = 'recover'; b.t = b.tMax = 0.9; }
        }
        break;
      }
      case 'recover':
        if (b.t <= 0) {
          if (b.attack === 'fan' && b.volleys > 0) { b.volleys--; bossWindup(s, b, 'fan', 0.35); break; }
          const g = p2 ? D.gapPhase2 : D.gap;
          b.state = 'chase'; b.t = g[0] + s.rng() * (g[1] - g[0]);
        }
        break;
      case 'dying':
        if (b.t <= 0) bossDefeated(s, b);
        break;
    }
    if (b.state === 'dead') return;
    b.moving = Math.abs(moveX) + Math.abs(moveY) > 1;
    if (b.state !== 'dash') {
      b.x += (moveX + b.kx) * dt; b.y += (moveY + b.ky) * dt;
      pushOutOfObstacles(b, s.zone);
    }
    const damp = Math.exp(-8 * dt);
    b.kx *= damp; b.ky *= damp;
    // contatto (non durante l'entrata in scena e la morte)
    if ((b.state === 'chase' || b.state === 'windup' || b.state === 'recover') && b.contactCd <= 0 &&
        Math.hypot(h.x - b.x, h.y - b.y) < b.r + h.r + 2) {
      if (hurtHero(s, D.contactDamage, b.x, b.y, undefined, { kind: 'contact', b })) b.contactCd = D.contactCooldown;
    }
    // l'eroe non passa attraverso il boss
    const ex = h.x - b.x, ey = h.y - b.y, ed = Math.hypot(ex, ey), min = b.r + h.r;
    if (ed < min && ed > 0 && b.state !== 'dying') { h.x = b.x + ex / ed * min; h.y = b.y + ey / ed * min; pushOutOfObstacles(h, s.zone); }
  }

  function bossRelease(s, b) {
    const D = b.def, p2 = b.phase === 2;
    const ox = b.x + b.facing * 14, oy = b.y - 50;
    switch (b.attack) {
      case 'slash': {
        const big = b.bigSlash, S = big ? D.slash.big : D.slash, h = s.hero;
        const dx = h.x - b.x, dy = h.y - b.y, d = Math.hypot(dx, dy) || 1;
        if (h.dodgeI > 0 && d - h.r <= S.range + C.hero.defense.dodge.nearMiss) dodged(s, { kind: 'boss', b, attack: 'slash' });
        else if (d - h.r <= S.range && (dx * b.aimX + dy * b.aimY) / d >= Math.cos(S.halfArc))
          hurtHero(s, S.damage, b.x, b.y, C.hero.knockback * (big ? 1.8 : 1.4), { kind: 'boss', b, attack: 'slash' });
        b.slashCd = D.slash.cooldown;
        s.events.push({ type: 'bossCast', attack: 'slash', big, x: b.x + b.aimX * 50, y: b.y - 40 + b.aimY * 30, ax: b.aimX, ay: b.aimY });
        b.bigSlash = false;
        if (b.state === 'stagger') break;          // parato: niente secondo fendente
        // infuriato: dopo una breve pausa carica un secondo fendente più grande
        if (p2 && !big && D.slash.big) { b.bigSlash = true; bossWindup(s, b, 'slash', D.slash.big.windup); return; }
        break;
      }
      case 'dash':
        b.state = 'dash'; b.dashLeft = b.dashLen; b.dashHit = false;
        s.events.push({ type: 'bossDash', x: b.x, y: b.y, ax: b.aimX, ay: b.aimY });
        return;
      case 'fan': {
        const F = D.fan, n = p2 ? F.countPhase2 : F.count;
        const a0 = Math.atan2(b.aimY, b.aimX);
        for (let i = 0; i < n; i++) fireShotDir(s, ox, oy, a0 + (i / (n - 1) - 0.5) * F.spread, F.speed, F.damage, F.radius, 'bossKnife');
        s.events.push({ type: 'bossCast', attack: 'fan', x: ox, y: oy });
        break;
      }
      case 'nova': {
        const N = D.nova, a0 = s.rng() * Math.PI;
        for (let i = 0; i < N.count; i++) fireShotDir(s, b.x, b.y - 40, a0 + i / N.count * Math.PI * 2, N.speed, N.damage, N.radius, 'blood');
        s.events.push({ type: 'bossCast', attack: 'nova', x: b.x, y: b.y - 40 });
        break;
      }
      case 'burst': {
        const B = D.burst, h = s.hero;
        if (Math.hypot(h.x - b.x, h.y - b.y) - h.r <= B.radius) hurtHero(s, B.damage, b.x, b.y, C.hero.knockback * B.knockback, { kind: 'boss', b, attack: 'burst' });
        s.events.push({ type: 'bossCast', attack: 'burst', x: b.x, y: b.y, r: B.radius, big: p2 });
        break;
      }
      case 'summon': {
        const M = D.summon, n = p2 ? M.countPhase2 : M.count;
        const hpMult = waveParams(Math.max(1, s.wave), s.zone.def).hpMult;
        // il portale si apre tra il boss e l'eroe
        const px = b.x + b.aimX * 90, py = b.y + b.aimY * 70;
        for (let i = 0; i < n; i++) {
          const a = i / n * Math.PI * 2;
          spawnAt(s, M.type || 'bat', px + Math.cos(a) * 34, py + Math.sin(a) * 24, hpMult);
        }
        b.summonCd = M.cooldown;
        s.events.push({ type: 'bossCast', attack: 'summon', x: px, y: py });
        break;
      }
    }
    if (b.state === 'stagger') return;            // fendente parato: barcolla invece di recuperare
    // dopo ogni attacco resta fermo un attimo: è la finestra per colpirlo
    b.state = 'recover'; b.t = b.tMax = b.attack === 'fan' && b.volleys > 0 ? 0.25 : b.attack === 'burst' ? 1.0 : 0.85;
  }

  function bossDefeated(s, b) {
    const D = b.def.drop;
    b.state = 'dead';
    s.kills++;
    s.bossDone[s.zoneIndex] = true;
    s.bossesBeaten++;
    for (let i = 0; i < D.gems; i++) {
      const a = i / D.gems * Math.PI * 2, r = 30 + s.rng() * 40;
      dropGem(s, b.x + Math.cos(a) * r, b.y + Math.sin(a) * r * 0.7, D.gemValue);
    }
    for (let i = 0; i < D.coins; i++) {
      const a = s.rng() * Math.PI * 2, r = 20 + s.rng() * 50;
      dropCoin(s, b.x + Math.cos(a) * r, b.y + Math.sin(a) * r * 0.7, D.coinValue);
    }
    const h = s.hero;
    h.hp = Math.min(h.maxHp, h.hp + h.maxHp * D.heal);
    s.events.push({ type: 'bossDefeated', x: b.x, y: b.y, name: b.def.name });
    // il passaggio verso la zona successiva si apre dove è caduto il boss
    if (s.zoneIndex + 1 < C.zones.length) {
      const probe = { x: b.x, y: b.y, r: C.exitRadius };
      pushOutOfObstacles(probe, s.zone);
      s.exit = { x: probe.x, y: probe.y, t: 0, next: C.zones[s.zoneIndex + 1].name };
      s.events.push({ type: 'exitOpen', x: s.exit.x, y: s.exit.y });
    }
    s.boss = null;
  }

  // ---------- passaggio tra le zone ----------
  function updateExit(s, dt) {
    const x = s.exit;
    if (!x) return;
    x.t += dt;
    const h = s.hero;
    if (x.t > 1 && Math.hypot(h.x - x.x, h.y - x.y) < C.exitRadius) {
      s.mode = 'transition'; s.transT = 0; s.transSwapped = false;
      h.invuln = Math.max(h.invuln, 2);
      s.events.push({ type: 'transition', name: x.next });
    }
  }

  function updateTransition(s, dt) {
    s.transT += dt;
    if (!s.transSwapped && s.transT >= C.transition / 2) {
      s.transSwapped = true;
      enterZone(s, s.zoneIndex + 1);
    }
    if (s.transT >= C.transition) { s.mode = 'playing'; s.hero.invuln = 1; }
  }

  // Separazione tra nemici con una griglia spaziale: ogni nemico controlla
  // solo le celle vicine, così regge anche 200 nemici a schermo.
  const CELL = 32;
  const grid = new Map();
  function separate(list) {
    grid.clear();
    for (const e of list) {
      const k = ((e.x / CELL) | 0) * 4096 + ((e.y / CELL) | 0);
      const b = grid.get(k);
      if (b) b.push(e); else grid.set(k, [e]);
    }
    for (const a of list) {
      const cx = (a.x / CELL) | 0, cy = (a.y / CELL) | 0;
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          const b = grid.get(gx * 4096 + gy);
          if (!b) continue;
          for (const o of b) {
            if (o.id <= a.id) continue;       // ogni coppia una volta sola
            const dx = o.x - a.x, dy = o.y - a.y, min = a.r + o.r;
            const d2 = dx * dx + dy * dy;
            if (d2 >= min * min || d2 === 0) continue;
            const d = Math.sqrt(d2), push = (min - d) / d * 0.5;
            a.x -= dx * push; a.y -= dy * push; o.x += dx * push; o.y += dy * push;
          }
        }
      }
    }
  }

  // ---------- esperienza ----------
  function dropGem(s, x, y, v) {
    if (s.gems.length >= C.xp.maxGems) {
      // troppe gemme a terra: la più vecchia assorbe la nuova
      const g = s.gems[(s.rng() * s.gems.length) | 0];
      g.v += v;
      return null;
    }
    const g = { x, y, v, pull: false, vx: 0, vy: 0, age: 0 };
    s.gems.push(g);
    return g;
  }

  function dropCoin(s, x, y, v) {
    if (s.coinDrops.length >= C.coins.maxOnGround) {
      s.coinDrops[(s.rng() * s.coinDrops.length) | 0].v += v;
      return null;
    }
    const c = { x, y, v, pull: false, vx: 0, vy: 0, age: 0 };
    s.coinDrops.push(c);
    return c;
  }

  function updatePickups(s, dt) {
    attract(s, s.gems, dt, (g) => {
      gainXp(s, g.v * s.hero.st.xpMult);
      s.events.push({ type: 'xp', x: g.x, y: g.y, v: g.v });
    });
    attract(s, s.coinDrops, dt, (c) => {
      const v = c.v * (1 + (s.perks.coins || 0));
      s.coins += v;
      s.events.push({ type: 'coin', x: c.x, y: c.y, v });
    });
  }

  // Oggetti a terra attirati dall'eroe quando entra nel raggio di raccolta.
  function attract(s, list, dt, collect) {
    const h = s.hero, mag = h.st.magnet;
    for (let i = list.length - 1; i >= 0; i--) {
      const g = list[i];
      g.age += dt;
      if (g.fly > 0) {
        // appena uscita da una cassa: vola e atterra prima di farsi attirare
        g.fly -= dt;
        g.x += g.vx * dt; g.y += g.vy * dt;
        const f = Math.exp(-3 * dt); g.vx *= f; g.vy *= f;
        if (g.fly <= 0) { g.vx = g.vy = 0; pushOutOfObstacles({ x: g.x, y: g.y, r: 4 }, s.zone); }
        continue;
      }
      const dx = h.x - g.x, dy = h.y - 10 - g.y;
      const d = Math.hypot(dx, dy) || 1;
      if (!g.pull && d < mag) g.pull = true;
      if (!g.pull) continue;
      // attirata verso l'eroe sempre più veloce
      const sp = Math.max(Math.hypot(g.vx, g.vy), 60) + 900 * dt;
      g.vx = dx / d * sp; g.vy = dy / d * sp;
      g.x += g.vx * dt; g.y += g.vy * dt;
      if (d < h.r + 8) {
        list.splice(i, 1);
        collect(g);
      }
    }
  }

  function gainXp(s, v) {
    s.xp += v;
    while (s.xp >= s.xpNext) {
      s.xp -= s.xpNext;
      s.level++;
      s.pendingLevels++;
      s.xpNext = xpForLevel(s.level);
    }
  }

  // ---------- level up ----------
  function rollChoices(s) {
    const pool = C.upgrades.filter((u) => (s.upg[u.id] || 0) < u.max).map((u) => u.id);
    const out = [];
    while (out.length < 3 && pool.length) out.push(pool.splice((s.rng() * pool.length) | 0, 1)[0]);
    if (out.length < 3) out.push(C.fallbackUpgrade.id);
    return out;
  }

  function openLevelUp(s) {
    s.mode = 'levelup';
    s.choices = rollChoices(s);
    s.events.push({ type: 'levelUp', level: s.level - s.pendingLevels + 1, x: s.hero.x, y: s.hero.y });
  }

  // Descrizione di una scelta per l'interfaccia: nome, icona, testo, livello.
  function describeChoice(s, id) {
    const u = upgradeDef(id);
    const cur = s.upg[id] || 0;
    const v = Math.round(u.per * (cur + 1) * 100) / 100;
    return { id, icon: u.icon, name: u.name, desc: u.desc(v), level: cur + 1, max: u.max, isNew: cur === 0 };
  }

  function choose(s, index) {
    if (s.mode !== 'levelup' || !s.choices || !s.choices[index]) return false;
    const id = s.choices[index];
    const h = s.hero;
    if (id === C.fallbackUpgrade.id) {
      h.hp = Math.min(h.maxHp, h.hp + h.maxHp * C.fallbackUpgrade.per);
    } else {
      s.upg[id] = (s.upg[id] || 0) + 1;
      const before = h.maxHp;
      heroStats(s);
      if (h.maxHp > before) h.hp += h.maxHp - before;    // la salute nuova arriva piena
    }
    s.pendingLevels--;
    s.choices = null;
    s.events.push({ type: 'upgrade', id, x: h.x, y: h.y });
    if (s.pendingLevels > 0) { openLevelUp(s); return true; }
    s.mode = 'playing';
    // onda di respiro: respinge i nemici troppo vicini per ripartire tranquilli
    breathPush(s, C.xp.levelUpPush);
    return true;
  }

  function breathPush(s, R) {
    const h = s.hero;
    for (const e of s.enemies) {
      const dx = e.x - h.x, dy = e.y - h.y, d = Math.hypot(dx, dy) || 1;
      if (d < R) { e.kx += dx / d * 420; e.ky += dy / d * 420; }
    }
    s.events.push({ type: 'push', x: h.x, y: h.y, r: R });
  }

  // Rinascita (bottega): una volta a partita l'eroe si rialza invece di cadere.
  function revive(s) {
    const h = s.hero;
    s.revives--;
    h.hp = Math.round(h.maxHp * C.reviveHp);
    h.invuln = 2;
    h.kx = h.ky = 0;
    breathPush(s, C.xp.levelUpPush * 1.6);
    s.events.push({ type: 'revive', x: h.x, y: h.y });
  }

  // dopo la morte dell'eroe i vampiri si raccolgono attorno a lui
  function updateEnemiesIdle(s, dt) {
    for (const e of s.enemies) {
      e.flash = Math.max(0, e.flash - dt);
      e.walkTime += dt * 0.3;
    }
  }

  function canRestart(s) {
    return s.mode === 'dead' && s.deadTime >= C.restartDelay;
  }

  RG.sim = { newGame, heroStats, dropGem, dropCoin, breathPush, pointBlocked, step, canRestart, choose, describeChoice, waveParams, xpForLevel, generateZone, mulberry32, enterZone };
})(window.RG);
