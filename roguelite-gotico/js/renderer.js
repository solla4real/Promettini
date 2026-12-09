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
    let flashT = 0;   // lampo dell'esplosione furiosa del boss
    const particles = [];   // effetti brevi in coordinate del mondo
    const texts = [];       // numeri dei danni
    let clock = 0;
    let banner = null;      // scritta grande al centro: { text, sub, t, life, color }
    let cards = [];         // rettangoli delle carte del level up, per il tocco
    let buttons = [];       // pulsanti dei menu disegnati in questo fotogramma {id,x,y,w,h}
    let levelUpClock = 0;   // da quanto è aperta la scelta (per l'animazione)
    let specialT = 0;       // per quanto mostrare la posa della mossa speciale
    let auraT = 0;          // scintille dorate attorno ai pugni da fermo
    // Julius: fotogrammi da assets/sprites/julius/ e macchina a stati (js/animator.js)
    const JDEF = RG.ANIMATIONS.julius;
    const juliusSet = RG.loadAnimSet(JDEF);
    const anim = RG.createAnimator(JDEF);
    // boss: fotogrammi da assets/sprites/baron/ (se ci sono tutti), altrimenti sprite provvisorio
    const BDEF = RG.ANIMATIONS.baron;
    const baronSet = RG.loadAnimSet(BDEF);
    const knifeImg = new Image();
    knifeImg.src = BDEF.path + 'knife.png';
    let heroRef = null;            // l'eroe della partita in corso, per gli eventi dell'animazione
    let defeatDoneAt = -1;         // quando è finita l'animazione di sconfitta (per la scritta)
    let gameRef = null;
    anim.on.impact = () => {
      // fotogramma d'impatto: onda d'urto e scintille sul pugno, piccola scossa
      const h = heroRef; if (!h) return;
      const f = h.facing, bx = h.x + f * 44, by = h.y - 52;
      for (let i = 0; i < 3; i++) particles.push(spark(bx, by, COL.gold));
      particles.push({ kind: 'shock', x: bx + f * 6, y: by, f, t: 0, life: 0.2 });
      shake = Math.max(shake, 1.5);
    };
    anim.on.frame = (name, i) => {
      const h = heroRef; if (!h) return;
      const A = JDEF.anims[name];
      if (name === 'run' && (A.dustFrames || []).includes(i)) particles.push(dust(h.x - h.facing * (6 + Math.random() * 6), h.y));
      if (name === 'attack' && i === A.ghostFrame && h.punchCount % 2 === 0) {
        const fr = juliusSet.frames.attack[i];
        if (fr) particles.push({ kind: 'ghost', img: fr.ghost, x: h.x - h.facing * 7, y: h.y, f: h.facing, t: 0, life: 0.14 });
      }
      if (name === 'defeat' && i === A.landFrame) {
        for (let k = 0; k < 10; k++) particles.push(dust(h.x + (Math.random() - 0.5) * 40, h.y));
        shake = Math.max(shake, 5);
      }
    };
    anim.on.complete = (name) => { if (name === 'defeat') defeatDoneAt = clock; };

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cssW = canvas.clientWidth; cssH = canvas.clientHeight;
      canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
      // pixel interi: circa 760 pixel di gioco (570 di mondo) sul lato corto,
      // la stessa densità dei fotogrammi di Julius
      px = Math.max(1, Math.round(Math.min(canvas.width, canvas.height) / 760));
      low.width = Math.ceil(canvas.width / px); low.height = Math.ceil(canvas.height / px);
      zoom = px * W2B / dpr;                // px CSS per pixel del mondo
    }
    window.addEventListener('resize', resize);
    resize();

    // ---------- terreno, disegnato una volta per partita ----------
    function buildGround(zone) {
      return RG.buildGroundPixels(zone);      // js/tiles.js
    }

    // ---------- effetti dagli eventi della simulazione ----------
    function consumeEvents(state) {
      for (const ev of state.events) {
        switch (ev.type) {
          case 'punch': {
            // esplosione dorata sul pugno, come nel foglio di riferimento
            const f = state.hero.facing, h = state.hero;
            if (juliusSet.ready) break;      // il lampo è nel fotogramma d'impatto (anim.on.impact)
            const bx = h.x + f * (27 + Math.random() * 4), by = h.y - 49 + ev.ay * 8 + (Math.random() - 0.5) * 6;
            particles.push({ kind: 'burst', x: bx, y: by, f, t: 0, life: 0.16, rot: Math.random() * 6 });
            if (ev.n % 2) for (let i = 0; i < 2; i++) particles.push(spark(bx, by, COL.gold));
            break;
          }
          case 'attackStart':
            anim.play('attack', { restart: true, speed: ev.speed });
            break;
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
            anim.play('hurt', { restart: true });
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
                : ev.special === 'pack' ? 'Arriva il branco di mastini!'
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
          case 'banish':
            for (let i = 0; i < 10; i++) particles.push(mist(ev.x, ev.y - 14));
            for (let i = 0; i < 6; i++) particles.push(ash(ev.x, ev.y - 20));
            break;
          case 'blocked':
            texts.push({ x: ev.x, y: ev.y, text: '—', color: '#cdb8f0', t: 0, life: 0.3 });
            break;
          case 'windup':
            particles.push({ kind: 'glint', x: ev.x, y: ev.y, t: 0, life: 0.3 });
            break;
          case 'shotGone':
            for (let i = 0; i < (ev.hit ? 8 : 4); i++) particles.push(spark(ev.x, ev.y, ev.kind === 'blood' ? COL.blood : '#d8d4e4'));
            break;
          case 'bossIntro':
            banner = { text: ev.name.toUpperCase(), sub: ev.title, t: 0, life: 3.2, color: '#ff4d66', boss: true };
            for (let i = 0; i < 40; i++) particles.push(mist(ev.x, ev.y - 20 - Math.random() * 40));
            for (let i = 0; i < 24; i++) particles.push(bat(ev.x, ev.y - 40));
            shake = Math.max(shake, 8);
            break;
          case 'bossWindup':
            if (ev.attack === 'summon') for (let i = 0; i < 12; i++) particles.push(mist(ev.x, ev.y - 30));
            if (ev.attack === 'burst' && ev.big) {
              for (let i = 0; i < 40; i++) particles.push(drain(ev.x, ev.y, 0.2 + Math.random() * 0.9));
            }
            if (ev.attack === 'slash' && ev.big) for (let i = 0; i < 10; i++) particles.push(spark(ev.x, ev.y - 50, COL.blood));
            break;
          case 'bossDash':
            for (let i = 0; i < 10; i++) particles.push(mist(ev.x, ev.y - 20));
            shake = Math.max(shake, 3);
            break;
          case 'bossCrash':
            for (let i = 0; i < 14; i++) particles.push(dust(ev.x + (Math.random() - 0.5) * 30, ev.y));
            shake = Math.max(shake, 7);
            break;
          case 'bossCast':
            if (ev.attack === 'summon') {
              particles.push({ kind: 'portal', x: ev.x, y: ev.y, t: 0, life: 1.6 });
              for (let i = 0; i < 16; i++) particles.push(mist(ev.x, ev.y - 10));
            } else if (ev.attack === 'slash') {
              particles.push({ kind: 'slash', x: ev.x, y: ev.y, ax: ev.ax, ay: ev.ay, t: 0, life: ev.big ? 0.35 : 0.25, big: ev.big });
              if (ev.big) for (let i = 0; i < 14; i++) particles.push(spark(ev.x + ev.ax * 40, ev.y + ev.ay * 30, COL.blood));
              for (let i = 0; i < 8; i++) particles.push(spark(ev.x, ev.y, COL.blood));
            }
            else if (ev.attack === 'burst' && ev.big) {
              // infuriato: lampo, tre onde una dopo l'altra, colonne di sangue e cratere che brucia
              flashT = 0.35;
              particles.push({ kind: 'crater', x: ev.x, y: ev.y, r: ev.r, t: 0, life: 1.6 });
              for (let i = 0; i < 3; i++) particles.push({ kind: 'ring', x: ev.x, y: ev.y - 10, r: ev.r * (1.15 + i * 0.45), t: -i * 0.12, life: 0.55, red: true });
              for (let i = 0; i < 12; i++) {
                const a = i / 12 * Math.PI * 2;
                particles.push({ kind: 'pillar', x: ev.x + Math.cos(a) * ev.r * 0.85, y: ev.y + Math.sin(a) * ev.r * 0.64, t: -Math.random() * 0.15, life: 0.6 });
              }
              for (let i = 0; i < 60; i++) particles.push(spark(ev.x + (Math.random() - 0.5) * 40, ev.y - 30, COL.blood));
              for (let i = 0; i < 24; i++) particles.push(dust(ev.x + (Math.random() - 0.5) * ev.r * 1.8, ev.y + (Math.random() - 0.5) * ev.r * 1.2));
              for (let i = 0; i < 16; i++) particles.push(bat(ev.x, ev.y - 40));
            }
            else if (ev.attack === 'burst') {
              particles.push({ kind: 'ring', x: ev.x, y: ev.y - 10, r: ev.r * 1.1, t: 0, life: 0.45, red: true });
              for (let i = 0; i < 26; i++) particles.push(spark(ev.x, ev.y - 30, COL.blood));
              for (let i = 0; i < 14; i++) particles.push(dust(ev.x + (Math.random() - 0.5) * ev.r * 1.6, ev.y + (Math.random() - 0.5) * ev.r));
            }
            else for (let i = 0; i < 10; i++) particles.push(spark(ev.x, ev.y, COL.blood));
            shake = Math.max(shake, ev.attack === 'burst' ? (ev.big ? 20 : 11) : ev.attack === 'nova' ? 6 : ev.attack === 'slash' && ev.big ? 7 : 2);
            break;
          case 'bossRage':
            banner = { text: 'IL BARONE SI INFURIA!', sub: 'Gli attacchi si fanno più rapidi', t: 0, life: 2.4, color: '#ff4d66' };
            particles.push({ kind: 'ring', x: ev.x, y: ev.y - 30, r: 240, t: 0, life: 0.6, red: true });
            for (let i = 0; i < 30; i++) particles.push(spark(ev.x, ev.y - 50, COL.blood));
            shake = Math.max(shake, 12);
            break;
          case 'bossDying':
            shake = Math.max(shake, 10);
            break;
          case 'bossDefeated':
            banner = { text: 'VITTORIA!', sub: `${ev.name} è tornato polvere`, t: 0, life: 3.4, color: COL.gold };
            for (let i = 0; i < 60; i++) particles.push(ash(ev.x + (Math.random() - 0.5) * 40, ev.y - Math.random() * 90));
            for (let i = 0; i < 30; i++) particles.push(spark(ev.x, ev.y - 40, COL.gold));
            texts.push({ x: ev.x, y: ev.y - 100, text: 'ドドド', color: COL.gold, t: 0, life: 1.6 });
            shake = Math.max(shake, 16);
            break;
          case 'exitOpen':
            for (let i = 0; i < 20; i++) particles.push(spark(ev.x, ev.y - 20, COL.gold));
            break;
          case 'zone':
            banner = { text: ev.name.toUpperCase(), sub: `Zona ${ev.index + 1}`, t: 0, life: 3, color: COL.gold };
            break;
          case 'push':
            particles.push({ kind: 'ring', x: ev.x, y: ev.y - 10, r: ev.r, t: 0, life: 0.45 });
            specialT = 0.45;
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
    function bat(x, y) {
      const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 140;
      return { kind: 'bat', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 30, t: 0, life: 0.6 + Math.random() * 0.5 };
    }
    // sangue risucchiato verso il boss mentre carica l'esplosione furiosa
    function drain(x, y, delay) {
      const a = Math.random() * Math.PI * 2, r = 150 + Math.random() * 90;
      return { kind: 'drain', x, y: y - 40, a, r, t: -delay, life: 0.55 };
    }
    function dust(x, y) {
      return { kind: 'dust', x, y: y - 1, vx: (Math.random() - 0.5) * 30, vy: -8 - Math.random() * 12, t: 0, life: 0.35 + Math.random() * 0.2 };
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
      specialT = Math.max(0, specialT - dt);
      const h = state.hero;
      // macchina a stati di Julius: idle e run non interrompono pugno e sconfitta
      if (gameRef !== state) { gameRef = state; anim.reset(); defeatDoneAt = -1; }
      heroRef = h;
      if (!h.alive) anim.play('defeat');
      else if (h.moving) anim.play('run');
      else anim.play('idle');
      anim.update(state.hitstop > 0 || state.mode === 'levelup' ? 0 : dt);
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
        const R = l.r || 110, flick = l.warm ? 0.9 + 0.1 * Math.sin(clock * 9 + l.x) : 1;
        const gr = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, R);
        gr.addColorStop(0, `rgba(242,${l.warm ? 150 : 193},78,${0.22 * flick})`); gr.addColorStop(1, 'rgba(242,193,78,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(l.x, l.y, R, 0, 7); ctx.fill();
      }
      drawGroundFx(state);
      ctx.globalCompositeOperation = 'source-over';

      // gemme d'esperienza a terra
      for (const g of state.gems) if (inView(g.x, g.y)) drawGem(g);
      for (const c of state.coinDrops) if (inView(c.x, c.y)) drawCoin(c);

      // ombre a terra e sprite ordinati per profondità (y dei piedi)
      const list = [];
      for (const o of state.zone.obstacles) {
        const footY = o.shape === 'rect' ? o.y + o.h : o.y;
        const cx = o.shape === 'rect' ? o.x + o.w / 2 : o.x;
        if (o.kind === 'wallV') {
          // i muri verticali si disegnano a pezzi, ognuno nel suo ordine di profondità
          if (o.x > vx1 || o.x + o.w < vx0 || o.y > vy1 || o.y + o.h < vy0) continue;
          const CH = 36;
          for (let y0 = Math.max(o.y, vy0 - CH); y0 < Math.min(o.y + o.h, vy1); y0 += CH)
            list.push({ y: Math.min(o.y + o.h, y0 + CH), o, part: [y0, Math.min(o.y + o.h, y0 + CH)] });
          continue;
        }
        if (inView(cx, footY) || (o.shape === 'rect' && o.x < vx1 && o.x + o.w > vx0 && o.y < vy1 && o.y + o.h > vy0))
          list.push({ y: footY, o });
      }
      for (const e of state.enemies) if (inView(e.x, e.y)) list.push({ y: e.y, e });
      for (const p of particles) if (p.kind === 'corpse') list.push({ y: p.y, corpse: p });
      if (state.boss) list.push({ y: state.boss.y, boss: state.boss });
      list.push({ y: h.y, hero: true });
      list.sort((a, b) => a.y - b.y);
      drawGhosts();
      for (const it of list) {
        if (it.o) drawObstacle(it.o, it.part);
        else if (it.e) drawEnemy(it.e);
        else if (it.corpse) drawCorpse(it.corpse);
        else if (it.boss) drawBoss(it.boss);
        else drawHero(h, state);
      }

      drawShots(state);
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
        const lx = l.x * W2B + ox, ly = (l.y - (l.h == null ? 46 : l.h)) * W2B + oy, lr = (l.warm ? 70 : 46) * W2B;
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
      if (!state.zone.indoor) drawFog();
      // esplosione furiosa: il mondo si scurisce di rosso mentre carica, poi un lampo
      const bb = state.boss;
      if (bb && bb.state === 'windup' && bb.attack === 'burst' && bb.phase === 2) {
        const k = 1 - bb.t / bb.tMax;
        veil(0, `rgba(40,0,10,${0.5 * k})`);
      }
      if (flashT > 0) { flashT -= dt; veil(0, `rgba(255,${Math.round(180 * flashT / 0.35)},${Math.round(170 * flashT / 0.35)},${Math.min(0.55, flashT * 2)})`); }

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
      drawBossBar(state);
      drawPointers(state, toCss);
      if (view.usingTouch || ('ontouchstart' in window)) drawTouch(view, state);
      drawBanner(dt);
      if (state.mode === 'transition') {
        const T = RG.CONFIG.transition, k = state.transT / T;
        veil(0, `rgba(8,4,14,${Math.min(1, 1 - Math.abs(k - 0.5) * 2) * 1.0})`);
      }
      if (state.mode === 'dead') drawDeath(state, ui);
      else if (state.mode === 'levelup') drawLevelUp(state, ui.selected || 0, dt);
    }

    // ---------- personaggi ----------
    function drawShadow(rx, ry) {
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Disegna uno sprite con i piedi in (x, y), allineato alla griglia dei pixel.
    // Disegna un fotogramma con il suo punto dei piedi in (x, y), allineato ai pixel.
    // ax, ay: punto dei piedi dentro l'immagine (di solito sprites.root).
    function drawSprite(img, x, y, facing, lift, ax, ay) {
      const k = RG.SPRITE_SCALE;
      if (ax == null) { ax = Math.floor(img.width / 2); ay = img.height - 1; }
      const bx = Math.round(x / k) * k, by = Math.round((y - (lift || 0)) / k) * k;
      ctx.save();
      ctx.translate(bx, by);
      if (facing < 0) ctx.scale(-1, 1);
      ctx.drawImage(img, -ax * k, -ay * k, img.width * k, img.height * k);
      ctx.restore();
    }

    function drawHero(h, state) {
      const S = sprites.hero, R0 = sprites.root, J = juliusSet.ready ? juliusSet : null;
      ctx.save();
      ctx.translate(Math.round(h.x / 2) * 2, Math.round(h.y / 2) * 2);
      drawShadow(J ? 20 : 15, J ? 6 : 5);
      ctx.restore();
      if (J) { drawJulius(h, state, J); return; }
      let fr;
      if (!h.alive) fr = S.defeated;
      else if (h.hurtTime > 0.08) fr = S.hurt;
      else if (specialT > 0) fr = S.special;
      else if (h.attacking > 0) {
        const k = Math.min(2, Math.floor((1 - h.attacking / 0.22) * 3));
        fr = S.punch[h.punchCount % 2][k];
      } else if (h.moving) fr = S.run[Math.floor(h.walkTime * 9) % S.run.length];
      else fr = S.idle[Math.floor(clock * 4) % S.idle.length];
      const img = h.hurtTime > 0.16 ? fr.flash : fr.img;
      const blink = h.invuln > 0 && h.alive && Math.floor(h.invuln * 20) % 2 === 0;
      if (blink) ctx.globalAlpha = 0.5;
      drawSprite(img, h.x, h.y, h.facing, 0, R0.x, R0.y);
      ctx.globalAlpha = 1;
      // da fermo: piccole scariche dorate attorno ai pugni
      if (h.alive && !h.moving && h.attacking <= 0 && state.mode === 'playing') {
        auraT -= 1 / 60;
        if (auraT <= 0) {
          auraT = 0.12 + Math.random() * 0.2;
          const side = Math.random() < 0.5 ? -1 : 1;
          particles.push({ kind: 'crackle', x: h.x + h.facing * (side > 0 ? 14 : -10) + (Math.random() - 0.5) * 8,
            y: h.y - 34 + (Math.random() - 0.5) * 10, t: 0, life: 0.18, seed: Math.random() * 100 });
        }
      }
    }

    // Julius: il fotogramma lo sceglie la macchina a stati (anim), qui si disegna
    // con i piedi sul pivot, specchiato se guarda a sinistra, a pixel interi.
    function drawJulius(h, state, J) {
      const fr = J.frames[anim.name][anim.index] || J.frames.idle[0];
      const P = JDEF.pivot;
      const img = h.alive && h.hurtTime > 0.16 ? fr.flash : fr.img;
      const blink = h.invuln > 0 && h.alive && Math.floor(h.invuln * 20) % 2 === 0;
      if (blink) ctx.globalAlpha = 0.55;
      drawSprite(img, h.x, h.y, h.facing, 0, P.x, P.y);
      ctx.globalAlpha = 1;
      if (specialT > 0 && h.alive) {
        // mossa speciale: Julius brilla d'oro per un attimo
        ctx.globalAlpha = Math.min(1, specialT * 2.5) * 0.6;
        drawSprite(fr.ghost, h.x, h.y, h.facing, 0, P.x, P.y);
        ctx.globalAlpha = 1;
      }
      // da fermo: piccole scariche dorate attorno ai pugni
      if (h.alive && anim.name === 'idle' && state.mode === 'playing') {
        auraT -= 1 / 60;
        if (auraT <= 0) {
          auraT = 0.15 + Math.random() * 0.25;
          const side = Math.random() < 0.5 ? -1 : 1;
          particles.push({ kind: 'crackle', x: h.x + side * 24 + (Math.random() - 0.5) * 8,
            y: h.y - 44 + (Math.random() - 0.5) * 10, t: 0, life: 0.18, seed: Math.random() * 100 });
        }
      }
    }

    function drawEnemy(e) {
      const S = sprites[e.type] || sprites.vampire;
      const speed = e.type === 'bat' ? 14 : e.type === 'zombie' ? 8 : e.type === 'hound' ? 16 : 12;   // fotogrammi al secondo
      let fr = S.walk[Math.floor(e.walkTime * speed) % S.walk.length];
      if (e.type === 'butler' && e.windup > 0) fr = S.throw[0];
      else if (e.type === 'butler' && e.throwCd > C_ENEMY('butler').ranged.every * 0.8) fr = S.throw[1];
      if (e.banish > 0) ctx.globalAlpha = Math.max(0, Math.min(1, e.banish * 2));
      const img = e.flash > 0 ? fr.flash : fr.img;
      ctx.save();
      ctx.translate(Math.round(e.x / 2) * 2, Math.round(e.y / 2) * 2);
      if (e.type === 'bat') {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath(); ctx.ellipse(0, 0, 8, 3, 0, 0, Math.PI * 2); ctx.fill();
      } else drawShadow(13, 5);
      ctx.restore();
      if (e.type === 'bat') drawSprite(img, e.x, e.y, e.facing, 22 + Math.round(Math.sin(e.walkTime * 7) * 2) * 2);
      else drawSprite(img, e.x, e.y, e.facing, 0, sprites.root.x, sprites.root.y);
      ctx.globalAlpha = 1;
    }
    const C_ENEMY = (t) => RG.CONFIG.enemies[t];

    // ---------- boss ----------
    // Il fotogramma del boss si sceglie da stato e tempo. Per usare fotogrammi
    // disegnati a mano basterà sostituire bossFrame (stessi nomi delle pose).
    function bossFrame(b) {
      if (baronSet.ready) return bossFramePng(b);
      const S = sprites.baron;
      switch (b.state) {
        case 'intro': return b.t > b.def.intro * 0.4 ? S.open[Math.floor(clock * 6) % 2] : S.idle[Math.floor(clock * 5) % 4];
        case 'rage': return S.open[Math.floor(clock * 8) % 2];
        case 'windup':
          if (b.attack === 'dash') return S.crouch;
          if (b.attack === 'summon' || b.attack === 'nova') return S.open[Math.floor(clock * 6) % 2];
          return S.cast;
        case 'dash': return S.dash[Math.floor(clock * 12) % 2];
        case 'recover': return b.attack === 'fan' || b.attack === 'slash' ? S.throwF : b.attack === 'dash' ? S.crouch : S.idle[0];
        case 'dying': return S.kneel;
        default: return b.moving ? S.walk[Math.floor(b.walkTime * 11) % 8] : S.idle[Math.floor(clock * 5) % 4];
      }
    }

    // Fotogrammi disegnati (js/animations.js, baron): negli attacchi il preavviso
    // scorre fino a impactFrame, che cade proprio quando la simulazione colpisce.
    const ATTACK_ANIM = { dash: 'dash', nova: 'blast', fan: 'throw', summon: 'summon', slash: 'punch', burst: 'burst' };
    function bossFramePng(b) {
      const F = baronSet.frames, A = BDEF.anims;
      const pick = (name, i) => { const l = F[name]; return l[Math.max(0, Math.min(l.length - 1, i))]; };
      const loop = (name) => pick(name, Math.floor(clock * A[name].fps) % A[name].frames);
      switch (b.state) {
        case 'intro': { const k = 1 - b.t / b.def.intro; return pick('summon', Math.floor(k * A.summon.frames)); }
        case 'rage': return pick('burst', Math.floor(clock * 8) % 2);
        case 'windup': {
          const name = ATTACK_ANIM[b.attack], a = A[name], k = 1 - b.t / b.tMax;
          return pick(name, Math.min(a.impactFrame - 1, Math.floor(k * a.impactFrame)));
        }
        case 'dash': return pick('dash', A.dash.impactFrame + Math.floor(clock * 12) % (A.dash.frames - A.dash.impactFrame));
        case 'recover': {
          const k = 1 - b.t / (b.tMax || 0.6);
          // lo scatto finisce con il montante e l'atterraggio
          if (b.attack === 'dash') return pick('blast', 3 + Math.floor(k * 2));
          const name = ATTACK_ANIM[b.attack], a = A[name];
          return pick(name, a.impactFrame + Math.floor(k * (a.frames - a.impactFrame)));
        }
        case 'dying': return pick('idle', 0);
        default: return b.moving ? pick('run', Math.floor(b.walkTime * A.run.fps) % A.run.frames) : loop('idle');
      }
    }

    // i PNG del boss hanno la loro scala (BDEF.scale), lo sprite provvisorio quella comune
    function drawBossSprite(img, x, y, facing, ax, ay) {
      if (!baronSet.ready) return drawSprite(img, x, y, facing, 0, ax, ay);
      const k = BDEF.scale || RG.SPRITE_SCALE;
      ctx.save();
      ctx.translate(Math.round(x / k) * k, Math.round(y / k) * k);
      if (facing < 0) ctx.scale(-1, 1);
      ctx.drawImage(img, -ax * k, -ay * k, img.width * k, img.height * k);
      ctx.restore();
    }

    function drawBoss(b) {
      const R = baronSet.ready ? BDEF.pivot : sprites.baronRoot;
      ctx.save();
      ctx.translate(Math.round(b.x / 2) * 2, Math.round(b.y / 2) * 2);
      drawShadow(26, 8);
      ctx.restore();
      const fr = bossFrame(b);
      let img = b.flash > 0 ? fr.flash : fr.img;
      if (b.state === 'windup' && Math.floor(clock * 14) % 2 === 0 && b.t < 0.3) img = fr.flash;   // lampeggia appena prima del colpo
      if (b.state === 'intro') {
        // sale dalla nebbia
        const k = 1 - Math.max(0, b.t - b.def.intro * 0.4) / (b.def.intro * 0.6);
        ctx.globalAlpha = Math.max(0, Math.min(1, k));
      }
      if (b.state === 'dying') {
        const k = 1 - b.t / 2.4, sink = Math.round(k * k * 50 / RG.SPRITE_SCALE) * RG.SPRITE_SCALE;
        ctx.save();
        ctx.beginPath(); ctx.rect(b.x - 90, b.y - 160, 180, 161); ctx.clip();
        ctx.globalAlpha = 1 - k * 0.6;
        drawBossSprite(Math.floor(clock * 10) % 3 === 0 ? fr.flash : img, b.x, b.y + sink, b.facing, R.x, R.y);
        ctx.restore();
        if (Math.random() < 0.7) particles.push(ash(b.x + (Math.random() - 0.5) * 40, b.y - 70 + sink + Math.random() * 60));
        ctx.globalAlpha = 1;
        return;
      }
      if (b.state === 'dash') {
        // scia di ombre dietro lo scatto
        ctx.globalAlpha = 0.25;
        drawBossSprite(fr.img, b.x - b.aimX * 26, b.y - b.aimY * 26, b.facing, R.x, R.y);
        ctx.globalAlpha = 0.12;
        drawBossSprite(fr.img, b.x - b.aimX * 52, b.y - b.aimY * 52, b.facing, R.x, R.y);
        ctx.globalAlpha = 1;
      }
      drawBossSprite(img, b.x, b.y, b.facing, R.x, R.y);
      ctx.globalAlpha = 1;
      if (b.phase === 2 && b.state !== 'dying' && Math.random() < 0.3) particles.push(ash(b.x + (Math.random() - 0.5) * 30, b.y - 30 - Math.random() * 60));
    }

    // Preavvisi a terra (prima degli sprite): linea dello scatto, cerchio della
    // corona di sangue, raggi del ventaglio. E il passaggio verso la zona successiva.
    function drawGroundFx(state) {
      const b = state.boss;
      if (b && b.state === 'windup') {
        const k = 1 - b.t / b.tMax, pulse = 0.5 + 0.5 * Math.sin(clock * 30);
        ctx.save();
        if (b.attack === 'dash') {
          const len = b.dashLen, ang = Math.atan2(b.aimY, b.aimX);
          ctx.translate(b.x, b.y); ctx.rotate(ang);
          const wdt = b.r * 2 + 8;
          ctx.fillStyle = `rgba(200,20,50,${0.12 + 0.18 * k})`;
          ctx.fillRect(0, -wdt / 2, len * Math.min(1, k * 1.6), wdt);
          ctx.fillStyle = `rgba(255,70,100,${0.5 + 0.4 * pulse * k})`;
          for (let x = 10; x < len * Math.min(1, k * 1.6); x += 18) { ctx.fillRect(x, -wdt / 2, 9, 1.5); ctx.fillRect(x, wdt / 2 - 1.5, 9, 1.5); }
          // freccia in fondo
          ctx.beginPath(); ctx.moveTo(len, 0); ctx.lineTo(len - 16, -12); ctx.lineTo(len - 16, 12); ctx.closePath(); ctx.fill();
        } else if (b.attack === 'nova') {
          ctx.strokeStyle = `rgba(255,60,90,${0.4 + 0.5 * pulse})`; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.ellipse(b.x, b.y, 40 + 200 * k, (40 + 200 * k) * 0.75, 0, 0, 7); ctx.stroke();
          ctx.fillStyle = `rgba(200,20,50,${0.1 + 0.15 * k})`;
          ctx.beginPath(); ctx.ellipse(b.x, b.y, 40 + 200 * k, (40 + 200 * k) * 0.75, 0, 0, 7); ctx.fill();
        } else if (b.attack === 'fan') {
          const F = b.def.fan, n = b.phase === 2 ? F.countPhase2 : F.count, a0 = Math.atan2(b.aimY, b.aimX);
          ctx.strokeStyle = `rgba(255,60,90,${0.25 + 0.35 * k})`; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
          for (let i = 0; i < n; i++) {
            const a = a0 + (i / (n - 1) - 0.5) * F.spread;
            ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + Math.cos(a) * 150 * (0.5 + k), b.y + Math.sin(a) * 150 * (0.5 + k)); ctx.stroke();
          }
          ctx.setLineDash([]);
        } else if (b.attack === 'slash') {
          const S = b.bigSlash ? b.def.slash.big : b.def.slash, a0 = Math.atan2(b.aimY, b.aimX);
          ctx.fillStyle = `rgba(200,20,50,${0.14 + 0.22 * k})`;
          ctx.beginPath(); ctx.moveTo(b.x, b.y);
          ctx.arc(b.x, b.y, S.range * (0.6 + 0.4 * k), a0 - S.halfArc, a0 + S.halfArc); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = `rgba(255,70,100,${0.5 + 0.4 * pulse * k})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(b.x, b.y, S.range, a0 - S.halfArc, a0 + S.halfArc); ctx.stroke();
        } else if (b.attack === 'burst') {
          // il cerchio dell'esplosione si riempie dal centro verso il bordo
          const R = b.def.burst.radius;
          ctx.fillStyle = `rgba(200,20,50,${0.08 + 0.1 * k})`;
          ctx.beginPath(); ctx.ellipse(b.x, b.y, R, R * 0.75, 0, 0, 7); ctx.fill();
          ctx.fillStyle = `rgba(230,30,60,${0.18 + 0.2 * k})`;
          ctx.beginPath(); ctx.ellipse(b.x, b.y, R * k, R * k * 0.75, 0, 0, 7); ctx.fill();
          ctx.strokeStyle = `rgba(255,70,100,${0.55 + 0.4 * pulse})`; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.ellipse(b.x, b.y, R, R * 0.75, 0, 0, 7); ctx.stroke();
          if (b.phase === 2) {
            // cerchio di rune che gira e crepe rosse verso il bordo
            ctx.save(); ctx.translate(b.x, b.y); ctx.scale(1, 0.75);
            ctx.strokeStyle = `rgba(255,90,110,${0.5 + 0.4 * pulse})`; ctx.lineWidth = 2;
            ctx.setLineDash([10, 7]); ctx.lineDashOffset = -clock * 60;
            ctx.beginPath(); ctx.arc(0, 0, R * 0.82, 0, 7); ctx.stroke();
            ctx.lineDashOffset = clock * 40;
            ctx.beginPath(); ctx.arc(0, 0, R * 0.55, 0, 7); ctx.stroke();
            ctx.setLineDash([]);
            for (let i = 0; i < 8; i++) {
              const a = i / 8 * Math.PI * 2 + clock * 0.6;
              ctx.save(); ctx.rotate(a); ctx.fillStyle = `rgba(255,120,140,${0.6 + 0.4 * pulse})`;
              ctx.fillRect(R * 0.82 - 4, -4, 8, 8); ctx.restore();
            }
            ctx.strokeStyle = `rgba(255,40,60,${0.35 + 0.5 * k})`; ctx.lineWidth = 1.5;
            for (let i = 0; i < 10; i++) {
              const a = i / 10 * Math.PI * 2 + Math.floor(clock * 12) * 0.37 * (i % 3);
              ctx.beginPath(); ctx.moveTo(0, 0);
              let x = 0, y = 0;
              for (let j = 1; j <= 4; j++) { const rr = R * k * j / 4; x = Math.cos(a + Math.sin(i * 7 + j) * 0.25) * rr; y = Math.sin(a + Math.sin(i * 7 + j) * 0.25) * rr; ctx.lineTo(x, y); }
              ctx.stroke();
            }
            ctx.restore();
          }
        } else if (b.attack === 'summon') {
          // dove si aprirà il portale
          const px = b.x + b.aimX * 90, py = b.y + b.aimY * 70;
          ctx.fillStyle = `rgba(120,30,90,${0.15 + 0.25 * k})`;
          ctx.beginPath(); ctx.ellipse(px, py, 60 * k + 10, 40 * k + 6, 0, 0, 7); ctx.fill();
          ctx.strokeStyle = `rgba(200,60,140,${0.4 + 0.4 * pulse})`; ctx.lineWidth = 2; ctx.stroke();
        }
        ctx.restore();
      }
      for (const p of particles) {
        if (p.kind !== 'crater' || p.t < 0) continue;
        // terreno bruciato dall'esplosione furiosa
        const k = p.t / p.life;
        ctx.save();
        ctx.fillStyle = `rgba(30,0,6,${0.55 * (1 - k)})`;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 0.9, p.r * 0.68, 0, 0, 7); ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(255,50,70,${0.7 * (1 - k)})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 0.9, p.r * 0.68, 0, 0, 7); ctx.stroke();
        ctx.restore();
      }
      const x = state.exit;
      if (x) {
        // il passaggio: un cerchio di luce dell'alba che pulsa
        const k = Math.min(1, x.t / 1), R = RG.CONFIG.exitRadius;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const gr = ctx.createRadialGradient(x.x, x.y, 4, x.x, x.y, R * 2.2);
        gr.addColorStop(0, `rgba(255,220,140,${0.55 * k})`); gr.addColorStop(1, 'rgba(255,180,80,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(x.x, x.y, R * 2.2, R * 1.6, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = `rgba(255,230,160,${(0.6 + 0.3 * Math.sin(clock * 5)) * k})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(x.x, x.y, R * k, R * 0.7 * k, 0, 0, 7); ctx.stroke();
        ctx.restore();
        if (Math.random() < 0.5) particles.push({ kind: 'spark', x: x.x + (Math.random() - 0.5) * R * 1.6, y: x.y + (Math.random() - 0.5) * R, vx: 0, vy: -60 - Math.random() * 60, color: COL.gold, t: 0, life: 0.8 });
      }
    }

    // Proiettili: dardi di sangue (boss) e coltelli (maggiordomi), a pixel.
    function drawShots(state) {
      for (const p of state.shots) {
        const x = snap(p.x), y = snap(p.y);
        if (p.kind === 'bossKnife' && knifeImg.complete && knifeImg.naturalWidth) {
          const a = Math.atan2(p.vy, p.vx), k2 = RG.SPRITE_SCALE;
          ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x - 5, y + 24, 10, 2);
          ctx.save(); ctx.translate(x, y); ctx.rotate(a);
          ctx.drawImage(knifeImg, -knifeImg.width * k2 * 0.7, -knifeImg.height * k2 / 2, knifeImg.width * k2, knifeImg.height * k2);
          ctx.restore();
          continue;
        }
        if (p.kind === 'knife' || p.kind === 'bossKnife') {
          const a = Math.atan2(p.vy, p.vx), c = Math.cos(a), sn = Math.sin(a);
          ctx.fillStyle = '#120a16';
          for (let i = -6; i <= 6; i += 1.5) ctx.fillRect(snap(x + c * i) - 1.5, snap(y + sn * i) - 1.5, 3, 3);
          for (let i = -5; i <= 6; i += 1.5) { ctx.fillStyle = i > 0 ? '#e8e8f4' : '#5a3a2a'; ctx.fillRect(snap(x + c * i) - 0.75, snap(y + sn * i) - 0.75, 1.5, 1.5); }
          // ombra a terra: aiuta a capire dove passa
          ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x - 3, y + 24, 6, 2);
        } else {
          ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x - 4, y + 24, 8, 3);
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(255,40,70,0.35)'; ctx.fillRect(snap(x - p.vx * 0.04) - 4.5, snap(y - p.vy * 0.04) - 4.5, 9, 9);
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = '#120a16'; ctx.fillRect(x - 6, y - 4.5, 12, 9); ctx.fillRect(x - 4.5, y - 6, 9, 12);
          ctx.fillStyle = '#b3122e'; ctx.fillRect(x - 4.5, y - 3, 9, 6); ctx.fillRect(x - 3, y - 4.5, 6, 9);
          ctx.fillStyle = '#ff4a66'; ctx.fillRect(x - 3, y - 3, 4.5, 4.5);
          ctx.fillStyle = '#ffd0d8'; ctx.fillRect(x - 1.5, y - 1.5, 1.5, 1.5);
        }
      }
    }

    function drawGem(g) {
      const G = sprites.gem;
      const set = g.v >= 10 ? G.high : g.v >= 3 ? G.mid : G.low;
      const k = Math.floor(clock * 3 + g.x * 0.05);
      const fr = set[k % 4 === 0 ? 1 : 0];
      const bob = g.pull ? 0 : (k % 2) * 1.5;
      drawSprite(fr.img, g.x, g.y, 1, 3 + bob);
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

    // scia dorata del pugno: la sagoma di Julius che svanisce dietro di lui
    function drawGhosts() {
      for (const p of particles) {
        if (p.kind !== 'ghost') continue;
        const k = p.t / p.life;
        ctx.globalAlpha = 0.3 * (1 - k);
        drawSprite(p.img, p.x - p.f * k * 6, p.y, p.f, 0, JDEF.pivot.x, JDEF.pivot.y);
      }
      ctx.globalAlpha = 1;
    }

    function drawCorpse(p) {
      // il nemico lampeggia, poi sprofonda e si sgretola in cenere
      const S = sprites[p.enemy] || sprites.vampire;
      const fr = S.walk[0], k = p.t / p.life;
      if (p.t < 0.07) { drawSprite(fr.flash, p.x, p.y, p.facing, 0, sprites.root.x, sprites.root.y); return; }
      const sink = Math.round(k * k * 40 / RG.SPRITE_SCALE) * RG.SPRITE_SCALE;
      ctx.save();
      ctx.beginPath(); ctx.rect(p.x - 60, p.y - 120, 120, 121); ctx.clip();
      ctx.globalAlpha = 1 - k * 0.7;
      drawSprite(fr.img, p.x, p.y + sink, p.facing, 0, sprites.root.x, sprites.root.y);
      ctx.restore();
      if (Math.random() < 0.25) particles.push(ash(p.x + (Math.random() - 0.5) * 18, p.y - 40 + sink + Math.random() * 20));
    }

    // ---------- scenario ----------
    // Case, alberi, rovine, recinti e lampioni: sprite pixel da js/tiles.js.
    const NO_SHADOW = { wallH: 1, wallV: 1, pillar: 1 };
    function drawObstacle(o, part) {
      const spr = RG.obstacleSprite(o);
      if (!spr) return;
      const k = RG.SPRITE_SCALE;
      const x = Math.round(spr.x / k) * k, y = Math.round(spr.y / k) * k;
      if (part) {
        // un pezzo di muro verticale: righe dell'immagine da part[0] a part[1] (mondo)
        const sy = Math.max(0, Math.round((part[0] - y) / k)), ey = Math.min(spr.img.height, Math.round((part[1] - y) / k));
        if (ey > sy) ctx.drawImage(spr.img, 0, sy, spr.img.width, ey - sy, x, y + sy * k, spr.img.width * k, (ey - sy) * k);
        return;
      }
      // ombra a terra
      if (!NO_SHADOW[o.kind]) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        if (o.shape === 'rect') ctx.fillRect(o.x + 4, o.y + o.h - 3, o.w, 7);
        else { ctx.beginPath(); ctx.ellipse(o.x + 3, o.y, (o.r || 5) * 1.4, (o.r || 5) * 0.5, 0, 0, 7); ctx.fill(); }
      }
      ctx.drawImage(spr.img, x, y, spr.img.width * k, spr.img.height * k);
    }

    // ---------- particelle e testi ----------
    const snap = (v) => Math.round(v / RG.SPRITE_SCALE) * RG.SPRITE_SCALE;   // sulla griglia dei pixel
    function drawParticles(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.t += dt;
        if (p.t >= p.life) { particles.splice(i, 1); continue; }
        if (p.t < 0) continue;   // particella che parte in ritardo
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
          case 'ghost': break;      // disegnata dietro ai personaggi, vedi drawGhosts
          case 'shock': {
            // onda d'urto davanti al pugno, a pixel
            const r = 4 + k * 22, a = 1 - k;
            ctx.fillStyle = `rgba(255,226,130,${a})`;
            for (let j = -5; j <= 5; j++) {
              const ang = j / 5 * 1.1;
              const x = p.x + p.f * Math.cos(ang) * r * 0.55, y = p.y + Math.sin(ang) * r;
              ctx.fillRect(snap(x) - 0.75, snap(y) - 0.75, 1.5, 1.5);
            }
            break;
          }
          case 'dust':
            p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94;
            ctx.fillStyle = `rgba(150,130,110,${0.45 * (1 - k)})`;
            { const r = Math.round((2 + k * 5) / 0.75) * 0.75; ctx.fillRect(snap(p.x - r), snap(p.y - r * 0.6), r * 2, r * 1.2); }
            break;
          case 'spark':
            p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt;
            ctx.globalAlpha = 1 - k; ctx.fillStyle = p.color; ctx.fillRect(snap(p.x) - 1.5, snap(p.y) - 1.5, 3, 3);
            ctx.globalAlpha = 1;
            break;
          case 'ash':
            p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 40 * dt; p.vx *= 0.98;
            ctx.globalAlpha = 1 - k; ctx.fillStyle = p.color; ctx.fillRect(snap(p.x) - 1.5, snap(p.y) - 1.5, 3, 3);
            ctx.globalAlpha = 1;
            break;
          case 'mist':
            p.x += p.vx * dt; p.y += p.vy * dt;
            ctx.fillStyle = `rgba(140,90,190,${0.35 * (1 - k)})`;
            ctx.beginPath(); ctx.arc(p.x, p.y, 6 + k * 14, 0, 7); ctx.fill();
            break;
          case 'burst': {
            // esplosione dorata: anello, raggi e nucleo bianco
            ctx.globalCompositeOperation = 'lighter';
            const r = 6 + k * 16;
            ctx.strokeStyle = `rgba(255,214,90,${0.9 * (1 - k)})`; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.ellipse(p.x - p.f * 4, p.y, r * 0.45, r, 0, 0, 7); ctx.stroke();
            ctx.strokeStyle = `rgba(255,236,160,${1 - k})`; ctx.lineWidth = 2;
            for (let j = 0; j < 8; j++) {
              const a = p.rot + j * Math.PI / 4, l = (j % 2 ? 10 : 18) * (0.6 + k);
              ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * 5, p.y + Math.sin(a) * 5);
              ctx.lineTo(p.x + Math.cos(a) * l, p.y + Math.sin(a) * l); ctx.stroke();
            }
            ctx.fillStyle = `rgba(255,255,230,${1 - k})`;
            ctx.beginPath(); ctx.arc(p.x, p.y, 7 * (1 - k * 0.6), 0, 7); ctx.fill();
            ctx.globalCompositeOperation = 'source-over';
            break;
          }
          case 'crackle': {
            // piccola scarica a zig-zag
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = `rgba(255,214,90,${1 - k})`; ctx.lineWidth = 1.5;
            ctx.beginPath();
            let cx = p.x, cy = p.y;
            ctx.moveTo(cx, cy);
            for (let j = 0; j < 4; j++) { cx += Math.sin(p.seed + j * 2.1) * 5; cy -= 3 + Math.cos(p.seed + j) * 2; ctx.lineTo(cx, cy); }
            ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
            break;
          }
          case 'portal': {
            // portale cremisi a terra: si apre, resta, si richiude
            const o = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
            ctx.fillStyle = `rgba(20,4,14,${0.85 * o})`;
            ctx.beginPath(); ctx.ellipse(p.x, p.y, 44 * o, 22 * o, 0, 0, 7); ctx.fill();
            ctx.strokeStyle = `rgba(220,40,90,${0.9 * o})`; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.ellipse(p.x, p.y, 44 * o, 22 * o, 0, 0, 7); ctx.stroke();
            ctx.strokeStyle = `rgba(255,140,180,${0.5 * o})`; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.ellipse(p.x, p.y, 36 * o, 17 * o, clock * 2, 0, 7); ctx.stroke();
            if (Math.random() < 0.4) particles.push(mist(p.x, p.y - 6));
            break;
          }
          case 'slash': {
            // arco rosso del fendente
            const a0 = Math.atan2(p.ay, p.ax);
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = `rgba(255,40,70,${0.9 * (1 - k)})`; ctx.lineWidth = 8 * (1 - k) + 2;
            const R0 = p.big ? 85 : 50, A0 = p.big ? 1.4 : 1.1;
            if (p.big) ctx.lineWidth = 14 * (1 - k) + 3;
            ctx.beginPath(); ctx.arc(p.x - p.ax * 40, p.y - p.ay * 20, R0 + k * 25, a0 - A0, a0 + A0); ctx.stroke();
            ctx.strokeStyle = `rgba(255,200,210,${0.8 * (1 - k)})`; ctx.lineWidth = p.big ? 3 : 2;
            ctx.beginPath(); ctx.arc(p.x - p.ax * 40, p.y - p.ay * 20, R0 - 2 + k * 25, a0 - A0 * 0.82, a0 + A0 * 0.82); ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
            break;
          }
          case 'glint': {
            // il maggiordomo sta per lanciare: un lampo bianco sopra di lui
            ctx.fillStyle = `rgba(255,255,255,${1 - k})`;
            const r = snap(3 + k * 6);
            ctx.fillRect(snap(p.x) - 0.75, snap(p.y) - r, 1.5, r * 2); ctx.fillRect(snap(p.x) - r, snap(p.y) - 0.75, r * 2, 1.5);
            break;
          }
          case 'bat': {
            p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.98;
            ctx.globalAlpha = 1 - k; ctx.fillStyle = '#1c1230';
            const f = Math.floor(p.t * 20) % 2;
            ctx.fillRect(snap(p.x) - 1.5, snap(p.y) - 1.5, 3, 3);
            ctx.fillRect(snap(p.x) - 4.5, snap(p.y) - (f ? 3 : 0), 3, 1.5); ctx.fillRect(snap(p.x) + 1.5, snap(p.y) - (f ? 3 : 0), 3, 1.5);
            ctx.globalAlpha = 1;
            break;
          }
          case 'ring': {
            // onda dorata del respiro all'uscita dal level up (rossa per l'urlo del boss)
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = p.red ? `rgba(255,50,80,${0.8 * (1 - k)})` : `rgba(242,193,78,${0.8 * (1 - k)})`;
            ctx.lineWidth = 10 * (1 - k) + 2;
            ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * (0.3 + k * 0.8), p.r * (0.3 + k * 0.8) * 0.75, 0, 0, 7); ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
            break;
          }
          case 'drain': {
            // goccia di sangue che spirala verso il boss
            const r = p.r * (1 - k), a = p.a + k * 2.2;
            const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r * 0.7;
            ctx.fillStyle = k > 0.7 ? '#ff6a6a' : COL.blood;
            ctx.fillRect(snap(x) - 1.5, snap(y) - 1.5, 3, 3);
            ctx.fillStyle = `rgba(160,10,30,${0.5 * (1 - k)})`;
            ctx.fillRect(snap(x - Math.cos(a + 1.57) * 4) - 0.75, snap(y - Math.sin(a + 1.57) * 3) - 0.75, 1.5, 1.5);
            break;
          }
          case 'pillar': {
            // colonna di sangue che si alza dal terreno
            const hgt = 110 * Math.sin(Math.min(1, k * 2.2) * Math.PI / 2), w = 10 * (1 - k) + 2;
            ctx.globalCompositeOperation = 'lighter';
            const g = ctx.createLinearGradient(0, p.y - hgt, 0, p.y);
            g.addColorStop(0, 'rgba(255,60,80,0)'); g.addColorStop(1, `rgba(255,40,60,${0.85 * (1 - k)})`);
            ctx.fillStyle = g; ctx.fillRect(snap(p.x - w / 2), snap(p.y - hgt), w, hgt);
            ctx.fillStyle = `rgba(255,210,210,${0.8 * (1 - k)})`; ctx.fillRect(snap(p.x) - 0.75, snap(p.y - hgt), 1.5, hgt);
            ctx.globalCompositeOperation = 'source-over';
            break;
          }
          // 'crater' è disegnato a terra (drawGroundFx)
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

    // Barra della salute del boss: in alto al centro, sotto l'interfaccia.
    function drawBossBar(state) {
      const b = state.boss;
      if (!b || b.state === 'dead') return;
      const intro = b.state === 'intro' ? 1 - b.t / b.def.intro : 1;
      const w = Math.min(560, cssW - 28), x = (cssW - w) / 2;
      const y = cssW < 560 ? 132 : 86, bh = 12;
      ctx.globalAlpha = Math.min(1, intro * 2);
      panelText(b.def.name, x + 2, y - 12, 'left', 15, '#ffb0b8');
      if (b.phase === 2) panelText('INFURIATO', x + w - 2, y - 12, 'right', 13, '#ff4d66');
      ctx.fillStyle = 'rgba(10,6,18,0.85)'; ctx.fillRect(x - 3, y - 3, w + 6, bh + 6);
      ctx.fillStyle = '#2a0a14'; ctx.fillRect(x, y, w, bh);
      const f = Math.max(0, b.hp / b.maxHp) * Math.min(1, intro * 1.2);
      // la salute appena persa resta visibile un attimo in chiaro
      b.shown = b.shown == null ? f : Math.max(f, b.shown - 0.4 / 60);
      ctx.fillStyle = '#ffd0d8'; ctx.fillRect(x, y, w * b.shown, bh);
      const gr = ctx.createLinearGradient(0, y, 0, y + bh);
      gr.addColorStop(0, '#ff3355'); gr.addColorStop(1, '#8e1129');
      ctx.fillStyle = gr; ctx.fillRect(x, y, w * f, bh);
      // tacca a metà: lì cambia fase
      ctx.fillStyle = '#120a16'; ctx.fillRect(x + w * b.def.phase2At - 1, y, 2, bh);
      ctx.strokeStyle = COL.goldDeep; ctx.lineWidth = 1.5; ctx.strokeRect(x - 0.5, y - 0.5, w + 1, bh + 1);
      ctx.globalAlpha = 1;
    }

    // Frecce ai bordi dello schermo verso il boss o il passaggio fuori vista.
    function drawPointers(state, toCss) {
      const targets = [];
      if (state.boss && state.boss.state !== 'dead') targets.push({ x: state.boss.x, y: state.boss.y - 40, color: '#ff4d66' });
      if (state.exit) targets.push({ x: state.exit.x, y: state.exit.y, color: COL.gold, label: state.exit.next });
      for (const t of targets) {
        const [sx, sy] = toCss(t.x, t.y);
        const m = 36;
        if (sx > m && sx < cssW - m && sy > m && sy < cssH - m) {
          if (t.label) panelText('→ ' + t.label, sx, sy - 60, 'center', 15, COL.gold);
          continue;
        }
        const cx = cssW / 2, cy = cssH / 2, dx = sx - cx, dy = sy - cy;
        const k = Math.min((cssW / 2 - m) / Math.abs(dx || 1e-6), (cssH / 2 - m) / Math.abs(dy || 1e-6));
        const px = cx + dx * k, py = cy + dy * k, a = Math.atan2(dy, dx);
        ctx.save();
        ctx.translate(px, py); ctx.rotate(a);
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(clock * 6);
        ctx.fillStyle = '#120a16';
        ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -12); ctx.lineTo(-4, 0); ctx.lineTo(-10, 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = t.color;
        ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-7, -8); ctx.lineTo(-2, 0); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    function drawBanner(dt) {
      if (!banner) return;
      banner.t += dt;
      if (banner.t >= banner.life) { banner = null; return; }
      const k = banner.t / banner.life;
      const a = k < 0.12 ? k / 0.12 : k > 0.75 ? (1 - k) / 0.25 : 1;
      const pop = k < 0.12 ? 1.4 - k / 0.12 * 0.4 : 1;
      let big = Math.min(44, cssW / 10);
      // le scritte lunghe si rimpiccioliscono per stare nello schermo
      ctx.font = `${Math.round(big * FS)}px ${FONT}`;
      const tw = ctx.measureText(banner.text).width;
      if (tw > cssW - 24) big *= (cssW - 24) / tw;
      big *= pop;
      const by = cssH * (cssW < 560 ? 0.3 : 0.24);
      ctx.globalAlpha = a;
      panelText(banner.text, cssW / 2, by, 'center', big, banner.color);
      panelText(banner.sub, cssW / 2, by + Math.max(big, 30) * 0.85, 'center', 16, '#f0e6ff');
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
      const tests = RG.CONFIG.testButtons;
      const by = Math.min(cssH - bh - (tests ? 110 : 46), Math.max(hy + 64, cssH * 0.62));
      const bx = (cssW - bw * 2 - gap) / 2;
      button('play', '▶ Gioca', bx, by, bw, bh, { focus, fill: focus === 'play' ? 'rgba(120,80,20,0.95)' : 'rgba(90,60,16,0.92)', border: COL.goldDeep });
      button('shop', 'Bottega', bx + bw + gap, by, bw, bh, { focus });
      const d = ui.meta.data;
      if (ui.lastRun) panelText(`Ultima partita: +${ui.lastRun.coins} monete · ${fmtTime(ui.lastRun.time)}`, cssW / 2, by - 22, 'center', 14, '#cdb8f0');
      const line = d.runs ? `Monete: ${d.coins} · Record: ${fmtTime(d.bestTime)}` : `Monete: ${d.coins}`;
      panelText(line, cssW / 2, by + bh + 24, 'center', 14, COL.gold);
      if (tests) {
        // pulsanti di prova (RG.CONFIG.testButtons): si tolgono mettendolo a false
        const ty2 = by + bh + 46;
        button('test:boss', 'Prova boss', bx, ty2, bw, 40, { focus, size: 15, color: '#ffb0b8', border: '#8e1129' });
        button('test:zona2', 'Zona 2', bx + bw + gap, ty2, bw, 40, { focus, size: 15, color: '#cdb8f0' });
      }
    }

    function drawDeath(state, ui) {
      // la scritta arriva quando Julius è a terra (fine dell'animazione di sconfitta)
      const since = defeatDoneAt >= 0 ? clock - defeatDoneAt : juliusSet.ready ? -1 : state.deadTime;
      const k = Math.max(0, Math.min(1, since / 0.5));
      veil(0, `rgba(40,0,12,${0.62 * k})`);
      ctx.globalAlpha = k;
      const big = Math.min(54, cssW / 8, cssH / 7);
      const y = cssH * 0.3;
      panelText('SEI CADUTO', cssW / 2, y, 'center', big, '#ff4d66');
      panelText(`Resistito: ${fmtTime(state.time)}`, cssW / 2, y + big, 'center', 18, '#f0e6ff');
      panelText(`Nemici sconfitti: ${state.kills}`, cssW / 2, y + big + 26, 'center', 18, '#f0e6ff');
      panelText(`Livello ${state.level} · Ondata ${Math.max(1, state.wave)} · ${state.zone.def.name}`, cssW / 2, y + big + 52, 'center', 18, '#9ff0ff');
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
