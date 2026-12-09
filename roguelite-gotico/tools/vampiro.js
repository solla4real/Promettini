// Generatore dei fotogrammi del Vampiro (nemico base), in pixel art.
// Si usa da tools/genera-vampiro.html: disegna ogni fotogramma con il
// motore di js/pixelart.js e lo salva come PNG in assets/sprites/vampire/.
// I PNG si possono poi ritoccare (o rifare da zero) a mano: il gioco legge
// solo i PNG, non questo file.
//
// Personaggio originale: vampiro nobile del borgo, alto e magro, ingobbito;
// pelle lavanda pallida, capelli neri pettinati all'indietro con la punta
// sulla fronte, orecchie a punta, occhi rossi; mantello nero a collo alto
// con fodera cremisi strappata in fondo; giacca a coda prugna con bottoni
// d'argento, cravatta bianca con spilla rossa; mani lunghe con artigli neri.
// Tela 160×144, piedi al pixel (70,134), guarda a destra.
(function (RG) {
  'use strict';
  const { PB } = RG.px;
  const FW = 160, FH = 144, FX = 70, FY = 134;
  const rad = (d) => d * Math.PI / 180;
  const add = (p, a, l) => [p[0] + Math.sin(rad(a)) * l, p[1] + Math.cos(rad(a)) * l];   // 0° = giù, + = avanti
  const lerp = (a, b, t) => a + (b - a) * t;

  const P = {
    skin: ['#6f5f86', '#a596bd', '#cfc3df', '#efe8f7'],
    skinB: ['#4f4363', '#6f5f86', '#a596bd', '#cfc3df'],
    hair: ['#07060c', '#15121f', '#2a2540', '#463f66'],
    coat: ['#1f0f2a', '#3a1d4c', '#56306c', '#77498f'],
    coatB: ['#150a1d', '#25132f', '#3a1d4c', '#56306c'],
    cape: ['#06050a', '#110e18', '#1f1a2b', '#34294a'],
    lining: ['#4a0614', '#7c0d24', '#b3172f', '#e0384f'],
    pants: ['#0b0a10', '#17151f', '#26232f', '#3a3646'],
    pantsB: ['#07060a', '#0f0e15', '#17151f', '#26232f'],
    shoe: ['#050407', '#121016', '#24202c', '#3e3848'],
    cravat: ['#8e8aa0', '#d6d2e2', '#f3f0fa', '#ffffff'],
    silver: '#d8d6e6', claw: '#0d0a12', clawTip: '#e8e4f4',
    eye: '#ff2a3d', eyeHot: '#ffd0d4', mouth: '#2a0710', fang: '#ffffff', tongue: '#9c1a30',
    rim: '#d1304e',
  };

  // Una posa. Tutti gli angoli in gradi (0 = giù, positivo = in avanti).
  //   lean busto, bob alza/abbassa l'anca, hx sposta l'anca in avanti
  //   legF/legB [coscia, stinco], armF/armB [braccio, avambraccio]
  //   flow quanto il mantello vola indietro, wave fase delle onde
  //   head inclinazione testa, mouth 'shut'|'grin'|'open'|'scream', glow occhi accesi
  //   handF/handB 'claw'|'spread'|'fist', smear arco degli artigli (fotogramma del colpo)
  function draw(p) {
    const pb = new PB(FW, FH, 1);
    const hip = [FX + (p.hx || 0), FY - 50 + (p.bob || 0)];
    const lean = p.lean || 0;
    const neck = add(hip, 180 - lean, 40);
    const flow = p.flow || 0, wave = p.wave || 0;
    const back = -1;          // il mantello va dietro (a sinistra)

    // ---- mantello (dietro a tutto): esterno nero, fodera cremisi, orlo strappato ----
    const shL = [neck[0] - 7, neck[1] + 2], shR = [neck[0] + 5, neck[1] + 3];
    const hemY = FY - 10 + (p.bob || 0) * 0.5;
    const hem = [];
    const N = 7;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = lerp(hip[0] + 10, hip[0] - 26 - flow * 2.2, t) + Math.sin(wave + t * 5) * 1.5;
      const y = lerp(hemY - 4, hemY - 6 - flow * 1.4, t) + Math.sin(wave * 1.3 + t * 9) * 2 + (i % 2 ? -5 : 0);
      hem.push([x, y]);
    }
    const capeOut = [shR, [neck[0] + 2, neck[1] - 2], shL, [shL[0] - 6 - flow * 0.4, shL[1] + 14], ...hem.slice().reverse()];
    pb.poly(capeOut, P.cape, { shade: (x, y, c) => ((Math.floor(x + y * 0.15 + wave * 2) % 9) === 0 ? P.cape[0] : c) });
    // fodera: visibile sul lato posteriore, dove il mantello si apre
    const lin = [[shL[0] - 2, shL[1] + 6], [shL[0] - 7 - flow * 0.5, shL[1] + 16], ...hem.slice(Math.floor(N / 2)).map(([x, y]) => [x + 2, y - 2]).reverse(),
      [hem[Math.floor(N / 2)][0], hem[Math.floor(N / 2)][1] - 6], [hip[0] - 6, hip[1] - 6]];
    pb.poly(lin.reverse(), P.lining, { shade: (x, y, c) => ((Math.floor(x * 0.7 - y * 0.2 + wave * 3) % 7) === 0 ? P.lining[0] : c) });

    // ---- braccio dietro ----
    arm(p.armB, [neck[0] - 3, neck[1] + 5], P.coatB, P.skinB, p.handB || 'claw', true);

    // ---- gamba dietro, code della giacca, gamba davanti ----
    leg(p.legB, -2, P.pantsB, true);
    const tail = [[hip[0] - 8, hip[1] - 6], [hip[0] + 7, hip[1] - 6], [hip[0] + 3, hip[1] + 8],
      [hip[0] - 4 - flow * 0.8, hip[1] + 22 + Math.sin(wave) * 1.5], [hip[0] - 11 - flow * 1.2, hip[1] + 17]];
    pb.poly(tail, P.coatB);
    leg(p.legF, 2, P.pants, false);

    // ---- busto: giacca a coda, panciotto, bottoni ----
    const chest = add(hip, 180 - lean, 23);
    pb.capsule(hip[0], hip[1] - 3, chest[0], chest[1], 8.5, 11, P.coat);
    pb.capsule(chest[0], chest[1], neck[0], neck[1] + 4, 11, 8, P.coat);
    // panciotto rosso scuro sul davanti, tra i risvolti
    { const a = add(hip, 180 - lean, 4), b2 = add(hip, 180 - lean, 34);
      pb.poly([[a[0] + 3, a[1]], [a[0] + 8, a[1] - 1], [b2[0] + 8, b2[1]], [b2[0] + 4, b2[1] + 1]], P.lining); }
    pb.poly([[hip[0] - 8, hip[1] - 5], [hip[0] + 8, hip[1] - 5], [hip[0] + 9, hip[1] + 4], [hip[0] - 8, hip[1] + 4]], P.coat);
    // risvolto chiaro sul davanti e bottoni d'argento
    for (let k = 0; k < 4; k++) {
      const b = add(hip, 180 - lean, 6 + k * 6);
      pb.set(Math.round(b[0] + 6), Math.round(b[1]), P.silver);
    }
    const lap = add(neck, lean - 0, 9);
    pb.line(neck[0] + 3, neck[1] + 3, lap[0] + 5, lap[1] + 3, P.coat[3]);
    pb.line(neck[0] + 4, neck[1] + 3, lap[0] + 6, lap[1] + 3, P.coat[2]);
    // cravatta bianca con spilla rossa
    pb.poly([[neck[0] + 1, neck[1] + 1], [neck[0] + 7, neck[1] + 1], [neck[0] + 6, neck[1] + 9], [neck[0] + 3, neck[1] + 11], [neck[0] + 1, neck[1] + 7]], P.cravat);
    pb.set(Math.round(neck[0] + 4), Math.round(neck[1] + 4), P.lining[2]); pb.set(Math.round(neck[0] + 4), Math.round(neck[1] + 5), P.lining[1]);
    // collo alto del mantello, ai due lati della testa
    pb.poly([[neck[0] - 9, neck[1] - 13], [neck[0] - 2, neck[1] + 2], [neck[0] - 8, neck[1] + 4], [neck[0] - 12, neck[1] - 4]], P.lining);
    pb.poly([[neck[0] - 10, neck[1] - 12], [neck[0] - 12, neck[1] - 3], [neck[0] - 13, neck[1] - 6]], P.cape);

    // ---- testa ----
    head(add(neck, 180 - lean - (p.head || 0), 12), p);

    // collo alto davanti
    pb.poly([[neck[0] + 9, neck[1] - 7], [neck[0] + 8, neck[1] + 3], [neck[0] + 5, neck[1] + 2]], P.lining);

    // ---- scia degli artigli (smear): arco pieno dietro il braccio che cala ----
    if (p.smear) {
      const sh = [neck[0] + 4, neck[1] + 6], [a0, a1] = p.smear, R0 = 14, R1 = 40;
      for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
        const dx = x + 0.5 - sh[0], dy = y + 0.5 - sh[1], r = Math.hypot(dx, dy);
        if (r < R0 || r > R1) continue;
        let ang = Math.atan2(dx, dy) * 180 / Math.PI; if (ang < 0) ang += 360;
        const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
        if (ang < lo || ang > hi) continue;
        const t = (ang - a1) / (a0 - a1);            // 0 = vicino alla mano, 1 = coda
        const edge = (r - R0) / (R1 - R0);
        const w = 1 - t * (p.smearFade ? 1.6 : 1.1);  // la coda si assottiglia
        if (edge < 1 - w || w <= 0) continue;
        const c = t < 0.15 ? '#ffffff' : t < 0.4 ? (edge > 0.8 ? '#ffd0d8' : P.lining[3]) : t < 0.7 ? P.lining[2] : P.lining[1];
        // tre solchi degli artigli
        if (t > 0.2 && (Math.floor(r) % 6 === 0)) continue;
        pb.set(x, y, c);
      }
    }
    // ---- braccio davanti ----
    arm(p.armF, [neck[0] + 4, neck[1] + 6], P.coat, P.skin, p.handF || 'claw', false);

    // ---- rifiniture: luce rossa sul retro, contorno colorato ----
    rimLight(pb);
    selOutline(pb);
    return pb;

    function leg(a, side, ramp, isBack) {
      const h0 = [hip[0] + side, hip[1] + 2];
      const kn = add(h0, a[0], 24), an = add(kn, a[1], 23);
      pb.capsule(h0[0], h0[1], kn[0], kn[1], 6, 4.8, ramp);
      pb.capsule(kn[0], kn[1], an[0], an[1], 4.8, 3.8, ramp);
      // scarpa a punta
      const toe = add(an, 90 + (a[1] - a[0]) * 0.2, 9);
      pb.poly([[an[0] - 3, an[1] - 2], [an[0] + 2, an[1] - 3], [toe[0], toe[1] - 1], [toe[0] + 1, toe[1] + 1], [an[0] - 3, an[1] + 2]], isBack ? P.pantsB : P.shoe);
      pb.set(Math.round(toe[0] - 2), Math.round(toe[1] - 1), P.shoe[3]);
    }

    function arm(a, sh, coat, skin, hand, isBack) {
      const el = add(sh, a[0], 17), wr = add(el, a[1], 16);
      pb.capsule(sh[0], sh[1], el[0], el[1], 5.4, 4.4, coat);
      pb.capsule(el[0], el[1], wr[0], wr[1], 4.4, 3.6, coat);
      // polsino a sbuffo chiaro
      pb.blob(wr[0], wr[1], 3.2, 3.2, P.cravat);
      const dirA = a[1];
      const palm = add(wr, dirA, 4);
      pb.blob(palm[0], palm[1], 3.2, 3.6, skin);
      // dita lunghe con artigli
      const spread = hand === 'spread' ? 26 : hand === 'fist' ? 6 : 15;
      const len = hand === 'fist' ? 3 : 7;
      for (let f = -1; f <= 1; f++) {
        const ang = dirA + f * spread + (hand === 'claw' ? 18 : 0);
        const k1 = add(palm, ang, 3), k2 = add(k1, ang + (hand === 'claw' ? 22 : 8), len);
        pb.line(k1[0], k1[1], k2[0], k2[1], skin[1]);
        const c1 = add(k2, ang + (hand === 'claw' ? 40 : 14), 3.5);
        pb.line(k2[0], k2[1], c1[0], c1[1], P.claw);
        pb.set(Math.round(c1[0]), Math.round(c1[1]), isBack ? P.claw : P.clawTip);
      }
      if (p.glowHand && !isBack) {
        for (let i = 0; i < 6; i++) {
          const q = add(palm, dirA + (i - 2.5) * 22, 7 + (i % 2) * 2);
          pb.set(Math.round(q[0]), Math.round(q[1]), i % 2 ? P.lining[3] : P.eyeHot);
        }
      }
    }

    function head(c, p) {
      const [hx, hy] = c;
      const tilt = p.head || 0;
      // nuca e cranio
      pb.blob(hx - 1, hy - 1, 9, 10.5, P.skin);
      // mascella affilata in avanti
      const jaw = [[hx - 4, hy + 3], [hx + 7, hy + 1], [hx + 8, hy + 5], [hx + 4, hy + 9.5], [hx - 1, hy + 9], [hx - 5, hy + 6]];
      pb.poly(jaw, P.skin);
      // naso aquilino
      pb.poly([[hx + 6, hy - 3], [hx + 10, hy + 2], [hx + 7, hy + 3]], P.skin);
      // orecchio a punta (lato vicino, verso la nuca)
      pb.poly([[hx - 4, hy - 1], [hx - 11, hy - 7], [hx - 3, hy + 3]], P.skinB);
      pb.line(hx - 5, hy, hx - 9, hy - 5, P.skinB[0]);
      // capelli all'indietro con la punta sulla fronte
      const hair = [[hx + 6, hy - 6], [hx + 3, hy - 3], [hx + 1, hy - 6], [hx - 3, hy - 4], [hx - 7, hy - 1], [hx - 11, hy - 2],
        [hx - 12, hy - 8], [hx - 9, hy - 12], [hx - 3, hy - 13], [hx + 3, hy - 12], [hx + 7, hy - 9]];
      pb.poly(hair, P.hair, { shade: (x, y, c) => ((x - y) % 5 === 0 ? P.hair[0] : c) });
      pb.line(hx - 10, hy - 3, hx - 13, hy + 2, P.hair[1]);       // ciuffo dietro
      pb.line(hx + 4, hy - 11, hx - 6, hy - 11, P.hair[3]);       // riflesso
      // occhiaie e occhio rosso
      pb.line(hx + 1, hy - 1, hx + 5, hy - 2, P.skinB[0]);
      const ex = Math.round(hx + 3), ey = Math.round(hy);
      pb.set(ex, ey, p.glow ? P.eyeHot : P.eye); pb.set(ex + 1, ey, P.eye); pb.set(ex + 1, ey - 1, P.mouth);
      pb.set(ex - 1, ey - 1, P.hair[0]); pb.set(ex, ey - 1, P.hair[0]); pb.set(ex + 2, ey - 2, P.hair[0]);   // sopracciglio aggrottato
      // zigomo scavato
      pb.line(hx + 1, hy + 3, hx + 4, hy + 4, P.skin[0]);
      // bocca
      const m = p.mouth || 'shut', mx = Math.round(hx + 5), my = Math.round(hy + 6);
      if (m === 'shut') { pb.line(mx - 2, my, mx + 2, my, P.mouth); pb.set(mx + 1, my + 1, P.fang); }
      else if (m === 'grin') { pb.line(mx - 3, my, mx + 2, my - 1, P.mouth); pb.set(mx, my + 1, P.fang); pb.set(mx + 2, my, P.fang); }
      else {
        const o = m === 'scream' ? 4 : 3;
        for (let y = 0; y < o; y++) pb.line(mx - 2, my - 1 + y, mx + 2, my - 1 + y, P.mouth);
        if (o > 3) pb.line(mx - 1, my + 2, mx + 1, my + 2, P.tongue);
        pb.set(mx, my - 1, P.fang); pb.set(mx + 2, my - 1, P.fang); pb.set(mx, my, P.fang); pb.set(mx + 1, my + o - 2, P.fang);
      }
      if (p.glow) { pb.set(ex + 2, ey, P.eye); pb.set(ex + 3, ey - 1, P.lining[2]); }
      void tilt;
    }
  }

  // Luce rossa di contorno sul lato posteriore (la luna di sangue dietro):
  // i pixel con il vuoto a sinistra diventano più rossi.
  function rimLight(pb) {
    const set = [];
    for (let y = 0; y < pb.h; y++)
      for (let x = 1; x < pb.w; x++) {
        const c = pb.get(x, y);
        if (!c || pb.get(x - 1, y)) continue;
        set.push([x, y, mix(c, P.rim, 0.55)]);
        const c2 = pb.get(x + 1, y);
        if (c2) set.push([x + 1, y, mix(c2, P.rim, 0.25)]);
      }
    for (const [x, y, c] of set) pb.set(x, y, c);
  }
  // Contorno "selettivo": più scuro del colore vicino, non nero pieno.
  function selOutline(pb) {
    const add = [];
    for (let y = 0; y < pb.h; y++)
      for (let x = 0; x < pb.w; x++) {
        if (pb.get(x, y)) continue;
        const n = pb.get(x - 1, y) || pb.get(x + 1, y) || pb.get(x, y - 1) || pb.get(x, y + 1);
        if (n) add.push([x, y, mix(n, '#05030a', 0.8)]);
      }
    for (const [x, y, c] of add) pb.set(x, y, c);
  }
  function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function mix(a, b, t) {
    const A = hex(a), B = hex(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }

  // ---------- le animazioni ----------
  // Ogni voce: lista di pose, una per fotogramma.
  function walk() {
    // passo felpato e ingobbito, braccia a penzoloni con gli artigli avanti
    return [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
      const ph = k / 8 * Math.PI * 2, s = Math.sin(ph), c = Math.cos(ph);
      return { lean: 24, hx: 2, bob: Math.round(-Math.abs(c) * 2) + 1, flow: 5 + Math.abs(s) * 3, wave: k * 0.8,
        legF: [s * 26 + 2, s * 26 - 14 + Math.max(0, -c) * 20], legB: [-s * 26 + 2, -s * 26 - 14 + Math.max(0, c) * 20],
        armF: [62 - s * 10, 128 - s * 8], armB: [-18 + s * 22, 20 + s * 18], mouth: k % 4 === 1 ? 'grin' : 'shut', head: -8 };
    });
  }
  function idle() {
    return [0, 1, 2, 3, 4, 5].map((k) => {
      const s = Math.sin(k / 6 * Math.PI * 2);
      return { lean: 18, bob: s > 0.3 ? 1 : 0, flow: 2 + s, wave: k * 1.05, legF: [14, -4], legB: [-12, 6],
        armF: [55 + s * 3, 120 + s * 5], armB: [-10 - s * 2, 15], mouth: k === 3 ? 'grin' : 'shut', head: -6 };
    });
  }
  // artigliata: preavviso (si raccoglie, braccio indietro, occhi accesi),
  // colpo (balzo in avanti con l'arco degli artigli), recupero
  function attack() {
    // fotogrammi 0-3 preavviso, 4 colpo (smear), 5-6 seguito, 7-9 recupero
    const crouch = { legF: [42, -14], legB: [-34, 14] };
    const lunge = { legF: [56, 12], legB: [-50, 4] };
    return [
      { lean: 10, bob: 2, flow: 3, wave: 0, legF: [24, -8], legB: [-20, 10], armF: [70, 150], armB: [-10, 20], mouth: 'grin', head: -4 },
      { lean: -2, bob: 4, hx: -2, flow: 2, wave: 0.6, ...crouch, armF: [140, 190], armB: [-30, 0], mouth: 'open', glow: true, head: 6, handF: 'spread' },
      { lean: -8, bob: 5, hx: -4, flow: 1, wave: 1.2, ...crouch, armF: [165, 215], armB: [-40, -10], mouth: 'open', glow: true, glowHand: true, head: 10, handF: 'spread' },
      { lean: -10, bob: 5, hx: -4, flow: 1, wave: 1.6, ...crouch, armF: [170, 222], armB: [-44, -14], mouth: 'scream', glow: true, glowHand: true, head: 12, handF: 'spread' },
      // colpo: il braccio cala in avanti, la scia degli artigli disegna l'arco
      { lean: 30, bob: 3, hx: 8, flow: 10, wave: 2.2, ...lunge, armF: [105, 95], armB: [-40, -10], mouth: 'scream', glow: true, handF: 'spread', head: -8, smear: [200, 85] },
      { lean: 36, bob: 4, hx: 10, flow: 12, wave: 2.8, ...lunge, armF: [70, 50], armB: [-46, -16], mouth: 'open', glow: true, handF: 'claw', head: -10, smear: [150, 40], smearFade: 1 },
      { lean: 38, bob: 4, hx: 10, flow: 10, wave: 3.4, ...lunge, armF: [40, 20], armB: [-40, -10], mouth: 'open', handF: 'claw', head: -10 },
      // recupero
      { lean: 30, bob: 3, hx: 7, flow: 7, wave: 4.0, legF: [44, 0], legB: [-40, 10], armF: [40, 60], armB: [-20, 10], mouth: 'grin', head: -8 },
      { lean: 26, bob: 2, hx: 4, flow: 5, wave: 4.6, legF: [30, -6], legB: [-28, 10], armF: [50, 100], armB: [-18, 15], mouth: 'grin', head: -8 },
      { lean: 24, bob: 1, hx: 2, flow: 4, wave: 5.2, legF: [20, -8], legB: [-18, 8], armF: [58, 122], armB: [-14, 18], mouth: 'shut', head: -8 },
    ];
  }
  function hurt() {
    return [
      { lean: -18, bob: 2, hx: -5, flow: 9, wave: 0, legF: [26, -6], legB: [-8, 4], armF: [-20, 10], armB: [-40, -10], mouth: 'scream', head: 16, handF: 'spread' },
      { lean: -24, bob: 3, hx: -7, flow: 12, wave: 0.8, legF: [30, -4], legB: [-4, 6], armF: [-40, -10], armB: [-60, -30], mouth: 'scream', head: 22, handF: 'spread' },
      { lean: -6, bob: 2, hx: -3, flow: 7, wave: 1.6, legF: [22, -6], legB: [-12, 6], armF: [10, 40], armB: [-10, 20], mouth: 'open', head: 6 },
    ];
  }
  function death() {
    // colpito in pieno, barcolla all'indietro, cade in ginocchio, si accascia
    // (poi il gioco lo sbriciola in cenere)
    return [
      { lean: -24, bob: 3, hx: -6, flow: 12, wave: 0, legF: [28, -4], legB: [-6, 6], armF: [-40, -10], armB: [-60, -30], mouth: 'scream', glow: true, head: 24, handF: 'spread' },
      { lean: -28, bob: 6, hx: -8, flow: 10, wave: 0.7, legF: [40, -30], legB: [-10, 20], armF: [-30, 0], armB: [-50, -20], mouth: 'scream', glow: true, head: 28, handF: 'spread' },
      { lean: -6, bob: 14, hx: -5, flow: 6, wave: 1.4, legF: [80, -40], legB: [-20, 70], armF: [10, 20], armB: [-10, 10], mouth: 'open', head: 18, handF: 'spread' },
      { lean: 18, bob: 20, hx: -2, flow: 3, wave: 2.0, legF: [92, -20], legB: [-10, 88], armF: [20, 10], armB: [5, 0], mouth: 'open', head: 26, handF: 'claw' },
      { lean: 34, bob: 23, hx: 0, flow: 1, wave: 2.4, legF: [92, -10], legB: [-6, 90], armF: [30, 20], armB: [10, 5], mouth: 'shut', head: 34, handF: 'claw' },
    ];
  }

  RG.VAMPIRE_GEN = {
    frameW: FW, frameH: FH, pivot: { x: FX, y: FY },
    anims: { idle: idle(), walk: walk(), attack: attack(), hurt: hurt(), death: death() },
    draw,
  };
})(window.RG);
