// Sprite in pixel art generati dal codice con js/pixelart.js.
// I personaggi sono "manichini" a ossa: per ogni fotogramma si danno gli
// angoli di braccia, gambe e busto, e gli arti si disegnano come capsule
// con luce e ombra. Teste e dettagli sono griglie disegnate a mano.
// Le figure guardano a destra: il renderer le specchia.
// 1 pixel dello sprite = RG.SPRITE_SCALE pixel del mondo.
// Personaggi originali: nessun personaggio di opere esistenti.
(function (RG) {
  'use strict';
  RG.SPRITE_SCALE = 1.5;
  const { PB, OUTLINE } = RG.px;

  const W = 56, H = 60, ROOT_X = 26, ROOT_Y = 57;   // tela di ogni fotogramma e punto dei piedi
  const rad = (d) => d * Math.PI / 180;
  const dir = (a) => [Math.sin(rad(a)), Math.cos(rad(a))];    // 0° = giù, positivo = in avanti
  const add = (p, a, l) => { const d = dir(a); return [p[0] + d[0] * l, p[1] + d[1] * l]; };

  // ---------- palette (ombra, base, luce, riflesso) ----------
  const R = {
    skin: ['#a3603f', '#d98e64', '#f2b98d', '#ffdcb8'],
    skinB: ['#7a4330', '#a3603f', '#d98e64', '#f2b98d'],
    coat: ['#1b2a63', '#2b46a3', '#4068d0', '#77a0f0'],
    coatB: ['#121c45', '#1b2a63', '#2b46a3', '#4068d0'],
    pants: ['#15121e', '#24202f', '#363148', '#4f4966'],
    pantsB: ['#0e0c15', '#15121e', '#24202f', '#363148'],
    boot: ['#3a2213', '#5e3a1f', '#8a5a32', '#b9844f'],
    bootB: ['#28170d', '#3a2213', '#5e3a1f', '#8a5a32'],
    glove: ['#4a2b18', '#6e4226', '#97653d', '#c08b58'],
    gloveB: ['#331d10', '#4a2b18', '#6e4226', '#97653d'],
    scarf: ['#8f8aa6', '#d4d0e4', '#f5f1e6', '#ffffff'],
    shirt: ['#b8ab92', '#e0d6bf', '#f4ecd8', '#fffaf0'],
    gold: ['#7a4f10', '#b07a1d', '#f2c14e', '#fff0a8'],
    hair: ['#1f110a', '#3b2418', '#5e3a24', '#8f5c38'],
  };

  // ---------- testa di Edmund: castano, ciocca sulla fronte, sguardo deciso ----------
  // 1-4 capelli (scuro→chiaro), s/S/t pelle (base/ombra/luce), k pupilla, w bianco occhio, m bocca, b sopracciglio
  const HEAD_PAL = {
    1: R.hair[0], 2: R.hair[1], 3: R.hair[2], 4: R.hair[3],
    s: R.skin[1], S: R.skin[0], t: R.skin[2], k: '#1c1024', w: '#f4f0fa', m: '#7a3a2a', b: '#24140c',
  };
  const HEAD = {
    normal: [
      '......2.23......',
      '....222333322...',
      '..22234344433...',
      '.2223443444433..',
      '22223333344433..',
      '122233s3s334s32.',
      '1222stbbtsbbbt..',
      '1222SsswkstwkS..',
      '1222Sssssstsst..',
      '.122Sssssttsss..',
      '.112.Sssssss....',
      '..12.SssmmmS....',
      '..1...SsssS.....',
      '.......SSS......',
    ],
    hurt: [
      '......2.23......',
      '....222333322...',
      '..22234344433...',
      '.2223443444433..',
      '22223333344433..',
      '122233s3s334s32.',
      '1222stbbtsbbbt..',
      '1222SsskkstkkS..',
      '1222Sssssstsst..',
      '.122Sssssttsss..',
      '.112.Sssssss....',
      '..12.SsmwwmS....',
      '..1...SsssS.....',
      '.......SSS......',
    ],
    shout: [
      '......2.23......',
      '....222333322...',
      '..22234344433...',
      '.2223443444433..',
      '22223333344433..',
      '122233s3s334s32.',
      '1222sbbbtsbbbb..',
      '1222SsswkstwkS..',
      '1222Sssssstsst..',
      '.122Sssssttsss..',
      '.112.Sssssss....',
      '..12.SssmmmmS...',
      '..1...SsmmS.....',
      '.......SSS......',
    ],
  };

  // ---------- Edmund ----------
  // Una posa: hip = anca (relativa ai piedi), lean = inclinazione del busto,
  // gambe e braccia come [angolo segmento alto, angolo segmento basso] in gradi.
  function drawEdmund(p) {
    const pb = new PB(W, H);
    const hip = [ROOT_X + (p.hx || 0), ROOT_Y + (p.hy || -19) - 2];
    const lean = p.lean || 0;
    const neck = add(hip, 180 - lean, 13);         // il busto sale
    const tw = p.twist || 0;                        // spalla dietro portata avanti (gancio incrociato)
    const shF = [neck[0] + 3 - tw * 0.3, neck[1] + 3], shB = [neck[0] - 3.5 + tw, neck[1] + 2.5];
    const flow = p.flow || 0;                        // quanto svolazzano sciarpa e cappotto
    const wave = p.wave || 0;

    // sciarpa dietro la schiena
    const st = [neck[0] - 2, neck[1] + 1];
    const tail = [
      [st[0], st[1] - 1], [st[0] - 5 - flow * 0.4, st[1] + 1 + Math.sin(wave) * 1.5],
      [st[0] - 9 - flow * 0.9, st[1] + 3 + Math.sin(wave + 1) * 2], [st[0] - 8 - flow * 0.8, st[1] + 6 + Math.sin(wave + 1.4) * 2],
      [st[0] - 4 - flow * 0.3, st[1] + 4], [st[0] + 1, st[1] + 4],
    ];
    const tail2 = [
      [st[0] - 1, st[1] + 2], [st[0] - 5 - flow * 0.5, st[1] + 6 + Math.sin(wave + 2) * 1.5],
      [st[0] - 8 - flow * 0.7, st[1] + 10 + Math.sin(wave + 2.5) * 2], [st[0] - 5 - flow * 0.4, st[1] + 9], [st[0] + 1, st[1] + 5],
    ];
    pb.poly(tail2, [R.scarf[0], R.scarf[0], R.scarf[1], R.scarf[2]]);
    pb.poly(tail, R.scarf);

    // braccio dietro (davanti al busto se sta tirando il gancio)
    const elB = add(shB, p.armB[0], 7.5), haB = add(elB, p.armB[1], 7);
    const backArm = () => {
      pb.capsule(shB[0], shB[1], elB[0], elB[1], 3.2, 2.8, R.coatB);
      pb.capsule(elB[0], elB[1], haB[0], haB[1], 2.8, 2.4, R.coatB);
      pb.blob(haB[0], haB[1] + 0.5, 2.9, 2.9, R.gloveB);
    };
    if (!tw) backArm();

    // falda posteriore del cappotto
    const hl = [hip[0] - 4, hip[1] - 1];
    pb.poly([
      [hl[0] - 1, hl[1] - 1], [hip[0] + 2, hip[1] - 1], [hip[0] + 1, hip[1] + 8],
      [hl[0] - 4 - flow * 0.8, hip[1] + 11 + Math.sin(wave) * 1], [hl[0] - 3 - flow * 0.5, hip[1] + 5],
    ], R.coatB);

    // gambe: dietro poi davanti
    function leg(ang, ramps, side) {
      const h0 = [hip[0] + side, hip[1]];
      const kn = add(h0, ang[0], 10), an = add(kn, ang[1], 9.5);
      pb.capsule(h0[0], h0[1], kn[0], kn[1], 3.4, 2.8, ramps[0]);
      const mid = add(kn, ang[1], 4);
      pb.capsule(kn[0], kn[1], mid[0], mid[1], 2.9, 2.8, ramps[0]);
      pb.capsule(mid[0], mid[1], an[0], an[1], 2.8, 2.5, ramps[1]);          // stivale
      const toe = add(an, (ang[1] + 90) * 0.15 + 82, 3.6);
      pb.capsule(an[0] - 0.5, an[1] + 0.5, toe[0], toe[1] + 0.5, 2.2, 1.7, ramps[1]);
      const cf = add(kn, ang[1], 4.2);
      pb.line(cf[0] - 3, cf[1], cf[0] + 3, cf[1], ramps[1][2]);                // risvolto dello stivale
    }
    leg(p.legB, [R.pantsB, R.bootB], -1.5);
    leg(p.legF, [R.pants, R.boot], 1.5);

    // busto: cappotto, camicia, cintura dorata
    pb.capsule(hip[0], hip[1] - 2, neck[0], neck[1] + 3.5, 5.6, 7.2, R.coat);
    const ax = neck[0] - hip[0], ay = neck[1] - hip[1];
    const tl = Math.hypot(ax, ay), ux = ax / tl, uy = ay / tl;   // asse del busto
    const at = (t, off) => [hip[0] + ax * t - uy * off, hip[1] + ay * t + ux * off];
    // camicia tra i risvolti, sul lato davanti
    pb.poly([at(0.95, 1.2), at(0.95, 4.6), at(0.55, 3.8), at(0.35, 2.6), at(0.6, 1.6)].map(([x, y]) => [x, y]), R.shirt);
    // risvolto del cappotto
    pb.line(...at(0.92, 1), ...at(0.3, 2.2), R.coat[0]);
    // cintura
    const b0 = at(0.12, -5.6), b1 = at(0.12, 5.4), b2 = at(0.22, 5.6), b3 = at(0.22, -5.8);
    pb.poly([b0, b1, b2, b3], R.gold, { flat: true });
    pb.line(...at(0.12, -5.4), ...at(0.12, 5.2), R.gold[0]);
    const bk = at(0.17, 3.2);
    pb.set(bk[0], bk[1], R.gold[3]); pb.set(bk[0] + 1, bk[1], R.gold[2]); pb.set(bk[0], bk[1] - 1, R.gold[2]);
    // falda davanti, sopra la coscia
    pb.poly([at(0.1, 1), at(0.1, 6), [hip[0] + 6.5, hip[1] + 7], [hip[0] + 3, hip[1] + 8]], R.coat);

    // sciarpa attorno al collo
    pb.blob(neck[0] + 0.5, neck[1] + 1.5, 4.6, 2.6, R.scarf);

    // testa
    const hd = HEAD[p.head || 'normal'];
    pb.grid(hd, HEAD_PAL, Math.round(neck[0] - 7), Math.round(neck[1] - 12));

    if (tw) backArm();
    // braccio davanti
    const elF = add(shF, p.armF[0], 7.5), haF = add(elF, p.armF[1], 7);
    pb.capsule(shF[0], shF[1], elF[0], elF[1], 3.4, 3.0, R.coat);
    pb.capsule(elF[0], elF[1], haF[0], haF[1], 3.0, 2.6, R.coat);
    const cuff = add(elF, p.armF[1], 5);
    pb.capsule(cuff[0], cuff[1], cuff[0], cuff[1], 2.4, 2.4, R.gold, { noEdge: true });
    pb.blob(haF[0], haF[1] + 0.5, 3.2, 3.2, R.glove);

    pb.outline(OUTLINE);
    return pb;
  }

  // Pose di Edmund. Angoli: 0 = giù, positivo = in avanti.
  const E = {
    idle: [0, 1, 2, 1].map((k) => ({
      hy: -19 + (k === 2 ? 1 : 0), lean: 4,
      legF: [18, -4], legB: [-18, 4],
      armF: [-20 + k, 125], armB: [20 - k, 140], wave: k * 1.6, flow: 1,
    })),
    run: [0, 1, 2, 3, 4, 5].map((k) => {
      const ph = (k / 6) * Math.PI * 2, s = Math.sin(ph), c = Math.cos(ph);
      return {
        hy: -18 + Math.abs(c) * -1.2, lean: 16,
        legF: [s * 42, s * 42 - 40 + (s < 0 ? -25 * s : 0)], legB: [-s * 42, -s * 42 - 40 + (s > 0 ? 25 * s : 0)],
        armF: [-s * 50 + 10, -s * 40 + 110], armB: [s * 50 + 10, s * 40 + 110], wave: k * 1.1, flow: 6,
      };
    }),
    // pugno: carica, colpo, ritorno (due braccia alternate)
    punchF: [
      { hy: -18, lean: 6, legF: [22, -6], legB: [-22, 4], armF: [-30, 150], armB: [30, 130], flow: 2, head: 'shout' },
      { hy: -18, lean: 14, legF: [30, -4], legB: [-28, 2], armF: [88, 92], armB: [-10, 150], flow: 4, head: 'shout' },
      { hy: -18, lean: 10, legF: [26, -6], legB: [-24, 4], armF: [60, 110], armB: [0, 145], flow: 3, head: 'shout' },
    ],
    punchB: [
      { hy: -18, lean: 6, legF: [22, -6], legB: [-22, 4], armF: [-20, 140], armB: [-30, 150], flow: 2, head: 'shout' },
      { hy: -18, lean: 15, twist: 5, legF: [30, -4], legB: [-28, 2], armF: [-20, 140], armB: [88, 90], flow: 4, head: 'shout' },
      { hy: -18, lean: 10, twist: 3, legF: [26, -6], legB: [-24, 4], armF: [-10, 140], armB: [62, 105], flow: 3, head: 'shout' },
    ],
    hurt: { hy: -18, lean: -16, legF: [10, -4], legB: [26, 10], armF: [-30, -150], armB: [-50, 20], flow: 5, head: 'hurt' },
    // sconfitta: seduto a terra, appoggiato all'indietro
    defeated: { hy: -6, lean: -58, legF: [80, 40], legB: [70, 10], armF: [-60, -100], armB: [-40, 10], flow: 0, head: 'hurt' },
    // mossa speciale: braccia aperte, respiro caricato
    special: { hy: -17, lean: 2, legF: [28, -4], legB: [-28, 4], armF: [70, 20], armB: [-65, -20], flow: 7, wave: 1, head: 'shout' },
  };

  // ---------- nemici ----------
  const V = {
    skin: ['#8f80a8', '#c9bfdc', '#e8e2f2', '#ffffff'],
    skinB: ['#6e6088', '#8f80a8', '#c9bfdc', '#e8e2f2'],
    coat: ['#2a1840', '#45285f', '#63408a', '#8a66b8'],
    coatB: ['#1c1030', '#2a1840', '#45285f', '#63408a'],
    cape: ['#05040a', '#0e0b16', '#1e1830', '#2e2645'],
    lining: ['#5a0a1a', '#8e1129', '#c21d3c', '#ff4a66'],
    pants: ['#0e0c15', '#1a1624', '#2a2438', '#3c3450'],
    boot: ['#050408', '#0e0c14', '#1e1a28', '#302a40'],
    jabot: ['#a89cc0', '#e4def0', '#ffffff', '#ffffff'],
  };
  const VHEAD_PAL = { 1: '#08060c', 2: '#17121f', 3: '#2c2440', 4: '#4a3f66', s: V.skin[1], S: V.skin[0], t: V.skin[2], e: '#ff2a3d', E: '#ffb0b8', m: '#5a0a1a', f: '#ffffff' };
  const VHEAD = [
    '.....2222.....',
    '...22233322...',
    '..2223344432..',
    '.22233344432..',
    '.2223332s3332.',
    '1222332sss32..',
    '12223ssssss...',
    '1222SseEsseE..',
    '1222Sssssstss.',
    '.122Sssssstss.',
    '.12..SssssSs..',
    '..1..SsmfmfS..',
    '.....SSssSS...',
    '......SSSS....',
  ];
  function drawVampire(p) {
    const pb = new PB(W, H);
    const hip = [ROOT_X, ROOT_Y - 22 + (p.bob || 0)];
    const neck = add(hip, 180 - (p.lean || 6), 15);
    const flow = p.flow || 0, wave = p.wave || 0;
    // mantello dietro, con la fodera rossa che si vede quando svolazza
    const c0 = [neck[0] - 4, neck[1] + 1];
    pb.poly([c0, [neck[0] + 3, neck[1] + 2], [hip[0] + 1, hip[1] + 16], [hip[0] - 8 - flow, hip[1] + 18 + Math.sin(wave) * 1.5],
      [hip[0] - 13 - flow * 1.4, hip[1] + 10 + Math.sin(wave + 1) * 2]], V.cape);
    pb.poly([[c0[0] - 1, c0[1] + 3], [hip[0] - 3, hip[1] + 4], [hip[0] - 7 - flow * 0.8, hip[1] + 16 + Math.sin(wave) * 1.5],
      [hip[0] - 12 - flow * 1.3, hip[1] + 10 + Math.sin(wave + 1) * 2]], V.lining);
    const shF = [neck[0] + 2, neck[1] + 3], shB = [neck[0] - 3, neck[1] + 2.5];
    // braccio dietro, proteso con gli artigli
    const elB = add(shB, p.armB[0], 7), haB = add(elB, p.armB[1], 7);
    pb.capsule(shB[0], shB[1], elB[0], elB[1], 2.6, 2.3, V.coatB);
    pb.capsule(elB[0], elB[1], haB[0], haB[1], 2.3, 1.9, V.coatB);
    pb.blob(haB[0], haB[1], 2, 2, V.skinB);
    function leg(ang, side, ramps) {
      const h0 = [hip[0] + side, hip[1]];
      const kn = add(h0, ang[0], 11), an = add(kn, ang[1], 10.5);
      pb.capsule(h0[0], h0[1], kn[0], kn[1], 2.9, 2.4, ramps[0]);
      pb.capsule(kn[0], kn[1], an[0], an[1], 2.4, 2.1, ramps[0]);
      const toe = add(an, 85, 4);
      pb.capsule(an[0], an[1] + 0.5, toe[0], toe[1] + 0.5, 1.9, 1.4, ramps[1]);
    }
    leg(p.legB, -1.2, [V.pants.map((c, i) => V.pants[Math.max(0, i - 1)]), V.boot]);
    leg(p.legF, 1.2, [V.pants, V.boot]);
    // giacca lunga
    pb.capsule(hip[0], hip[1] - 1, neck[0], neck[1] + 3, 4.6, 5.8, V.coat);
    pb.poly([[hip[0] - 5, hip[1] - 2], [hip[0] + 5, hip[1] - 2], [hip[0] + 6 + (p.legF[0] > 0 ? 2 : 0), hip[1] + 9], [hip[0] - 6, hip[1] + 10]], V.coat);
    pb.line(hip[0] + 1, hip[1] - 1, hip[0] + 2, hip[1] + 9, V.coat[0]);
    // jabot bianco e colletto alto rosso
    pb.poly([[neck[0] - 0.5, neck[1] + 1], [neck[0] + 3.5, neck[1] + 1], [neck[0] + 2.5, neck[1] + 7], [neck[0] + 0.5, neck[1] + 6]], V.jabot);
    pb.poly([[neck[0] - 5, neck[1] - 5], [neck[0] - 2, neck[1] + 2], [neck[0] - 4, neck[1] + 3], [neck[0] - 6, neck[1] - 1]], V.lining);
    pb.grid(VHEAD, VHEAD_PAL, Math.round(neck[0] - 6), Math.round(neck[1] - 12));
    // braccio davanti, artigli
    const elF = add(shF, p.armF[0], 7.5), haF = add(elF, p.armF[1], 7);
    pb.capsule(shF[0], shF[1], elF[0], elF[1], 2.9, 2.6, V.coat);
    pb.capsule(elF[0], elF[1], haF[0], haF[1], 2.6, 2.1, V.coat);
    pb.blob(haF[0], haF[1], 2.2, 2.2, V.skin);
    const cl = add(haF, p.armF[1], 2.5);
    pb.line(cl[0], cl[1], cl[0] + 1.5, cl[1] + 2, '#ffffff'); pb.line(cl[0] - 1.5, cl[1], cl[0] - 1, cl[1] + 2.5, '#e8e2f2');
    pb.outline(OUTLINE);
    return pb;
  }

  const Z = {
    skin: ['#3f5a36', '#5f8050', '#86a874', '#b0cc98'],
    skinB: ['#2e4428', '#3f5a36', '#5f8050', '#86a874'],
    rag: ['#2e2820', '#4a4034', '#6b5e4b', '#8c7d66'],
    ragB: ['#221d17', '#2e2820', '#4a4034', '#6b5e4b'],
    pants: ['#1f2230', '#30344a', '#454a66', '#5e6585'],
  };
  const ZHEAD_PAL = { 1: '#141410', 2: '#2b2a22', 3: '#46443a', s: Z.skin[1], S: Z.skin[0], t: Z.skin[2], e: '#e8f07a', m: '#2a1a14', r: '#8a2a2a' };
  const ZHEAD = [
    '....2.22.2....',
    '...22322232...',
    '..2233s3323...',
    '..23sssst32...',
    '..2ssssttss...',
    '..2Ssesssess..',
    '..1Ssssssstss.',
    '...SsssSsstss.',
    '...SsmmmmmsS..',
    '....SmrmrmS...',
    '.....SSSSS....',
  ];
  function drawZombie(p) {
    const pb = new PB(W, H);
    const hip = [ROOT_X - 1, ROOT_Y - 20 + (p.bob || 0)];
    const neck = add(hip, 180 - (p.lean || 22), 13);
    const shF = [neck[0] + 1.5, neck[1] + 3], shB = [neck[0] - 3, neck[1] + 2.5];
    const elB = add(shB, p.armB[0], 7), haB = add(elB, p.armB[1], 7);
    pb.capsule(shB[0], shB[1], elB[0], elB[1], 2.6, 2.4, Z.skinB);
    pb.capsule(elB[0], elB[1], haB[0], haB[1], 2.4, 2.1, Z.skinB);
    function leg(ang, side, dark) {
      const h0 = [hip[0] + side, hip[1]];
      const kn = add(h0, ang[0], 10), an = add(kn, ang[1], 9.5);
      const pr = dark ? Z.pants.map((c, i) => Z.pants[Math.max(0, i - 1)]) : Z.pants;
      pb.capsule(h0[0], h0[1], kn[0], kn[1], 3.1, 2.7, pr);
      pb.capsule(kn[0], kn[1], an[0], an[1], 2.6, 2.2, dark ? Z.skinB : Z.skin);
      const toe = add(an, 85, 3.5);
      pb.capsule(an[0], an[1] + 0.5, toe[0], toe[1] + 0.5, 2, 1.6, dark ? Z.skinB : Z.skin);
    }
    leg(p.legB, -1.5, true);
    leg(p.legF, 1.5, false);
    // camicia a brandelli
    pb.capsule(hip[0], hip[1] - 1, neck[0], neck[1] + 3, 5.4, 6, Z.rag);
    pb.poly([[hip[0] - 5.5, hip[1] - 2], [hip[0] + 5.5, hip[1] - 2], [hip[0] + 5, hip[1] + 4], [hip[0] + 3, hip[1] + 2],
      [hip[0] + 1, hip[1] + 5], [hip[0] - 2, hip[1] + 2], [hip[0] - 4, hip[1] + 5], [hip[0] - 6, hip[1] + 2]], Z.rag);
    const ax = neck[0] - hip[0], ay = neck[1] - hip[1];
    pb.line(hip[0] - 2 + ax * 0.5, hip[1] + ay * 0.5, hip[0] + 1 + ax * 0.6, hip[1] + 2 + ay * 0.6, Z.skin[1]);   // strappo
    pb.line(hip[0] + 3 + ax * 0.3, hip[1] + ay * 0.3, hip[0] + 4 + ax * 0.7, hip[1] + ay * 0.7, Z.rag[0]);
    pb.grid(ZHEAD, ZHEAD_PAL, Math.round(neck[0] - 5), Math.round(neck[1] - 10));
    const elF = add(shF, p.armF[0], 7.5), haF = add(elF, p.armF[1], 7.5);
    pb.capsule(shF[0], shF[1], elF[0], elF[1], 3, 2.6, Z.rag);
    pb.capsule(elF[0], elF[1], haF[0], haF[1], 2.6, 2.2, Z.skin);
    pb.blob(haF[0] + 0.5, haF[1], 2.3, 2, Z.skin);
    pb.outline(OUTLINE);
    return pb;
  }

  // pipistrello: griglia a mano, 4 battiti d'ala
  const BAT_PAL = { 1: '#1c1230', 2: '#3a2752', 3: '#5e4182', 4: '#8a68b4', b: '#6e4f94', B: '#4a3366', e: '#ff3b4f', f: '#ffffff', p: '#c48aa8' };
  const BAT = [
    [
      '3...................3',
      '43.................34',
      '443...............344',
      '2443......b.b....3442',
      '.2443....BbbbB..3442.',
      '..24433.BbbbbbB33442..',
      '...22443bbebebb34422.',
      '.....224bbbbbbb422...',
      '........BbfbfbB......',
      '.........BbbbB.......',
    ],
    [
      '.....................',
      '.....................',
      '33.................33',
      '4433......b.b....3344',
      '24443....BbbbB..34442',
      '.224433.BbbbbbB334422.',
      '...22443bbebebb34422.',
      '.....224bbbbbbb422...',
      '........BbfbfbB......',
      '.........BbbbB.......',
    ],
    [
      '.....................',
      '.....................',
      '.....................',
      '..........b.b........',
      '.........BbbbB.......',
      '.2333333BbbbbbB333332.',
      '2444444bbebebbb444442',
      '.22222bbbbbbbbbb2222.',
      '......2BbfbfbB2......',
      '.....2..BbbbB..2.....',
    ],
    [
      '.....................',
      '.....................',
      '.....................',
      '..........b.b........',
      '.........BbbbB.......',
      '........BbbbbbB......',
      '.....22bbebebbb22....',
      '...2444bbbbbbbb4442..',
      '..2444.BbfbfbB.4442..',
      '.24433..BbbbB...33442',
      '.33........ ......33.',
    ],
  ];

  // gemme d'esperienza: cristalli a 2 fotogrammi (scintilla)
  const GEM = [
    [
      '...1...',
      '..123..',
      '.12343.',
      '1234w31',
      '.12333.',
      '..121..',
      '...1...',
    ],
    [
      '...1...',
      '..12w..',
      '.123w3.',
      '1234331',
      '.12333.',
      '..121..',
      '...1...',
    ],
  ];

  // ---------- moneta (passo 3) ----------
  const COIN_PAL = { y: '#f2c14e', Y: '#a8741d', d: '#7a4f12', W: '#fff6c8' };
  const COIN = [
    ['..yyy..', '.yWyyY.', 'yWyyyYY', 'yWydyYY', 'yyyyyYY', '.yYYYY.', '..YYY..'],
    ['.yyy.', 'yWyyY', 'yWdyY', 'yWdyY', 'yyyyY', 'yYYYY', '.YYY.'],
    ['.y.', 'yWY', 'yWY', 'yWY', 'yyY', 'yYY', '.Y.'],
    ['.yyy.', 'yyyWY', 'yydWY', 'yydWY', 'yyyyY', 'yYYYY', '.YYY.'],
  ];

  RG.buildEnemySprites = function () {
    const out = {};
    const pair = (pb) => ({ img: pb.toCanvas(false), flash: pb.toCanvas(true) });
    out.vampire = {
      walk: [0, 1, 2, 3].map((k) => {
        const s = Math.sin(k / 4 * Math.PI * 2);
        return pair(drawVampire({
          lean: 10, bob: Math.abs(s) > 0.5 ? 0 : -1, flow: 4 + k % 2, wave: k * 1.5,
          legF: [s * 24, s * 24 - 8], legB: [-s * 24, -s * 24 - 8],
          armF: [70 + s * 6, 95], armB: [60 - s * 6, 92],
        }));
      }),
    };
    out.zombie = {
      walk: [0, 1, 2, 3].map((k) => {
        const s = Math.sin(k / 4 * Math.PI * 2);
        return pair(drawZombie({
          lean: 22 + s * 3, bob: k % 2 ? 1 : 0,
          legF: [s * 18 + 4, s * 18 - 6], legB: [-s * 12 - 6, -s * 10 + 2],
          armF: [82 + s * 5, 88], armB: [76 - s * 5, 84],
        }));
      }),
    };
    out.bat = {
      walk: BAT.map((rows) => {
        const w = Math.max(...rows.map((r) => r.length));
        const pb = new PB(w + 2, rows.length + 2);
        pb.grid(rows, BAT_PAL, 1, 1);
        pb.outline(OUTLINE);
        return pair(pb);
      }),
    };
    const gem = (pal) => GEM.map((rows) => {
      const pb = new PB(9, 9);
      pb.grid(rows, pal, 1, 1);
      pb.outline(OUTLINE);
      return pair(pb);
    });
    out.gem = {
      low: gem({ 1: '#1f6f9e', 2: '#4fb8e8', 3: '#9ff0ff', 4: '#e0ffff', w: '#ffffff' }),
      mid: gem({ 1: '#8a5a10', 2: '#d99a1e', 3: '#ffd56b', 4: '#fff0b0', w: '#ffffff' }),
      high: gem({ 1: '#7a1030', 2: '#c0244f', 3: '#ff7aa0', 4: '#ffd0dc', w: '#ffffff' }),
    };
    // monete: quattro fotogrammi che girano
    out.coin = COIN.map((rows) => {
      const w = Math.max(...rows.map((r) => r.length));
      const pb = new PB(w + 2, rows.length + 2);
      pb.grid(rows, COIN_PAL, 1, 1);
      pb.outline(OUTLINE);
      return pair(pb);
    });
    return out;
  };

  function frame(pose, draw) {
    const pb = draw(pose);
    return { img: pb.toCanvas(false), flash: pb.toCanvas(true) };
  }

  RG.buildSprites = function () {
    const S = {};
    const ed = (p) => frame(p, drawEdmund);
    S.hero = {
      idle: E.idle.map(ed),
      run: E.run.map(ed),
      punch: [E.punchF.map(ed), E.punchB.map(ed)],
      hurt: ed(E.hurt),
      defeated: ed(E.defeated),
      special: ed(E.special),
    };
    S.hero.stand = S.hero.idle[0];
    S.hero.walk = S.hero.run;
    S.root = { x: ROOT_X, y: ROOT_Y, w: W, h: H };
    Object.assign(S, RG.buildEnemySprites ? RG.buildEnemySprites() : {});
    return S;
  };
})(window.RG);
