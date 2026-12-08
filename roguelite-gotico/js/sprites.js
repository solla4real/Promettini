// Sprite in pixel art generati dal codice con js/pixelart.js.
// I personaggi sono "manichini" a ossa: per ogni fotogramma si danno gli
// angoli di braccia, gambe e busto, e gli arti si disegnano come capsule
// con luce e ombra. Teste e dettagli sono griglie disegnate a mano.
// Le figure guardano a destra: il renderer le specchia.
// 1 pixel delle immagini = RG.SPRITE_SCALE pixel del mondo (= 1 pixel del gioco).
// Personaggi originali: nessun personaggio di opere esistenti.
(function (RG) {
  'use strict';
  RG.SPRITE_SCALE = 0.75;          // pixel del mondo per pixel dell'immagine
  const RES = 2;                     // le figure a ossa si disegnano a risoluzione doppia
  const { PB, OUTLINE } = RG.px;

  const W = 56, H = 60, ROOT_X = 26, ROOT_Y = 57;   // tela di ogni fotogramma e punto dei piedi
  const rad = (d) => d * Math.PI / 180;
  const dir = (a) => [Math.sin(rad(a)), Math.cos(rad(a))];    // 0° = giù, positivo = in avanti
  const add = (p, a, l) => { const d = dir(a); return [p[0] + d[0] * l, p[1] + d[1] * l]; };

  // ---------- Julius GoldSun (disegnato da andrea) ----------
  // Capelli blu a punta, fascia dorata con un sole, sciarpa blu, gilet blu
  // aperto con soli dorati su camicia chiara, braccia scoperte, spallacci e
  // guanti di cuoio, cintura con fibbia a sole e borsello, ginocchiere, stivali.
  const J = {
    skin: ['#a3603f', '#d98e64', '#f2b98d', '#ffdcb8'],
    skinB: ['#7a4330', '#a3603f', '#d98e64', '#f2b98d'],
    hair: ['#0b1030', '#1c2a66', '#2d45a0', '#4f72d6'],
    vest: ['#0f1634', '#1d2b5a', '#2c4182', '#4560a8'],
    shirt: ['#9c9080', '#d8ceb8', '#efe6d0', '#fffaf0'],
    scarf: ['#121f4f', '#22397f', '#3657b4', '#5c80dc'],
    pants: ['#16161d', '#262630', '#383846', '#50505f'],
    pantsB: ['#0e0e14', '#16161d', '#262630', '#383846'],
    pad: ['#121218', '#22222c', '#34343f', '#4a4a58'],
    leather: ['#3a2213', '#5e3a1f', '#8a5a32', '#b9844f'],
    leatherB: ['#28170d', '#3a2213', '#5e3a1f', '#8a5a32'],
    gold: ['#7a4f10', '#c08a22', '#f2c14e', '#fff0a8'],
  };
  const HEAD_PAL = {
    1: J.hair[0], 2: J.hair[1], 3: J.hair[2], 4: J.hair[3],
    y: J.gold[1], o: J.gold[3],
    s: J.skin[1], S: J.skin[0], t: J.skin[2], k: '#1a2a6a', w: '#f4f0fa', m: '#7a3a2a', b: '#0b1030',
  };
  const HEAD = {
    normal: [
      '...1.....1....1...',
      '...12...21...21...',
      '.11223.2332.2333..',
      '112233323343333...',
      '122333334443332...',
      '1223333444433332..',
      '122233333333333332',
      '.2223yyyyoyyyyy...',
      '12223s2bbstbbb....',
      '.222SsswkstwkS....',
      '..22Sssssstsst....',
      '...2Sssssttsss....',
      '....SSsssssss.....',
      '.....SssmmmS......',
      '......SsssS.......',
      '.......SSS........',
    ],
    hurt: [
      '...1.....1....1...',
      '...12...21...21...',
      '.11223.2332.2333..',
      '112233323343333...',
      '122333334443332...',
      '1223333444433332..',
      '122233333333333332',
      '.2223yyyyoyyyyy...',
      '12223s2bbstbbb....',
      '.222SsskkstkkS....',
      '..22Sssssstsst....',
      '...2Sssssttsss....',
      '....SSsssssss.....',
      '.....SsmwwmS......',
      '......SsssS.......',
      '.......SSS........',
    ],
    shout: [
      '...1.....1....1...',
      '...12...21...21...',
      '.11223.2332.2333..',
      '112233323343333...',
      '122333334443332...',
      '1223333444433332..',
      '122233333333333332',
      '.2223yyyyoyyyyy...',
      '1222sbbbbtsbbbb...',
      '.222SsswkstwkS....',
      '..22Sssssstsst....',
      '...2Sssssttsss....',
      '....SSsssssss.....',
      '.....SssmmmmS.....',
      '......SsmmS.......',
      '.......SSS........',
    ],
  };
  // piccolo sole dorato (al posto delle stelle del foglio)
  const SUN = ['y.y.y', '.oOo.', 'yOWOy', '.oOo.', 'y.y.y'];
  const SUN_PAL = { y: J.gold[1], o: J.gold[2], O: J.gold[3], W: '#ffffff' };
  const SUN3 = ['.o.', 'oWo', '.o.'];

  // Una posa: hip = anca (relativa ai piedi), lean = inclinazione del busto,
  // gambe e braccia come [angolo segmento alto, angolo segmento basso] in gradi.
  function drawJulius(p) {
    const pb = new PB(W, H, RES);
    const hip = [ROOT_X + (p.hx || 0), ROOT_Y + (p.hy || -19) - 2];
    const lean = p.lean || 0;
    const neck = add(hip, 180 - lean, 14.5);
    const tw = p.twist || 0;                         // spalla dietro portata avanti (gancio incrociato)
    const shF = [neck[0] + 3.5 - tw * 0.3, neck[1] + 3], shB = [neck[0] - 4 + tw, neck[1] + 2.5];
    const flow = p.flow || 0, wave = p.wave || 0;

    // code della fascia dorata, dietro la testa
    const hb = [neck[0] - 7, neck[1] - 6.5];
    for (const [dy, len, ph] of [[0, 9, 0], [1.5, 7, 1.3]]) {
      pb.poly([[hb[0] + 1, hb[1] + dy - 1], [hb[0] - len * 0.5 - flow * 0.4, hb[1] + dy + Math.sin(wave + ph) * 1.5],
        [hb[0] - len - flow * 0.8, hb[1] + dy + 1 + Math.sin(wave + ph + 1) * 2], [hb[0] - len * 0.5 - flow * 0.4, hb[1] + dy + 2 + Math.sin(wave + ph) * 1.5],
        [hb[0] + 1, hb[1] + dy + 1.5]], J.gold);
    }
    // coda della sciarpa blu
    const st = [neck[0] - 2, neck[1] + 1];
    pb.poly([[st[0], st[1] - 1], [st[0] - 5 - flow * 0.5, st[1] + 1 + Math.sin(wave) * 1.5],
      [st[0] - 10 - flow, st[1] + 3 + Math.sin(wave + 1) * 2.5], [st[0] - 9 - flow * 0.9, st[1] + 6 + Math.sin(wave + 1.4) * 2],
      [st[0] - 4 - flow * 0.3, st[1] + 4], [st[0] + 1, st[1] + 4]], J.scarf);

    // braccio nudo con spallaccio, bracciale e guanto di cuoio
    function arm(sh, ang, front) {
      const el = add(sh, ang[0], 7.5), ha = add(el, ang[1], 7);
      const sk = front ? J.skin : J.skinB, le = front ? J.leather : J.leatherB;
      pb.capsule(sh[0], sh[1], el[0], el[1], front ? 3.6 : 3.3, 2.9, sk);
      pb.capsule(el[0], el[1], ha[0], ha[1], 2.9, 2.6, sk);
      const br = add(el, ang[1], 4.5);
      pb.capsule(br[0], br[1], ha[0], ha[1], 3, 2.8, le);
      pb.blob(ha[0], ha[1] + 0.5, 3.2, 3.2, le);
      const kn = add(ha, ang[1], 1.5);
      pb.dot(kn[0], kn[1], sk[2]);                                   // nocche scoperte
      pb.dot(br[0], br[1], J.gold[3]);                               // borchia dorata
      pb.blob(sh[0] + (front ? 1 : -1), sh[1] - 1, front ? 3.4 : 3, 2.2, le);   // spallaccio
      pb.dot(sh[0] + (front ? 1 : -1), sh[1] - 2, J.gold[2]);
      
    }
    if (!tw) arm(shB, p.armB, false);

    // gambe: pantaloni scuri, ginocchiere, stivali con risvolto
    function leg(ang, side, front) {
      const h0 = [hip[0] + side, hip[1]];
      const kn = add(h0, ang[0], 10), an = add(kn, ang[1], 9.5);
      const pr = front ? J.pants : J.pantsB, bo = front ? J.leather : J.leatherB;
      pb.capsule(h0[0], h0[1], kn[0], kn[1], 3.6, 3, pr);
      const mid = add(kn, ang[1], 4);
      pb.capsule(kn[0], kn[1], mid[0], mid[1], 3, 2.9, pr);
      pb.blob(kn[0] + 0.5, kn[1] + 0.5, 2.6, 2.4, J.pad);
      pb.capsule(mid[0], mid[1], an[0], an[1], 3, 2.6, bo);
      const toe = add(an, (ang[1] + 90) * 0.15 + 82, 3.8);
      pb.capsule(an[0] - 0.5, an[1] + 0.5, toe[0], toe[1] + 0.5, 2.3, 1.8, bo);
      pb.line(mid[0] - 3.5, mid[1], mid[0] + 3.5, mid[1], bo[3]);
      pb.line(mid[0] - 3.5, mid[1] + 1, mid[0] + 3.5, mid[1] + 1, bo[2]);
    }
    leg(p.legB, -1.8, false);
    leg(p.legF, 1.8, true);

    // busto: camicia chiara sotto il gilet blu aperto
    pb.capsule(hip[0], hip[1] - 2, neck[0], neck[1] + 3.5, 5.6, 7.2, J.vest);
    const ax = neck[0] - hip[0], ay = neck[1] - hip[1];
    const tl = Math.hypot(ax, ay), ux = ax / tl, uy = ay / tl;
    const at = (t, off) => [hip[0] + ax * t - uy * off, hip[1] + ay * t + ux * off];
    pb.poly([at(0.98, -0.5), at(0.98, 4.5), at(0.6, 5.2), at(0.15, 4.4), at(0.15, -1.5), at(0.6, -1.8)], J.shirt);
    pb.line(...at(0.95, -1), ...at(0.15, -2), J.gold[2]);           // bordi dorati del gilet
    pb.line(...at(0.95, 4.8), ...at(0.2, 5), J.gold[1]);
    const sv = at(0.55, -3.8);                                       // soli sul gilet e sul petto
    pb.grid(SUN3, SUN_PAL, Math.round(sv[0]) - 1, Math.round(sv[1]) - 1);
            // cintura di cuoio con fibbia a sole e borsello
    pb.poly([at(0.08, -5.8), at(0.08, 5.6), at(0.2, 5.8), at(0.2, -6)], J.leather, { flat: true });
    pb.line(...at(0.08, -5.6), ...at(0.08, 5.4), J.leather[0]);
    const bk = at(0.15, 2.5);
    pb.grid(SUN, SUN_PAL, Math.round(bk[0]) - 2, Math.round(bk[1]) - 2);
    const pu = at(0.02, -3.5);
    pb.poly([[pu[0] - 2, pu[1]], [pu[0] + 2, pu[1]], [pu[0] + 2, pu[1] + 4], [pu[0] - 2, pu[1] + 4]], J.leather);
    pb.dot(pu[0], pu[1] + 1, J.gold[2]);

    // sciarpa blu attorno al collo
    pb.blob(neck[0] + 0.5, neck[1] + 1.5, 5, 2.8, J.scarf);

    if (tw) arm(shB, p.armB, false);
    arm(shF, p.armF, true);

    // testa per ultima: sta sopra spallacci e sciarpa
    pb.grid(HEAD[p.head || 'normal'], HEAD_PAL, Math.round(neck[0] - 8), Math.round(neck[1] - 14));

    pb.outline(OUTLINE);
    return pb;
  }

  // Pose di Julius. Angoli: 0 = giù, positivo = in avanti.
  const E = {
    idle: [0, 1, 2, 1].map((k) => ({
      hy: -19 + (k === 2 ? 1 : 0), lean: 4,
      legF: [22, -6], legB: [-22, 6],
      armF: [12 + k, 50], armB: [-14 - k, 35], wave: k * 1.6, flow: 1,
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
    const pb = new PB(W, H, RES);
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
    const pb = new PB(W, H, RES);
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


  // ---------- passo 4: maggiordomo, mastino e il Barone ----------
  // Maggiordomo vampiro: frac nero con le code, camicia bianca, guanti bianchi,
  // capelli grigi pettinati all'indietro. Stessa ossatura del vampiro.
  const BU = {
    skin: V.skin, skinB: V.skinB,
    coat: ['#07070c', '#121220', '#1f1f33', '#34344d'],
    coatB: ['#040408', '#07070c', '#121220', '#1f1f33'],
    shirt: ['#9a96aa', '#d8d4e4', '#f4f2fa', '#ffffff'],
    glove: ['#a8a4b8', '#e6e2f0', '#ffffff', '#ffffff'],
    pants: V.pants, boot: V.boot,
    knife: ['#6a6a7a', '#b8b8c8', '#e8e8f4', '#ffffff'],
  };
  const BHEAD_PAL = { 1: '#3a3848', 2: '#6a687c', 3: '#9a98ac', 4: '#c8c6d6', s: V.skin[1], S: V.skin[0], t: V.skin[2], e: '#ff2a3d', E: '#ffb0b8', m: '#5a0a1a', f: '#ffffff' };
  const BHEAD = [
    '....22222.....',
    '..222333322...',
    '.2223334443...',
    '.2233344443...',
    '.22333333332..',
    '1223ssssss2...',
    '122Ssssssss...',
    '122SseEsseE...',
    '.22Sssssstss..',
    '.12Sssssstss..',
    '.12..SssssSs..',
    '..1..SsmmmmS..',
    '.....SSssSS...',
    '......SSSS....',
  ];
  function drawButler(p) {
    const pb = new PB(W, H, RES);
    const hip = [ROOT_X, ROOT_Y - 22 + (p.bob || 0)];
    const neck = add(hip, 180 - (p.lean || 4), 15);
    const flow = p.flow || 0, wave = p.wave || 0;
    // code del frac, dietro
    pb.poly([[hip[0] - 4, hip[1] - 3], [hip[0] + 1, hip[1] - 2], [hip[0] - 3 - flow * 0.6, hip[1] + 13 + Math.sin(wave) * 1.5],
      [hip[0] - 7 - flow, hip[1] + 12 + Math.sin(wave + 1)]], BU.coatB);
    const shF = [neck[0] + 2, neck[1] + 3], shB = [neck[0] - 3, neck[1] + 2.5];
    const elB = add(shB, p.armB[0], 7), haB = add(elB, p.armB[1], 7);
    pb.capsule(shB[0], shB[1], elB[0], elB[1], 2.6, 2.3, BU.coatB);
    pb.capsule(elB[0], elB[1], haB[0], haB[1], 2.3, 1.9, BU.coatB);
    pb.blob(haB[0], haB[1], 2, 2, BU.glove);
    function leg(ang, side, ramps) {
      const h0 = [hip[0] + side, hip[1]];
      const kn = add(h0, ang[0], 11), an = add(kn, ang[1], 10.5);
      pb.capsule(h0[0], h0[1], kn[0], kn[1], 2.8, 2.3, ramps[0]);
      pb.capsule(kn[0], kn[1], an[0], an[1], 2.3, 2, ramps[0]);
      const toe = add(an, 85, 4);
      pb.capsule(an[0], an[1] + 0.5, toe[0], toe[1] + 0.5, 1.9, 1.4, ramps[1]);
    }
    leg(p.legB, -1.2, [BU.pants.map((c, i) => BU.pants[Math.max(0, i - 1)]), BU.boot]);
    leg(p.legF, 1.2, [BU.pants, BU.boot]);
    // busto: frac corto davanti, panciotto e camicia bianca
    pb.capsule(hip[0], hip[1] - 1, neck[0], neck[1] + 3, 4.4, 5.6, BU.coat);
    pb.poly([[neck[0] - 0.5, neck[1] + 1], [neck[0] + 4, neck[1] + 1], [hip[0] + 4, hip[1] - 2], [hip[0] + 1, hip[1] - 1]], BU.shirt);
    pb.line(neck[0] + 1.5, neck[1] + 3, hip[0] + 2.5, hip[1] - 2, BU.coat[1]);       // bottoni
    pb.poly([[neck[0] + 0.5, neck[1] + 0.5], [neck[0] + 3.5, neck[1] + 0.5], [neck[0] + 2, neck[1] + 2.5]], [V.lining[1], V.lining[2], V.lining[3]]);   // farfallino rosso
    pb.grid(BHEAD, BHEAD_PAL, Math.round(neck[0] - 6), Math.round(neck[1] - 12));
    // braccio davanti: con il coltello quando lancia
    const elF = add(shF, p.armF[0], 7.5), haF = add(elF, p.armF[1], 7);
    pb.capsule(shF[0], shF[1], elF[0], elF[1], 2.8, 2.5, BU.coat);
    pb.capsule(elF[0], elF[1], haF[0], haF[1], 2.5, 2.1, BU.coat);
    pb.blob(haF[0], haF[1], 2.2, 2.2, BU.glove);
    if (p.knife) {
      const tip = add(haF, p.armF[1] + 160, 6);
      pb.line(haF[0], haF[1], tip[0], tip[1], BU.knife[3]);
      pb.line(haF[0] + 0.5, haF[1], tip[0] + 0.5, tip[1], BU.knife[1]);
    }
    pb.outline(OUTLINE);
    return pb;
  }

  // Mastino: cane da guardia scuro e magro, occhi rossi, collare con borchie.
  const HO = {
    fur: ['#141218', '#26222c', '#3a3442', '#554c5e'],
    furB: ['#0c0b10', '#141218', '#26222c', '#3a3442'],
    collar: ['#5a0a1a', '#8e1129', '#c21d3c', '#ff4a66'],
  };
  function drawHound(p) {
    const pb = new PB(W, H, RES);
    const by = ROOT_Y - 15 + (p.bob || 0);
    const hipP = [ROOT_X - 9, by], sh = [ROOT_X + 8, by - 2 + (p.tilt || 0)];
    function leg(base, ang, len, ramp) {
      const kn = add(base, ang[0], len * 0.55), pw = add(kn, ang[1], len * 0.55);
      pb.capsule(base[0], base[1], kn[0], kn[1], 2.4, 1.8, ramp);
      pb.capsule(kn[0], kn[1], pw[0], pw[1], 1.7, 1.5, ramp);
      pb.capsule(pw[0], pw[1], pw[0] + 1.6, pw[1] + 0.3, 1.4, 1.2, ramp);
    }
    leg([hipP[0] - 1, hipP[1]], p.backB, 15, HO.furB);
    leg([sh[0] - 1, sh[1] + 1], p.frontB, 14, HO.furB);
    // coda
    const tail = add(hipP, -120 + (p.tail || 0), 9);
    pb.capsule(hipP[0] - 2, hipP[1] - 1, tail[0], tail[1], 1.8, 1, HO.fur);
    // corpo: torace profondo, vita stretta
    pb.capsule(hipP[0], hipP[1], sh[0], sh[1], 4.4, 6, HO.fur);
    pb.blob(sh[0] - 1, sh[1] + 2.5, 5, 4.5, HO.fur);
    leg([hipP[0] + 1, hipP[1] + 1], p.backF, 15, HO.fur);
    leg([sh[0] + 1, sh[1] + 2], p.frontF, 14, HO.fur);
    // collo e testa
    const head = [sh[0] + 6, sh[1] - 6 + (p.headY || 0)];
    pb.capsule(sh[0] + 1, sh[1], head[0], head[1], 3.6, 3.4, HO.fur);
    pb.blob(head[0], head[1], 4.2, 3.6, HO.fur);
    pb.capsule(head[0] + 2, head[1] + 1, head[0] + 8, head[1] + 2.5, 2.4, 1.8, HO.fur);    // muso
    pb.dot(head[0] + 8.5, head[1] + 1.8, '#050408');                                     // naso
    pb.poly([[head[0] - 3, head[1] - 2], [head[0] - 1, head[1] - 7], [head[0] + 1, head[1] - 2]], HO.furB);   // orecchio
    pb.dot(head[0] + 2, head[1] - 0.5, '#ff2a3d'); pb.dot(head[0] + 2.5, head[1] - 0.5, '#ffb0b8');
    if (p.snarl) { pb.line(head[0] + 4, head[1] + 3.5, head[0] + 8, head[1] + 4, '#ffffff'); }
    pb.capsule(sh[0] + 1, sh[1] - 2, sh[0] + 3, sh[1] + 3, 1.6, 1.6, HO.collar);          // collare
    pb.dot(sh[0] + 2.5, sh[1], '#f2c14e');
    pb.outline(OUTLINE);
    return pb;
  }

  // Lord Silas Thorne, il Barone dell'Abbazia: più alto di Julius, capelli
  // d'argento pettinati all'indietro, redingote bordeaux con bottoni d'oro,
  // mantello nero dal colletto alto con la fodera cremisi, spilla di rubino.
  const BW = 84, BH = 92, BROOT_X = 40, BROOT_Y = 89;
  const BA = {
    skin: ['#8a7aa0', '#c4b8d8', '#e6def2', '#ffffff'],
    skinB: ['#665880', '#8a7aa0', '#c4b8d8', '#e6def2'],
    coat: ['#2a0812', '#4a0f22', '#6e1a33', '#962a4a'],
    coatB: ['#1a040b', '#2a0812', '#4a0f22', '#6e1a33'],
    cape: ['#040306', '#0c0a12', '#1a1624', '#2c2638'],
    lining: ['#5a0a1a', '#8e1129', '#c21d3c', '#ff4a66'],
    pants: ['#08070c', '#14121c', '#221e2e', '#343044'],
    boot: ['#030205', '#0a0810', '#1a1622', '#2e2838'],
    gold: ['#7a4f10', '#c08a22', '#f2c14e', '#fff0a8'],
    cravat: ['#a8a0bc', '#e8e2f4', '#ffffff', '#ffffff'],
  };
  const BAHEAD_PAL = { 1: '#5a5870', 2: '#9896b0', 3: '#cac8dc', 4: '#f4f4ff', s: BA.skin[1], S: BA.skin[0], t: BA.skin[2],
    e: '#ff1a33', E: '#ffd0d8', m: '#3a0610', f: '#ffffff', b: '#3a3450' };
  const BAHEAD = {
    normal: [
      '.....22222......',
      '...223333322....',
      '..2233344443....',
      '.22333344444....',
      '.2233333333332..',
      '1223333sssss2...',
      '122332ssssssst..',
      '12233bbbssbbbs..',
      '12233SseEsseEs..',
      '1223SSssssssts..',
      '.123SSssssssts..',
      '.12.SSssssssst..',
      '.12..SSssmmmms..',
      '.12...SSsfsfS...',
      '..1....SSssS....',
      '..1.....SSS.....',
    ],
    roar: [
      '.....22222......',
      '...223333322....',
      '..2233344443....',
      '.22333344444....',
      '.2233333333332..',
      '1223333sssss2...',
      '122332ssssssst..',
      '12233bbbbsbbbb..',
      '12233SsEEssEEs..',
      '1223SSssssssts..',
      '.123SSssssssts..',
      '.12.SSsssmmmmm..',
      '.12..SSssmffmm..',
      '.12...SSsmmmmS..',
      '..1....SSssS....',
      '..1.....SSS.....',
    ],
  };
  function drawBaron(p) {
    const pb = new PB(BW, BH, RES);
    const hip = [BROOT_X + (p.hx || 0), BROOT_Y - 30 + (p.bob || 0)];
    const lean = p.lean || 4;
    const neck = add(hip, 180 - lean, 20);
    const flow = p.flow || 0, wave = p.wave || 0;
    const shF = [neck[0] + 3, neck[1] + 4], shB = [neck[0] - 4, neck[1] + 3.5];
    // mantello: chiuso dietro le spalle, oppure spalancato come due ali
    if (p.open) {
      const o = p.open;
      for (const sd of [-1, 1]) {
        const tipX = neck[0] + sd * (16 + o * 10), tipY = neck[1] - 6 - o * 4;
        pb.poly([[neck[0] + sd * 2, neck[1]], [tipX, tipY], [neck[0] + sd * (19 + o * 8), hip[1] + 6], [neck[0] + sd * (12 + o * 4), hip[1] + 22 + Math.sin(wave + sd) * 1.5],
          [neck[0] + sd * 3, hip[1] + 18]], BA.cape);
        pb.poly([[neck[0] + sd * 4, neck[1] + 3], [tipX - sd * 2, tipY + 4], [neck[0] + sd * (16 + o * 7), hip[1] + 6], [neck[0] + sd * (10 + o * 3), hip[1] + 19 + Math.sin(wave + sd) * 1.5],
          [neck[0] + sd * 5, hip[1] + 15]], BA.lining);
      }
    } else {
      const c0 = [neck[0] - 5, neck[1] + 1];
      pb.poly([c0, [neck[0] + 4, neck[1] + 2], [hip[0] + 2, hip[1] + 24], [hip[0] - 10 - flow, hip[1] + 27 + Math.sin(wave) * 1.5],
        [hip[0] - 17 - flow * 1.5, hip[1] + 16 + Math.sin(wave + 1) * 2]], BA.cape);
      pb.poly([[c0[0] - 1, c0[1] + 4], [hip[0] - 4, hip[1] + 8], [hip[0] - 8 - flow * 0.8, hip[1] + 24 + Math.sin(wave) * 1.5],
        [hip[0] - 12 - flow * 1.2, hip[1] + 18 + Math.sin(wave + 1) * 2]], BA.lining);
    }
    // braccio dietro
    const elB = add(shB, p.armB[0], 9), haB = add(elB, p.armB[1], 8.5);
    pb.capsule(shB[0], shB[1], elB[0], elB[1], 3.2, 2.8, BA.coatB);
    pb.capsule(elB[0], elB[1], haB[0], haB[1], 2.8, 2.3, BA.coatB);
    pb.capsule(add(elB, p.armB[1], 6)[0], add(elB, p.armB[1], 6)[1], haB[0], haB[1], 2.9, 2.6, BA.cravat.map(() => BA.coatB[2]));
    pb.blob(haB[0], haB[1] + 0.5, 2.4, 2.4, BA.skinB);
    function leg(ang, side, ramps) {
      const h0 = [hip[0] + side, hip[1]];
      const kn = add(h0, ang[0], 14), an = add(kn, ang[1], 14);
      pb.capsule(h0[0], h0[1], kn[0], kn[1], 3.4, 2.8, ramps[0]);
      const mid = add(kn, ang[1], 4);
      pb.capsule(kn[0], kn[1], mid[0], mid[1], 2.8, 2.7, ramps[0]);
      pb.capsule(mid[0], mid[1], an[0], an[1], 3, 2.5, ramps[1]);                  // stivale alto
      const toe = add(an, 86, 5);
      pb.capsule(an[0], an[1] + 0.5, toe[0], toe[1] + 0.5, 2.3, 1.6, ramps[1]);
      pb.line(mid[0] - 3, mid[1], mid[0] + 3, mid[1], ramps[1][3]);
    }
    leg(p.legB, -1.6, [BA.pants.map((c, i) => BA.pants[Math.max(0, i - 1)]), BA.boot.map((c, i) => BA.boot[Math.max(0, i - 1)])]);
    leg(p.legF, 1.6, [BA.pants, BA.boot]);
    // redingote lunga fino al ginocchio, con le falde che si aprono camminando
    pb.capsule(hip[0], hip[1] - 2, neck[0], neck[1] + 4, 6, 7.4, BA.coat);
    const sw = (p.legF[0] || 0) * 0.08;
    pb.poly([[hip[0] - 6.5, hip[1] - 3], [hip[0] + 6.5, hip[1] - 3], [hip[0] + 8 + Math.max(0, sw) * 2, hip[1] + 14], [hip[0] + 2, hip[1] + 15],
      [hip[0] - 3, hip[1] + 13], [hip[0] - 8 + Math.min(0, sw) * 2, hip[1] + 15]], BA.coat);
    pb.line(hip[0] + 1.5, hip[1] - 2, hip[0] + 2, hip[1] + 13, BA.coat[0]);
    // bottoni d'oro, catena dell'orologio, cintura
    const ax = neck[0] - hip[0], ay = neck[1] - hip[1];
    for (let i = 0; i < 4; i++) pb.dot(hip[0] + 3 + ax * (0.25 + i * 0.17), hip[1] + ay * (0.25 + i * 0.17), BA.gold[i % 2 ? 2 : 3]);
    pb.line(hip[0] + 3 + ax * 0.3, hip[1] + ay * 0.3, hip[0] - 3 + ax * 0.22, hip[1] + 2 + ay * 0.22, BA.gold[2]);
    // jabot bianco con spilla di rubino, colletto alto del mantello
    pb.poly([[neck[0] - 0.5, neck[1] + 1], [neck[0] + 4.5, neck[1] + 1], [neck[0] + 3.5, neck[1] + 9], [neck[0] + 1, neck[1] + 8]], BA.cravat);
    pb.dot(neck[0] + 2.5, neck[1] + 4, BA.lining[2]); pb.dot(neck[0] + 2, neck[1] + 3.5, BA.lining[3]);
    pb.poly([[neck[0] - 7, neck[1] - 8], [neck[0] - 2, neck[1] + 2], [neck[0] - 5, neck[1] + 4], [neck[0] - 8, neck[1] - 2]], BA.lining);
    pb.poly([[neck[0] - 8, neck[1] - 8], [neck[0] - 6.5, neck[1] - 8], [neck[0] - 7.5, neck[1] - 1], [neck[0] - 9, neck[1] - 2]], BA.cape);
    pb.grid(BAHEAD[p.head || 'normal'], BAHEAD_PAL, Math.round(neck[0] - 7), Math.round(neck[1] - 15));
    // spallaccio d'oro e braccio davanti con gli artigli
    const elF = add(shF, p.armF[0], 9.5), haF = add(elF, p.armF[1], 8.5);
    pb.capsule(shF[0], shF[1], elF[0], elF[1], 3.5, 3, BA.coat);
    pb.capsule(elF[0], elF[1], haF[0], haF[1], 3, 2.5, BA.coat);
    const cuff = add(elF, p.armF[1], 6);
    pb.capsule(cuff[0], cuff[1], haF[0], haF[1], 3, 2.7, BA.cravat);
    pb.blob(haF[0], haF[1] + 0.5, 2.7, 2.7, BA.skin);
    const cl = add(haF, p.armF[1], 3);
    pb.line(cl[0], cl[1], cl[0] + 2, cl[1] + 2.5, '#ffffff'); pb.line(cl[0] - 2, cl[1], cl[0] - 1.5, cl[1] + 3, BA.skin[2]);
    pb.blob(shF[0] + 0.5, shF[1] - 1.5, 2.6, 1.5, BA.gold);
    if (p.glow) {
      // sangue che si raccoglie nella mano (preavviso del ventaglio)
      pb.blob(cl[0] + 1, cl[1] - 1, 3.2, 3.2, BA.lining, { noEdge: true });
      pb.dot(cl[0] + 0.5, cl[1] - 1.5, '#ffd0d8');
    }
    pb.outline(OUTLINE);
    return pb;
  }

  RG.buildEnemySprites = function () {
    const out = {};
    const pair = (pb) => ({ img: pb.toCanvas(false), flash: pb.toCanvas(true) });
    out.vampire = {
      walk: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
        const s = Math.sin(k / 8 * Math.PI * 2);
        return pair(drawVampire({
          lean: 10, bob: Math.abs(s) > 0.5 ? 0 : -1, flow: 4 + (k >> 1) % 2, wave: k * 0.75,
          legF: [s * 24, s * 24 - 8], legB: [-s * 24, -s * 24 - 8],
          armF: [70 + s * 6, 95], armB: [60 - s * 6, 92],
        }));
      }),
    };
    out.zombie = {
      walk: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
        const s = Math.sin(k / 8 * Math.PI * 2);
        return pair(drawZombie({
          lean: 22 + s * 3, bob: Math.abs(s) > 0.6 ? 1 : 0,
          legF: [s * 18 + 4, s * 18 - 6], legB: [-s * 12 - 6, -s * 10 + 2],
          armF: [82 + s * 5, 88], armB: [76 - s * 5, 84],
        }));
      }),
    };
    out.butler = {
      walk: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
        const s = Math.sin(k / 8 * Math.PI * 2);
        return pair(drawButler({ lean: 4, bob: Math.abs(s) > 0.5 ? 0 : -1, flow: 2 + (k >> 1) % 2, wave: k * 0.75,
          legF: [s * 20, s * 20 - 8], legB: [-s * 20, -s * 20 - 8], armF: [20 - s * 18, 40], armB: [-10 + s * 18, 30] }));
      }),
      // lancio: braccio alzato dietro la testa con il coltello, poi teso in avanti
      throw: [
        pair(drawButler({ lean: -4, legF: [18, -4], legB: [-18, 4], armF: [-150, -120], armB: [40, 60], knife: true })),
        pair(drawButler({ lean: 10, legF: [24, -4], legB: [-20, 4], armF: [90, 95], armB: [-30, 10] })),
      ],
    };
    out.hound = {
      walk: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
        const ph = k / 8 * Math.PI * 2, s = Math.sin(ph), c = Math.cos(ph);
        // galoppo: zampe davanti e dietro in opposizione, schiena che ondeggia
        return pair(drawHound({ bob: Math.round(-Math.abs(c) * 2), tilt: s * 1.2, headY: -s, tail: s * 25, snarl: k % 4 < 2,
          frontF: [40 * s + 10, 40 * s - 20], frontB: [40 * s - 10, 40 * s - 30],
          backF: [-45 * s + 10, -45 * s + 40], backB: [-45 * s - 5, -45 * s + 30] }));
      }),
    };
    const bp = (p) => pair(drawBaron(p));
    out.baron = {
      idle: [0, 1, 2, 3].map((k) => bp({ lean: 2, bob: k === 2 ? 1 : 0, flow: 1 + (k % 2), wave: k * 1.4,
        legF: [14, -4], legB: [-12, 4], armF: [18, 40], armB: [-12, 30] })),
      walk: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
        const s = Math.sin(k / 8 * Math.PI * 2);
        return bp({ lean: 6, bob: Math.abs(s) > 0.5 ? 0 : -1, flow: 4 + (k >> 1) % 2, wave: k * 0.75,
          legF: [s * 24, s * 24 - 10], legB: [-s * 24, -s * 24 - 10], armF: [20 - s * 14, 50], armB: [-8 + s * 14, 40] });
      }),
      // preavvisi: scatto (accovacciato, mantello raccolto), lancio (mano alzata), evocazione (mantello aperto)
      crouch: bp({ lean: 24, hx: -2, bob: 4, flow: 1, legF: [50, -40], legB: [-30, 20], armF: [-20, 120], armB: [-50, 60] }),
      dash: [0, 1].map((k) => bp({ lean: 38, hx: 2, bob: 2, flow: 12 + k * 2, wave: k * 2, legF: [60, 10], legB: [-50, 10], armF: [80, 95], armB: [-60, -20] })),
      cast: bp({ lean: -6, flow: 3, legF: [20, -4], legB: [-18, 4], armF: [130, 160], armB: [-20, 20], glow: true, head: 'roar' }),
      throwF: bp({ lean: 14, flow: 5, legF: [28, -4], legB: [-24, 4], armF: [90, 92], armB: [-30, 10] }),
      open: [0, 1].map((k) => bp({ lean: -2, open: 0.6 + k * 0.4, wave: k * 2, legF: [22, -4], legB: [-22, 4], armF: [100, 140], armB: [-100, -140], head: 'roar' })),
      kneel: bp({ lean: 30, bob: 9, flow: 0, legF: [95, -10], legB: [-20, 95], armF: [40, 10], armB: [-30, 10], head: 'roar' }),
    };
    out.baronRoot = { x: BROOT_X * RES, y: BROOT_Y * RES };
    out.bat = {
      walk: BAT.map((rows) => {
        const w = Math.max(...rows.map((r) => r.length));
        const pb = new PB(w + 2, rows.length + 2, RES);
        pb.grid(rows, BAT_PAL, 1, 1);
        pb.outline(OUTLINE);
        return pair(pb);
      }),
    };
    const gem = (pal) => GEM.map((rows) => {
      const pb = new PB(9, 9, RES);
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
      const pb = new PB(w + 2, rows.length + 2, RES);   // stessa densità delle gemme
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
    const ed = (p) => frame(p, drawJulius);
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
    S.root = { x: ROOT_X * RES, y: ROOT_Y * RES, w: W * RES, h: H * RES };
    Object.assign(S, RG.buildEnemySprites ? RG.buildEnemySprites() : {});
    return S;
  };

})(window.RG);
