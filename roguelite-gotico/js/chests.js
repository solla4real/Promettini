// Casse: compaiono a caso sulla mappa e si aprono a pugni o toccandole.
// Dentro: monete, esperienza oppure (più raro) un potenziamento di statistica
// che vale per tutta la partita, con un'animazione a tempo fermo.
// Qui ci sono la logica (RG.chests, chiamata da sim.js) e la grafica in
// pixel art della cassa (RG.buildChestSprites, usata da renderer.js).
// Tutti i numeri stanno in RG.CONFIG.chests.
(function (RG) {
  'use strict';
  const C = RG.CONFIG;

  // ---------- logica ----------
  function init(s, test) {
    const K = C.chests;
    s.chests = [];                 // {x,y,r,state:'idle'|'open',t,loot}
    s.chestBonus = {};             // bonus di statistica presi dalle casse {id: valore}
    s.chestTimer = test ? 1.5 : K.first;
    s.chestDry = 0;                // casse aperte di fila senza potenziamento (per la garanzia)
    s.chestsOpened = 0;
    s.chestTest = !!test;          // prova: escono a turno potenziamento, monete, esperienza
    s.reward = null;               // animazione del potenziamento in corso
  }

  const rand = (s, a, b) => a + s.rng() * (b - a);

  function update(s, dt) {
    const K = C.chests, h = s.hero;
    // niente casse nuove durante il boss
    const bossOn = s.boss && s.boss.state !== 'dead';
    const alive = s.chests.filter((c) => c.state === 'idle').length;
    if (!bossOn && alive < K.maxAlive) {
      s.chestTimer -= dt;
      if (s.chestTimer <= 0) {
        spawn(s);
        s.chestTimer = s.chestTest ? 6 : rand(s, K.every[0], K.every[1]);
      }
    }
    for (let i = s.chests.length - 1; i >= 0; i--) {
      const c = s.chests[i];
      c.t += dt;
      if (c.state === 'open') { if (c.t > K.fade) s.chests.splice(i, 1); continue; }
      // si apre anche solo toccandola
      if (Math.hypot(c.x - h.x, c.y - h.y) < h.r + c.r + 2) open(s, c);
    }
  }

  // Punto libero attorno all'eroe, appena fuori o al bordo dello schermo.
  function spawn(s) {
    const K = C.chests, h = s.hero, z = s.zone, m = 70;
    for (let tries = 0; tries < 30; tries++) {
      const a = s.rng() * Math.PI * 2, d = rand(s, K.distMin, K.distMax);
      const x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d;
      if (x < m || y < m || x > z.w - m || y > z.h - m) continue;
      // libero da muri e ostacoli, con un po' di margine attorno
      let ok = true;
      for (const [ox, oy] of [[0, 0], [-K.radius, 0], [K.radius, 0], [0, -K.radius], [0, K.radius]])
        if (RG.sim.pointBlocked(z, x + ox, y + oy)) { ok = false; break; }
      if (!ok || hidden(z, x, y)) continue;
      if (s.exit && Math.hypot(x - s.exit.x, y - s.exit.y) < 120) continue;
      if (s.chests.some((c) => Math.hypot(c.x - x, c.y - y) < 160)) continue;
      const c = { x, y, r: K.radius, state: 'idle', t: 0, loot: null };
      s.chests.push(c);
      s.events.push({ type: 'chestSpawn', x, y });
      return c;
    }
    return null;
  }

  // La cassa non deve finire dietro una casa, un albero o un muro alto:
  // niente ostacoli subito sotto di lei (quelli si disegnano davanti).
  const LOW = { lamp: 1, fence: 1, plant: 1, candelabra: 1 };
  function hidden(z, x, y) {
    for (const o of z.obstacles) {
      if (LOW[o.kind]) continue;
      if (o.shape === 'rect') { if (x > o.x - 24 && x < o.x + o.w + 24 && y > o.y - 120 && y < o.y + o.h + 10) return true; }
      else if (Math.abs(x - o.x) < o.r + 46 && y > o.y - 120 && y < o.y + o.r + 10) return true;
    }
    return false;
  }

  // Pugno: apre le casse dentro il cono del colpo. Restituisce quante.
  function punch(s, range, cosArc) {
    const h = s.hero;
    let n = 0;
    for (const c of s.chests) {
      if (c.state !== 'idle') continue;
      const dx = c.x - h.x, dy = c.y - h.y, d = Math.hypot(dx, dy) || 1;
      if (d - c.r > range) continue;
      if (d > h.r + c.r && (dx * h.aimX + dy * h.aimY) / d < cosArc) continue;
      open(s, c);
      n++;
    }
    return n;
  }

  // Sceglie cosa c'è dentro. Il potenziamento ha una probabilità base che
  // cresce a ogni cassa aperta senza (così prima o poi arriva).
  function rollLoot(s) {
    const L = C.chests.loot;
    if (s.chestTest) return ['stat', 'coins', 'xp'][s.chestsOpened % 3];
    const pStat = Math.min(L.statMax, L.stat + L.statPity * s.chestDry);
    if (s.rng() < pStat) return 'stat';
    return s.rng() < L.coins / (L.coins + L.xp) ? 'coins' : 'xp';
  }

  function open(s, c) {
    const K = C.chests, h = s.hero;
    c.state = 'open'; c.t = 0;
    const kind = c.loot = rollLoot(s);
    s.chestsOpened++;
    if (kind !== 'stat') s.chestDry++;
    if (kind === 'coins') {
      const total = Math.max(1, Math.round((K.coins.base + K.coins.perWave * Math.max(1, s.wave)) * rand(s, 1 - K.coins.spread, 1 + K.coins.spread)));
      const n = Math.max(4, Math.min(10, Math.round(total / 2)));
      for (let i = 0; i < n; i++) fling(s, c, 'coin', Math.floor(total / n) + (i < total % n ? 1 : 0), i, n);
      s.events.push({ type: 'chestOpen', x: c.x, y: c.y, loot: kind, amount: Math.round(total * (1 + (s.perks.coins || 0))) });
    } else if (kind === 'xp') {
      const total = Math.max(3, Math.round(s.xpNext * K.xp.frac));
      const n = Math.max(4, Math.min(8, Math.round(total / 4)));
      for (let i = 0; i < n; i++) fling(s, c, 'gem', Math.floor(total / n) + (i < total % n ? 1 : 0), i, n);
      s.events.push({ type: 'chestOpen', x: c.x, y: c.y, loot: kind, amount: total });
    } else {
      // potenziamento: tempo fermo e animazione (vedi updateReward)
      s.chestDry = 0;
      const pool = K.stats;
      const st = pool[(s.rng() * pool.length) | 0];
      const rare = s.chestTest ? s.chestsOpened % 2 === 0 : s.rng() < K.rare.chance;
      const value = st.value * (rare ? K.rare.mult : 1);
      const up = C.upgrades.find((u) => u.id === st.id);
      s.reward = { x: c.x, y: c.y, t: 0, id: st.id, value, rare, icon: up.icon, name: up.name, desc: up.desc(value), applied: false };
      s.mode = 'reward';
      h.moving = false;
      s.events.push({ type: 'chestOpen', x: c.x, y: c.y, loot: kind, rare });
    }
  }

  // Monete e gemme saltano fuori dalla cassa a ventaglio e atterrano attorno.
  function fling(s, c, what, v, i, n) {
    if (v <= 0) return;
    const a = -Math.PI / 2 + (i / Math.max(1, n - 1) - 0.5) * 2.6 + rand(s, -0.25, 0.25);
    const sp = rand(s, 120, 210);
    const it = what === 'coin' ? RG.sim.dropCoin(s, c.x, c.y - 6, v) : RG.sim.dropGem(s, c.x, c.y - 6, v);
    if (!it) return;
    it.vx = Math.cos(a) * sp; it.vy = Math.sin(a) * sp * 0.55 + 40;
    it.fly = it.flyT = rand(s, 0.45, 0.6);
  }

  // Tempo fermo durante l'animazione: il bonus arriva quando la luce
  // raggiunge Julius (absorbAt), poi si riparte con un'onda che respinge i nemici.
  function updateReward(s, dt) {
    const R = s.reward, T = C.chests.reward;
    R.t += dt;
    if (!R.applied && R.t >= T.absorbAt) {
      R.applied = true;
      const h = s.hero, before = h.maxHp;
      s.chestBonus[R.id] = (s.chestBonus[R.id] || 0) + R.value;
      RG.sim.heroStats(s);
      if (h.maxHp > before) h.hp += h.maxHp - before;   // la salute nuova arriva piena
      s.events.push({ type: 'chestBoost', x: h.x, y: h.y, id: R.id, rare: R.rare });
    }
    if (R.t >= T.life) {
      s.reward = null;
      s.mode = 'playing';
      s.hero.invuln = Math.max(s.hero.invuln, 0.8);
      RG.sim.breathPush(s, C.chests.reward.push);
    }
  }

  RG.chests = { init, update, punch, updateReward, spawn };

  // ---------- grafica: la cassa in pixel art ----------
  // Disegnata pixel per pixel alla stessa densità di Julius (1 pixel
  // dell'immagine = 1 pixel del gioco). Legno a doghe, fasce di ferro con
  // chiodi, serratura d'oro e il sole di Julius sul coperchio.
  const P = {
    w0: '#2a170c', w1: '#4a2c16', w2: '#6b4223', w3: '#8f5d31', w4: '#b07a42',
    i0: '#1c1a24', i1: '#3b3946', i2: '#625f72', i3: '#9a97ab', i4: '#d6d3e4',
    g0: '#6e4410', g1: '#b07d22', g2: '#e8b440', g3: '#ffe08a', g4: '#fff8d8',
    n0: '#140a06', n1: '#2b160b',
  };
  const SW = 48, SH = 46;                 // misure dell'immagine
  const X0 = 4, X1 = 43;                  // fianchi della cassa
  const BODY = 28, BOTTOM = 43;           // fronte del corpo
  const STRAPS = [[4, 6], [13, 15], [32, 34], [41, 43]];

  function hash(x, y) {
    let n = (x * 374761393 + y * 668265263) | 0;
    n = (n ^ (n >>> 13)) * 1274126177 | 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function strapAt(x) { return STRAPS.find(([a, b]) => x >= a && x <= b); }

  // Fronte del corpo: tre doghe orizzontali, venature, fasce e chiodi.
  function body(pb) {
    for (let y = BODY; y <= BOTTOM; y++)
      for (let x = X0; x <= X1; x++) {
        const st = strapAt(x);
        let c;
        if (st) {
          c = x === st[0] ? P.i3 : x === st[1] ? P.i1 : P.i2;
          if (x === st[0] + 1 && (y - BODY) % 5 === 2) c = P.i4;          // chiodi
          if (y === BOTTOM) c = P.i1;
        } else {
          const py = (y - BODY) % 5;
          c = py === 4 ? P.w1 : py === 0 ? P.w3 : P.w2;
          if (py !== 4 && hash(x, y) < 0.13) c = P.w1;                    // venature
          if (py === 1 && hash(x, 99) < 0.2) c = P.w3;
          if (x >= X1 - 2 && c !== P.w1) c = c === P.w3 ? P.w2 : P.w1;  // lato in ombra
          if (y >= BOTTOM - 1) c = P.w1;
        }
        pb.set(x, y, c);
      }
    // bordo di ferro in alto sul corpo
    for (let x = X0; x <= X1; x++) { pb.set(x, BODY - 1, P.i2); pb.set(x, BODY - 2, x < X1 - 1 ? P.i3 : P.i2); }
  }

  // Serratura d'oro (con il coperchio aperto la linguetta pende giù).
  function lock(pb, open) {
    const lx = 21, ly = open ? BODY + 1 : BODY - 3;
    for (let y = ly; y <= ly + 7; y++)
      for (let x = lx; x <= lx + 5; x++) {
        let c = P.g2;
        if (x === lx || y === ly) c = P.g3;
        if (x === lx + 5 || y === ly + 7) c = P.g0;
        pb.set(x, y, c);
      }
    pb.set(lx + 1, ly + 1, P.g4);
    pb.set(lx + 2, ly + 3, P.n0); pb.set(lx + 3, ly + 3, P.n0);
    pb.set(lx + 2, ly + 4, P.n0); pb.set(lx + 3, ly + 4, P.n0); pb.set(lx + 3, ly + 5, P.n0);
  }

  // Coperchio chiuso a botte, visto un po' dall'alto. `lift` lo solleva
  // (luce dalla fessura), `shine` fa brillare il sole.
  function lidClosed(pb, lift, shine) {
    const top = 13 - lift, bot = BODY - 3 - lift;
    for (let y = top; y <= bot; y++) {
      const t = (y - top) / (bot - top);
      const ins = Math.round(4 * (1 - t) * (1 - t));
      for (let x = X0 + ins; x <= X1 - ins; x++) {
        const st = strapAt(x);
        let c;
        if (st) {
          c = x === st[0] ? P.i3 : x === st[1] ? P.i1 : P.i2;
          if (x === st[0] + 1 && (y - top) % 5 === 3) c = P.i4;
        } else {
          c = t < 0.25 ? P.w4 : t < 0.55 ? P.w3 : P.w2;                    // la parte alta prende luce
          if ((y - top) % 4 === 3) c = P.w1;
          else if (hash(x + 50, y) < 0.1) c = t < 0.55 ? P.w2 : P.w1;
          if (x >= X1 - ins - 2 && c !== P.w1) c = P.w1;
        }
        if (y === top && !st) c = P.w4;
        if (y === bot) c = P.i1;
        pb.set(x, y, c);
      }
    }
    // il sole di Julius al centro del coperchio
    const cx = 23.5, cy = top + 6.5;
    for (let a = 0; a < 8; a++) {
      const ang = a * Math.PI / 4;
      for (let r = 4.2; r <= 5.6; r += 0.7) pb.set(Math.round(cx + Math.cos(ang) * r), Math.round(cy + Math.sin(ang) * r * 0.85), shine ? P.g4 : P.g1);
    }
    for (let y = -3; y <= 3; y++)
      for (let x = -3; x <= 3; x++) {
        const d = Math.hypot(x, y);
        if (d > 3.2) continue;
        pb.set(Math.round(cx + x), Math.round(cy + y), d < 1.5 && x <= 0 && y <= 0 ? P.g4 : x + y > 2 ? P.g1 : shine ? P.g3 : P.g2);
      }
    // fessura luminosa sotto il coperchio sollevato
    for (let y = bot + 1; y < BODY - 2; y++)
      for (let x = X0 + 1; x < X1; x++) pb.set(x, y, y === bot + 1 ? P.g4 : P.g3);
  }

  // Coperchio aperto: ribaltato all'indietro, se ne vede l'interno.
  // L'interno del corpo è buio, con l'oro (o vuoto).
  function lidOpen(pb, full) {
    const top = 2, bot = BODY - 9;
    for (let y = top; y <= bot; y++) {
      const t = (y - top) / (bot - top), ins = Math.round(2 * t);
      for (let x = X0 + ins; x <= X1 - ins; x++) {
        const st = strapAt(x);
        let c = (y - top) % 4 === 3 ? P.w0 : hash(x, y + 70) < 0.12 ? P.w0 : P.w1;
        if (st) c = x === st[0] ? P.i2 : P.i1;
        if (y === top || x === X0 + ins || x === X1 - ins) c = P.i2;
        pb.set(x, y, c);
      }
    }
    // bocca della cassa: bordo e interno
    for (let y = bot + 1; y < BODY - 2; y++)
      for (let x = X0; x <= X1; x++) {
        let c = x <= X0 + 1 || x >= X1 - 1 ? P.i2 : y <= bot + 2 ? P.n1 : P.n0;
        if (full && x > X0 + 4 && x < X1 - 4 && y >= bot + 3) {
          const k = hash(x, y + 200);
          c = k < 0.35 ? P.g2 : k < 0.55 ? P.g3 : k < 0.62 ? P.g4 : P.g1;
        }
        pb.set(x, y, c);
      }
    for (let x = X0; x <= X1; x++) pb.set(x, bot + 1, P.i3);
  }

  function make(draw) {
    const pb = new RG.px.PB(SW, SH, 1);
    draw(pb);
    pb.outline(RG.px.OUTLINE);
    return pb.toCanvas(false);
  }

  RG.buildChestSprites = function () {
    return {
      pivot: { x: 24, y: 44 },
      closed: make((pb) => { body(pb); lidClosed(pb, 0, false); lock(pb, false); }),
      shine: make((pb) => { body(pb); lidClosed(pb, 0, true); lock(pb, false); }),
      ajar: make((pb) => { body(pb); lidClosed(pb, 2, true); lock(pb, false); }),
      open: make((pb) => { lidOpen(pb, true); body(pb); lock(pb, true); }),
      empty: make((pb) => { lidOpen(pb, false); body(pb); lock(pb, true); }),
    };
  };
})(window.RG);
