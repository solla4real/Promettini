// Renderer: disegna lo stato della simulazione su un canvas 2D.
// Stile pixel art: il mondo si disegna su un canvas piccolo (1 pixel =
// RG.SPRITE_SCALE pixel del mondo) che poi viene ingrandito senza
// sfumature. Interfaccia e testi si disegnano sopra, a piena risoluzione.
// Tutta la grafica è disegnata dal codice. Per passare in futuro a una
// visuale isometrica basta sostituire questo file: la simulazione non cambia.
(function (RG) {
  'use strict';

  const COL = {
    night: '#140f1f',
    grassA: '#1c2420', grassB: '#232b25', grassBlade: '#2d3a2e',
    road: '#3a3131', roadEdge: '#2b2426', rut: '#332b2c',
    gold: '#f2c14e', goldDeep: '#c8902a',
    blood: '#b3122e',
    // eroe
    heroHair: '#1f2a5c', heroSkin: '#e6b48c', heroTunic: '#3156b3', heroTunicDark: '#24407f',
    heroLeather: '#6b4426', heroLeatherDark: '#4a2e1a', heroPants: '#26242f', heroBoot: '#5a3a22',
    heroCape: '#2d4a9a', heroCapeIn: '#1b2d61', heroBelt: '#d4a63a',
    // vampiro
    vSkin: '#d8d2e4', vHair: '#17121f', vCoat: '#4b2d6e', vCoatDark: '#331e4c',
    vCape: '#0e0b14', vLining: '#9e1430', vEye: '#ff2a3d', vPants: '#1d1824',
    // zombie e pipistrello
    zSkin: '#7f9a6e', zSkinDark: '#5d7552', zRag: '#4e4438', zRagDark: '#3a3229', zEye: '#e8f07a',
    batWing: '#5a3d7a', batBody: '#6e4f94',
    // esperienza
    xpLow: '#7fe3ff', xpMid: '#ffd56b', xpHigh: '#ff5a8a',
  };

  RG.createRenderer = function (canvas) {
    const screen = canvas.getContext('2d');
    let ctx = screen;                       // contesto su cui disegnano le funzioni qui sotto
    const low = document.createElement('canvas');
    const lctx = low.getContext('2d');      // il mondo in bassa risoluzione
    const W2B = 1 / RG.SPRITE_SCALE;        // pixel del canvas piccolo per pixel del mondo
    let px = 3;                             // pixel dello schermo (fisici) per pixel del canvas piccolo
    const sprites = RG.buildSprites();
    const FONT = "'VT323', 'Courier New', monospace";
    const FS = 1.35;                        // VT323 è piccolo: tutte le misure del testo si ingrandiscono
    let cssW = 0, cssH = 0, dpr = 1, zoom = 1;
    let camX = 0, camY = 0;
    let groundFor = null, ground = null;
    let shake = 0;
    const particles = [];   // effetti brevi in coordinate del mondo
    const texts = [];       // numeri dei danni
    let clock = 0;
    let banner = null;      // scritta grande al centro: { text, sub, t, life, color }
    let cards = [];         // rettangoli delle carte del level up, per il tocco
    let buttons = [];       // pulsanti dei menu disegnati in questo fotogramma {id,x,y,w,h}
    let levelUpClock = 0;   // da quanto è aperta la scelta (per l'animazione)

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cssW = canvas.clientWidth; cssH = canvas.clientHeight;
      canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
      // pixel interi e grossi: circa 280 pixel di gioco (560 di mondo) sul lato corto
      px = Math.max(2, Math.round(Math.min(canvas.width, canvas.height) / 280));
      low.width = Math.ceil(canvas.width / px); low.height = Math.ceil(canvas.height / px);
      zoom = px * W2B / dpr;                // px CSS per pixel del mondo
    }
    window.addEventListener('resize', resize);
    resize();

    // ---------- terreno, disegnato una volta per partita ----------
    function buildGround(zone) {
      const c = document.createElement('canvas');
      // a metà risoluzione: un pixel del terreno = un pixel del gioco
      c.width = zone.w * W2B; c.height = zone.h * W2B;
      const g = c.getContext('2d');
      g.scale(W2B, W2B);
      const rnd = RG.sim.mulberry32(zone.seed ^ 0x9e3779b9);
      g.fillStyle = COL.grassA; g.fillRect(0, 0, zone.w, zone.h);
      // chiazze di prato
      for (let i = 0; i < 260; i++) {
        g.fillStyle = rnd() < 0.5 ? COL.grassB : '#1f1d28';
        g.globalAlpha = 0.5;
        g.beginPath();
        g.ellipse(rnd() * zone.w, rnd() * zone.h, 40 + rnd() * 120, 25 + rnd() * 70, rnd() * 3, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      // fili d'erba
      g.strokeStyle = COL.grassBlade; g.lineWidth = 1.5;
      for (let i = 0; i < 9000; i++) {
        const x = rnd() * zone.w, y = rnd() * zone.h;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 4, y - 3 - rnd() * 4); g.stroke();
      }
      // fiori pallidi e sassi
      for (let i = 0; i < 500; i++) {
        g.fillStyle = rnd() < 0.7 ? '#4a4458' : ['#c9b8e8', '#e8d9a0', '#d9a0b8'][(rnd() * 3) | 0];
        g.fillRect(rnd() * zone.w, rnd() * zone.h, 2 + rnd() * 2, 2);
      }
      // campi coltivati
      for (const f of zone.fields) {
        g.fillStyle = f.crop ? '#2f2a1d' : '#2a2620';
        g.fillRect(f.x, f.y, f.w, f.h);
        g.strokeStyle = f.crop ? '#5b4e2c' : '#2f4030'; g.lineWidth = 5;
        for (let y = f.y + 10; y < f.y + f.h - 4; y += 14) {
          g.beginPath(); g.moveTo(f.x + 6, y); g.lineTo(f.x + f.w - 6, y); g.stroke();
        }
        if (!f.crop) {
          g.fillStyle = '#3d5a3a';
          for (let y = f.y + 10; y < f.y + f.h - 4; y += 14)
            for (let x = f.x + 12; x < f.x + f.w - 8; x += 16) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
        }
      }
      // strade sterrate
      for (const r of zone.roads) {
        g.fillStyle = COL.roadEdge; g.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
        g.fillStyle = COL.road; g.fillRect(r.x, r.y, r.w, r.h);
        g.strokeStyle = COL.rut; g.lineWidth = 6;
        const horiz = r.w > r.h;
        for (const off of [0.3, 0.7]) {
          g.beginPath();
          if (horiz) { g.moveTo(r.x, r.y + r.h * off); g.lineTo(r.x + r.w, r.y + r.h * off); }
          else { g.moveTo(r.x + r.w * off, r.y); g.lineTo(r.x + r.w * off, r.y + r.h); }
          g.stroke();
        }
        g.fillStyle = '#4a4040';
        for (let i = 0; i < (horiz ? r.w : r.h) / 12; i++) {
          const t = rnd() * (horiz ? r.w : r.h), o = rnd() * (horiz ? r.h : r.w);
          g.fillRect(horiz ? r.x + t : r.x + o, horiz ? r.y + o : r.y + t, 3, 2);
        }
      }
      // bordo del mondo: siepe scura
      g.strokeStyle = '#0b0910'; g.lineWidth = 60; g.strokeRect(0, 0, zone.w, zone.h);
      return c;
    }

    // ---------- effetti dagli eventi della simulazione ----------
    function consumeEvents(state) {
      for (const ev of state.events) {
        switch (ev.type) {
          case 'punch': {
            // pugno con scia dorata; leggermente sparso per sembrare una raffica
            const side = (ev.n % 2 ? 1 : -1) * (4 + Math.random() * 8);
            particles.push({ kind: 'fist', x: ev.x - ev.ay * side, y: ev.y + ev.ax * side - 18,
              ax: ev.ax, ay: ev.ay, t: 0, life: 0.14 });
            break;
          }
          case 'hit':
            texts.push({ x: ev.x + (Math.random() - 0.5) * 14, y: ev.y, text: String(ev.amount), color: '#fff3c4', t: 0, life: 0.6 });
            for (let i = 0; i < 5; i++) particles.push(spark(ev.x, ev.y + 4, COL.gold));
            particles.push({ kind: 'star', x: ev.x, y: ev.y + 2, t: 0, life: 0.12 });
            break;
          case 'kill':
            for (let i = 0; i < (ev.enemy === 'bat' ? 6 : 16); i++) particles.push(ash(ev.x, ev.y - (ev.enemy === 'bat' ? 22 : 14)));
            if (ev.enemy !== 'bat') particles.push({ kind: 'corpse', x: ev.x, y: ev.y, facing: ev.facing, enemy: ev.enemy, t: 0, life: 0.55 });
            shake = Math.max(shake, 2.5);
            break;
          case 'spawn':
            for (let i = 0; i < 8; i++) particles.push(mist(ev.x, ev.y - 10));
            break;
          case 'heroHurt':
            texts.push({ x: ev.x, y: ev.y, text: '-' + ev.amount, color: '#ff5a6e', t: 0, life: 0.8 });
            for (let i = 0; i < 8; i++) particles.push(spark(ev.x, ev.y + 10, COL.blood));
            shake = Math.max(shake, 8);
            break;
          case 'heroDied':
            shake = 14;
            break;
          case 'xp':
            for (let i = 0; i < 3; i++) particles.push(spark(ev.x, ev.y, gemColor(ev.v)));
            break;
          case 'coin':
            for (let i = 0; i < 4; i++) particles.push(spark(ev.x, ev.y, i % 2 ? COL.gold : '#fff6c8'));
            break;
          case 'revive':
            banner = { text: 'RINASCITA!', sub: 'Il respiro ti rimette in piedi', t: 0, life: 2.4, color: COL.gold };
            for (let i = 0; i < 30; i++) particles.push(spark(ev.x, ev.y - 20, COL.gold));
            texts.push({ x: ev.x, y: ev.y - 52, text: 'ゴゴゴ', color: COL.gold, t: 0, life: 1.2 });
            shake = Math.max(shake, 10);
            break;
          case 'wave':
            if (ev.n > 1) {
              const sub = ev.special === 'swarm' ? 'Uno sciame di pipistrelli!'
                : ev.special === 'ring' ? 'Sei accerchiato!' : 'La notte si fa più fitta';
              banner = { text: `ONDATA ${ev.n}`, sub, t: 0, life: 2.4, color: '#ff4d66' };
            }
            break;
          case 'levelUp':
            levelUpClock = 0;
            for (let i = 0; i < 18; i++) particles.push(spark(ev.x, ev.y - 20, COL.gold));
            break;
          case 'upgrade':
            texts.push({ x: ev.x, y: ev.y - 52, text: 'ドン!', color: COL.gold, t: 0, life: 0.9 });
            break;
          case 'push':
            particles.push({ kind: 'ring', x: ev.x, y: ev.y - 10, r: ev.r, t: 0, life: 0.45 });
            shake = Math.max(shake, 5);
            break;
        }
      }
      state.events.length = 0;
    }
    function spark(x, y, color) {
      const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 160;
      return { kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, color, t: 0, life: 0.3 + Math.random() * 0.2 };
    }
    function ash(x, y) {
      const a = Math.random() * Math.PI * 2, v = 20 + Math.random() * 70;
      return { kind: 'ash', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, t: 0, life: 0.7 + Math.random() * 0.5,
        color: Math.random() < 0.35 ? COL.blood : '#2a2433' };
    }
    function gemColor(v) {
      return v >= 10 ? COL.xpHigh : v >= 3 ? COL.xpMid : COL.xpLow;
    }
    function mist(x, y) {
      return { kind: 'mist', x: x + (Math.random() - 0.5) * 26, y: y + (Math.random() - 0.5) * 16,
        vx: (Math.random() - 0.5) * 30, vy: -10 - Math.random() * 20, t: 0, life: 0.6 + Math.random() * 0.4 };
    }

    // ---------- disegno ----------
    // ui: { screen: 'title'|'game'|'shop', selected, focus, meta, msg, refundArmed, lastRun }
    function draw(state, view, ui, dt) {
      clock += dt;
      if (groundFor !== state.zone) { ground = buildGround(state.zone); groundFor = state.zone; particles.length = 0; texts.length = 0; }
      consumeEvents(state);
      const h = state.hero;
      const viewW = low.width / W2B, viewH = low.height / W2B;   // mondo visibile
      camX = Math.max(viewW / 2, Math.min(state.zone.w - viewW / 2, h.x));
      camY = Math.max(viewH / 2, Math.min(state.zone.h - viewH / 2, h.y - 10));
      if (viewW > state.zone.w) camX = state.zone.w / 2;
      if (viewH > state.zone.h) camY = state.zone.h / 2;
      shake *= Math.exp(-dt * 12);
      // scossa e telecamera a pixel interi, così gli sprite restano nitidi
      const sx = Math.round((Math.random() - 0.5) * shake * W2B), sy = Math.round((Math.random() - 0.5) * shake * W2B);
      const ox = Math.round(low.width / 2 - camX * W2B) + sx, oy = Math.round(low.height / 2 - camY * W2B) + sy;
      // da coordinate del mondo a px CSS dello schermo
      const toCss = (x, y) => [(x * W2B + ox) * px / dpr, (y * W2B + oy) * px / dpr];

      ctx = lctx;
      ctx.imageSmoothingEnabled = false;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = COL.night; ctx.fillRect(0, 0, low.width, low.height);
      ctx.setTransform(W2B, 0, 0, W2B, ox, oy);
      ctx.drawImage(ground, 0, 0, state.zone.w, state.zone.h);

      const vx0 = camX - viewW / 2 - 120, vx1 = camX + viewW / 2 + 120;
      const vy0 = camY - viewH / 2 - 40, vy1 = camY + viewH / 2 + 160;
      const inView = (x, y) => x > vx0 && x < vx1 && y > vy0 && y < vy1;

      // luce dei lampioni sul terreno
      ctx.globalCompositeOperation = 'lighter';
      for (const l of state.zone.lamps) {
        if (!inView(l.x, l.y)) continue;
        const gr = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, 110);
        gr.addColorStop(0, 'rgba(242,193,78,0.22)'); gr.addColorStop(1, 'rgba(242,193,78,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(l.x, l.y, 110, 0, 7); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';

      // gemme d'esperienza a terra
      for (const g of state.gems) if (inView(g.x, g.y)) drawGem(g);
      for (const c of state.coinDrops) if (inView(c.x, c.y)) drawCoin(c);

      // ombre a terra e sprite ordinati per profondità (y dei piedi)
      const list = [];
      for (const o of state.zone.obstacles) {
        const footY = o.shape === 'rect' ? o.y + o.h : o.y;
        const cx = o.shape === 'rect' ? o.x + o.w / 2 : o.x;
        if (inView(cx, footY) || (o.shape === 'rect' && o.x < vx1 && o.x + o.w > vx0 && o.y < vy1 && o.y + o.h > vy0))
          list.push({ y: footY, o });
      }
      for (const e of state.enemies) if (inView(e.x, e.y)) list.push({ y: e.y, e });
      for (const p of particles) if (p.kind === 'corpse') list.push({ y: p.y, corpse: p });
      list.push({ y: h.y, hero: true });
      list.sort((a, b) => a.y - b.y);
      for (const it of list) {
        if (it.o) drawObstacle(it.o);
        else if (it.e) drawEnemy(it.e);
        else if (it.corpse) drawCorpse(it.corpse);
        else drawHero(h, state);
      }

      drawParticles(dt);

      // notte: buio attorno all'eroe e alone dei lampioni (anche questi a pixel)
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const hx = (h.x * W2B + ox), hy = ((h.y - 20) * W2B + oy);
      const R = Math.max(low.width, low.height) * 0.75;
      const dark = ctx.createRadialGradient(hx, hy, 120 * W2B, hx, hy, R);
      dark.addColorStop(0, 'rgba(12,6,24,0)'); dark.addColorStop(1, 'rgba(12,6,24,0.82)');
      ctx.fillStyle = dark; ctx.fillRect(0, 0, low.width, low.height);
      ctx.globalCompositeOperation = 'lighter';
      for (const l of state.zone.lamps) {
        if (!inView(l.x, l.y)) continue;
        const lx = l.x * W2B + ox, ly = (l.y - 46) * W2B + oy, lr = 46 * W2B;
        const gr = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
        gr.addColorStop(0, 'rgba(255,214,120,0.45)'); gr.addColorStop(1, 'rgba(255,214,120,0)');
        ctx.fillStyle = gr; ctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
      }
      ctx.globalCompositeOperation = 'source-over';

      // il mondo piccolo, ingrandito a pixel netti
      ctx = screen;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(low, 0, 0, low.width * px, low.height * px);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawFog();

      // numeri dei danni (sopra il buio, a piena risoluzione)
      const [tx, ty] = toCss(0, 0);
      ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * tx, dpr * ty);
      drawTexts(dt);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buttons = [];
      cards = [];
      const focus = view.usedKeys ? ui.focus : null;   // il riquadro di selezione serve solo con la tastiera
      if (ui.screen === 'title') { drawTitle(ui, focus); return; }
      if (ui.screen === 'shop') { drawShop(ui, focus, dt); return; }
      drawHud(state);
      if (view.usingTouch || ('ontouchstart' in window)) drawTouch(view, state);
      drawBanner(dt);
      if (state.mode === 'dead') drawDeath(state, ui);
      else if (state.mode === 'levelup') drawLevelUp(state, ui.selected || 0, dt);
    }

    // ---------- personaggi ----------
    function drawShadow(rx, ry) {
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Disegna uno sprite con i piedi in (x, y), allineato alla griglia dei pixel.
    function drawSprite(img, x, y, facing, lift) {
      const k = RG.SPRITE_SCALE;
      const bx = Math.round(x / k) * k, by = Math.round((y - (lift || 0)) / k) * k;
      ctx.save();
      ctx.translate(bx, by);
      if (facing < 0) ctx.scale(-1, 1);
      // il bordo d'una riga in basso fa da contorno ai piedi
      ctx.drawImage(img, -Math.floor(img.width / 2) * k, -(img.height - 1) * k, img.width * k, img.height * k);
      ctx.restore();
    }

    function drawHero(h, state) {
      const S = sprites.hero;
      ctx.save();
      ctx.translate(Math.round(h.x / 2) * 2, Math.round(h.y / 2) * 2);
      drawShadow(14, 5);
      ctx.restore();
      let fr = S.stand;
      if (h.attacking > 0 && h.alive) fr = S.punch[h.punchCount % 2];
      else if (h.moving) fr = S.walk[Math.floor(h.walkTime * 7) % 4];
      const img = h.hurtTime > 0.12 ? fr.flash : fr.img;
      const blink = h.invuln > 0 && h.alive && Math.floor(h.invuln * 20) % 2 === 0;
      if (blink) ctx.globalAlpha = 0.45;
      if (!h.alive) {
        // a terra: sprite ruotato di 90°
        ctx.save();
        ctx.translate(Math.round(h.x / 2) * 2, Math.round(h.y / 2) * 2);
        ctx.rotate(-Math.PI / 2 * h.facing);
        drawSprite(img, 0, 8, h.facing);
        ctx.restore();
      } else {
        const bob = !h.moving && h.attacking <= 0 && Math.floor(clock * 2) % 2 ? 2 : 0;   // respiro da fermo
        drawSprite(img, h.x, h.y, h.facing, -bob);
      }
      ctx.globalAlpha = 1;
    }

    function drawEnemy(e) {
      const S = sprites[e.type] || sprites.vampire;
      const speed = e.type === 'bat' ? 12 : e.type === 'zombie' ? 3 : 5;
      const fr = S.walk[Math.floor(e.walkTime * speed) % S.walk.length];
      const img = e.flash > 0 ? fr.flash : fr.img;
      ctx.save();
      ctx.translate(Math.round(e.x / 2) * 2, Math.round(e.y / 2) * 2);
      if (e.type === 'bat') {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath(); ctx.ellipse(0, 0, 8, 3, 0, 0, Math.PI * 2); ctx.fill();
      } else drawShadow(13, 5);
      ctx.restore();
      const lift = e.type === 'bat' ? 18 + Math.round(Math.sin(e.walkTime * 7) * 2) * 2 : 0;
      drawSprite(img, e.x, e.y, e.facing, lift);
    }

    function drawGem(g) {
      const G = sprites.gem;
      const fr = g.v >= 10 ? G.high : g.v >= 3 ? G.mid : G.low;
      const bob = g.pull ? 0 : (Math.floor(clock * 3 + g.x * 0.05) % 2) * 2;
      drawSprite(fr.img, g.x, g.y, 1, 2 + bob);
    }

    function drawCoin(c) {
      const fr = sprites.coin[Math.floor(clock * 8 + c.x * 0.1) % 4];
      const bob = c.pull ? 0 : (Math.floor(clock * 3 + c.y * 0.05) % 2) * 2;
      drawSprite(fr.img, c.x, c.y, 1, 2 + bob);
    }

    // Moneta come icona dell'interfaccia, centrata in (x, y), alta circa `size` px.
    function coinIcon(x, y, size, frame) {
      const img = sprites.coin[frame || 0].img;
      const k = Math.max(1, Math.round(size / img.height));
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, Math.round(x - img.width * k / 2), Math.round(y - img.height * k / 2), img.width * k, img.height * k);
    }

    function drawCorpse(p) {
      // il vampiro si sgretola in cenere
      const k = p.t / p.life;
      ctx.save(); ctx.translate(p.x, p.y);
      ctx.scale(p.facing, 1 - k * 0.8);
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = p.enemy === 'zombie' ? '#3d4a34' : '#2a2433';
      ctx.beginPath(); ctx.ellipse(0, -14, 9, 18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = p.enemy === 'zombie' ? COL.zEye : COL.vEye; ctx.fillRect(3, -32, 2.5, 1.8);
      ctx.restore();
    }

    // ---------- scenario ----------
    function drawObstacle(o) {
      switch (o.kind) {
        case 'house': return drawHouse(o);
        case 'ruin': return drawRuin(o);
        case 'arch': return drawArch(o);
        case 'fence': return drawFence(o);
        case 'tree': return drawTree(o);
        case 'lamp': return drawLamp(o);
      }
    }

    function drawHouse(o) {
      const wallH = 46;
      const walls = ['#5a4a45', '#4d4650', '#5e5040'][o.hue];
      const roof = ['#2e2232', '#2a2a36', '#3a2622'][o.hue];
      const by = o.y + o.h;
      // muro frontale
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(o.x + 4, by - 2, o.w, 8);
      ctx.fillStyle = walls; ctx.fillRect(o.x, by - wallH, o.w, wallH);
      // travi a vista
      ctx.fillStyle = 'rgba(30,20,20,0.55)';
      for (let x = o.x + 14; x < o.x + o.w - 6; x += 26) ctx.fillRect(x, by - wallH, 4, wallH);
      ctx.fillRect(o.x, by - wallH / 2 - 2, o.w, 4);
      // porta e finestre illuminate
      const doorX = o.x + o.w / 2 - 8;
      ctx.fillStyle = '#2a1a14'; ctx.fillRect(doorX, by - 24, 16, 24);
      ctx.fillStyle = '#d9a441';
      const glow = 0.75 + Math.sin(clock * 3 + o.x) * 0.15;
      ctx.globalAlpha = glow;
      ctx.fillRect(o.x + 8, by - 38, 12, 10);
      ctx.fillRect(o.x + o.w - 20, by - 38, 12, 10);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#2a1a14';
      ctx.fillRect(o.x + 13, by - 38, 2, 10); ctx.fillRect(o.x + o.w - 15, by - 38, 2, 10);
      // tetto (copre la pianta della casa, visto dall'alto)
      const top = o.y - wallH, ridge = by - wallH;
      ctx.fillStyle = roof;
      ctx.beginPath();
      ctx.moveTo(o.x - 8, ridge + 6); ctx.lineTo(o.x - 4, top - 4); ctx.lineTo(o.x + o.w + 4, top - 4); ctx.lineTo(o.x + o.w + 8, ridge + 6);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 2;
      for (let y = top + 4; y < ridge + 4; y += 8) { ctx.beginPath(); ctx.moveTo(o.x - 4, y); ctx.lineTo(o.x + o.w + 4, y); ctx.stroke(); }
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(o.x - 4, (top + ridge) / 2 - 2, o.w + 8, 4);
      // comignolo
      ctx.fillStyle = '#3b3038'; ctx.fillRect(o.x + o.w - 26, top - 16, 12, 18);
    }

    function stoneFace(x, y, w, h, seed) {
      ctx.fillStyle = '#4b4656'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(20,16,28,0.6)'; ctx.lineWidth = 1;
      for (let r = 0, yy = y + 8; yy < y + h; yy += 8, r++) {
        ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke();
        for (let xx = x + ((r + seed) % 2 ? 6 : 12); xx < x + w; xx += 14) {
          ctx.beginPath(); ctx.moveTo(xx, yy - 8); ctx.lineTo(xx, yy); ctx.stroke();
        }
      }
    }

    function drawRuin(o) {
      const tall = o.tall, by = o.y + o.h;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(o.x + 3, by - 2, o.w, 7);
      // facciata con bordo superiore spezzato
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(o.x, by);
      const steps = Math.max(2, Math.round(o.w / 14));
      for (let i = 0; i <= steps; i++) {
        const x = o.x + (o.w * i) / steps;
        const jag = ((Math.sin(o.x * 0.37 + i * 2.1) + 1) / 2) * tall * 0.45;
        ctx.lineTo(x, by - tall + jag);
      }
      ctx.lineTo(o.x + o.w, by);
      ctx.closePath(); ctx.clip();
      stoneFace(o.x, by - tall - o.h, o.w, tall + o.h, o.x | 0);
      // muschio
      ctx.fillStyle = 'rgba(60,90,60,0.35)'; ctx.fillRect(o.x, by - 10, o.w, 10);
      ctx.restore();
      // spessore visto dall'alto
      ctx.fillStyle = '#5c566a';
      ctx.fillRect(o.x, by - tall - o.h + tall * 0.45, o.w, Math.min(o.h, 6));
    }

    function drawArch(o) {
      const by = o.y + o.h, top = by - o.tall;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(o.x + 3, by - 2, o.w, 7);
      ctx.save();
      ctx.beginPath();
      ctx.rect(o.x, top, o.w, o.tall);
      // vano dell'arco (regola evenodd per bucare il muro)
      ctx.moveTo(o.x + 16, by); ctx.lineTo(o.x + 16, top + 30);
      ctx.arc(o.x + o.w / 2, top + 30, o.w / 2 - 16, Math.PI, 0);
      ctx.lineTo(o.x + o.w - 16, by); ctx.closePath();
      ctx.clip('evenodd');
      stoneFace(o.x, top, o.w, o.tall, 1);
      ctx.restore();
      ctx.fillStyle = '#5c566a'; ctx.fillRect(o.x, top - 4, o.w, 6);
    }

    function drawFence(o) {
      const by = o.y + o.h;
      ctx.fillStyle = '#4a3528';
      for (let x = o.x + 2; x < o.x + o.w; x += 16) ctx.fillRect(x, by - 18, 4, 16);
      ctx.fillStyle = '#5d4433';
      ctx.fillRect(o.x, by - 15, o.w, 3); ctx.fillRect(o.x, by - 8, o.w, 3);
    }

    function drawTree(o) {
      const s = o.size;
      ctx.save(); ctx.translate(o.x, o.y);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(4, 0, o.r * 1.4, o.r * 0.5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2e2220'; ctx.fillRect(-4 * s, -26 * s, 8 * s, 26 * s);
      const sway = Math.sin(clock * 1.3 + o.x * 0.01) * 1.5;
      const blobs = [[0, -52, 22], [-14, -42, 16], [14, -42, 16], [-6, -64, 15], [8, -62, 14]];
      for (const [i, col] of [[0, '#1a2b26'], [1, '#22372f']]) {
        ctx.fillStyle = col;
        for (const [bx, by, br] of blobs) {
          ctx.beginPath();
          ctx.arc(bx * s + sway - i * 3, by * s - i * 3, br * s * (i ? 0.8 : 1), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    function drawLamp(o) {
      ctx.save(); ctx.translate(o.x, o.y);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(2, 0, 7, 3, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#1b1820'; ctx.fillRect(-2, -44, 4, 44); ctx.fillRect(-4, -3, 8, 3);
      ctx.fillStyle = '#2a2530'; ctx.fillRect(-6, -54, 12, 3);
      ctx.fillStyle = '#ffd77a'; ctx.fillRect(-4, -51, 8, 8);
      ctx.restore();
    }

    // ---------- particelle e testi ----------
    function drawParticles(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.t += dt;
        if (p.t >= p.life) { particles.splice(i, 1); continue; }
        const k = p.t / p.life;
        switch (p.kind) {
          case 'fist': {
            // pugno con scia dorata
            const reach = 6 + k * 14;
            const x = p.x + p.ax * reach, y = p.y + p.ay * reach;
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = `rgba(242,193,78,${0.7 * (1 - k)})`; ctx.lineWidth = 7; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(x - p.ax * 18, y - p.ay * 18); ctx.lineTo(x, y); ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1 - k * 0.7;
            ctx.fillStyle = COL.heroLeatherDark;
            ctx.beginPath(); ctx.arc(x, y, 5.5, 0, 7); ctx.fill();
            ctx.fillStyle = '#7a5232'; ctx.fillRect(x - 3, y - 4, 4, 3);
            ctx.globalAlpha = 1;
            break;
          }
          case 'star': {
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = `rgba(255,236,170,${1 - k})`;
            const r = 6 + k * 16;
            ctx.beginPath();
            for (let j = 0; j < 8; j++) {
              const a = (j / 8) * Math.PI * 2, rr = j % 2 ? r * 0.35 : r;
              ctx.lineTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr);
            }
            ctx.closePath(); ctx.fill();
            ctx.globalCompositeOperation = 'source-over';
            break;
          }
          case 'spark':
            p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt;
            ctx.globalAlpha = 1 - k; ctx.fillStyle = p.color; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
            ctx.globalAlpha = 1;
            break;
          case 'ash':
            p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 40 * dt; p.vx *= 0.98;
            ctx.globalAlpha = 1 - k; ctx.fillStyle = p.color; ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
            ctx.globalAlpha = 1;
            break;
          case 'mist':
            p.x += p.vx * dt; p.y += p.vy * dt;
            ctx.fillStyle = `rgba(140,90,190,${0.35 * (1 - k)})`;
            ctx.beginPath(); ctx.arc(p.x, p.y, 6 + k * 14, 0, 7); ctx.fill();
            break;
          case 'ring': {
            // onda dorata del respiro all'uscita dal level up
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = `rgba(242,193,78,${0.8 * (1 - k)})`;
            ctx.lineWidth = 10 * (1 - k) + 2;
            ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * (0.3 + k * 0.8), p.r * (0.3 + k * 0.8) * 0.75, 0, 0, 7); ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
            break;
          }
          // 'corpse' è disegnato con gli sprite, in ordine di profondità
        }
      }
    }

    function drawTexts(dt) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = texts.length - 1; i >= 0; i--) {
        const t = texts[i];
        t.t += dt;
        if (t.t >= t.life) { texts.splice(i, 1); continue; }
        const k = t.t / t.life;
        const pop = k < 0.15 ? 1 + (0.15 - k) * 4 : 1;
        ctx.font = `${Math.round(13 * FS * pop)}px ${FONT}`;
        ctx.globalAlpha = 1 - k * k;
        ctx.fillStyle = '#120c1c';
        ctx.fillText(t.text, t.x + 1.5, t.y - k * 26 + 1.5);
        ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y - k * 26);
      }
      ctx.globalAlpha = 1;
    }

    function drawFog() {
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 4; i++) {
        const x = ((clock * (8 + i * 4) + i * 400) % (cssW + 600)) - 300;
        const y = cssH * (0.2 + i * 0.22);
        const gr = ctx.createRadialGradient(x, y, 0, x, y, 260);
        gr.addColorStop(0, 'rgba(170,150,210,0.07)'); gr.addColorStop(1, 'rgba(170,150,210,0)');
        ctx.fillStyle = gr; ctx.fillRect(x - 260, y - 260, 520, 520);
      }
    }

    // ---------- interfaccia ----------
    function fmtTime(t) {
      const m = Math.floor(t / 60), s = Math.floor(t % 60);
      return `${m}:${s < 10 ? '0' : ''}${s}`;
    }

    function panelText(text, x, y, align, size, color) {
      // ombra netta in basso a destra invece del contorno: le cifre piccole restano leggibili
      ctx.font = `${Math.round(size * FS)}px ${FONT}`;
      ctx.textAlign = align; ctx.textBaseline = 'middle';
      const o = Math.max(1, Math.round(size / 10));
      ctx.fillStyle = 'rgba(10,6,18,0.95)';
      ctx.fillText(text, x + o, y + o); ctx.fillText(text, x - 1, y); ctx.fillText(text, x, y - 1);
      ctx.fillStyle = color; ctx.fillText(text, x, y);
    }

    function drawHud(state) {
      const h = state.hero;
      const pad = 14;
      // esperienza: barra sottile lungo tutto il bordo alto
      const xh = 8;
      ctx.fillStyle = 'rgba(10,6,18,0.85)'; ctx.fillRect(0, 0, cssW, xh + 2);
      const xf = state.mode === 'levelup' ? 1 : Math.min(1, state.xp / state.xpNext);
      const xg = ctx.createLinearGradient(0, 0, cssW, 0);
      xg.addColorStop(0, '#4fb8e8'); xg.addColorStop(1, '#9ff0ff');
      ctx.fillStyle = xg; ctx.fillRect(0, 0, cssW * xf, xh);
      ctx.fillStyle = COL.goldDeep; ctx.fillRect(0, xh, cssW, 2);
      const top = pad + xh;
      // salute
      const bw = Math.min(220, cssW * 0.4), bh = 14;
      ctx.fillStyle = 'rgba(10,6,18,0.75)'; ctx.fillRect(pad - 3, top - 3, bw + 6, bh + 6);
      ctx.fillStyle = '#3a1020'; ctx.fillRect(pad, top, bw, bh);
      const frac = Math.max(0, h.hp / h.maxHp);
      const gr = ctx.createLinearGradient(0, top, 0, top + bh);
      gr.addColorStop(0, '#ff4d66'); gr.addColorStop(1, '#a3122c');
      ctx.fillStyle = gr; ctx.fillRect(pad, top, bw * frac, bh);
      ctx.strokeStyle = COL.goldDeep; ctx.lineWidth = 1.5; ctx.strokeRect(pad - 0.5, top - 0.5, bw + 1, bh + 1);
      panelText(`${Math.ceil(h.hp)} / ${Math.round(h.maxHp)}`, pad + bw / 2, top + bh / 2 + 1, 'center', 11, '#fff');
      panelText(`Liv. ${state.level}`, pad, top + bh + 17, 'left', 15, '#9ff0ff');
      panelText(state.zone.def.name + (state.wave ? ` · Ondata ${state.wave}` : ''), pad, top + bh + 37, 'left', 13, '#cdb8f0');
      // tempo e nemici sconfitti
      panelText(fmtTime(state.time), cssW - pad, top + 8, 'right', 20, COL.gold);
      panelText(`🦇 ${state.kills}`, cssW - pad, top + 34, 'right', 17, '#f0e6ff');
      const coins = String(Math.floor(state.coins));
      ctx.font = `${Math.round(17 * FS)}px ${FONT}`;
      panelText(coins, cssW - pad, top + 58, 'right', 17, COL.gold);
      coinIcon(cssW - pad - ctx.measureText(coins).width - 12, top + 58, 14);
      if (state.revives > 0) panelText('🕯', cssW - pad, top + 82, 'right', 15, COL.gold);
    }

    function drawBanner(dt) {
      if (!banner) return;
      banner.t += dt;
      if (banner.t >= banner.life) { banner = null; return; }
      const k = banner.t / banner.life;
      const a = k < 0.12 ? k / 0.12 : k > 0.75 ? (1 - k) / 0.25 : 1;
      const pop = k < 0.12 ? 1.4 - k / 0.12 * 0.4 : 1;
      const big = Math.min(44, cssW / 10) * pop;
      ctx.globalAlpha = a;
      panelText(banner.text, cssW / 2, cssH * 0.24, 'center', big, banner.color);
      panelText(banner.sub, cssW / 2, cssH * 0.24 + big * 0.85, 'center', 16, '#f0e6ff');
      ctx.globalAlpha = 1;
    }

    // ---------- scelta del potenziamento ----------
    function wrap(text, maxW) {
      const words = text.split(' '), lines = [];
      let line = '';
      for (const w of words) {
        const t = line ? line + ' ' + w : w;
        if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
      }
      if (line) lines.push(line);
      return lines;
    }

    function drawLevelUp(state, selected, dt) {
      levelUpClock += dt;
      veil(0.6);
      const k = Math.min(1, levelUpClock / 0.25);
      const big = Math.min(44, cssW / 10);
      ctx.globalAlpha = k;
      panelText('LIVELLO ' + (state.level - state.pendingLevels + 1) + '!', cssW / 2, cssH * 0.16, 'center', big, COL.gold);
      panelText('Scegli un potenziamento', cssW / 2, cssH * 0.16 + big * 0.85, 'center', 16, '#f0e6ff');
      // tre carte affiancate, o in colonna se lo schermo è stretto
      const list = state.choices.map((id) => RG.sim.describeChoice(state, id));
      const vertical = cssW < 560;
      const cw = vertical ? Math.min(340, cssW - 40) : Math.min(200, (cssW - 80) / 3);
      const ch = vertical ? 92 : 210;
      const gap = vertical ? 12 : 18;
      const totalW = vertical ? cw : cw * 3 + gap * 2;
      const totalH = vertical ? ch * 3 + gap * 2 : ch;
      const x0 = (cssW - totalW) / 2;
      const y0 = Math.max(cssH * 0.16 + big + 16, (cssH - totalH) / 2 + 20);
      cards = [];
      const touch = 'ontouchstart' in window;
      list.forEach((c, i) => {
        const x = vertical ? x0 : x0 + i * (cw + gap);
        const y = (vertical ? y0 + i * (ch + gap) : y0) + (1 - k) * 30;
        cards.push({ x, y, w: cw, h: ch });
        const sel = i === selected;
        ctx.fillStyle = sel ? 'rgba(60,36,86,0.97)' : 'rgba(30,20,46,0.95)';
        ctx.fillRect(x, y, cw, ch);
        ctx.strokeStyle = sel ? COL.gold : '#6b5290'; ctx.lineWidth = sel ? 3 : 1.5;
        ctx.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
        if (sel) {
          ctx.globalAlpha = k * (0.4 + 0.3 * Math.sin(levelUpClock * 6));
          ctx.strokeRect(x - 4, y - 4, cw + 8, ch + 8);
          ctx.globalAlpha = k;
        }
        const lvTxt = c.max === Infinity ? '' : c.isNew ? 'NUOVO' : `Liv. ${c.level}/${c.max}`;
        const key = touch ? '' : `${i + 1}`;
        if (vertical) {
          drawIcon(c.icon, x + 34, y + ch / 2, 40);
          panelText(c.name, x + 66, y + 24, 'left', 17, COL.gold);
          ctx.font = `${Math.round(14 * FS)}px ${FONT}`;
          wrap(c.desc, cw - 80).slice(0, 2).forEach((l, j) => panelText(l, x + 66, y + 48 + j * 18, 'left', 14, '#eee6ff'));
          panelText(lvTxt, x + cw - 10, y + 16, 'right', 11, c.isNew ? '#9ff0ff' : '#cdb8f0');
          if (key) panelText(key, x + 10, y + 14, 'left', 12, '#8f7bb0');
        } else {
          if (key) panelText(key, x + 12, y + 16, 'left', 13, '#8f7bb0');
          panelText(lvTxt, x + cw - 10, y + 16, 'right', 11, c.isNew ? '#9ff0ff' : '#cdb8f0');
          drawIcon(c.icon, x + cw / 2, y + 62, 56);
          panelText(c.name, x + cw / 2, y + 112, 'center', 17, COL.gold);
          ctx.font = `${Math.round(14 * FS)}px ${FONT}`;
          wrap(c.desc, cw - 24).slice(0, 3).forEach((l, j) => panelText(l, x + cw / 2, y + 142 + j * 19, 'center', 14, '#eee6ff'));
        }
      });
      const hint = touch ? 'Tocca una carta' : '1, 2, 3 · oppure frecce e Invio · oppure clic';
      panelText(hint, cssW / 2, Math.min(cssH - 24, y0 + totalH + 30), 'center', 14, '#cdb8f0');
      ctx.globalAlpha = 1;
    }

    // Icona dei potenziamenti a pixel: l'emoji si disegna piccola e poi si ingrandisce.
    const iconCache = {};
    function drawIcon(icon, x, y, size) {
      let c = iconCache[icon];
      if (!c) {
        c = iconCache[icon] = document.createElement('canvas');
        c.width = c.height = 16;
        const g = c.getContext('2d');
        g.font = '13px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#fff'; g.fillText(icon, 8, 9);
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(c, Math.round(x - size / 2), Math.round(y - size / 2), size, size);
    }

    // Carta del level up sotto un punto dello schermo (px CSS), o -1.
    function cardAt(x, y) {
      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) return i;
      }
      return -1;
    }

    function drawTouch(view, state) {
      if (state.mode !== 'playing') return;
      // joystick
      const r = view.joyRadius;
      const j = view.joy || { x: 30 + r, y: cssH - 40 - r, dx: 0, dy: 0 };
      ctx.globalAlpha = view.joy ? 0.55 : 0.25;
      ctx.strokeStyle = '#e8dcff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(j.x, j.y, r, 0, 7); ctx.stroke();
      ctx.fillStyle = '#e8dcff';
      ctx.beginPath(); ctx.arc(j.x + j.dx, j.y + j.dy, r * 0.42, 0, 7); ctx.fill();
      // pulsante d'attacco
      const bx = cssW - 30 - 46, by = cssH - 40 - 46;
      ctx.globalAlpha = view.attackHeld ? 0.85 : 0.5;
      ctx.fillStyle = view.attackHeld ? COL.gold : 'rgba(242,193,78,0.35)';
      ctx.beginPath(); ctx.arc(bx, by, 46, 0, 7); ctx.fill();
      ctx.strokeStyle = COL.gold; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.globalAlpha = 1;
      panelText('PUGNI', bx, by, 'center', 14, '#fff8e0');
    }

    function veil(alpha, color) {
      ctx.fillStyle = color || `rgba(10,5,18,${alpha})`;
      ctx.fillRect(0, 0, cssW, cssH);
    }

    // ---------- pulsanti dei menu ----------
    function button(id, label, x, y, w, h, opts) {
      opts = opts || {};
      buttons.push({ id, x, y, w, h });
      const hot = opts.focus === id;
      ctx.fillStyle = opts.fill || (hot ? 'rgba(70,42,98,0.97)' : 'rgba(30,20,46,0.95)');
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = hot ? COL.gold : (opts.border || '#6b5290');
      ctx.lineWidth = hot ? 3 : 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      if (label) panelText(label, x + w / 2, y + h / 2 + 1, 'center', opts.size || 17, opts.color || '#fff8e0');
    }

    // Pulsante sotto un punto dello schermo (px CSS), o null.
    function buttonAt(x, y) {
      for (let i = buttons.length - 1; i >= 0; i--) {
        const b = buttons[i];
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
      }
      return null;
    }

    function drawTitle(ui, focus) {
      veil(0.7);
      const big = Math.min(46, cssW / 11, cssH / 9);
      ctx.globalAlpha = 0.22;
      panelText('ゴゴゴ', cssW * 0.15, cssH * 0.2, 'center', big * 1.4, '#b07cff');
      panelText('ゴゴゴ', cssW * 0.85, cssH * 0.72, 'center', big * 1.4, '#b07cff');
      ctx.globalAlpha = 1;
      const ty = cssH * 0.26;
      panelText('ALBA CREMISI', cssW / 2, ty, 'center', big, COL.gold);
      panelText('prototipo — Borgo di campagna', cssW / 2, ty + big * 0.95, 'center', Math.max(14, big * 0.4), '#cdb8f0');
      const touch = 'ontouchstart' in window;
      const help = touch
        ? ['Pollice sinistro: muoviti', 'Tieni premuto a destra: raffica di pugni']
        : ['WASD o frecce: muoviti', 'J, Z o clic tenuto: raffica di pugni'];
      const hy = ty + big * 0.95 + 40;
      help.forEach((l, i) => panelText(l, cssW / 2, hy + i * 22, 'center', 15, '#eee6ff'));
      // pulsanti
      const bw = Math.min(200, (cssW - 48) / 2), bh = 48, gap = 16;
      const by = Math.min(cssH - bh - 46, Math.max(hy + 64, cssH * 0.62));
      const bx = (cssW - bw * 2 - gap) / 2;
      button('play', '▶ Gioca', bx, by, bw, bh, { focus, fill: focus === 'play' ? 'rgba(120,80,20,0.95)' : 'rgba(90,60,16,0.92)', border: COL.goldDeep });
      button('shop', 'Bottega', bx + bw + gap, by, bw, bh, { focus });
      const d = ui.meta.data;
      if (ui.lastRun) panelText(`Ultima partita: +${ui.lastRun.coins} monete · ${fmtTime(ui.lastRun.time)}`, cssW / 2, by - 22, 'center', 14, '#cdb8f0');
      const line = d.runs ? `Monete: ${d.coins} · Record: ${fmtTime(d.bestTime)}` : `Monete: ${d.coins}`;
      panelText(line, cssW / 2, by + bh + 24, 'center', 14, COL.gold);
    }

    function drawDeath(state, ui) {
      const k = Math.min(1, state.deadTime / 0.8);
      veil(0, `rgba(40,0,12,${0.62 * k})`);
      ctx.globalAlpha = k;
      const big = Math.min(54, cssW / 8, cssH / 7);
      const y = cssH * 0.3;
      panelText('SEI CADUTO', cssW / 2, y, 'center', big, '#ff4d66');
      panelText(`Resistito: ${fmtTime(state.time)}`, cssW / 2, y + big, 'center', 18, '#f0e6ff');
      panelText(`Nemici sconfitti: ${state.kills}`, cssW / 2, y + big + 26, 'center', 18, '#f0e6ff');
      panelText(`Livello ${state.level} · Ondata ${Math.max(1, state.wave)}`, cssW / 2, y + big + 52, 'center', 18, '#9ff0ff');
      const coins = `+${Math.floor(state.coins)} monete`;
      ctx.font = `${Math.round(20 * FS)}px ${FONT}`;
      panelText(coins, cssW / 2 + 12, y + big + 84, 'center', 20, COL.gold);
      coinIcon(cssW / 2 - ctx.measureText(coins).width / 2 - 6, y + big + 84, 18, Math.floor(clock * 8) % 4);
      if (RG.sim.canRestart(state) && Math.floor(clock * 2) % 2 === 0) {
        const touch = 'ontouchstart' in window;
        panelText(touch ? 'Tocca per tornare al menu' : 'Premi Invio o clicca per tornare al menu', cssW / 2, Math.min(cssH - 30, y + big + 130), 'center', 17, '#fff');
      }
      ctx.globalAlpha = 1;
    }

    // ---------- bottega ----------
    function fit(text, maxW) {
      if (ctx.measureText(text).width <= maxW) return text;
      while (text.length > 1 && ctx.measureText(text + '…').width > maxW) text = text.slice(0, -1);
      return text + '…';
    }

    function drawShop(ui, focus, dt) {
      veil(0, 'rgba(12,6,22,0.9)');
      const m = ui.meta, d = m.data;
      const pad = 14;
      const big = Math.min(40, cssW / 11, cssH / 11);
      let y = pad + big * 0.55;
      panelText('BOTTEGA', cssW / 2, y, 'center', big, COL.gold);
      y += big * 0.55 + 16;
      // monete in banca
      const total = String(d.coins);
      ctx.font = `${Math.round(22 * FS)}px ${FONT}`;
      panelText(total, cssW / 2 + 12, y, 'center', 22, COL.gold);
      coinIcon(cssW / 2 - ctx.measureText(total).width / 2 - 8, y, 20, Math.floor(clock * 6) % 4);
      y += 22;
      const r = ui.lastRun;
      const sub = r ? `Ultima partita: +${r.coins} monete · ${fmtTime(r.time)} · ${r.kills} nemici`
        : 'Potenziamenti permanenti: valgono in ogni partita';
      if (cssH >= 420) {        // su un telefono in orizzontale lo spazio serve alle voci
        ctx.font = `${Math.round(13 * FS)}px ${FONT}`;
        panelText(fit(sub, cssW - pad * 2), cssW / 2, y, 'center', 13, '#cdb8f0');
        y += 18;
      } else y += 4;

      // griglia delle voci: si sceglie il numero di colonne che dà carte più comode
      const ids = RG.CONFIG.shop.items.map((it) => it.id);
      const footH = 44 + 40 + pad;
      const gap = 10;
      const availW = cssW - pad * 2, availH = cssH - y - footH;
      let best = null;
      for (let cols = 1; cols <= 4; cols++) {
        const rows = Math.ceil(ids.length / cols);
        const cw = Math.min(360, (availW - gap * (cols - 1)) / cols);
        const ch = Math.min(100, (availH - gap * (rows - 1)) / rows);
        if (cw < 160 && cols > 1) break;
        // conta soprattutto la larghezza (i testi), l'altezza oltre 72 px serve poco;
        // se nessuna disposizione ci sta comoda si prende quella con le carte più alte
        const score = ch >= 56 ? cw * Math.min(ch, 72) : -1e6 + ch * 1000;
        if (!best || score > best.score) best = { cols, rows, cw, ch, score };
      }
      const { cols, rows, cw } = best;
      const ch = Math.max(44, best.ch);
      const gx = (cssW - (cw * cols + gap * (cols - 1))) / 2;
      const gy = y + Math.max(0, (availH - (ch * rows + gap * (rows - 1))) / 2);
      ids.forEach((id, i) => {
        const c = RG.meta.describe(m, id);
        const x = gx + (i % cols) * (cw + gap), yy = gy + Math.floor(i / cols) * (ch + gap);
        button('buy:' + id, null, x, yy, cw, ch, {
          focus,
          fill: c.maxed ? 'rgba(26,36,40,0.95)' : undefined,
          border: c.maxed ? '#3f6a6e' : c.afford ? COL.goldDeep : '#4d3d66',
        });
        const ic = Math.min(40, ch - 22, cw * 0.16);
        ctx.globalAlpha = c.maxed || c.afford ? 1 : 0.55;
        drawIcon(c.icon, x + 10 + ic / 2, yy + ch / 2, ic);
        ctx.globalAlpha = 1;
        const tx = x + ic + 20, tw = cw - ic - 30;
        // nome in alto, prezzo in basso a destra accanto alle tacche dei livelli
        ctx.font = `${Math.round(16 * FS)}px ${FONT}`;
        panelText(fit(c.name, tw), tx, yy + ch * (ch >= 72 ? 0.2 : 0.24), 'left', 16, COL.gold);
        const priceTxt = c.maxed ? 'MAX' : String(c.price);
        const priceW = ctx.measureText(priceTxt).width + (c.maxed ? 0 : 18);
        const py = yy + ch - 13;
        panelText(priceTxt, x + cw - 10, py + 2, 'right', 16, c.maxed ? '#7fe3c8' : c.afford ? '#fff3c4' : '#ff7a8a');
        if (!c.maxed) coinIcon(x + cw - 10 - priceW + 7, py + 2, 13);
        // effetto
        ctx.font = `${Math.round(13 * FS)}px ${FONT}`;
        let lines = [fit(c.desc, tw)];
        if (ch >= 72 && ctx.measureText(c.desc).width > tw) {
          const w = wrap(c.desc, tw);
          lines = [w[0], fit(w.slice(1).join(' '), tw)];
        }
        lines.forEach((l, j) => panelText(l, tx, yy + ch * (lines.length > 1 ? 0.42 : 0.5) + j * 15, 'left', 13, '#eee6ff'));
        // livelli come tacche
        const pw = Math.min(16, (tw - priceW - 12) / c.max - 4), ph = 6;
        for (let j = 0; j < c.max; j++) {
          ctx.fillStyle = j < c.level ? COL.gold : 'rgba(255,255,255,0.14)';
          ctx.fillRect(Math.round(tx + j * (pw + 4)), Math.round(py - 1), Math.round(pw), ph);
        }
      });

      // avviso e pulsanti in basso
      const by = cssH - pad - 44;
      if (ui.msg) {
        const a = ui.msg.t < 2.6 ? 1 : Math.max(0, (3.2 - ui.msg.t) / 0.6);
        ctx.globalAlpha = a;
        ctx.font = `${Math.round(15 * FS)}px ${FONT}`;
        panelText(fit(ui.msg.text, cssW - pad * 2), cssW / 2, by - 16, 'center', 15, ui.msg.color);
        ctx.globalAlpha = 1;
      }
      const bw = Math.min(230, (cssW - pad * 2 - 12) / 2);
      const bx = (cssW - bw * 2 - 12) / 2;
      const back = RG.meta.spent(m);
      const armed = ui.refundArmed > 0;
      button('refund', armed ? 'Confermi?' : `Rimborsa (${back})`, bx, by, bw, 44, {
        focus, size: 16, color: armed ? '#ffd56b' : back ? '#f0e6ff' : '#7d6c99',
        fill: armed ? 'rgba(110,30,40,0.95)' : undefined,
      });
      button('play', '▶ Nuova partita', bx + bw + 12, by, bw, 44, {
        focus, fill: focus === 'play' ? 'rgba(120,80,20,0.95)' : 'rgba(90,60,16,0.92)', border: COL.goldDeep,
      });
    }

    return { draw, resize, cardAt, buttonAt, buttons: () => buttons.slice() };
  };
})(window.RG);
