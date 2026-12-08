// Sprite in pixel art, disegnati a mano come griglie di caratteri.
// Ogni carattere è un colore della palette ('.' = trasparente). I contorni
// scuri si aggiungono da soli attorno alla figura. Le figure guardano a
// destra: il renderer le specchia quando guardano a sinistra.
// 1 pixel dello sprite = RG.SPRITE_SCALE pixel del mondo.
// Personaggi originali: nessun personaggio di opere esistenti.
(function (RG) {
  'use strict';
  RG.SPRITE_SCALE = 2;

  const OUTLINE = '#120a16';

  // ---------- eroe: cappotto blu, sciarpa bianca, cintura dorata ----------
  const HERO_PAL = {
    h: '#3b2418', H: '#6e4529', s: '#f1c39c', S: '#c98b68', e: '#1c1024', m: '#a3604a',
    w: '#f5f1e6', W: '#b9b3c9', c: '#3d63c9', C: '#263f8a', k: '#7a9cf0',
    g: '#f2c14e', G: '#a8741d', p: '#2c2838', P: '#1b1824', b: '#7a4a28', B: '#4a2b18',
    l: '#8a5a32', L: '#5e3a1f',
  };
  const HERO_TOP = [
    '.........hhh........',
    '.......hhHHhhh......',
    '......hHHHhhhhh.....',
    '.....hhHhhhhhhhh....',
    '.....hhhhshhsshh....',
    '.....hhSsesssess....',
    '.....hhSssssssss....',
    '......hSsssSssS.....',
    '.......SssmmsS......',
    '........SSsSS.......',
    '..ww...wwwwwww......',
    '.wWwwwwwWwwwwwk.....',
    '..WW.ckwwwWwccCk....',
    '....cckkwwwWcccCk...',
  ];
  const HERO_ARMS = {
    rest: [
      '....ckkccwWccccCl...',
      '...lckkcccccccCCl...',
      '...lckccccccccCCL...',
      '...LGggggGggggGL....',
    ],
    punch: [
      '....ckkccwWccccCkkll',
      '...lckkcccccccCCkLll',
      '...lckccccccccCC..L.',
      '...LGggggGggggGL....',
    ],
  };
  const HERO_LEGS = {
    stand: [
      '....ckccccppcccC....',
      '....ckcccpppcccC....',
      '....ckccc.ppcccC....',
      '....kcc..pp.pccC....',
      '.......pp..pP.......',
      '.......pp..pP.......',
      '.......pp..pP.......',
      '.......bb..bB.......',
      '......bbbB.bbbB.....',
      '......BBBB.BBBB.....',
    ],
    walk1: [
      '....ckccccppcccC....',
      '...ckcccpp.pPcccC...',
      '...kccc.pp..pPccC...',
      '...kc..pp....pPcC...',
      '......pp......pP....',
      '.....pp.......pP....',
      '.....pp........pP...',
      '.....bb........bB...',
      '....bbbB.......bbbB.',
      '....BBBB.......BBBB.',
    ],
    walk2: [
      '....ckccccppcccC....',
      '....ckcccpPpcccC....',
      '....ckccc.pPpccC....',
      '....kcc...pPp.cC....',
      '.........pPp........',
      '.........pPp........',
      '.........pP.........',
      '.........bB.........',
      '........bbbB........',
      '........BBBB........',
    ],
  };

  // ---------- vampiro: pelle pallida, giacca viola, mantello nero foderato di rosso ----------
  const VAMP_PAL = {
    h: '#17121f', H: '#3a2f4d', s: '#e3dcef', S: '#a99cbf', e: '#ff2a3d', m: '#7a1020',
    c: '#4f2f74', C: '#33204d', k: '#7a52a8', x: '#0e0b14', r: '#a3162f', R: '#6b0d1f',
    j: '#efe9f5', p: '#1d1824', b: '#0b0910', n: '#f4f0fa',
  };
  const VAMP_TOP = [
    '........hhhh........',
    '......hhhhhhhh......',
    '.....hhHhhhhhhh.....',
    '.....hhHhhhshhhh....',
    '.....hhhsssssshh....',
    '.....hhSsesssess....',
    '.....hhSssssssss....',
    '......hSsssSssS.....',
    '.......SsnmmnS......',
    '...rr...SSsSS.rr....',
    '..rRr.rccjjjccRr....',
    '.xrRrcckcjjjcckRx...',
    'xxrRcckkcjjjccckkss.',
    'xxRrcckkcccccccCkknn',
    'xxxrcckccccccccC....',
    'xxxRcckcccccccCC....',
    'xxxxRcckcccccCC.....',
    'xxxx.cckcccccCC.....',
    'xxxx.ccccccccCC.....',
  ];
  const VAMP_LEGS = {
    a: [
      'xxxx.cckcc.ccCC.....',
      'xxx..cc.....cC......',
      'xx....pp...pp.......',
      'xx....pp...pp.......',
      'x.....pp...pp.......',
      '.....bbb..bbb.......',
    ],
    b: [
      'xxx..cckcc.ccCC.....',
      '.xx.cc.......cC.....',
      '.x..pp.......pp.....',
      '...pp.........pp....',
      '...pp.........pp....',
      '..bbb........bbb....',
    ],
  };

  // ---------- zombie: stracci, pelle verdastra, braccia tese ----------
  const ZOMB_PAL = {
    s: '#8aa676', S: '#5d7552', e: '#e8f07a', m: '#3a2a24', h: '#2b2a22',
    r: '#5a4e40', R: '#3d342b', t: '#6e6150', p: '#3a3229', P: '#2a241d', b: '#2a241d',
  };
  const ZOMB_TOP = [
    '.......h.hh.........',
    '......hhhhhhh.......',
    '.....hhssshhss......',
    '.....hsssssssss.....',
    '.....hSsesssess.....',
    '......SssssSsss.....',
    '......SssmmmsS......',
    '.......SSsSSS.......',
    '.....rrrrtrrrsssssss',
    '....rrRrrtrrrSSSSSSs',
    '....rRrrrtrrrrSSS...',
    '....rrRrrtrrRr......',
    '....rRrrrrrrRr......',
    '....rrRr.rrrRr......',
    '....rrr.rrrRrr......',
    '.....r.rr.r.r.......',
  ];
  const ZOMB_LEGS = {
    a: [
      '......pp..pP........',
      '......pp..pP........',
      '......pp...pP.......',
      '......pp...pP.......',
      '.....SSS...SSS......',
    ],
    b: [
      '.....pp....pP.......',
      '.....pp...pP........',
      '....pp....pP........',
      '....pp....pP........',
      '...SSS...SSS........',
    ],
  };

  // ---------- pipistrello ----------
  const BAT_PAL = { w: '#6a4a8e', W: '#3a2752', b: '#8a6ab0', e: '#ff3b4f', f: '#f4f0fa' };
  const BAT = {
    up: [
      'W.............W',
      'Ww...........wW',
      'Www...b.b...wwW',
      '.Www..bbb..wwW.',
      '..wwwbbebbwww..',
      '...wwbbbbbww...',
      '......bfb......',
    ],
    down: [
      '......b.b......',
      '......bbb......',
      '.....bbebb.....',
      '.wwwwbbbbbwwww.',
      'WwwwwwbfbwwwwwW',
      'Ww.W.......W.wW',
      'W.............W',
    ],
  };

  // ---------- gemme d'esperienza ----------
  const GEM = [
    '..o..',
    '.oOo.',
    'oOWOo',
    '.ooo.',
    '..o..',
  ];

  // ---------- moneta: quattro fotogrammi che girano ----------
  const COIN_PAL = { y: '#f2c14e', Y: '#a8741d', W: '#fff6c8' };
  const COIN = [
    ['.yyy.', 'yWyyY', 'yWyyY', 'yyyyY', '.YYY.'],
    ['.yy.', 'yWyY', 'yWyY', 'yyyY', '.YY.'],
    ['W', 'y', 'y', 'Y', 'Y'],
    ['.yy.', 'yyWY', 'yyWY', 'yyyY', '.YY.'],
  ];

  // ---------- costruzione delle immagini ----------
  function build(rows, pal, flash) {
    const h = rows.length, w = Math.max(...rows.map((r) => r.length));
    const c = document.createElement('canvas');
    c.width = w + 2; c.height = h + 2;
    const g = c.getContext('2d');
    const solid = (x, y) => y >= 0 && y < h && x >= 0 && x < rows[y].length && rows[y][x] !== '.' && rows[y][x] !== ' ';
    for (let y = -1; y <= h; y++) {
      for (let x = -1; x <= w; x++) {
        if (solid(x, y)) {
          g.fillStyle = flash ? '#ffffff' : pal[rows[y][x]] || '#ff00ff';
          g.fillRect(x + 1, y + 1, 1, 1);
        } else if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
          g.fillStyle = flash ? '#ffffff' : OUTLINE;
          g.fillRect(x + 1, y + 1, 1, 1);
        }
      }
    }
    return c;
  }

  // un'immagine e la sua versione bianca (lampo quando viene colpito)
  function pair(rows, pal) {
    return { img: build(rows, pal, false), flash: build(rows, pal, true) };
  }

  RG.buildSprites = function () {
    const S = {};
    const hero = (arms, legs) => pair([...HERO_TOP, ...HERO_ARMS[arms], ...HERO_LEGS[legs]], HERO_PAL);
    S.hero = {
      stand: hero('rest', 'stand'),
      walk: [hero('rest', 'walk1'), hero('rest', 'stand'), hero('rest', 'walk2'), hero('rest', 'stand')],
      punch: [hero('punch', 'walk1'), hero('punch', 'stand')],
    };
    S.vampire = { walk: [pair([...VAMP_TOP, ...VAMP_LEGS.a], VAMP_PAL), pair([...VAMP_TOP, ...VAMP_LEGS.b], VAMP_PAL)] };
    S.zombie = { walk: [pair([...ZOMB_TOP, ...ZOMB_LEGS.a], ZOMB_PAL), pair([...ZOMB_TOP, ...ZOMB_LEGS.b], ZOMB_PAL)] };
    S.bat = { walk: [pair(BAT.up, BAT_PAL), pair(BAT.down, BAT_PAL)] };
    S.gem = {
      low: pair(GEM, { o: '#4fb8e8', O: '#9ff0ff', W: '#ffffff' }),
      mid: pair(GEM, { o: '#d99a1e', O: '#ffd56b', W: '#ffffff' }),
      high: pair(GEM, { o: '#c0244f', O: '#ff7aa0', W: '#ffffff' }),
    };
    S.coin = COIN.map((rows) => pair(rows, COIN_PAL));
    return S;
  };
})(window.RG);
