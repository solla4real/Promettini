// Generatore dei fotogrammi degli altri nemici (zombie, mastino, maggiordomo,
// pipistrello), alla stessa densità di Julius: 1 pixel = 1 pixel del gioco.
// Si usa da tools/genera-nemici.html, che salva i PNG in assets/sprites/<nemico>/.
// I PNG si possono ritoccare o rifare a mano: il gioco legge solo quelli.
// Personaggi originali. Guardano a destra.
(function (RG) {
  'use strict';
  const { PB } = RG.px;
  const rad = (d) => d * Math.PI / 180;
  const add = (p, a, l) => [p[0] + Math.sin(rad(a)) * l, p[1] + Math.cos(rad(a)) * l];   // 0° = giù, + = avanti
  const lerp = (a, b, t) => a + (b - a) * t;
  function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function mix(a, b, t) {
    const A = hex(a), B = hex(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }
  // luce di contorno sul lato posteriore
  function rimLight(pb, rim, k) {
    const set = [];
    for (let y = 0; y < pb.h; y++)
      for (let x = 1; x < pb.w; x++) {
        const c = pb.get(x, y);
        if (!c || pb.get(x - 1, y)) continue;
        set.push([x, y, mix(c, rim, k)]);
        const c2 = pb.get(x + 1, y);
        if (c2) set.push([x + 1, y, mix(c2, rim, k * 0.45)]);
      }
    for (const [x, y, c] of set) pb.set(x, y, c);
  }
  // contorno più scuro del colore vicino, non nero pieno
  function selOutline(pb) {
    const out = [];
    for (let y = 0; y < pb.h; y++)
      for (let x = 0; x < pb.w; x++) {
        if (pb.get(x, y)) continue;
        const n = pb.get(x - 1, y) || pb.get(x + 1, y) || pb.get(x, y - 1) || pb.get(x, y + 1);
        if (n) out.push([x, y, mix(n, '#05030a', 0.8)]);
      }
    for (const [x, y, c] of out) pb.set(x, y, c);
  }
  // scia (smear) a mezzaluna attorno a un centro, da a0 a a1 gradi (0 = giù, + = avanti)
  function smear(pb, c, a0, a1, R0, R1, cols, fade) {
    const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
    for (let y = 0; y < pb.h; y++) for (let x = 0; x < pb.w; x++) {
      const dx = x + 0.5 - c[0], dy = y + 0.5 - c[1], r = Math.hypot(dx, dy);
      if (r < R0 || r > R1) continue;
      let ang = Math.atan2(dx, dy) * 180 / Math.PI; if (ang < lo - 180) ang += 360;
      if (ang < lo || ang > hi) continue;
      const t = (ang - a1) / (a0 - a1);
      const edge = (r - R0) / (R1 - R0), w = 1 - t * (fade || 1.1);
      if (edge < 1 - w || w <= 0) continue;
      pb.set(x, y, t < 0.15 ? cols[0] : t < 0.45 ? cols[1] : t < 0.75 ? cols[2] : cols[3]);
    }
  }
  // cancella i pixel sotto il terreno (zombie che emerge) e mette zolle di terra
  function sinkBelow(pb, groundY, amount, seed) {
    if (!amount) return;
    for (let y = 0; y < pb.h; y++) for (let x = 0; x < pb.w; x++) {
      if (!pb.get(x, y)) continue;
      // il corpo è spostato in giù di `amount`: si taglia sotto groundY
      if (y >= groundY) pb.px[y * pb.w + x] = null;
    }
    const soil = ['#1f1712', '#3a2b20', '#5a4532', '#7a6048'];
    for (let i = 0; i < 9; i++) {
      const x = 46 + ((i * 37 + seed * 13) % 50), w = 4 + (i * 7) % 6;
      pb.blob(x, groundY - 1, w, 2.5 + (i % 3), soil);
    }
  }

  // ---------- figura umana generica (zombie e maggiordomo) ----------
  // o: aspetto (palette e opzioni), p: posa come nel vampiro
  function human(o, p) {
    const FW = o.fw, FH = o.fh, FX = o.fx, FY = o.fy, P = o.pal;
    const pb = new PB(FW, FH, 1);
    const down = p.sink || 0;
    const hip = [FX + (p.hx || 0), FY - o.legLen * 2 - 4 + (p.bob || 0) + down];
    const lean = p.lean || 0;
    const neck = add(hip, 180 - lean, o.torso);
    const flow = p.flow || 0, wave = p.wave || 0;

    if (o.back) o.back(pb, hip, neck, p, P);
    arm(p.armB, [neck[0] - 3, neck[1] + 5], P.sleeveB, P.skinB, true);
    leg(p.legB, -2, P.pantsB, true);
    if (o.tails) {
      const tail = [[hip[0] - 8, hip[1] - 6], [hip[0] + 4, hip[1] - 6], [hip[0] - 1, hip[1] + 10],
        [hip[0] - 7 - flow, hip[1] + 26 + Math.sin(wave) * 1.5], [hip[0] - 12 - flow * 1.4, hip[1] + 22], [hip[0] - 11, hip[1] + 4]];
      pb.poly(tail, P.coatB);
      pb.line(hip[0] - 4, hip[1] + 4, hip[0] - 8 - flow, hip[1] + 24, P.coatB[0]);
    }
    leg(p.legF, 2, P.pants, false);

    // busto
    const chest = add(hip, 180 - lean, o.torso * 0.58);
    pb.capsule(hip[0], hip[1] - 3, chest[0], chest[1], o.waist, o.chestR, P.coat);
    pb.capsule(chest[0], chest[1], neck[0], neck[1] + 4, o.chestR, o.chestR * 0.72, P.coat);
    if (o.torsoDetail) o.torsoDetail(pb, hip, chest, neck, lean, p, P);

    // testa
    o.head(pb, add(neck, 180 - lean - (p.head || 0), 12), p, P);
    if (o.front) o.front(pb, hip, neck, p, P);
    if (p.smear) smear(pb, [neck[0] + 4, neck[1] + 6], p.smear[0], p.smear[1], 14, 40, o.smearCols, p.smearFade);
    arm(p.armF, [neck[0] + 4, neck[1] + 6], P.sleeve, P.skin, false);
    if (down) sinkBelow(pb, FY + 1, down, p.seed || 0);
    rimLight(pb, o.rim, 0.5);
    selOutline(pb);
    return pb;

    function leg(a, side, ramp, isBack) {
      const h0 = [hip[0] + side, hip[1] + 2];
      const kn = add(h0, a[0], o.legLen), an = add(kn, a[1], o.legLen - 1);
      pb.capsule(h0[0], h0[1], kn[0], kn[1], o.thigh, o.thigh * 0.8, ramp);
      pb.capsule(kn[0], kn[1], an[0], an[1], o.thigh * 0.8, o.thigh * 0.62, ramp);
      if (o.legDetail) o.legDetail(pb, kn, an, isBack, P);
      const toe = add(an, 90 + (a[1] - a[0]) * 0.2, 9);
      const foot = o.bareFeet ? (isBack ? P.skinB : P.skin) : (isBack ? P.shoeB || P.shoe : P.shoe);
      pb.poly([[an[0] - 3, an[1] - 2], [an[0] + 2, an[1] - 3], [toe[0], toe[1] - 1], [toe[0] + 1, toe[1] + 1], [an[0] - 3, an[1] + 2]], foot);
      if (!o.bareFeet) pb.set(Math.round(toe[0] - 2), Math.round(toe[1] - 1), P.shoe[3]);
    }
    function arm(a, sh, sleeve, skin, isBack) {
      const el = add(sh, a[0], o.armLen), wr = add(el, a[1], o.armLen - 1);
      pb.capsule(sh[0], sh[1], el[0], el[1], o.arm, o.arm * 0.82, sleeve);
      if (o.bareForearm) pb.capsule(el[0], el[1], wr[0], wr[1], o.arm * 0.72, o.arm * 0.6, skin);
      else pb.capsule(el[0], el[1], wr[0], wr[1], o.arm * 0.82, o.arm * 0.68, sleeve);
      o.hand(pb, wr, a[1], isBack, p, P);
    }
  }

  // ======================= ZOMBIE =======================
  // Bracciante morto della campagna: ingobbito e storto, camicia di tela
  // strappata con le costole in vista, bretella rotta, pantaloni a brandelli,
  // piedi nudi, pelle verde-grigia con lividi, occhi gialli, mascella penzolante.
  const ZP = {
    skin: ['#3b4a33', '#5f7a50', '#87a06e', '#b4c896'],
    skinB: ['#2a3524', '#3b4a33', '#5f7a50', '#87a06e'],
    coat: ['#3a3227', '#5c5040', '#827360', '#a8987e'],      // camicia di tela sporca
    sleeve: ['#3a3227', '#5c5040', '#827360', '#a8987e'],
    sleeveB: ['#28221a', '#3a3227', '#5c5040', '#827360'],
    pants: ['#1c1f2a', '#2e3344', '#454c63', '#5f6884'],
    pantsB: ['#13151d', '#1c1f2a', '#2e3344', '#454c63'],
    shoe: ['#2a3524', '#3b4a33', '#5f7a50', '#87a06e'],
    eye: '#f2ff6a', eyeHot: '#ffffff', mouth: '#1a0d0a', tooth: '#d8d0a0', bruise: '#5a3a5a', blood: '#6e1420',
    rib: '#c8c0a0', strap: '#4a2e1a', hair: ['#14110c', '#2a241a', '#3e3626', '#564c38'],
  };
  const ZO = {
    fw: 160, fh: 144, fx: 70, fy: 134, pal: ZP, rim: '#7ec850',
    legLen: 22, torso: 36, thigh: 5.6, waist: 8, chestR: 10.5, arm: 5, armLen: 16, bareFeet: true, bareForearm: true,
    smearCols: ['#ffffff', '#e8f0a0', '#9ab86a', '#5a7a40'],
    torsoDetail(pb, hip, chest, neck, lean, p, P) {
      // squarcio nella camicia con le costole
      const c = add(hip, 180 - lean, 20);
      pb.blob(c[0] + 3, c[1], 4.5, 6, P.skin);
      for (let i = -2; i <= 2; i += 2) pb.line(c[0], c[1] + i, c[0] + 6, c[1] + i - 1, P.rib);
      pb.line(c[0] - 1, c[1] - 6, c[0] + 2, c[1] + 6, P.coat[0]);
      // bretella rotta che penzola
      const s = add(neck, 180 + lean, 2);
      pb.line(s[0] + 2, s[1] + 4, c[0] - 4, c[1] + 10, P.strap);
      pb.line(c[0] - 4, c[1] + 10, c[0] - 6, c[1] + 16, P.strap);
      // orlo della camicia strappato
      for (let i = 0; i < 6; i++) pb.set(Math.round(hip[0] - 8 + i * 3), Math.round(hip[1] + 3 + (i % 2) * 2), P.coat[1]);
      // macchie
      pb.set(Math.round(c[0] - 3), Math.round(c[1] - 4), P.blood); pb.set(Math.round(c[0] - 2), Math.round(c[1] - 3), P.blood);
    },
    legDetail(pb, kn, an, isBack, P) {
      // pantaloni a brandelli sotto il ginocchio: si vede lo stinco
      if (isBack) return;
      pb.capsule(lerp(kn[0], an[0], 0.55), lerp(kn[1], an[1], 0.55), an[0], an[1], 3.2, 2.8, P.skin);
      pb.set(Math.round(lerp(kn[0], an[0], 0.5)) - 3, Math.round(lerp(kn[1], an[1], 0.5)), P.pants[0]);
      pb.set(Math.round(lerp(kn[0], an[0], 0.5)) + 3, Math.round(lerp(kn[1], an[1], 0.5)) + 1, P.pants[0]);
    },
    hand(pb, wr, dir, isBack, p, P) {
      const palm = add(wr, dir, 3);
      pb.blob(palm[0], palm[1], 3.4, 3.4, isBack ? P.skinB : P.skin);
      for (let f = -1; f <= 1; f++) {
        const k = add(palm, dir + f * 20 + 25, 6);
        pb.line(palm[0], palm[1], k[0], k[1], isBack ? P.skinB[0] : P.skin[1]);
        pb.set(Math.round(k[0]), Math.round(k[1]), P.mouth);
      }
    },
    head(pb, c, p, P) {
      const [hx, hy] = c;
      pb.blob(hx, hy - 1, 8.5, 9.5, P.skin);
      // cranio con ciocche rade
      pb.poly([[hx - 8, hy - 4], [hx - 6, hy - 10], [hx + 1, hy - 11], [hx + 4, hy - 9], [hx - 1, hy - 7], [hx - 5, hy - 2]], P.hair);
      pb.line(hx - 2, hy - 10, hx - 5, hy - 13, P.hair[1]); pb.line(hx + 2, hy - 10, hx + 3, hy - 13, P.hair[1]);
      // livido e ferita
      pb.set(Math.round(hx - 3), Math.round(hy - 3), P.bruise); pb.set(Math.round(hx - 2), Math.round(hy - 2), P.bruise);
      // occhio giallo infossato
      const ex = Math.round(hx + 4), ey = Math.round(hy - 1);
      pb.set(ex - 1, ey - 1, P.skin[0]); pb.set(ex, ey - 1, P.skin[0]); pb.set(ex + 1, ey - 1, P.skin[0]);
      pb.set(ex, ey, p.glow ? P.eyeHot : P.eye); pb.set(ex + 1, ey, P.eye);
      // mascella penzolante
      const open = p.mouth === 'scream' ? 5 : p.mouth === 'open' ? 3 : 2;
      pb.poly([[hx - 2, hy + 4], [hx + 8, hy + 3], [hx + 7, hy + 6 + open], [hx + 1, hy + 7 + open]], P.skin);
      for (let y = 0; y < open; y++) pb.line(hx + 3, hy + 4 + y, hx + 7, hy + 4 + y, P.mouth);
      pb.set(Math.round(hx + 4), Math.round(hy + 4), P.tooth); pb.set(Math.round(hx + 6), Math.round(hy + 4 + open - 1), P.tooth);
      pb.line(hx + 8, hy + 1, hx + 9, hy + 3, P.skin[1]);         // naso storto
    },
  };
  const zDraw = (p) => human(ZO, p);
  const Z_ANIMS = {
    idle: [0, 1, 2, 3].map((k) => {
      const s = Math.sin(k / 4 * Math.PI * 2);
      return { lean: 26 + s * 2, bob: k % 2, legF: [16, -6], legB: [-8, 10], armF: [70 + s * 4, 80], armB: [40 - s * 4, 60], head: -14 + s * 3, mouth: 'open' };
    }),
    // passo zoppo: la gamba dietro si trascina
    walk: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
      const ph = k / 8 * Math.PI * 2, s = Math.sin(ph), c = Math.cos(ph);
      return { lean: 28 + s * 3, hx: 1, bob: Math.round(Math.abs(s) * 2), legF: [s * 24 + 4, s * 24 - 10 + Math.max(0, -c) * 18], legB: [-s * 12 - 8, -s * 8 + 6],
        armF: [78 + s * 8, 86 + s * 6], armB: [58 - s * 8, 70 - s * 6], head: -16 + c * 4, mouth: k % 4 < 2 ? 'open' : 'shut' };
    }),
    // afferrata: 0-3 alza le braccia, 4 scia, 5 colpo, 6-8 recupero
    attack: [
      { lean: 22, bob: 1, legF: [18, -6], legB: [-12, 10], armF: [110, 130], armB: [90, 110], head: -10, mouth: 'open' },
      { lean: 10, bob: 2, hx: -2, legF: [24, -12], legB: [-18, 14], armF: [150, 175], armB: [135, 160], head: 0, mouth: 'open', glow: true },
      { lean: 2, bob: 3, hx: -3, legF: [28, -16], legB: [-22, 16], armF: [170, 200], armB: [160, 190], head: 6, mouth: 'scream', glow: true },
      { lean: 0, bob: 3, hx: -3, legF: [28, -16], legB: [-22, 16], armF: [175, 208], armB: [165, 196], head: 8, mouth: 'scream', glow: true },
      { lean: 34, bob: 3, hx: 5, legF: [44, 0], legB: [-34, 8], armF: [110, 95], armB: [100, 90], head: -14, mouth: 'scream', glow: true, smear: [200, 95] },
      { lean: 44, bob: 5, hx: 7, legF: [50, 6], legB: [-38, 6], armF: [60, 40], armB: [52, 36], head: -18, mouth: 'open', smear: [130, 50], smearFade: 1.6 },
      { lean: 42, bob: 5, hx: 7, legF: [48, 6], legB: [-36, 6], armF: [40, 20], armB: [34, 18], head: -18, mouth: 'open' },
      { lean: 36, bob: 3, hx: 4, legF: [34, -4], legB: [-24, 8], armF: [55, 60], armB: [45, 50], head: -16, mouth: 'open' },
      { lean: 30, bob: 2, hx: 2, legF: [22, -6], legB: [-14, 10], armF: [68, 76], armB: [50, 62], head: -14, mouth: 'shut' },
    ],
    // emerge dal terreno: prima la mano, poi la testa, poi si tira su
    rise: [
      { sink: 96, lean: 10, legF: [10, 0], legB: [-10, 0], armF: [170, 175], armB: [10, 0], head: 0, seed: 1 },
      { sink: 84, lean: 8, legF: [10, 0], legB: [-10, 0], armF: [168, 172], armB: [10, 0], head: 0, seed: 2 },
      { sink: 70, lean: 6, legF: [10, 0], legB: [-10, 0], armF: [160, 165], armB: [150, 160], head: -4, mouth: 'open', seed: 3 },
      { sink: 56, lean: 16, legF: [10, 0], legB: [-10, 0], armF: [120, 100], armB: [110, 90], head: -8, mouth: 'scream', glow: true, seed: 4 },
      { sink: 40, lean: 30, legF: [10, 0], legB: [-10, 0], armF: [90, 60], armB: [80, 50], head: -14, mouth: 'open', seed: 5 },
      { sink: 24, lean: 36, legF: [30, -30], legB: [-10, 10], armF: [80, 50], armB: [70, 50], head: -16, mouth: 'open', seed: 6 },
      { sink: 10, lean: 32, legF: [26, -14], legB: [-10, 10], armF: [78, 70], armB: [60, 60], head: -16, mouth: 'shut', seed: 7 },
      { sink: 0, lean: 28, legF: [18, -8], legB: [-8, 10], armF: [72, 80], armB: [44, 62], head: -14, mouth: 'open' },
    ],
    hurt: [
      { lean: 6, bob: 1, hx: -4, legF: [22, -4], legB: [-6, 8], armF: [30, 50], armB: [10, 30], head: 14, mouth: 'scream' },
      { lean: -2, bob: 2, hx: -6, legF: [26, -2], legB: [-2, 8], armF: [10, 30], armB: [-10, 10], head: 22, mouth: 'scream' },
      { lean: 18, bob: 1, hx: -2, legF: [18, -6], legB: [-8, 10], armF: [60, 70], armB: [36, 50], head: 0, mouth: 'open' },
    ],
    // morte: la testa ciondola, crolla sulle ginocchia, cade in avanti
    death: [
      { lean: -4, bob: 2, hx: -6, legF: [24, -4], legB: [-4, 8], armF: [-10, 10], armB: [-30, -10], head: 30, mouth: 'scream' },
      { lean: 4, bob: 8, hx: -5, legF: [50, -30], legB: [-10, 30], armF: [10, 10], armB: [-10, 0], head: 40, mouth: 'open' },
      { lean: 22, bob: 16, hx: -3, legF: [80, -40], legB: [-14, 70], armF: [20, 10], armB: [0, 0], head: 44, mouth: 'open' },
      { lean: 40, bob: 22, hx: 0, legF: [92, -20], legB: [-8, 88], armF: [40, 20], armB: [20, 10], head: 50, mouth: 'open' },
      { lean: 58, bob: 26, hx: 4, legF: [94, -10], legB: [-4, 92], armF: [80, 70], armB: [60, 50], head: 50, mouth: 'shut' },
      { lean: 66, bob: 28, hx: 6, legF: [94, -6], legB: [-2, 94], armF: [96, 90], armB: [80, 80], head: 50, mouth: 'shut' },
    ],
  };

  // ======================= MAGGIORDOMO =======================
  // Vampiro di casa: dritto e composto, frac nero a code lunghe, sparato bianco,
  // farfallino nero, guanti bianchi, capelli grigi con la riga, orecchie a
  // punta, occhi rossi; tra le dita coltelli d'argento a ventaglio.
  const BP = {
    skin: ['#6a6280', '#a8a0bc', '#d4cee2', '#f2eefa'],
    skinB: ['#4a4460', '#6a6280', '#a8a0bc', '#d4cee2'],
    coat: ['#05050a', '#10101c', '#1f1f33', '#34344d'],
    coatB: ['#030306', '#07070e', '#10101c', '#1f1f33'],
    sleeve: ['#05050a', '#10101c', '#1f1f33', '#34344d'],
    sleeveB: ['#030306', '#07070e', '#10101c', '#1f1f33'],
    pants: ['#07070c', '#121220', '#20202f', '#323246'],
    pantsB: ['#040408', '#07070c', '#121220', '#20202f'],
    shoe: ['#020204', '#0a0a10', '#1c1c28', '#4a4a60'],
    shirt: ['#9a96aa', '#d8d4e4', '#f4f2fa', '#ffffff'],
    glove: ['#a8a4b8', '#e2deec', '#f6f4fa', '#ffffff'],
    hair: ['#3a3a46', '#6a6a7a', '#9a9aaa', '#c8c8d4'],
    knife: ['#5a5a6a', '#a8a8b8', '#e0e0ec', '#ffffff'],
    eye: '#ff2a3d', mouth: '#2a0710', fang: '#ffffff',
  };
  const BO = {
    fw: 160, fh: 144, fx: 70, fy: 134, pal: BP, rim: '#c8304e',
    legLen: 24, torso: 40, thigh: 5.4, waist: 7.5, chestR: 10, arm: 4.8, armLen: 17, tails: true,
    smearCols: ['#ffffff', '#e8e8f4', '#a8a8c0', '#6a6a88'],
    torsoDetail(pb, hip, chest, neck, lean, p, P) {
      // sparato bianco a V e farfallino
      const top = [neck[0] + 2, neck[1] + 2], bot = add(hip, 180 - lean, 14);
      pb.poly([[top[0] - 1, top[1]], [top[0] + 7, top[1]], [bot[0] + 7, bot[1]], [bot[0] + 3, bot[1] + 2]], P.shirt);
      for (let i = 0; i < 3; i++) { const b = add(bot, 180 - lean, 5 + i * 6); pb.set(Math.round(b[0] + 5), Math.round(b[1]), P.coat[0]); }
      pb.poly([[top[0] + 1, top[1] - 1], [top[0] + 4, top[1] + 1], [top[0] + 7, top[1] - 1], [top[0] + 7, top[1] + 3], [top[0] + 4, top[1] + 2], [top[0] + 1, top[1] + 3]], P.coat);
      // risvolti lucidi
      pb.line(top[0] - 1, top[1] + 1, bot[0] + 2, bot[1], P.coat[3]);
      // catenella dell'orologio
      const w = add(hip, 180 - lean, 8);
      pb.line(w[0] + 2, w[1], w[0] + 7, w[1] + 2, '#c08a22'); pb.set(Math.round(w[0] + 7), Math.round(w[1] + 2), '#f2c14e');
    },
    hand(pb, wr, dir, isBack, p, P) {
      const palm = add(wr, dir, 3);
      pb.blob(wr[0], wr[1], 3.4, 3.4, P.shirt);                         // polsino
      pb.blob(palm[0], palm[1], 3.4, 3.8, isBack ? P.shirt : P.glove);    // guanto bianco
      if (!isBack && p.knives) {
        // tre coltelli a ventaglio tra le dita
        for (let f = -1; f <= 1; f++) {
          const a = dir + 180 + f * 22 + (p.knifeAng || 0);
          const k0 = add(palm, a, 3), k1 = add(k0, a, 11);
          pb.line(k0[0], k0[1], k1[0], k1[1], P.knife[2]);
          const k2 = add(k0, a + 90, 1);
          pb.line(k2[0], k2[1], k1[0], k1[1], P.knife[1]);
          pb.set(Math.round(k1[0]), Math.round(k1[1]), P.knife[3]);
          const h = add(palm, a + 180, 2);
          pb.set(Math.round(h[0]), Math.round(h[1]), '#3a2a1a');
        }
      }
    },
    head(pb, c, p, P) {
      const [hx, hy] = c;
      pb.blob(hx - 1, hy - 1, 8.5, 10, P.skin);
      pb.poly([[hx - 3, hy + 3], [hx + 7, hy + 1], [hx + 7, hy + 5], [hx + 3, hy + 9], [hx - 2, hy + 8]], P.skin);
      pb.poly([[hx + 6, hy - 3], [hx + 9, hy + 2], [hx + 6, hy + 3]], P.skin);
      pb.poly([[hx - 4, hy - 1], [hx - 10, hy - 6], [hx - 3, hy + 3]], P.skinB);
      // capelli grigi pettinati con la riga
      pb.poly([[hx + 7, hy - 6], [hx + 2, hy - 5], [hx - 4, hy - 4], [hx - 9, hy - 1], [hx - 10, hy - 7], [hx - 7, hy - 12], [hx, hy - 13], [hx + 6, hy - 11]], P.hair,
        { shade: (x, y, c2) => ((x + y) % 4 === 0 ? P.hair[1] : c2) });
      pb.line(hx - 6, hy - 11, hx + 5, hy - 10, P.hair[3]);
      // basette
      pb.line(hx - 3, hy - 3, hx - 3, hy + 2, P.hair[1]);
      const ex = Math.round(hx + 3), ey = Math.round(hy);
      pb.set(ex, ey, P.eye); pb.set(ex + 1, ey, P.eye); pb.line(ex - 1, ey - 2, ex + 2, ey - 1, P.hair[0]);
      const mx = Math.round(hx + 4), my = Math.round(hy + 5);
      if (p.mouth === 'open' || p.mouth === 'scream') { pb.line(mx - 1, my, mx + 2, my, P.mouth); pb.line(mx - 1, my + 1, mx + 2, my + 1, P.mouth); pb.set(mx, my, P.fang); pb.set(mx + 2, my, P.fang); }
      else { pb.line(mx - 1, my, mx + 2, my, P.mouth); pb.set(mx + 1, my + 1, P.fang); }
    },
  };
  const bDraw = (p) => human(BO, p);
  const B_ANIMS = {
    idle: [0, 1, 2, 3].map((k) => {
      const s = Math.sin(k / 4 * Math.PI * 2);
      return { lean: 2, bob: s > 0.3 ? 1 : 0, flow: 1, wave: k, legF: [8, -2], legB: [-6, 2], armF: [20 + s * 2, 100], armB: [-6, 10], head: 0 };
    }),
    // passo composto, braccio davanti piegato dietro la schiena
    walk: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
      const ph = k / 8 * Math.PI * 2, s = Math.sin(ph), c = Math.cos(ph);
      return { lean: 4, bob: Math.round(-Math.abs(c)) + 1, flow: 3 + Math.abs(s) * 2, wave: k * 0.8,
        legF: [s * 24, s * 24 - 10 + Math.max(0, -c) * 16], legB: [-s * 24, -s * 24 - 10 + Math.max(0, c) * 16],
        armF: [18 + s * 4, 100], armB: [-14 - s * 14, -4 - s * 12], head: 0 };
    }),
    // lancio: 0-4 carica (coltelli a ventaglio dietro la testa), 5 lancio con scia, 6-7 recupero
    throw: [
      { lean: 0, legF: [16, -4], legB: [-14, 6], armF: [60, 120], armB: [-10, 10], head: 0, knives: true, knifeAng: 40 },
      { lean: -4, bob: 1, legF: [22, -6], legB: [-18, 8], armF: [130, 190], armB: [30, 50], head: 2, knives: true, knifeAng: 0, mouth: 'open' },
      { lean: -8, bob: 2, hx: -2, legF: [26, -8], legB: [-22, 10], armF: [160, 220], armB: [50, 70], head: 4, knives: true, knifeAng: -10, mouth: 'open' },
      { lean: -10, bob: 2, hx: -3, legF: [28, -8], legB: [-24, 10], armF: [175, 235], armB: [60, 80], head: 6, knives: true, knifeAng: -20, mouth: 'open' },
      { lean: -10, bob: 2, hx: -3, legF: [28, -8], legB: [-24, 10], armF: [178, 238], armB: [62, 82], head: 6, knives: true, knifeAng: -24, mouth: 'scream' },
      { lean: 22, bob: 2, hx: 5, flow: 8, legF: [40, -2], legB: [-34, 6], armF: [100, 92], armB: [-20, 0], head: -6, mouth: 'scream', smear: [220, 95] },
      { lean: 18, bob: 1, hx: 4, flow: 6, legF: [34, -4], legB: [-28, 8], armF: [80, 85], armB: [-16, 4], head: -4 },
      { lean: 8, bob: 1, hx: 2, flow: 3, legF: [20, -4], legB: [-16, 6], armF: [40, 100], armB: [-8, 8], head: 0 },
    ],
    hurt: [
      { lean: -14, bob: 1, hx: -4, flow: 6, legF: [22, -4], legB: [-6, 6], armF: [-10, 20], armB: [-30, -10], head: 14, mouth: 'scream' },
      { lean: -20, bob: 2, hx: -6, flow: 9, legF: [26, -2], legB: [-2, 6], armF: [-30, -10], armB: [-50, -30], head: 20, mouth: 'scream' },
      { lean: -4, bob: 1, hx: -2, flow: 4, legF: [16, -4], legB: [-10, 6], armF: [10, 60], armB: [-14, 6], head: 4, mouth: 'open' },
    ],
    death: [
      { lean: -22, bob: 2, hx: -6, flow: 10, legF: [26, -4], legB: [-4, 6], armF: [-40, -10], armB: [-60, -30], head: 24, mouth: 'scream' },
      { lean: -24, bob: 7, hx: -7, flow: 8, legF: [44, -30], legB: [-10, 24], armF: [-20, 0], armB: [-40, -20], head: 26, mouth: 'scream' },
      { lean: -4, bob: 15, hx: -5, flow: 5, legF: [80, -40], legB: [-18, 72], armF: [10, 20], armB: [-10, 10], head: 18, mouth: 'open' },
      { lean: 20, bob: 21, hx: -2, flow: 2, legF: [92, -20], legB: [-10, 88], armF: [20, 10], armB: [6, 0], head: 26, mouth: 'open' },
      { lean: 36, bob: 24, hx: 0, flow: 1, legF: [92, -10], legB: [-6, 90], armF: [30, 20], armB: [10, 5], head: 34, mouth: 'shut' },
    ],
  };

  // ======================= MASTINO =======================
  // Cane da guardia della villa, mezzo vampiro: magro e muscoloso, pelo nero
  // ispido con la cresta sul collo, costole in vista, collare rosso a borchie,
  // occhi rossi, zanne lunghe, coda a frusta. Tela 160×112, piedi (80,104).
  const HP = {
    fur: ['#16121a', '#2e2634', '#4a3e52', '#6a5a72'],
    furB: ['#0e0b11', '#16121a', '#2e2634', '#4a3e52'],
    belly: ['#1e1a24', '#332c3c', '#4e4458', '#6a5e76'],
    collar: ['#4a0614', '#8e1129', '#c21d3c', '#ff4a66'],
    stud: '#d8d6e6', eye: '#ff2a3d', eyeHot: '#ffd0d4', mouth: '#3a0612', tooth: '#f4f0e0', tongue: '#b3243e', claw: '#c8c0b0',
  };
  const HFW = 160, HFH = 112, HFX = 80, HFY = 104;
  function hound(p) {
    const P = HP, pb = new PB(HFW, HFH, 1);
    const bob = p.bob || 0, lift = p.lift || 0, tilt = p.tilt || 0;   // tilt: + muso in giù
    const sh = [HFX + 20 + (p.hx || 0), HFY - 44 + bob - lift + tilt * 6];  // spalle
    const hp = [HFX - 22 + (p.hx || 0), HFY - 44 + bob - lift - tilt * 6];  // anche
    const legs = (pos, a, len, ramp, back) => {
      const kn = add(pos, a[0], len), pw = add(kn, a[1], len - 2);
      pb.capsule(pos[0], pos[1], kn[0], kn[1], back ? 8 : 6.5, 4, ramp);
      pb.capsule(kn[0], kn[1], pw[0], pw[1], 3.8, 3, ramp);
      const toe = add(pw, (a[2] == null ? 90 : a[2]), 5);
      pb.capsule(pw[0], pw[1], toe[0], toe[1], 2.6, 2.2, ramp);
      pb.set(Math.round(toe[0] + 1), Math.round(toe[1] + 1), P.claw);
    };
    // zampe lontane
    legs([hp[0] + 2, hp[1] + 2], p.backB, 18, P.furB, true);
    legs([sh[0] - 2, sh[1] + 4], p.frontB, 17, P.furB, false);
    // coda a frusta
    const t0 = [hp[0] - 6, hp[1] - 2], ta = p.tail || 0;
    const t1 = add(t0, -120 + ta, 12), t2 = add(t1, -100 + ta * 1.5, 12);
    pb.capsule(t0[0], t0[1], t1[0], t1[1], 3, 2, P.fur); pb.capsule(t1[0], t1[1], t2[0], t2[1], 2, 1, P.fur);
    // corpo: torace profondo, vita stretta
    pb.capsule(hp[0], hp[1], sh[0] - 6, sh[1] + 2, 9.5, 12.5, P.fur);
    pb.blob(sh[0] - 4, sh[1] + 3, 12.5, 13.5, P.fur);
    pb.blob(hp[0] + 1, hp[1] + 1, 10.5, 10, P.fur);
    // costole e ventre
    for (let i = 0; i < 4; i++) pb.line(sh[0] - 14 + i * 3, sh[1] + 6, sh[0] - 12 + i * 3, sh[1] + 12, P.fur[0]);
    pb.line(hp[0] + 6, hp[1] + 8, sh[0] - 8, sh[1] + 13, P.belly[1]);
    // cresta ispida sul collo e sulla schiena
    for (let i = 0; i < 9; i++) {
      const x = sh[0] + 4 - i * 4, y = lerp(sh[1] - 10, hp[1] - 8, i / 8);
      pb.line(x, y, x - 3, y - 4 - (i % 2) * 2, P.fur[i % 2 ? 2 : 1]);
    }
    // zampe vicine
    legs([hp[0] - 2, hp[1] + 4], p.backF, 18, P.fur, true);
    // testa
    const nk = [sh[0] + 6, sh[1] - 6];
    const hd = add(nk, 135 + (p.headA || 0), 10);
    pb.capsule(nk[0] - 4, nk[1] + 4, hd[0], hd[1], 8.5, 8.5, P.fur);
    const jawOpen = p.jaw || 0;
    const sn = add(hd, 100 + (p.headA || 0) * 0.5, 15);           // muso
    pb.capsule(hd[0], hd[1], sn[0], sn[1], 7.5, 4.6, P.fur);
    // mascella sotto
    const jw = add(hd, 115 + jawOpen + (p.headA || 0) * 0.5, 14);
    if (jawOpen > 0) {
      pb.poly([[hd[0] + 2, hd[1] + 1], [sn[0], sn[1] + 1], [jw[0], jw[1]], [hd[0], hd[1] + 4]], [P.mouth, P.mouth, P.mouth, P.mouth]);
      pb.capsule(hd[0], hd[1] + 3, jw[0], jw[1], 3.6, 2.4, P.fur);
      pb.line(sn[0] - 1, sn[1] + 1, sn[0] - 1, sn[1] + 4, P.tooth); pb.line(sn[0] - 6, sn[1] + 1, sn[0] - 6, sn[1] + 3, P.tooth);
      pb.line(jw[0] - 1, jw[1] - 1, jw[0] - 1, jw[1] - 4, P.tooth);
      pb.line(hd[0] + 3, hd[1] + 4, jw[0] - 3, jw[1] - 1, P.tongue);
    } else {
      pb.line(hd[0] + 2, hd[1] + 3, sn[0] - 1, sn[1] + 2, P.mouth);
      pb.set(Math.round(sn[0] - 3), Math.round(sn[1] + 3), P.tooth);
    }
    pb.set(Math.round(sn[0] + 1), Math.round(sn[1] - 1), '#000000');   // naso
    // orecchie a punta all'indietro
    pb.poly([[hd[0] - 3, hd[1] - 5], [hd[0] - 14, hd[1] - 12 - (p.ear || 0)], [hd[0] - 1, hd[1] - 1]], P.fur);
    // occhio
    const ex = Math.round(hd[0] + 4), ey = Math.round(hd[1] - 3);
    pb.set(ex, ey, p.glow ? P.eyeHot : P.eye); pb.set(ex + 1, ey, P.eye); pb.set(ex + 1, ey + 1, P.eye); pb.set(ex - 1, ey - 1, P.fur[0]); pb.set(ex + 2, ey - 1, P.fur[0]);
    // collare a borchie
    const cl = [nk[0] - 4, nk[1] + 3];
    pb.capsule(cl[0] - 3, cl[1] - 6, cl[0] + 1, cl[1] + 7, 2.4, 2.4, P.collar);
    for (let i = 0; i < 3; i++) pb.set(Math.round(cl[0] - 2 + i), Math.round(cl[1] - 4 + i * 4), P.stud);
    legs([sh[0] + 1, sh[1] + 5], p.frontF, 17, P.fur, false);
    if (p.smear) smear(pb, [hd[0] - 6, hd[1] + 6], p.smear[0], p.smear[1], 10, 26, ['#ffffff', '#ffd0d8', '#e0384f', '#7c0d24'], 1.2);
    if (p.dead) { for (let i = 0; i < pb.px.length; i++) if (pb.px[i] && pb.px[i] === P.eye) pb.px[i] = P.fur[1]; }
    rimLight(pb, '#c8304e', 0.45);
    selOutline(pb);
    return pb;
  }
  const H_ANIMS = {
    idle: [0, 1, 2, 3].map((k) => ({ bob: k % 2, tilt: 0.3, frontF: [10, -6], frontB: [-4, 6], backF: [-30, 30], backB: [-20, 40], headA: 10 + (k % 2) * 3, jaw: k === 2 ? 8 : 0, tail: Math.sin(k * 1.6) * 10, ear: 1 })),
    // galoppo
    run: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
      const ph = k / 8 * Math.PI * 2, s = Math.sin(ph), c = Math.cos(ph);
      return { bob: Math.round(-Math.abs(c) * 2), tilt: s * 0.5, headA: -s * 6, tail: s * 20, jaw: k % 4 === 0 ? 6 : 0,
        frontF: [45 * s + 10, 45 * s - 20, 90 + s * 20], frontB: [45 * s - 8, 45 * s - 30, 90 + s * 20],
        backF: [-50 * s + 10, -50 * s + 50], backB: [-50 * s - 6, -50 * s + 40] };
    }),
    // balzo col morso: 0-2 si abbassa, 3-4 salta a fauci aperte (4 = morso con scia), 5 chiude, 6-7 atterra
    attack: [
      { bob: 3, tilt: 0.8, headA: 20, jaw: 4, glow: true, tail: -10, frontF: [40, -60], frontB: [30, -50], backF: [-60, 80], backB: [-70, 70] },
      { bob: 6, tilt: 1, headA: 24, jaw: 10, glow: true, tail: -16, frontF: [50, -70], frontB: [40, -60], backF: [-70, 90], backB: [-80, 80], ear: 3 },
      { bob: 7, tilt: 1.1, headA: 26, jaw: 14, glow: true, tail: -20, frontF: [52, -72], frontB: [42, -62], backF: [-72, 92], backB: [-82, 82], ear: 4 },
      { lift: 14, hx: 6, tilt: -0.6, headA: -10, jaw: 22, glow: true, tail: 30, frontF: [110, 120], frontB: [100, 110], backF: [-110, -80], backB: [-120, -90], ear: 4 },
      { lift: 10, hx: 10, tilt: -0.2, headA: -4, jaw: 26, glow: true, tail: 26, frontF: [120, 130], frontB: [110, 120], backF: [-100, -70], backB: [-110, -80], smear: [200, 100] },
      { lift: 4, hx: 10, tilt: 0.4, headA: 10, jaw: 2, tail: 10, frontF: [60, 20], frontB: [50, 10], backF: [-60, -20], backB: [-70, -30] },
      { bob: 2, hx: 8, tilt: 0.5, headA: 12, jaw: 0, tail: 0, frontF: [30, -10], frontB: [20, -20], backF: [-40, 40], backB: [-50, 30] },
      { bob: 1, hx: 4, tilt: 0.3, headA: 8, jaw: 4, tail: -6, frontF: [14, -6], frontB: [0, 6], backF: [-34, 34], backB: [-24, 40] },
    ],
    hurt: [
      { bob: 1, hx: -4, tilt: -0.6, headA: -30, jaw: 16, tail: 30, frontF: [-10, 10], frontB: [-20, 0], backF: [-20, 30], backB: [-10, 40], ear: 4 },
      { bob: 2, hx: -6, tilt: -0.8, headA: -36, jaw: 18, tail: 36, frontF: [-20, 0], frontB: [-30, -10], backF: [-14, 30], backB: [-4, 40], ear: 5 },
      { bob: 1, hx: -2, tilt: 0, headA: 0, jaw: 6, tail: 10, frontF: [10, -6], frontB: [0, 4], backF: [-30, 30], backB: [-20, 40] },
    ],
    // morte: guaisce, si accascia su un fianco
    death: [
      { bob: 2, hx: -4, tilt: -0.8, headA: -40, jaw: 20, tail: 30, frontF: [-30, 0], frontB: [-40, -10], backF: [-20, 30], backB: [-10, 40], ear: 5 },
      { bob: 8, hx: -4, tilt: -0.3, headA: -20, jaw: 14, tail: 20, frontF: [20, -60], frontB: [10, -70], backF: [-60, 70], backB: [-50, 80] },
      { bob: 16, hx: -2, tilt: 0.4, headA: 20, jaw: 8, tail: 10, frontF: [80, 90], frontB: [70, 80], backF: [-80, -90], backB: [-90, -100] },
      { bob: 22, hx: 0, tilt: 0.8, headA: 36, jaw: 4, tail: 0, dead: true, frontF: [90, 95], frontB: [85, 90], backF: [-90, -95], backB: [-95, -100] },
      { bob: 24, hx: 0, tilt: 0.9, headA: 40, jaw: 2, tail: -4, dead: true, frontF: [92, 96], frontB: [88, 92], backF: [-92, -96], backB: [-96, -100] },
    ],
  };

  // ======================= PIPISTRELLO =======================
  // Pipistrello vampiro grande come un gatto: ali membranose viola scuro con
  // le dita in vista, orecchie lunghe, occhi rossi, zanne. Tela 96×96, il
  // punto a terra (ombra) è al pixel (48,92): vola circa 40 pixel più su.
  const TP = {
    body: ['#1a1024', '#33224a', '#4f3870', '#6e5294'],
    wing: ['#120a1c', '#2a1a40', '#40285e', '#5a3d7a'],
    bone: '#7a5a9e', eye: '#ff2a3d', eyeHot: '#ffd0d4', fang: '#ffffff', mouth: '#2a0710', ear: '#8a5a7a',
  };
  function bat(p) {
    const P = TP, pb = new PB(96, 96, 1);
    const cx = 48 + (p.hx || 0), cy = 44 + (p.dy || 0);
    const wing = (side, up, fold) => {
      // ala: tre dita che partono dalla spalla, membrana tra le dita
      const sh = [cx + side * 4, cy - 2];
      const el = [sh[0] + side * (10 - fold * 4), sh[1] - up * 8 - 2];
      const tips = [0, 1, 2].map((i) => [el[0] + side * (16 - i * 3 - fold * 8), el[1] - up * (10 - i * 5) + i * 8 + fold * 6]);
      const pts = [sh, el, ...tips, [sh[0] + side * 3, sh[1] + 8]];
      const ramp = side > 0 ? P.wing : P.wing.map((c, i) => P.wing[Math.max(0, i - 1)]);
      pb.poly(pts, ramp);
      for (const t of tips) pb.line(el[0], el[1], t[0], t[1], P.bone);
      pb.line(sh[0], sh[1], el[0], el[1], P.bone);
      // bordo frastagliato della membrana
      for (let i = 0; i < 2; i++) {
        const a = tips[i], b = tips[i + 1], m = [(a[0] + b[0]) / 2 - side, (a[1] + b[1]) / 2 - 2];
        pb.set(Math.round(m[0]), Math.round(m[1]), null);
      }
    };
    wing(-1, p.up, p.fold || 0);
    pb.blob(cx, cy + 2, 6, 8, P.body);
    pb.blob(cx + 1, cy - 7, 5, 5, P.body);
    // orecchie
    pb.poly([[cx - 2, cy - 10], [cx - 5, cy - 19], [cx + 1, cy - 11]], P.body);
    pb.poly([[cx + 2, cy - 10], [cx + 5, cy - 19], [cx + 5, cy - 9]], P.body);
    pb.set(Math.round(cx - 3), Math.round(cy - 14), P.ear); pb.set(Math.round(cx + 4), Math.round(cy - 14), P.ear);
    // occhi, zanne
    pb.set(Math.round(cx - 1), Math.round(cy - 7), p.glow ? P.eyeHot : P.eye); pb.set(Math.round(cx + 3), Math.round(cy - 7), P.eye);
    pb.line(cx, cy - 4, cx + 3, cy - 4, P.mouth);
    pb.set(Math.round(cx), Math.round(cy - 3), P.fang); pb.set(Math.round(cx + 3), Math.round(cy - 3), P.fang);
    // zampette
    pb.line(cx - 2, cy + 9, cx - 3, cy + 12, P.bone); pb.line(cx + 2, cy + 9, cx + 3, cy + 12, P.bone);
    wing(1, p.up, p.fold || 0);
    if (p.dead) for (let i = 0; i < pb.px.length; i++) if (pb.px[i] === P.eye) pb.px[i] = P.body[0];
    rimLight(pb, '#c8304e', 0.4);
    selOutline(pb);
    return pb;
  }
  const T_ANIMS = {
    // battito d'ali: su, metà, giù, chiuse, giù, metà
    fly: [1, 0.5, -0.4, -0.9, -0.4, 0.5].map((up, k) => ({ up, fold: up < -0.6 ? 0.6 : 0, dy: Math.round(-up * 2), glow: k === 0 })),
    hurt: [{ up: 1.2, fold: 0.2, hx: -3, dy: -2, glow: true }, { up: 0.8, fold: 0.6, hx: -4, dy: 0 }],
    death: [
      { up: 1.3, fold: 0.3, hx: -3, dy: 0, glow: true }, { up: 0.6, fold: 0.8, hx: -2, dy: 10 },
      { up: -0.3, fold: 1, hx: -1, dy: 24, dead: true }, { up: -0.8, fold: 1.1, hx: 0, dy: 38, dead: true },
    ],
  };

  RG.ENEMY_GEN = {
    zombie: { frameW: 160, frameH: 144, pivot: { x: 70, y: 134 }, anims: Z_ANIMS, draw: zDraw },
    butler: { frameW: 160, frameH: 144, pivot: { x: 70, y: 134 }, anims: B_ANIMS, draw: bDraw },
    hound: { frameW: HFW, frameH: HFH, pivot: { x: HFX, y: HFY }, anims: H_ANIMS, draw: hound },
    bat: { frameW: 96, frameH: 96, pivot: { x: 48, y: 92 }, anims: T_ANIMS, draw: bat },
  };
})(window.RG);
