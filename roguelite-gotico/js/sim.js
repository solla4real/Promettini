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
      attackCd: 0, attacking: 0, punchCount: 0,
      invuln: 0, hurtTime: 0, alive: true,
    };
  }

  function makeEnemy(type, x, y, id) {
    const d = C.enemies[type];
    return {
      id, type, x, y, r: d.radius, hp: d.hp, maxHp: d.hp,
      kx: 0, ky: 0, facing: 1, contactCd: 0, flash: 0, walkTime: Math.random() * 10,
    };
  }

  function newGame(seed) {
    seed = seed == null ? (Date.now() & 0xffffffff) : seed;
    const rng = mulberry32(seed);
    const zone = generateZone(rng, C.zones[0]);
    zone.seed = seed;
    return {
      mode: 'playing',            // 'playing' | 'dead'
      time: 0, deadTime: 0,
      rng, zone,
      hero: makeHero(zone.spawn.x, zone.spawn.y),
      enemies: [], nextId: 1,
      spawnTimer: C.spawn.safeTime,
      kills: 0, damageDealt: 0,
      events: [],                 // effetti per il renderer, svuotati da lui
    };
  }

  // ---------- passo ----------
  function step(s, cmd, dt) {
    if (s.mode === 'dead') { s.deadTime += dt; updateEnemiesIdle(s, dt); return; }
    s.time += dt;
    updateHero(s, cmd, dt);
    updateSpawns(s, dt);
    updateEnemies(s, dt);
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
    h.vx = mx * H.speed; h.vy = my * H.speed;
    h.x += (h.vx + h.kx) * dt; h.y += (h.vy + h.ky) * dt;
    const damp = Math.exp(-10 * dt);
    h.kx *= damp; h.ky *= damp;
    pushOutOfObstacles(h, s.zone);

    h.invuln = Math.max(0, h.invuln - dt);
    h.hurtTime = Math.max(0, h.hurtTime - dt);
    h.attackCd = Math.max(0, h.attackCd - dt);
    h.attacking = Math.max(0, h.attacking - dt);

    if (cmd.attack && h.attackCd <= 0) {
      h.attackCd = H.attack.cooldown;
      h.attacking = 0.22;
      h.punchCount++;
      punch(s);
    }
  }

  function punch(s) {
    const h = s.hero, A = C.hero.attack;
    const cosArc = Math.cos(A.halfArc);
    const px = h.x + h.aimX * 26, py = h.y + h.aimY * 26;
    s.events.push({ type: 'punch', x: px, y: py, ax: h.aimX, ay: h.aimY, n: h.punchCount });
    for (const e of s.enemies) {
      const dx = e.x - h.x, dy = e.y - h.y;
      const d = Math.hypot(dx, dy);
      if (d - e.r > A.range) continue;
      // dentro il cono, oppure praticamente addosso all'eroe
      if (d > h.r + e.r && (dx * h.aimX + dy * h.aimY) / d < cosArc) continue;
      e.hp -= A.damage;
      s.damageDealt += A.damage;
      e.flash = 0.1;
      const nx = d > 0 ? dx / d : h.aimX, ny = d > 0 ? dy / d : h.aimY;
      e.kx += nx * A.knockback; e.ky += ny * A.knockback;
      s.events.push({ type: 'hit', x: e.x, y: e.y - 18, amount: A.damage });
    }
  }

  function updateSpawns(s, dt) {
    const S = C.spawn;
    s.spawnTimer -= dt;
    if (s.spawnTimer > 0) return;
    const t = Math.min(1, s.time / S.rampTime);
    s.spawnTimer = S.startInterval + (S.minInterval - S.startInterval) * t;
    const max = Math.round(S.startMax + (S.maxCap - S.startMax) * t);
    if (s.enemies.length >= max) return;
    const h = s.hero;
    for (let tries = 0; tries < 8; tries++) {
      const a = s.rng() * Math.PI * 2;
      const d = S.distMin + s.rng() * (S.distMax - S.distMin);
      const e = makeEnemy('vampire', h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, s.nextId);
      if (e.x < e.r || e.y < e.r || e.x > C.world.w - e.r || e.y > C.world.h - e.r) continue;
      const before = e.x + e.y;
      pushOutOfObstacles(e, s.zone);
      if (Math.abs(e.x + e.y - before) > 0.01) continue; // nato dentro un ostacolo
      s.nextId++;
      s.enemies.push(e);
      s.events.push({ type: 'spawn', x: e.x, y: e.y });
      return;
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
        h.hp -= d.contactDamage;
        h.invuln = C.hero.invuln;
        h.hurtTime = 0.25;
        e.contactCd = d.contactCooldown;
        h.kx += (dx / dist) * C.hero.knockback;
        h.ky += (dy / dist) * C.hero.knockback;
        s.events.push({ type: 'heroHurt', x: h.x, y: h.y - 24, amount: d.contactDamage });
      }
    }
    // separazione tra nemici: O(n²), basta finché i nemici sono pochi (tetto 45)
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2), push = (min - d) / d * 0.5;
        a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
      }
    }
    for (const e of list) pushOutOfObstacles(e, s.zone);
    // morti
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].hp > 0) continue;
      const e = list[i];
      s.kills++;
      s.events.push({ type: 'kill', x: e.x, y: e.y, facing: e.facing });
      list.splice(i, 1);
    }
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

  RG.sim = { newGame, step, canRestart, generateZone, mulberry32 };
})(window.RG);
