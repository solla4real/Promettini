// Scenario in pixel art: terreno, case, alberi, rovine, archi, recinti e lampioni.
// Tutto è generato dal codice con js/pixelart.js, alla stessa scala degli
// sprite (1 pixel = RG.SPRITE_SCALE pixel del mondo), con seme fisso per
// ogni oggetto così la stessa partita si vede sempre uguale.
(function (RG) {
  'use strict';
  const { PB, rnd, OUTLINE } = RG.px;
  const K = () => RG.SPRITE_SCALE;
  const U = 2;   // i motivi (pietre, scandole, travi) erano pensati a 1,5 px del mondo: ora i pixel sono la metà

  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

  // ---------- terreno ----------
  const GRASS = ['#141c19', '#18221d', '#1c2721', '#212d25', '#26332a'].map(hex);
  const DIRT = ['#2a2224', '#31282a', '#382e2e', '#403434', '#4a3d3a'].map(hex);
  const FIELD = ['#17120d', '#2a2219', '#3a2f21', '#54452c'].map(hex);

  // rumore a valori, morbido, per le chiazze
  function noise2(seed) {
    const r = rnd(seed), N = 64, g = new Float32Array(N * N);
    for (let i = 0; i < g.length; i++) g[i] = r();
    const sm = (t) => t * t * (3 - 2 * t);
    return function (x, y) {
      const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
      const a = g[((yi & 63) * N + (xi & 63))], b = g[((yi & 63) * N + ((xi + 1) & 63))];
      const c = g[(((yi + 1) & 63) * N + (xi & 63))], d = g[(((yi + 1) & 63) * N + ((xi + 1) & 63))];
      return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
    };
  }

  RG.buildGroundPixels = function (zone) {
    if (zone.def.layout === 'magione') return RG.buildMansionPixels(zone);
    const k = K();
    const w = Math.ceil(zone.w / k), h = Math.ceil(zone.h / k);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const img = g.createImageData(w, h), d = img.data;
    const n1 = noise2(zone.seed ^ 0x51ed), n2 = noise2(zone.seed ^ 0x2bad);
    const r = rnd(zone.seed ^ 0x77);
    const inRect = (x, y, R, pad) => x >= R.x / k - pad && x < (R.x + R.w) / k + pad && y >= R.y / k - pad && y < (R.y + R.h) / k + pad;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // chiazze grandi + grana fine con dithering
        const v = n1(x / 52, y / 52) * 0.6 + n2(x / 12, y / 12) * 0.25 + n2(x / 3 + 50, y / 3) * 0.15;
        let i = Math.floor(v * 4.2 + (r() - 0.5) * 0.9);
        i = i < 0 ? 0 : i > 4 ? 4 : i;
        let col = GRASS[i];
        // strade: terra battuta con bordo irregolare
        for (const R of zone.roads) {
          const edge = (n2(x / 6, y / 6) - 0.5) * 6;
          if (inRect(x, y, R, edge)) {
            let j = Math.floor(n2(x / 8 + 9, y / 8) * 3.2 + n2(x / 2, y / 2 + 30) * 0.8 + r() * 0.8);
            j = j < 0 ? 0 : j > 4 ? 4 : j;
            col = DIRT[j];
            // solchi delle ruote
            const horiz = R.w > R.h;
            const t = horiz ? (y - R.y / k) / (R.h / k) : (x - R.x / k) / (R.w / k);
            if (Math.abs(t - 0.3) < 0.04 || Math.abs(t - 0.7) < 0.04) col = DIRT[0];
            break;
          }
        }
        for (const F of zone.fields) {
          if (inRect(x, y, F, 0)) {
            const row = Math.floor((y - F.y / k) / 8);
            const inRow = Math.floor(((y - F.y / k) % 8) / 2);
            col = FIELD[inRow === 0 ? 3 : inRow === 3 ? 0 : inRow === 1 ? 2 : 1];
            if (r() < 0.15) col = FIELD[Math.max(0, FIELD.indexOf(col) - 1)];
            const px = Math.floor(((x + row * 6) % 14) / 2);
            if (!F.crop && inRow < 3 && px < 3) col = hex(inRow === 0 ? (px === 1 ? '#6f9a60' : '#4d7344') : '#355236');   // cavoli
            if (F.crop && inRow < 2 && px % 2 === 0) col = hex(inRow === 0 ? '#c9a84a' : '#8a6e2c');                    // grano
            break;
          }
        }
        const o = (y * w + x) * 4;
        d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    const onRoad = (x, y) => zone.roads.some((R) => inRect(x, y, R, 1));
    // ciuffi d'erba, fiori, sassi
    for (let i = 0; i < w * h / 260; i++) {
      const x = (r() * w) | 0, y = (r() * h) | 0;
      if (onRoad(x, y) || zone.fields.some((F) => inRect(x, y, F, 1))) continue;
      const t = r();
      if (t < 0.8) {
        // ciuffo d'erba: tre fili con punta chiara e ombra alla base
        const c1 = r() < 0.5 ? '#2f3f33' : '#384a3a';
        g.fillStyle = c1;
        g.fillRect(x, y, 1, 4); g.fillRect(x - 2, y + 1, 1, 3); g.fillRect(x + 2, y + 1, 1, 3); g.fillRect(x - 1, y + 2, 1, 2); g.fillRect(x + 1, y + 2, 1, 2);
        g.fillStyle = '#4c6450'; g.fillRect(x, y, 1, 1); g.fillRect(x - 2, y + 1, 1, 1);
        g.fillStyle = '#121a16'; g.fillRect(x - 2, y + 4, 5, 1);
      } else if (t < 0.86) {
        // fiorellino: petali attorno a un centro
        g.fillStyle = '#2a3a2e'; g.fillRect(x, y + 1, 1, 2);
        g.fillStyle = ['#c9b8e8', '#e8d9a0', '#d9a0b8', '#9fc0e8'][(r() * 4) | 0];
        g.fillRect(x - 1, y - 1, 1, 1); g.fillRect(x + 1, y - 1, 1, 1); g.fillRect(x, y - 2, 1, 1); g.fillRect(x, y, 1, 1);
        g.fillStyle = '#f2d36b'; g.fillRect(x, y - 1, 1, 1);
      } else {
        // sasso con luce e ombra
        g.fillStyle = '#4a4458'; g.fillRect(x, y, 4, 2); g.fillRect(x + 1, y - 1, 2, 1);
        g.fillStyle = '#6a6478'; g.fillRect(x + 1, y - 1, 2, 1); g.fillRect(x, y, 1, 1);
        g.fillStyle = '#16121c'; g.fillRect(x, y + 2, 4, 1);
      }
    }
    // ciottoli sulle strade
    for (let i = 0; i < w * h / 300; i++) {
      const x = (r() * w) | 0, y = (r() * h) | 0;
      if (!onRoad(x, y)) continue;
      g.fillStyle = '#5a4c48'; g.fillRect(x, y, 2, 1);
      g.fillStyle = '#6e5e58'; g.fillRect(x, y, 1, 1);
      g.fillStyle = '#1e181a'; g.fillRect(x, y + 1, 2, 1);
    }
    // bordo del mondo: siepe scura
    g.fillStyle = '#0b0910';
    const hb = Math.round(30 / k);
    g.fillRect(0, 0, w, hb); g.fillRect(0, h - hb, w, hb); g.fillRect(0, 0, hb, h); g.fillRect(w - hb, 0, hb, h);
    return c;
  };

  // ---------- oggetti ----------
  const STONE = ['#2c2838', '#433e52', '#5a546c', '#78718c'];
  const MOSS = ['#1e3324', '#2d4a32', '#3f6644'];
  const WOOD = ['#2a1a12', '#46301f', '#644630', '#82603f'];
  const LEAF = ['#0f1d17', '#173027', '#21443a', '#2f5c4a', '#43785e'];

  // muro di pietre squadrate su (x,y,w,h) dentro pb
  function stones(pb, x0, y0, w, h, r, clipTop) {
    for (let y = y0; y < y0 + h; y++) {
      const row = Math.floor((y - y0) / 7), ry = (y - y0) % 7;
      const off = row % 2 ? 0 : 6;
      for (let x = x0; x < x0 + w; x++) {
        if (clipTop && y < clipTop(x)) continue;
        const bx = (x - x0 + off) % 12;
        let c = STONE[1];
        if (ry === 6 || bx === 0) c = STONE[0];                 // fuga
        else if (ry === 0 || bx === 1) c = STONE[2];            // spigolo illuminato
        else if (ry === 5 || bx === 11) c = '#38334a';             // lato in ombra
        if (c === STONE[1] && r() < 0.08) c = r() < 0.5 ? STONE[0] : '#4e485f';
        pb.set(x, y, c);
      }
    }
  }

  function houseSprite(o) {
    const k = K(), r = rnd((o.x * 31 + o.y * 17) | 0);
    const wallH = Math.round(46 / k), roofOver = Math.round(8 / k);
    const fw = Math.round(o.w / k);
    const W = fw + roofOver * 2 + 2;
    const roofTop = 10;                                        // spazio per il comignolo
    const ridge = roofTop + Math.round((o.h + 4 + 10) / k);    // fine del tetto (vista dall'alto)
    const H = ridge + wallH + 5;
    const pb = new PB(W, H);
    const wx = roofOver + 1, wy = ridge - 3;
    const plaster = [['#5e5248', '#7a6c5e', '#93846f', '#a8987f'], ['#4a4652', '#625d6c', '#7a7486', '#8e889a'], ['#605040', '#7c6a54', '#968268', '#ab977b']][o.hue];
    // muro intonacato, un po' macchiato, più chiaro in alto
    for (let y = wy; y < wy + wallH; y++)
      for (let x = wx; x < wx + fw; x++) {
        const t = (y - wy) / wallH;
        let c = plaster[t < 0.15 ? 2 : 1];
        if (r() < 0.1) c = plaster[0]; else if (r() < 0.04) c = plaster[3];
        pb.set(x, y, c);
      }
    stones(pb, wx, wy + wallH - 10, fw, 10, r);                // zoccolo di pietra
    // travi a vista: verticali, orizzontale a metà, controventi a croce
    const beam = (x0, y0, x1, y1) => {
      pb.line(x0, y0, x1, y1, WOOD[1]); pb.line(x0 + 1, y0, x1 + 1, y1, WOOD[2]);
      pb.line(x0 + 2, y0, x1 + 2, y1, WOOD[0]);
    };
    const midY = wy + Math.round(wallH * 0.45);
    for (let x = wx; x < wx + fw - 3; x += 20) beam(x, wy, x, wy + wallH - 11);
    beam(wx + fw - 3, wy, wx + fw - 3, wy + wallH - 11);
    for (let i = 0; i < 3; i++) pb.line(wx, midY + i, wx + fw - 1, midY + i, [WOOD[2], WOOD[1], WOOD[0]][i]);
    for (let i = 0; i < 3; i++) pb.line(wx, wy + i, wx + fw - 1, wy + i, [WOOD[1], WOOD[1], WOOD[0]][i]);
    for (let x = wx + 20; x + 20 <= wx + fw; x += 40) {
      pb.line(x + 3, midY, x + 18, wy + 3, WOOD[1]); pb.line(x + 4, midY, x + 19, wy + 3, WOOD[0]);
      pb.line(x + 3, wy + 3, x + 18, midY, WOOD[1]); pb.line(x + 4, wy + 3, x + 19, midY, WOOD[0]);
    }
    // porta ad arco con assi, borchie e maniglia
    const dw = 16, dx = wx + Math.round(fw / 2) - dw / 2, dy = wy + wallH - 30;
    for (let y = dy - 2; y < wy + wallH; y++)
      for (let x = dx - 2; x < dx + dw + 2; x++) {
        const ex = x - (dx + dw / 2 - 0.5), ey = y - (dy + 6);
        if (ey < 0 && ex * ex + ey * ey * 2.2 > (dw / 2 + 2) ** 2) continue;
        pb.set(x, y, STONE[2]);
      }
    for (let y = dy; y < wy + wallH; y++)
      for (let x = dx; x < dx + dw; x++) {
        const ex = x - (dx + dw / 2 - 0.5), ey = y - (dy + 6);
        if (ey < 0 && ex * ex + ey * ey * 2.2 > (dw / 2) ** 2) continue;
        const plank = (x - dx) % 4;
        pb.set(x, y, plank === 0 ? WOOD[0] : plank === 1 ? WOOD[3] : WOOD[2]);
      }
    for (const yy of [dy + 8, dy + 20]) for (let x = dx; x < dx + dw; x++) pb.set(x, yy, '#2a2530');
    pb.set(dx + dw - 4, dy + 15, '#f2c14e'); pb.set(dx + dw - 4, dy + 16, '#b07a1d');
    // finestre illuminate con davanzale, croce e riflesso
    const win = (x, y) => {
      for (let yy = y - 2; yy <= y + 13; yy++) for (let xx = x - 2; xx <= x + 13; xx++) pb.set(xx, yy, WOOD[0]);
      for (let yy = y; yy < y + 12; yy++)
        for (let xx = x; xx < x + 12; xx++) pb.set(xx, yy, yy < y + 4 ? '#fff0b8' : yy < y + 8 ? '#ffd477' : '#f2b84a');
      pb.line(x + 5, y, x + 5, y + 11, WOOD[1]); pb.line(x + 6, y, x + 6, y + 11, WOOD[0]);
      pb.line(x, y + 5, x + 11, y + 5, WOOD[1]); pb.line(x, y + 6, x + 11, y + 6, WOOD[0]);
      pb.set(x + 1, y + 1, '#ffffff'); pb.set(x + 2, y + 1, '#ffffff'); pb.set(x + 1, y + 2, '#ffffff');
      for (let xx = x - 3; xx <= x + 14; xx++) { pb.set(xx, y + 14, STONE[3]); pb.set(xx, y + 15, STONE[1]); }
    };
    win(wx + 7, wy + 12);
    win(wx + fw - 20, wy + 12);
    if (fw > 140) win(wx + Math.round(fw / 2) + 22, wy + 12);
    // tetto a scandole, visto dall'alto in obliquo
    const roof = [['#1c1422', '#2b2034', '#3a2c46', '#4c3a5a'], ['#16161e', '#22222e', '#30303e', '#40404f'], ['#24140f', '#38201a', '#4e2e24', '#653d30']][o.hue];
    for (let y = roofTop; y < ridge + 1; y++) {
      const row = Math.floor((y - roofTop) / 6), ry = (y - roofTop) % 6;
      const t = (y - roofTop) / (ridge - roofTop);
      const inset = Math.round((1 - t) * 4);
      for (let x = inset; x < W - inset; x++) {
        let c = roof[t < 0.25 ? 3 : t < 0.6 ? 2 : 1];
        const sx = (x + row * 5) % 10;
        if (ry === 5) c = roof[0];                                         // ombra sotto la fila
        else if (sx === 0) c = roof[0];                                    // fessura tra le scandole
        else if (ry === 0 || sx === 1) c = roof[Math.min(3, roof.indexOf(c) + 1)];   // bordo illuminato
        else if (r() < 0.05) c = roof[Math.max(0, roof.indexOf(c) - 1)];
        pb.set(x, y, c);
      }
    }
    for (let x = 4; x < W - 4; x++) { pb.set(x, roofTop, roof[3]); pb.set(x, roofTop + 1, roof[3]); }   // colmo illuminato
    for (let x = 0; x < W; x++) { pb.set(x, ridge + 1, roof[0]); pb.set(x, ridge + 2, roof[0]); pb.set(x, ridge + 3, '#0c0810'); }
    // comignolo di pietra con fumo
    const cx = W - roofOver - 24;
    stones(pb, cx, 2, 14, roofTop + 10, r);
    for (let x = cx - 2; x < cx + 16; x++) { pb.set(x, 0, STONE[3]); pb.set(x, 1, STONE[2]); }
    pb.outline(OUTLINE);
    return { pb, wx: o.x - (roofOver + 1) * k, wy: o.y + o.h - (wy + wallH) * k };
  }

  function treeSprite(o) {
    const k = K(), r = rnd((o.x * 13 + o.y * 7) | 0), s = o.size;
    const W = Math.round(52 * s / k * 1.1) + 8, H = Math.round(82 * s / k) + 6;
    const pb = new PB(W, H);
    const bx = Math.round(W / 2), by = H - 3;
    // tronco con corteccia e radici
    const tr = Math.round(24 * s / k);
    pb.capsule(bx, by - 1, bx, by - tr, 5 * s + 1, 4 * s + 0.6, WOOD);
    for (let i = 0; i < 6; i++) { const yy = by - 4 - ((r() * tr) | 0); pb.line(bx - 2 + ((r() * 4) | 0), yy, bx - 2 + ((r() * 4) | 0), yy + 4, WOOD[0]); }
    pb.capsule(bx - 2, by - 2, bx - 9, by + 1, 2.6, 1.6, WOOD);
    pb.capsule(bx + 2, by - 2, bx + 8, by, 2.6, 1.6, WOOD);
    // chioma: tante palle di foglie, dal fondo verso l'alto
    const blobs = [[0, -50, 21], [-14, -40, 15], [14, -40, 15], [-8, -62, 15], [9, -61, 14], [0, -70, 11], [-18, -52, 11], [18, -52, 11]];
    for (const [ox, oy, rr] of blobs) {
      const cx = bx + ox * s / k, cy = by + oy * s / k, R = rr * s / k;
      pb.blob(cx, cy, R, R * 0.9, LEAF.slice(0, 4));
    }
    // ciuffi di foglie: piccole foglie illuminate con ombra sotto, e buchi scuri
    for (let i = 0; i < pb.w * pb.h / 14; i++) {
      const x = (r() * pb.w) | 0, y = (r() * pb.h * 0.8) | 0, c = pb.get(x, y);
      if (!c || WOOD.includes(c)) continue;
      if (c === LEAF[3] || c === LEAF[2]) {
        pb.set(x, y, LEAF[4]); pb.set(x + 1, y, LEAF[4]); pb.set(x - 1, y + 1, LEAF[3]);
        pb.set(x, y + 1, LEAF[3]); pb.set(x + 1, y + 1, LEAF[1]); pb.set(x, y + 2, LEAF[1]);
      } else if (r() < 0.4) { pb.set(x, y, LEAF[0]); pb.set(x + 1, y, LEAF[0]); }
    }
    pb.outline(OUTLINE);
    return { pb, wx: o.x - bx * k, wy: o.y - by * k };
  }

  function ruinSprite(o) {
    const k = K(), r = rnd((o.x * 7 + o.y * 3) | 0);
    const w = Math.round(o.w / k), tall = Math.round(o.tall / k), dep = Math.round(o.h / k);
    const H = tall + dep + 1;
    const pb = new PB(w + 2, H + 2);
    // bordo superiore spezzato
    const steps = Math.max(2, Math.round(w / 18));
    const tops = [];
    for (let i = 0; i <= steps; i++) tops.push(Math.round(((Math.sin(o.x * 0.37 + i * 2.1) + 1) / 2) * tall * 0.45));
    const topAt = (x) => {
      const f = (x / w) * steps, i = Math.min(steps - 1, Math.floor(f));
      return tops[i] + (tops[i + 1] - tops[i]) * (f - i);
    };
    // cima del muro (spessore visto dall'alto), pietre irregolari
    for (let x = 0; x < w; x++) {
      const t = Math.round(topAt(x));
      for (let y = t; y < t + dep; y++) {
        const cell = (Math.floor(x / 9) * 7 + Math.floor((y - t) / 6) * 13) % 5;
        let c = cell === 0 ? STONE[2] : STONE[3];
        if (x % 9 === 0 || (y - t) % 6 === 0) c = STONE[1];
        pb.set(x + 1, y + 1, c);
      }
    }
    // facciata a blocchi con luce e ombra
    for (let x = 0; x < w; x++) {
      const t = Math.round(topAt(x)) + dep;
      for (let y = t; y < H; y++) {
        const row = Math.floor(y / 7), ry = y % 7, bxx = (x + (row % 2 ? 0 : 6)) % 12;
        let c = STONE[1];
        if (ry === 6 || bxx === 0) c = STONE[0];
        else if (ry === 0 || bxx === 1) c = STONE[2];
        else if (ry === 5 || bxx === 11) c = '#38334a';
        if (y > H - 8 - ((x * 7) % 5) && r() < 0.7) c = MOSS[(r() * 3) | 0];          // muschio alla base
        if (c === STONE[1] && r() < 0.06) c = STONE[0];
        pb.set(x + 1, y + 1, c);
      }
      if (r() < 0.3) { pb.set(x + 1, Math.round(topAt(x)) + 1, MOSS[2]); pb.set(x + 1, Math.round(topAt(x)) + 2, MOSS[1]); }
    }
    // edera con foglioline
    for (let i = 0; i < w / 10; i++) {
      let x = 1 + ((r() * w) | 0), y = Math.round(topAt(x - 1)) + dep + 1;
      for (let j = 0; j < 8 + r() * 16; j++) {
        pb.set(x, y, MOSS[0]);
        if (j % 3 === 0) { pb.set(x + 1, y, MOSS[2]); pb.set(x - 1, y + 1, MOSS[1]); }
        y++; x += r() < 0.3 ? (r() < 0.5 ? -1 : 1) : 0;
      }
    }
    pb.outline(OUTLINE);
    return { pb, wx: o.x - k, wy: o.y + o.h - (H + 1) * k };
  }

  function archSprite(o) {
    const k = K(), r = rnd((o.x * 5 + o.y) | 0);
    const w = Math.round(o.w / k), tall = Math.round(o.tall / k);
    const pb = new PB(w + 2, tall + 8);
    const cx = w / 2, inner = w / 2 - Math.round(16 / k), sp = tall - Math.round(30 / k);
    stones(pb, 1, 5, w, tall, r);
    for (let x = 1; x <= w; x++) { pb.set(x, 1, STONE[3]); pb.set(x, 2, STONE[3]); pb.set(x, 3, STONE[2]); pb.set(x, 4, STONE[0]); }
    // vano dell'arco, con conci illuminati sul bordo
    for (let y = 5; y < tall + 5; y++)
      for (let x = 1; x <= w; x++) {
        const dx = x - 0.5 - cx, yy = y - 5;
        const d = yy > tall - sp ? Math.abs(dx) : Math.hypot(dx, (tall - sp) - yy);
        if (d < inner) pb.px[y * pb.w + x] = null;
        else if (d < inner + 2) pb.set(x, y, STONE[3]);
        else if (d < inner + 3) pb.set(x, y, STONE[0]);
      }
    // chiave di volta
    const ky = 5 + tall - sp - inner - 2;
    for (let y = ky - 4; y <= ky + 2; y++) for (let x = Math.round(cx) - 3; x <= Math.round(cx) + 2; x++)
      pb.set(x, y, y === ky - 4 || x === Math.round(cx) - 3 ? STONE[3] : y === ky + 2 || x === Math.round(cx) + 2 ? STONE[0] : STONE[2]);
    pb.outline(OUTLINE);
    return { pb, wx: o.x - k, wy: o.y + o.h - (tall + 7) * k };
  }

  function fenceSprite(o) {
    const k = K();
    const w = Math.max(2, Math.round(o.w / k)), H = Math.round(22 / k);
    const pb = new PB(w + 2, H + 2);
    // due traverse con venature
    for (const ty of [Math.round(H * 0.32), Math.round(H * 0.68)]) {
      for (let x = 1; x <= w; x++) {
        pb.set(x, ty, WOOD[3]); pb.set(x, ty + 1, WOOD[2]); pb.set(x, ty + 2, x % 7 === 0 ? WOOD[0] : WOOD[2]); pb.set(x, ty + 3, WOOD[0]);
      }
    }
    // pali appuntiti
    for (let x = 3; x < w - 1; x += 14) {
      for (let y = 4; y < H + 1; y++) { pb.set(x, y, WOOD[3]); pb.set(x + 1, y, WOOD[2]); pb.set(x + 2, y, WOOD[2]); pb.set(x + 3, y, WOOD[1]); }
      pb.set(x + 1, 2, WOOD[3]); pb.set(x + 2, 2, WOOD[2]); pb.set(x, 3, WOOD[3]); pb.set(x + 1, 3, WOOD[3]); pb.set(x + 2, 3, WOOD[2]); pb.set(x + 3, 3, WOOD[1]);
      pb.set(x + 1, H - 6, WOOD[0]);
    }
    pb.outline(OUTLINE);
    return { pb, wx: o.x - k, wy: o.y + o.h - (H + 1) * k };
  }

  function lampSprite(o) {
    const k = K();
    const W = 22, H = Math.round(60 / k);
    const pb = new PB(W, H);
    const IRON = ['#0c0a10', '#1b1820', '#2e2a36', '#45404f'];
    pb.capsule(11, H - 4, 11, 16, 2.2, 1.6, IRON);
    pb.poly([[5, H - 6], [17, H - 6], [16, H - 1], [6, H - 1]], IRON);
    pb.poly([[8, 22], [14, 22], [13, 26], [9, 26]], IRON);
    // lanterna con vetri e montanti
    pb.poly([[4, 6], [18, 6], [16, 20], [6, 20]], IRON);
    for (let y = 8; y < 19; y++) for (let x = 7; x < 16; x++) pb.set(x, y, y < 11 ? '#fffbe0' : y < 15 ? '#ffe08a' : '#ffbe55');
    pb.line(11, 8, 11, 18, IRON[1]);
    pb.set(8, 9, '#ffffff'); pb.set(8, 10, '#ffffff');
    pb.poly([[2, 6], [20, 6], [11, 0]], IRON);
    pb.set(11, 0, IRON[3]);
    pb.outline(OUTLINE);
    return { pb, wx: o.x - 11 * k, wy: o.y - (H - 1) * k };
  }


  // ---------- La Magione (zona 2) ----------
  // Pavimenti per stanza, muri con carta da parati e boiserie, arredi.
  const FLOORS = {
    parquet: ['#2a1810', '#3a2216', '#4a2c1c', '#5a3824'].map(hex),
    darkwood: ['#1a100c', '#241610', '#2e1c14', '#3a2418'].map(hex),
    marbleW: ['#5a5466', '#6c6678', '#7c778a', '#8e899c'].map(hex),
    marbleB: ['#141018', '#1c1822', '#26202c', '#302a38'].map(hex),
    rugRed: ['#3a0a16', '#520f20', '#6a162c', '#82203a'].map(hex),
    rugGreen: ['#0e2018', '#142a20', '#1c382a', '#264634'].map(hex),
    gold: ['#6a4410', '#a8741d', '#d4a63a', '#f2c14e'].map(hex),
  };
  RG.buildMansionPixels = function (zone) {
    const k = K();
    const w = Math.ceil(zone.w / k), h = Math.ceil(zone.h / k);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const img = g.createImageData(w, h), d = img.data;
    const r = rnd(zone.seed ^ 0x3a7), n2 = noise2(zone.seed ^ 0x91);
    const cols = zone.def.cols, cw = zone.w / cols / k, ch = zone.h / zone.def.rows / k;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const room = zone.rooms[Math.min(zone.def.rows - 1, (y / ch) | 0) * cols + Math.min(cols - 1, (x / cw) | 0)];
        const lx = x - room.c * cw, ly = y - room.r * ch;           // coordinate dentro la stanza
        const grain = n2(x / 3, y / 3) * 0.6 + r() * 0.4;
        let col;
        const marble = room.type === 'atrio' || room.type === 'pranzo';
        if (marble) {
          // scacchiera di marmo con venature
          const T = 22, black = ((Math.floor(lx / T) + Math.floor(ly / T)) & 1) === 1;
          const P = black ? FLOORS.marbleB : FLOORS.marbleW;
          let i = Math.floor(grain * 2.6) + (n2(x / 9 + 40, y / 9) > 0.72 ? 1 : 0);
          if (lx % T === 0 || ly % T === 0) i = 0; else if (lx % T === 1 || ly % T === 1) i = 3;
          col = P[Math.max(0, Math.min(3, i))];
        } else {
          // assi di legno sfalsate
          const P = room.type === 'biblioteca' ? FLOORS.darkwood : FLOORS.parquet;
          const plank = 9, row = Math.floor(ly / plank), off = (row * 37) % 60;
          let i = 1 + Math.floor(grain * 2.2);
          if (ly % plank === 0) i = 0;
          else if ((lx + off) % 60 === 0) i = 0;
          else if (ly % plank === 1) i = Math.min(3, i + 1);
          col = P[Math.max(0, Math.min(3, i))];
        }
        // tappeti: grande al centro (salone, atrio, biblioteca), passatoia (galleria)
        const cx = cw / 2, cy = ch / 2;
        let rx = 0, ry = 0;
        if (room.type === 'salone') { rx = cw * 0.3; ry = ch * 0.24; }
        else if (room.type === 'atrio') { rx = cw * 0.22; ry = ch * 0.22; }
        else if (room.type === 'biblioteca') { rx = cw * 0.18; ry = ch * 0.1; }
        else if (room.type === 'galleria') { rx = cw * 0.38; ry = ch * 0.09; }
        const ax = Math.abs(lx - cx), ay = Math.abs(ly - cy - (room.type === 'salone' ? ch * 0.08 : 0));
        if (rx && ax < rx && ay < ry) {
          const RUG = room.type === 'biblioteca' ? FLOORS.rugGreen : FLOORS.rugRed;
          const edge = Math.min(rx - ax, ry - ay);
          if (edge < 2) col = FLOORS.gold[1];
          else if (edge < 4) col = FLOORS.gold[3];
          else if (edge < 6) col = RUG[0];
          else if (edge < 9) col = ((Math.floor(ax / 3) + Math.floor(ay / 3)) & 1) ? FLOORS.gold[2] : RUG[1];
          else {
            // motivo a rombi
            const m = (Math.abs((ax % 24) - 12) + Math.abs((ay % 24) - 12));
            col = m < 3 ? FLOORS.gold[2] : m < 5 ? RUG[3] : m > 20 ? RUG[0] : RUG[1 + ((grain * 2) | 0)];
          }
          if (ax > rx - 1 && (ay | 0) % 3 === 0) col = FLOORS.gold[2];                 // frange
        }
        const o = (y * w + x) * 4;
        d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // ombra ai piedi dei muri (sotto la boiserie)
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (const o of zone.obstacles) if (o.kind === 'wallH') g.fillRect(Math.round(o.x / k), Math.round((o.y + o.h) / k), Math.round(o.w / k), 6);
    for (const o of zone.obstacles) if (o.kind === 'wallV') g.fillRect(Math.round((o.x + o.w) / k), Math.round(o.y / k), 5, Math.round(o.h / k));
    return c;
  };

  const PAPER = ['#240a16', '#34101f', '#46182c', '#5a2238'];
  const WAIN = ['#1a0e0a', '#2a1810', '#3c2418', '#523422'];
  const GOLD = ['#6a4410', '#a8741d', '#d4a63a', '#f2c14e'];
  const CAP = ['#100a0c', '#1e1418', '#2c2026', '#3c2e34'];
  const FACE = 52;   // altezza della facciata dei muri, in pixel del mondo

  // facciata di muro: carta da parati a righe damascate, boiserie, zoccolo
  function wallFace(pb, x0, y0, w, H, r, outer) {
    const wain = Math.round(H * 0.42);
    for (let y = y0; y < y0 + H; y++) for (let x = x0; x < x0 + w; x++) {
      const t = y - y0;
      let c;
      if (t < H - wain) {
        const stripe = (x - x0) % 14;
        c = stripe < 2 ? PAPER[0] : stripe < 7 ? PAPER[1] : PAPER[2];
        const dm = Math.abs(((x - x0) % 14) - 9) + Math.abs((t % 12) - 6);
        if (stripe >= 7 && dm < 3) c = PAPER[3];
        if (t < 3) c = t === 0 ? GOLD[2] : t === 1 ? GOLD[1] : PAPER[0];           // cornice in alto
      } else if (t < H - wain + 3) c = t === H - wain ? GOLD[2] : WAIN[3];           // fascia dorata
      else if (t > H - 4) c = t === H - 1 ? '#0a0608' : WAIN[0];                     // zoccolo
      else {
        // pannelli della boiserie
        const px = (x - x0) % 26, py = t - (H - wain + 3);
        const ph = wain - 7;
        c = WAIN[1];
        if (px === 2 || py === 2) c = WAIN[3]; else if (px === 23 || py === ph - 2) c = WAIN[0];
        else if (px > 2 && px < 23 && py > 2 && py < ph - 2) c = r() < 0.08 ? WAIN[0] : WAIN[2];
      }
      pb.set(x, y, c);
    }
    // quadri con cornice dorata o finestre (muri esterni) sulla carta da parati
    for (let x = x0 + 30 + ((r() * 40) | 0); x + 30 < x0 + w - 20; x += 90 + ((r() * 70) | 0)) {
      const fw = 22 + ((r() * 10) | 0), fh = Math.min(H - wain - 10, 26), fy = y0 + 6;
      for (let yy = fy; yy < fy + fh; yy++) for (let xx = x; xx < x + fw; xx++) {
        const edge = xx === x || yy === fy || xx === x + fw - 1 || yy === fy + fh - 1;
        const edge2 = xx === x + 1 || yy === fy + 1 || xx === x + fw - 2 || yy === fy + fh - 2;
        let c;
        if (edge) c = GOLD[0]; else if (edge2) c = GOLD[2];
        else if (outer) c = (yy - fy) < fh / 2 ? '#2a3a6a' : '#1c2850';               // notte dalla finestra
        else c = ['#2a1c30', '#3a2a24', '#1c2a24'][(x * 7) % 3];                         // ritratto scuro
        pb.set(xx, yy, c);
      }
      if (outer) {
        pb.line(x + fw / 2, fy + 2, x + fw / 2, fy + fh - 3, GOLD[0]);
        pb.set(x + 5, fy + 5, '#e8eeff'); pb.set(x + 6, fy + 5, '#c8d4ff');           // luna
      } else {
        // volto pallido nel ritratto
        const fx = x + (fw >> 1);
        for (let yy = fy + 7; yy < fy + 14; yy++) for (let xx = fx - 3; xx < fx + 3; xx++) pb.set(xx, yy, '#8a7a72');
        pb.set(fx - 2, fy + 9, '#ff2a3d'); pb.set(fx + 1, fy + 9, '#ff2a3d');
        for (let yy = fy + 14; yy < fy + fh - 2; yy++) for (let xx = fx - 6; xx < fx + 6; xx++) pb.set(xx, yy, '#120c14');
      }
    }
  }
  // cima del muro vista dall'alto: modanatura scura
  function wallCap(pb, x0, y0, w, h) {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      const ex = Math.min(x - x0, x0 + w - 1 - x), ey = Math.min(y - y0, y0 + h - 1 - y);
      const e = Math.min(ex, ey);
      pb.set(x, y, e === 0 ? CAP[0] : e === 1 ? CAP[3] : e === 2 ? CAP[2] : CAP[1]);
    }
  }

  function wallHSprite(o) {
    const k = K(), r = rnd((o.x * 3 + o.y * 11) | 0);
    const w = Math.round(o.w / k), cap = Math.round(o.h / k), F = Math.round(FACE / k);
    const pb = new PB(w, cap + F);
    wallCap(pb, 0, 0, w, cap);
    wallFace(pb, 0, cap, w, F, r, o.outer && o.y < 10);
    return { pb, wx: o.x, wy: o.y + o.h - (cap + F) * k };
  }
  // muro verticale: la cima per tutta la lunghezza, la facciata solo in fondo
  function wallVSprite(o) {
    const k = K(), r = rnd((o.x * 5 + o.y * 13) | 0);
    const w = Math.round(o.w / k), hh = Math.round(o.h / k), F = Math.round(FACE / k);
    const pb = new PB(w, hh);
    wallCap(pb, 0, 0, w, hh - F);
    wallFace(pb, 0, hh - F, w, F, r, false);
    return { pb, wx: o.x, wy: o.y, chunks: true };
  }
  function pillarSprite(o) {
    const k = K();
    const w = Math.round(o.w / k), hh = Math.round(o.h / k), F = Math.round(FACE / k);
    const pb = new PB(w, hh + F - Math.round(4 / k));
    wallCap(pb, 0, 0, w, hh - Math.round(4 / k));
    for (let y = hh - Math.round(4 / k); y < pb.h; y++) for (let x = 0; x < w; x++) {
      const e = Math.min(x, w - 1 - x);
      pb.set(x, y, e === 0 ? '#0a0608' : e < 3 ? WAIN[3] : (x % 6 === 0 ? WAIN[0] : WAIN[2]));
    }
    for (let x = 0; x < w; x++) { pb.set(x, hh - Math.round(4 / k), GOLD[2]); pb.set(x, pb.h - 3, GOLD[1]); }
    return { pb, wx: o.x, wy: o.y + o.h - pb.h * k };
  }

  // mobile alto addossato al muro (scaffale, credenza): pianta o.w×o.h, alto `tall`
  function tallBox(o, tall, front) {
    const k = K();
    const w = Math.round(o.w / k), dep = Math.round(o.h / k), T = Math.round(tall / k);
    const pb = new PB(w + 2, dep + T + 2);
    // ripiano superiore
    for (let y = 1; y <= dep; y++) for (let x = 1; x <= w; x++) pb.set(x, y, y === 1 ? WOOD[3] : y < 4 ? WOOD[2] : WOOD[1]);
    front(pb, 1, dep + 1, w, T);
    pb.outline(OUTLINE);
    return { pb, wx: o.x - k, wy: o.y + o.h - (dep + T + 1) * k };
  }
  const BOOKS = ['#5a1420', '#1c3a5a', '#2a4a2a', '#6a5a20', '#4a2a5a', '#7a3a1a', '#2a2a3a'];
  function bookshelfSprite(o) {
    const r = rnd((o.x * 7 + o.y * 3) | 0);
    return tallBox(o, o.double ? 44 : 62, (pb, x0, y0, w, T) => {
      for (let y = y0; y < y0 + T; y++) for (let x = x0; x < x0 + w; x++) pb.set(x, y, WOOD[0]);
      const shelves = o.double ? 3 : 4, sh = Math.floor((T - 4) / shelves);
      for (let i = 0; i < shelves; i++) {
        const sy = y0 + 2 + i * sh;
        let x = x0 + 3;
        while (x < x0 + w - 4) {
          const bw = 2 + ((r() * 3) | 0), bh = sh - 3 - ((r() * 4) | 0), col = BOOKS[(r() * BOOKS.length) | 0];
          if (r() < 0.08) { x += bw + 2; continue; }
          for (let yy = sy + sh - 1 - bh; yy < sy + sh - 1; yy++) for (let xx = x; xx < Math.min(x + bw, x0 + w - 3); xx++)
            pb.set(xx, yy, xx === x ? '#0c0808' : yy === sy + sh - 1 - bh ? GOLD[1] : col);
          if (bh > 6) pb.set(x + 1, sy + sh - 4, GOLD[2]);
          x += bw;
        }
        for (let x2 = x0; x2 < x0 + w; x2++) { pb.set(x2, sy + sh - 1, WOOD[3]); pb.set(x2, sy + sh, WOOD[1]); }
      }
      for (let y = y0; y < y0 + T; y++) { pb.set(x0, y, WOOD[2]); pb.set(x0 + 1, y, WOOD[1]); pb.set(x0 + w - 1, y, WOOD[0]); pb.set(x0 + w - 2, y, WOOD[1]); }
    });
  }
  function cabinetSprite(o) {
    return tallBox(o, 40, (pb, x0, y0, w, T) => {
      for (let y = y0; y < y0 + T; y++) for (let x = x0; x < x0 + w; x++) {
        const px = (x - x0) % Math.round(w / 3), py = y - y0;
        pb.set(x, y, py < 2 ? WOOD[3] : px === 0 ? WOOD[0] : px === 1 ? WOOD[3] : WOOD[2]);
      }
      for (let i = 0; i < 3; i++) pb.set(x0 + Math.round(w / 3) * i + Math.round(w / 6), y0 + (T >> 1), GOLD[3]);
      // piatti e candela sopra
      for (let i = 0; i < 3; i++) { const cx = x0 + 10 + i * Math.round((w - 20) / 2); pb.set(cx, y0 - 3, '#e8e2f4'); pb.set(cx + 1, y0 - 3, '#c8c2d4'); pb.set(cx, y0 - 2, '#c8c2d4'); }
    });
  }
  function fireplaceSprite(o) {
    return tallBox(o, 50, (pb, x0, y0, w, T) => {
      for (let y = y0; y < y0 + T; y++) for (let x = x0; x < x0 + w; x++) {
        const row = Math.floor((y - y0) / 6), bxx = (x - x0 + (row % 2 ? 0 : 5)) % 10;
        pb.set(x, y, (y - y0) % 6 === 0 || bxx === 0 ? STONE[0] : STONE[(y - y0) < 4 ? 3 : 2]);
      }
      // bocca del camino con il fuoco
      const fw = Math.round(w * 0.55), fx = x0 + ((w - fw) >> 1), fy = y0 + 12;
      for (let y = fy; y < y0 + T; y++) for (let x = fx; x < fx + fw; x++) {
        const t = (y - fy) / (y0 + T - fy), dx = Math.abs(x - fx - fw / 2) / (fw / 2);
        let c = '#0a0406';
        if (t > 0.35 && dx < 1 - (1 - t) * 0.8) c = t > 0.8 ? '#ffe08a' : t > 0.6 ? '#ff9a2a' : '#c8401a';
        pb.set(x, y, c);
      }
      for (let x = x0 - 1; x < x0 + w + 1; x++) { pb.set(x, y0 + 1, GOLD[1]); pb.set(x, y0 + 2, WOOD[2]); }
    });
  }
  // mobili bassi (pianta vista dall'alto con un bordo davanti)
  function lowBox(o, tall, top, front) {
    const k = K();
    const w = Math.round(o.w / k), dep = Math.round(o.h / k), T = Math.round(tall / k);
    const pb = new PB(w + 2, dep + T + 2);
    top(pb, 1, 1, w, dep);
    front(pb, 1, dep + 1, w, T);
    pb.outline(OUTLINE);
    return { pb, wx: o.x - k, wy: o.y + o.h - (dep + T + 1) * k };
  }
  function tableSprite(o) {
    return lowBox(o, 16, (pb, x0, y0, w, h) => {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
        const e = Math.min(x - x0, y - y0, x0 + w - 1 - x, y0 + h - 1 - y);
        pb.set(x, y, e < 2 ? WOOD[2] : e < 6 ? '#e8e2f4' : e < 7 ? '#c8c2d4' : '#e8e2f4');     // tovaglia bianca
      }
      // candelabro, piatti e calici
      const cy = y0 + (h >> 1);
      for (let x = x0 + 16; x < x0 + w - 12; x += 22) {
        pb.blob(x, cy - 8, 3, 2, ['#8a84a0', '#c8c2d4', '#ffffff', '#ffffff']); pb.blob(x, cy + 8, 3, 2, ['#8a84a0', '#c8c2d4', '#ffffff', '#ffffff']);
        pb.set(x + 5, cy - 9, '#8e1129'); pb.set(x + 5, cy + 7, '#8e1129');
      }
      const mx = x0 + (w >> 1);
      for (let y = cy - 10; y < cy + 2; y++) pb.set(mx, y, GOLD[2]);
      for (const dx of [-5, 0, 5]) { pb.set(mx + dx, cy - 12, '#fff0b8'); pb.set(mx + dx, cy - 11, '#e8e2d0'); pb.set(mx + dx, cy - 10, '#e8e2d0'); }
      pb.line(mx - 5, cy - 9, mx + 5, cy - 9, GOLD[1]);
    }, (pb, x0, y0, w, T) => {
      for (let y = y0; y < y0 + T; y++) for (let x = x0; x < x0 + w; x++) {
        const t = y - y0;
        if (t < 5) pb.set(x, y, t < 1 ? '#c8c2d4' : (x % 8 < 4 ? '#e8e2f4' : '#d8d2e4'));     // tovaglia che pende
        else if ((x - x0) < 4 || (x0 + w - x) < 5 || Math.abs(x - x0 - w / 2) < 2) pb.set(x, y, WOOD[1]);   // gambe
      }
      // sedie
      for (let x = x0 + 10; x < x0 + w - 10; x += 26) for (let y = y0 + 3; y < y0 + T; y++) for (let xx = x; xx < x + 10; xx++)
        pb.set(xx, y, y - y0 < 5 ? '#6a162c' : (xx === x || xx === x + 9) ? WOOD[1] : null);
    });
  }
  function sofaSprite(o) {
    return lowBox(o, 18, (pb, x0, y0, w, h) => {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
        const back = y - y0 < 9, arm = x - x0 < 8 || x0 + w - x < 9;
        pb.set(x, y, back || arm ? (y - y0 < 2 ? '#a02a4a' : '#6a162c') : ((x - x0) % 30 === 0 ? '#3a0a16' : '#82203a'));
      }
      for (let x = x0 + 12; x < x0 + w - 12; x += 10) pb.set(x, y0 + 4, GOLD[2]);
    }, (pb, x0, y0, w, T) => {
      for (let y = y0; y < y0 + T; y++) for (let x = x0; x < x0 + w; x++) {
        const t = y - y0;
        if (t < T - 4) pb.set(x, y, t < 2 ? '#6a162c' : '#520f20');
        else if ((x - x0) < 4 || (x0 + w - x) < 5) pb.set(x, y, GOLD[1]);
      }
    });
  }
  function pianoSprite(o) {
    return lowBox(o, 22, (pb, x0, y0, w, h) => {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
        const curve = x - x0 > w * 0.55 && (y - y0) > h * (0.2 + 0.8 * Math.pow((x - x0 - w * 0.55) / (w * 0.45), 2));
        if (curve) continue;
        pb.set(x, y, (y - y0) < 2 ? '#3a3448' : '#0c0a10');
      }
      // tastiera
      for (let x = x0 + 2; x < x0 + w * 0.5; x++) { pb.set(x, y0 + h - 4, x % 3 === 0 ? '#0c0a10' : '#f4f0e8'); pb.set(x, y0 + h - 3, '#f4f0e8'); }
    }, (pb, x0, y0, w, T) => {
      for (let y = y0; y < y0 + T; y++) for (let x = x0; x < x0 + w * 0.6; x++) {
        const t = y - y0;
        pb.set(x, y, t < 6 ? '#1c1822' : ((x - x0) < 3 || Math.abs(x - x0 - w * 0.55) < 2) ? '#141018' : null);
      }
    });
  }
  // oggetti tondi in piedi: armatura, busto su colonna, pianta, candelabro, orologio
  function standing(o, W, H, draw) {
    const k = K();
    const pb = new PB(W, H);
    draw(pb, W >> 1, H - 2);
    pb.outline(OUTLINE);
    return { pb, wx: o.x - (W >> 1) * k, wy: o.y - (H - 2) * k };
  }
  const STEEL = ['#2a2a38', '#5a5a70', '#9a9ab0', '#e0e0f0'];
  function armorSprite(o) {
    return standing(o, 30, 96, (pb, cx, by) => {
      pb.poly([[cx - 9, by], [cx + 9, by], [cx + 7, by - 4], [cx - 7, by - 4]], WOOD);               // base
      pb.capsule(cx - 3, by - 5, cx - 3, by - 28, 3, 2.6, STEEL); pb.capsule(cx + 3, by - 5, cx + 3, by - 28, 3, 2.6, STEEL);
      pb.capsule(cx, by - 30, cx, by - 54, 7, 8, STEEL);                                             // corazza
      pb.blob(cx - 8, by - 54, 4, 3, STEEL); pb.blob(cx + 8, by - 54, 4, 3, STEEL);                  // spallacci
      pb.capsule(cx - 9, by - 52, cx - 10, by - 34, 2.6, 2.4, STEEL); pb.capsule(cx + 9, by - 52, cx + 8, by - 34, 2.6, 2.4, STEEL);
      pb.capsule(cx, by - 60, cx, by - 70, 5, 5, STEEL);                                             // elmo
      pb.line(cx - 3, by - 64, cx + 3, by - 64, '#0a0a10'); pb.line(cx - 3, by - 65, cx + 3, by - 65, '#0a0a10');
      pb.poly([[cx - 1, by - 76], [cx + 1, by - 76], [cx + 4, by - 84], [cx - 2, by - 82]], [V_RED[0], V_RED[1], V_RED[2], V_RED[3]]);   // pennacchio
      pb.line(cx + 12, by - 2, cx + 12, by - 80, STEEL[2]); pb.line(cx + 13, by - 2, cx + 13, by - 80, STEEL[1]);                   // alabarda
      pb.poly([[cx + 12, by - 80], [cx + 18, by - 74], [cx + 13, by - 70]], STEEL);
    });
  }
  const V_RED = ['#5a0a1a', '#8e1129', '#c21d3c', '#ff4a66'];
  const MARBLE = ['#5a5668', '#8e8aa0', '#c8c4d8', '#f0eef8'];
  function bustSprite(o) {
    return standing(o, 26, 70, (pb, cx, by) => {
      pb.capsule(cx, by - 2, cx, by - 36, 6, 5, MARBLE);
      pb.poly([[cx - 8, by - 36], [cx + 8, by - 36], [cx + 7, by - 40], [cx - 7, by - 40]], MARBLE);
      pb.blob(cx, by - 45, 8, 4, MARBLE);
      pb.blob(cx + 1, by - 54, 5, 6, MARBLE);
    });
  }
  function plantSprite(o) {
    const r = rnd((o.x + o.y * 3) | 0);
    return standing(o, 30, 46, (pb, cx, by) => {
      pb.poly([[cx - 7, by - 14], [cx + 7, by - 14], [cx + 5, by], [cx - 5, by]], ['#3a1a12', '#6a3420', '#8a4a2c', '#a8603a']);
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (r() - 0.5) * 2.4, l = 10 + r() * 14;
        pb.capsule(cx, by - 14, cx + Math.cos(a) * l, by - 14 + Math.sin(a) * l, 2.2, 1, LEAF);
      }
    });
  }
  function candelabraSprite(o) {
    return standing(o, 24, 72, (pb, cx, by) => {
      pb.poly([[cx - 6, by], [cx + 6, by], [cx + 2, by - 4], [cx - 2, by - 4]], GOLD);
      pb.capsule(cx, by - 4, cx, by - 46, 1.6, 1.2, GOLD);
      pb.line(cx - 7, by - 46, cx + 7, by - 46, GOLD[2]); pb.line(cx - 7, by - 45, cx + 7, by - 45, GOLD[0]);
      for (const dx of [-7, 0, 7]) {
        for (let y = by - 53; y < by - 46; y++) { pb.set(cx + dx, y, '#f0e8d0'); pb.set(cx + dx + 1, y, '#c8c0a8'); }
        pb.set(cx + dx, by - 55, '#fff0b8'); pb.set(cx + dx, by - 56, '#ffd477'); pb.set(cx + dx + 1, by - 55, '#ffb84a');
      }
    });
  }
  function clockSprite(o) {
    return tallBox(o, 70, (pb, x0, y0, w, T) => {
      for (let y = y0; y < y0 + T; y++) for (let x = x0; x < x0 + w; x++) pb.set(x, y, (x - x0) < 2 ? WOOD[3] : (x0 + w - x) < 3 ? WOOD[0] : WOOD[2]);
      const cx = x0 + (w >> 1), cy = y0 + 14;
      for (let y = cy - 9; y <= cy + 9; y++) for (let x = cx - 9; x <= cx + 9; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d < 8) pb.set(x, y, '#e8e2d0'); else if (d < 9.5) pb.set(x, y, GOLD[2]);
      }
      pb.line(cx, cy, cx, cy - 6, '#120a16'); pb.line(cx, cy, cx + 4, cy + 1, '#120a16');
      for (let y = cy + 16; y < y0 + T - 8; y++) for (let x = cx - 5; x <= cx + 5; x++) pb.set(x, y, '#120a10');
      pb.blob(cx, y0 + T - 16, 3, 3, GOLD);                                                         // pendolo
    });
  }

  const MAKERS = { house: houseSprite, tree: treeSprite, ruin: ruinSprite, arch: archSprite, fence: fenceSprite, lamp: lampSprite,
    wallH: wallHSprite, wallV: wallVSprite, pillar: pillarSprite, bookshelf: bookshelfSprite, cabinet: cabinetSprite,
    fireplace: fireplaceSprite, table: tableSprite, sofa: sofaSprite, piano: pianoSprite, armor: armorSprite, bust: bustSprite,
    plant: plantSprite, candelabra: candelabraSprite, clock: clockSprite };

  // Immagine dell'oggetto e dove disegnarla nel mondo (in cache sull'oggetto).
  const cache = new WeakMap();
  RG.obstacleSprite = function (o) {
    let spr = cache.get(o);
    if (!spr) {
      const m = MAKERS[o.kind];
      if (!m) return null;
      const made = m(o), { pb, wx, wy } = made;
      spr = { img: pb.toCanvas(false), x: wx, y: wy, chunks: !!made.chunks };
      cache.set(o, spr);
    }
    return spr;
  };
})(window.RG);
