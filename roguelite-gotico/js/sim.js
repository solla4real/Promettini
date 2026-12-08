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
      st: null,                            // statistiche correnti, da heroStats()
    };
  }

  // Statistiche dell'eroe: valori base del config più i potenziamenti presi.
  function heroStats(s) {
    // I bonus della bottega (s.perks) si sommano a quelli del level up.
    const H = C.hero, A = H.attack, u = s.upg, pk = s.perks;
    const lv = (id) => u[id] || 0;
    const per = (id) => upgradeDef(id).per;
    const bonus = (id) => lv(id) * per(id) + (pk[id] || 0);
    const st = {
      maxHp: H.maxHp + bonus('hp'),
      damage: A.damage * (1 + bonus('damage')),
      cooldown: A.cooldown / (1 + bonus('rate')),
      range: A.range * (1 + bonus('reach')),
      speed: H.speed * (1 + bonus('speed')),
      magnet: C.xp.magnet * (1 + bonus('magnet')),
      regen: lv('regen') * per('regen'),
      armor: lv('armor') * per('armor'),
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
    };
  }

  // perks: bonus permanenti della bottega (RG.meta.perks), facoltativi.
  function newGame(seed, perks) {
    seed = seed == null ? (Date.now() & 0xffffffff) : seed;
    const rng = mulberry32(seed);
    const zone = generateZone(rng, C.zones[0]);
    zone.seed = seed;
    const s = {
      mode: 'playing',            // 'playing' | 'levelup' | 'dead'
      time: 0, deadTime: 0,
      rng, zone,
      hero: makeHero(zone.spawn.x, zone.spawn.y),
      enemies: [], nextId: 1,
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
    heroStats(s);
    s.hero.hp = s.hero.maxHp;
    return s;
  }

  // ---------- passo ----------
  function step(s, cmd, dt) {
    if (s.mode === 'dead') { s.deadTime += dt; updateEnemiesIdle(s, dt); return; }
    if (s.mode === 'levelup') return;          // tempo fermo finché non si sceglie
    if (s.hitstop > 0) { s.hitstop -= dt; return; }
    s.time += dt;
    updateHero(s, cmd, dt);
    updateWaves(s, dt);
    updateEnemies(s, dt);
    updatePickups(s, dt);
    if (s.hero.hp <= 0 && s.revives > 0) revive(s);
    if (s.hero.hp > 0 && s.pendingLevels > 0) openLevelUp(s);
    if (s.hero.hp <= 0) {
      s.hero.hp = 0; s.hero.alive = false;
      s.mode = 'dead'; s.deadTime = 0;
      s.events.push({ type: 'heroDied', x: s.hero.x, y: s.hero.y });
    }
  }

  function updateHero(s, cmd, dt) {
    const h = s.hero, H = C.hero;
    let mx = cmd.mx || 0, my = cmd.my || 0;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    h.moving = len > 0.15;
    if (h.moving) {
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

    if (cmd.attack && h.attackCd <= 0) {
      // il pugno dura quanto l'animazione (js/animations.js), accorciata se i
      // pugni sono più veloci; il colpo ai nemici parte sul fotogramma d'impatto
      const T = RG.attackTiming(RG.ANIMATIONS.julius);
      const dur = Math.min(T.duration, h.st.cooldown);
      h.attackCd = h.st.cooldown;
      h.attacking = dur; h.attackDur = dur;
      h.impactAt = T.impact * dur / T.duration; h.impactDone = false;
      h.punchCount++;
      s.events.push({ type: 'attackStart', n: h.punchCount, dur, speed: T.duration / dur });
    }
    if (h.attackDur > 0 && !h.impactDone && h.attackDur - h.attacking >= h.impactAt - 1e-6) {
      h.impactDone = true;
      punch(s);
    }
  }

  function punch(s) {
    const h = s.hero, A = C.hero.attack;
    const dmg = Math.round(h.st.damage), range = h.st.range;
    const cosArc = Math.cos(A.halfArc);
    let hits = 0;
    const px = h.x + h.aimX * 26, py = h.y + h.aimY * 26;
    s.events.push({ type: 'punch', x: px, y: py, ax: h.aimX, ay: h.aimY, n: h.punchCount, reach: range / A.range });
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
      e.kx += nx * A.knockback; e.ky += ny * A.knockback;
      s.events.push({ type: 'hit', x: e.x, y: e.y - e.r - 5, amount: dmg });
      hits++;
    }
    // pausa d'impatto: il mondo si ferma un istante quando il pugno va a segno
    if (hits > 0 && s.time - (s.lastHitstop || -9) >= A.hitstopEvery) {
      s.hitstop = A.hitstop; s.lastHitstop = s.time;
    }
  }

  // ---------- ondate ----------
  function waveParams(n) {
    const W = C.waves;
    let mix = W.mix[0];
    for (const m of W.mix) if (m.from <= n) mix = m;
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
    const W = C.waves;
    if (s.time < C.spawn.safeTime) return;
    const n = 1 + Math.floor((s.time - C.spawn.safeTime) / W.length);
    if (n !== s.wave) startWave(s, n);
    s.spawnTimer -= dt;
    if (s.spawnTimer > 0) return;
    const p = waveParams(n);
    s.spawnTimer = p.interval;
    for (let i = 0; i < p.batch && s.enemies.length < p.max; i++) {
      spawnAround(s, pickType(s, p.mix), p.hpMult);
    }
  }

  function startWave(s, n) {
    const W = C.waves;
    s.wave = n;
    const p = waveParams(n);
    let special = null;
    const room = Math.max(0, W.maxCap + 40 - s.enemies.length);   // gli eventi possono sforare un po' il tetto
    if (n >= W.ringFrom && (n - W.ringFrom) % W.ringEvery === 0) {
      // accerchiamento: un anello di zombie attorno all'eroe
      const count = Math.min(room, Math.round(W.ringBase + W.ringPerWave * (n - W.ringFrom)));
      const a0 = s.rng() * Math.PI * 2;
      for (let i = 0; i < count; i++) {
        const a = a0 + (i / count) * Math.PI * 2;
        spawnAt(s, 'zombie', s.hero.x + Math.cos(a) * W.ringDist, s.hero.y + Math.sin(a) * W.ringDist, p.hpMult);
      }
      special = 'ring';
    } else if (n >= W.swarmFrom && (n - W.swarmFrom) % W.swarmEvery === 0) {
      // sciame: pipistrelli tutti dallo stesso lato
      const count = Math.min(room, Math.round(W.swarmBase + W.swarmPerWave * (n - W.swarmFrom)));
      const a = s.rng() * Math.PI * 2;
      const d = C.spawn.distMin;
      for (let i = 0; i < count; i++) {
        const spread = (s.rng() - 0.5) * 0.9, dd = d + s.rng() * 90;
        spawnAt(s, 'bat', s.hero.x + Math.cos(a + spread) * dd, s.hero.y + Math.sin(a + spread) * dd, p.hpMult);
      }
      special = 'swarm';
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

  function updateEnemies(s, dt) {
    const h = s.hero;
    const damp = Math.exp(-8 * dt);
    const list = s.enemies;
    for (const e of list) {
      const d = C.enemies[e.type];
      const dx = h.x - e.x, dy = h.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      // l'inseguimento rallenta mentre il nemico è spinto via da un colpo
      const stun = Math.min(1, Math.hypot(e.kx, e.ky) / 120);
      const sp = d.speed * (1 - 0.8 * stun);
      e.x += (dx / dist * sp + e.kx) * dt;
      e.y += (dy / dist * sp + e.ky) * dt;
      e.kx *= damp; e.ky *= damp;
      if (Math.abs(dx) > 2) e.facing = dx > 0 ? 1 : -1;
      e.walkTime += dt;
      e.flash = Math.max(0, e.flash - dt);
      e.contactCd = Math.max(0, e.contactCd - dt);

      if (dist < e.r + h.r + 2 && e.contactCd <= 0 && h.invuln <= 0) {
        const dmg = Math.max(1, Math.round(d.contactDamage * (1 - h.st.armor)));
        h.hp -= dmg;
        h.invuln = C.hero.invuln;
        h.hurtTime = 0.25;
        e.contactCd = d.contactCooldown;
        h.kx += (dx / dist) * C.hero.knockback;
        h.ky += (dy / dist) * C.hero.knockback;
        s.events.push({ type: 'heroHurt', x: h.x, y: h.y - 24, amount: dmg });
      }
    }
    separate(list);
    for (const e of list) pushOutOfObstacles(e, s.zone);
    // morti
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].hp > 0) continue;
      const e = list[i];
      s.kills++;
      const def = C.enemies[e.type];
      dropGem(s, e.x, e.y, def.xp);
      if (def.coin && s.rng() < def.coin.chance) dropCoin(s, e.x + 6, e.y + 2, def.coin.value);
      s.events.push({ type: 'kill', x: e.x, y: e.y, facing: e.facing, enemy: e.type });
      list.splice(i, 1);
    }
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
      return;
    }
    s.gems.push({ x, y, v, pull: false, vx: 0, vy: 0, age: 0 });
  }

  function dropCoin(s, x, y, v) {
    if (s.coinDrops.length >= C.coins.maxOnGround) {
      s.coinDrops[(s.rng() * s.coinDrops.length) | 0].v += v;
      return;
    }
    s.coinDrops.push({ x, y, v, pull: false, vx: 0, vy: 0, age: 0 });
  }

  function updatePickups(s, dt) {
    attract(s, s.gems, dt, (g) => {
      gainXp(s, g.v * (1 + (s.perks.xp || 0)));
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

  RG.sim = { newGame, heroStats, step, canRestart, choose, describeChoice, waveParams, xpForLevel, generateZone, mulberry32 };
})(window.RG);
