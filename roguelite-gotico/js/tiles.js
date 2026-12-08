// Scenario in pixel art: terreno, case, alberi, rovine, archi, recinti e lampioni.
// Tutto è generato dal codice con js/pixelart.js, alla stessa scala degli
// sprite (1 pixel = RG.SPRITE_SCALE pixel del mondo), con seme fisso per
// ogni oggetto così la stessa partita si vede sempre uguale.
(function (RG) {
  'use strict';
  const { PB, rnd, OUTLINE } = RG.px;
  const K = () => RG.SPRITE_SCALE;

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
        const v = n1(x / 26, y / 26) * 0.7 + n2(x / 7, y / 7) * 0.3;
        let i = Math.floor(v * 4.2 + (r() - 0.5) * 0.9);
        i = i < 0 ? 0 : i > 4 ? 4 : i;
        let col = GRASS[i];
        // strade: terra battuta con bordo irregolare
        for (const R of zone.roads) {
          const edge = (n2(x / 3, y / 3) - 0.5) * 3;
          if (inRect(x, y, R, edge)) {
            let j = Math.floor(n2(x / 4 + 9, y / 4) * 3.5 + r() * 1.2);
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
            const row = Math.floor((y - F.y / k) / 4);
            const inRow = (y - F.y / k) % 4;
            col = FIELD[inRow === 0 ? 3 : inRow === 3 ? 0 : inRow === 1 ? 2 : 1];
            if (r() < 0.15) col = FIELD[Math.max(0, FIELD.indexOf(col) - 1)];
            const px = (x + row * 3) % 7;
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
    for (let i = 0; i < w * h / 130; i++) {
      const x = (r() * w) | 0, y = (r() * h) | 0;
      if (onRoad(x, y) || zone.fields.some((F) => inRect(x, y, F, 1))) continue;
      const t = r();
      if (t < 0.8) {
        g.fillStyle = r() < 0.5 ? '#2f3f33' : '#384a3a';
        g.fillRect(x, y, 1, 2); g.fillRect(x - 1, y + 1, 1, 1); g.fillRect(x + 1, y, 1, 1);
        g.fillStyle = '#121a16'; g.fillRect(x - 1, y + 2, 3, 1);
      } else if (t < 0.86) {
        g.fillStyle = ['#c9b8e8', '#e8d9a0', '#d9a0b8', '#9fc0e8'][(r() * 4) | 0];
        g.fillRect(x, y, 1, 1);
        g.fillStyle = '#2a3a2e'; g.fillRect(x, y + 1, 1, 1);
      } else {
        g.fillStyle = '#4a4458'; g.fillRect(x, y, 2, 1);
        g.fillStyle = '#6a6478'; g.fillRect(x, y, 1, 1);
        g.fillStyle = '#16121c'; g.fillRect(x, y + 1, 2, 1);
      }
    }
    // ciottoli sulle strade
    for (let i = 0; i < w * h / 160; i++) {
      const x = (r() * w) | 0, y = (r() * h) | 0;
      if (!onRoad(x, y)) continue;
      g.fillStyle = '#5a4c48'; g.fillRect(x, y, 1, 1);
      g.fillStyle = '#1e181a'; g.fillRect(x, y + 1, 1, 1);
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
      const row = Math.floor((y - y0) / 4), ry = (y - y0) % 4;
      const off = row % 2 ? 0 : 3;
      for (let x = x0; x < x0 + w; x++) {
        if (clipTop && y < clipTop(x)) continue;
        const bx = (x - x0 + off) % 7;
        let c = STONE[1];
        if (ry === 3 || bx === 0) c = STONE[0];
        else if (ry === 0) c = STONE[2];
        else if (bx === 1 && r() < 0.5) c = STONE[2];
        if (c === STONE[1] && r() < 0.06) c = STONE[0];
        pb.set(x, y, c);
      }
    }
  }

  function houseSprite(o) {
    const k = K(), r = rnd((o.x * 31 + o.y * 17) | 0);
    const wallH = Math.round(46 / k), roofOver = Math.round(8 / k);
    const fw = Math.round(o.w / k);
    const W = fw + roofOver * 2 + 2;
    const roofTop = 5;                                         // spazio per il comignolo
    const ridge = roofTop + Math.round((o.h + 4 + 10) / k);    // fine del tetto (vista dall'alto)
    const H = ridge + wallH + 3;
    const pb = new PB(W, H);
    const wx = roofOver + 1, wy = ridge - 2;
    const plaster = [['#5e5248', '#7a6c5e', '#93846f'], ['#4a4652', '#625d6c', '#7a7486'], ['#605040', '#7c6a54', '#968268']][o.hue];
    // muro intonacato con travi a vista
    for (let y = wy; y < wy + wallH; y++)
      for (let x = wx; x < wx + fw; x++) pb.set(x, y, r() < 0.12 ? plaster[0] : y === wy ? plaster[2] : plaster[1]);
    stones(pb, wx, wy + wallH - 5, fw, 5, r);
    const beam = (x0, y0, x1, y1) => { pb.line(x0, y0, x1, y1, WOOD[1]); pb.line(x0 + 1, y0, x1 + 1, y1, WOOD[0]); };
    for (let x = wx; x < wx + fw; x += 10) beam(x, wy, x, wy + wallH - 6);
    beam(wx + fw - 2, wy, wx + fw - 2, wy + wallH - 6);
    pb.line(wx, wy + Math.round(wallH * 0.45), wx + fw - 1, wy + Math.round(wallH * 0.45), WOOD[1]);
    pb.line(wx, wy + 1, wx + fw - 1, wy + 1, WOOD[0]);
    // controventi diagonali
    for (let x = wx + 10; x + 10 <= wx + fw; x += 20) pb.line(x, wy + Math.round(wallH * 0.45), x + 9, wy + 2, WOOD[2]);
    // porta ad arco
    const dx = wx + Math.round(fw / 2) - 4, dy = wy + wallH - 15;
    for (let y = dy; y < wy + wallH; y++)
      for (let x = dx; x < dx + 8; x++) {
        if (y === dy && (x === dx || x === dx + 7)) continue;
        pb.set(x, y, (x - dx) % 3 === 0 ? WOOD[0] : y === dy + 1 ? WOOD[3] : WOOD[2]);
      }
    pb.set(dx + 6, dy + 8, '#f2c14e');
    // finestre illuminate con croce
    const win = (x, y) => {
      for (let yy = y - 1; yy <= y + 6; yy++) for (let xx = x - 1; xx <= x + 6; xx++) pb.set(xx, yy, WOOD[0]);
      for (let yy = y; yy < y + 6; yy++)
        for (let xx = x; xx < x + 6; xx++) pb.set(xx, yy, yy < y + 2 ? '#ffe7a0' : '#f2b84a');
      pb.line(x + 2, y, x + 2, y + 5, WOOD[1]); pb.line(x, y + 2, x + 5, y + 2, WOOD[1]);
      pb.line(x - 1, y + 7, x + 6, y + 7, STONE[2]);
    };
    win(wx + 4, wy + 6);
    win(wx + fw - 10, wy + 6);
    if (fw > 70) win(wx + Math.round(fw / 2) - 3 + 14, wy + 6);
    // tetto a scandole, visto dall'alto in obliquo
    const roof = [['#1c1422', '#2b2034', '#3a2c46', '#4c3a5a'], ['#16161e', '#22222e', '#30303e', '#40404f'], ['#24140f', '#38201a', '#4e2e24', '#653d30']][o.hue];
    for (let y = roofTop; y < ridge + 1; y++) {
      const row = Math.floor((y - roofTop) / 3), ry = (y - roofTop) % 3;
      const t = (y - roofTop) / (ridge - roofTop);
      const inset = Math.round((1 - t) * 2);
      for (let x = inset; x < W - inset; x++) {
        let c = roof[t < 0.25 ? 3 : t < 0.6 ? 2 : 1];
        if (ry === 2) c = roof[0];
        else if ((x + row * 3) % 6 === 0) c = roof[0];
        else if (r() < 0.05) c = roof[Math.max(0, roof.indexOf(c) - 1)];
        pb.set(x, y, c);
      }
    }
    for (let x = 2; x < W - 2; x++) pb.set(x, roofTop, roof[3]);                // colmo illuminato
    for (let x = 0; x < W; x++) { pb.set(x, ridge + 1, roof[0]); pb.set(x, ridge + 2, '#0c0810'); }   // gronda e ombra
    // comignolo di pietra
    const cx = W - roofOver - 12;
    stones(pb, cx, 0, 7, roofTop + 6, r);
    for (let x = cx - 1; x < cx + 8; x++) pb.set(x, 0, STONE[3]);
    pb.outline(OUTLINE);
    return { pb, wx: o.x - (roofOver + 1) * k, wy: o.y + o.h - (wy + wallH) * k };
  }

  function treeSprite(o) {
    const k = K(), r = rnd((o.x * 13 + o.y * 7) | 0), s = o.size;
    const W = Math.round(52 * s / k * 1.1) + 6, H = Math.round(82 * s / k) + 4;
    const pb = new PB(W, H);
    const bx = Math.round(W / 2), by = H - 2;
    // tronco con radici
    pb.capsule(bx, by - 1, bx, by - Math.round(24 * s / k), 2.6 * s + 0.6, 2 * s + 0.4, WOOD);
    pb.capsule(bx - 1, by - 1, bx - 4, by + 0.5, 1.4, 1, WOOD);
    pb.capsule(bx + 1, by - 1, bx + 4, by, 1.4, 1, WOOD);
    // chioma: tante palle di foglie, dal fondo verso l'alto
    const blobs = [[0, -50, 21], [-14, -40, 15], [14, -40, 15], [-8, -62, 15], [9, -61, 14], [0, -70, 11], [-18, -52, 11], [18, -52, 11]];
    for (const [ox, oy, rr] of blobs) {
      const cx = bx + ox * s / k, cy = by + oy * s / k, R = rr * s / k;
      pb.blob(cx, cy, R, R * 0.9, LEAF.slice(0, 4));
    }
    // ciuffi di foglie illuminati e buchi scuri
    for (let i = 0; i < W * H / 10; i++) {
      const x = (r() * W) | 0, y = (r() * H * 0.8) | 0, c = pb.get(x, y);
      if (!c || c === WOOD[0] || c === WOOD[1] || c === WOOD[2] || c === WOOD[3]) continue;
      if (c === LEAF[3] || c === LEAF[2]) { pb.set(x, y, LEAF[4]); pb.set(x + 1, y + 1, LEAF[1]); }
      else if (r() < 0.4) pb.set(x, y, LEAF[0]);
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
    const steps = Math.max(2, Math.round(w / 9));
    const tops = [];
    for (let i = 0; i <= steps; i++) tops.push(Math.round(((Math.sin(o.x * 0.37 + i * 2.1) + 1) / 2) * tall * 0.45));
    const topAt = (x) => {
      const f = (x / w) * steps, i = Math.min(steps - 1, Math.floor(f));
      return tops[i] + (tops[i + 1] - tops[i]) * (f - i);
    };
    // cima del muro (spessore visto dall'alto)
    for (let x = 0; x < w; x++) {
      const t = Math.round(topAt(x));
      for (let y = t; y < t + dep; y++) pb.set(x + 1, y + 1, r() < 0.2 ? STONE[2] : STONE[3]);
    }
    // facciata
    for (let x = 0; x < w; x++) {
      const t = Math.round(topAt(x)) + dep;
      for (let y = t; y < H; y++) {
        const row = Math.floor(y / 4), ry = y % 4, bxx = (x + (row % 2 ? 0 : 3)) % 7;
        let c = ry === 3 || bxx === 0 ? STONE[0] : ry === 0 ? STONE[2] : STONE[1];
        if (y > H - 4 - ((x * 7) % 3) && r() < 0.7) c = MOSS[(r() * 3) | 0];          // muschio alla base
        if (c === STONE[1] && r() < 0.05) c = STONE[0];
        pb.set(x + 1, y + 1, c);
      }
      if (r() < 0.25) pb.set(x + 1, Math.round(topAt(x)) + 1, MOSS[2]);
    }
    // edera
    for (let i = 0; i < w / 6; i++) {
      let x = 1 + ((r() * w) | 0), y = Math.round(topAt(x - 1)) + dep + 1;
      for (let j = 0; j < 4 + r() * 8; j++) { pb.set(x, y, MOSS[(r() * 3) | 0]); y++; x += r() < 0.3 ? (r() < 0.5 ? -1 : 1) : 0; }
    }
    pb.outline(OUTLINE);
    return { pb, wx: o.x - k, wy: o.y + o.h - (H + 1) * k };
  }

  function archSprite(o) {
    const k = K(), r = rnd((o.x * 5 + o.y) | 0);
    const w = Math.round(o.w / k), tall = Math.round(o.tall / k);
    const pb = new PB(w + 2, tall + 5);
    const cx = w / 2, inner = w / 2 - Math.round(16 / k), sp = tall - Math.round(30 / k);
    stones(pb, 1, 3, w, tall, r);
    for (let x = 1; x <= w; x++) { pb.set(x, 1, STONE[3]); pb.set(x, 2, STONE[2]); }
    // vano dell'arco
    for (let y = 3; y < tall + 3; y++)
      for (let x = 1; x <= w; x++) {
        const dx = x - 0.5 - cx, yy = y - 3;
        const inArch = Math.abs(dx) < inner && (yy > tall - sp || Math.hypot(dx, (tall - sp) - yy) < inner);
        if (inArch) pb.px[y * pb.w + x] = null;
      }
    // chiave di volta
    const ky = 3 + tall - sp - inner - 1;
    for (let y = ky - 2; y <= ky + 1; y++) for (let x = Math.round(cx) - 1; x <= Math.round(cx) + 1; x++) pb.set(x, y, STONE[3]);
    pb.outline(OUTLINE);
    return { pb, wx: o.x - k, wy: o.y + o.h - (tall + 4) * k };
  }

  function fenceSprite(o) {
    const k = K();
    const w = Math.max(2, Math.round(o.w / k)), H = Math.round(20 / k);
    const pb = new PB(w + 2, H + 2);
    pb.poly([[1, H * 0.35], [w + 1, H * 0.35], [w + 1, H * 0.35 + 2], [1, H * 0.35 + 2]], WOOD);
    pb.poly([[1, H * 0.7], [w + 1, H * 0.7], [w + 1, H * 0.7 + 2], [1, H * 0.7 + 2]], WOOD);
    for (let x = 2; x < w; x += 8) {
      for (let y = 2; y < H + 1; y++) { pb.set(x, y, WOOD[2]); pb.set(x + 1, y, WOOD[1]); }
      pb.set(x, 1, WOOD[3]);
    }
    pb.outline(OUTLINE);
    return { pb, wx: o.x - k, wy: o.y + o.h - (H + 1) * k };
  }

  function lampSprite(o) {
    const k = K();
    const W = 11, H = Math.round(58 / k);
    const pb = new PB(W, H);
    const IRON = ['#0c0a10', '#1b1820', '#2e2a36', '#45404f'];
    pb.capsule(5.5, H - 2, 5.5, 8, 1.2, 1, IRON);
    pb.poly([[2.5, H - 3], [8.5, H - 3], [8, H - 1], [3, H - 1]], IRON);
    // lanterna
    pb.poly([[2, 3], [9, 3], [8, 10], [3, 10]], IRON);
    for (let y = 4; y < 9; y++) for (let x = 4; x < 8; x++) pb.set(x, y, y < 6 ? '#fff2c0' : '#ffcf6a');
    pb.poly([[1, 3], [10, 3], [5.5, 0]], IRON);
    pb.outline(OUTLINE);
    return { pb, wx: o.x - 5.5 * k, wy: o.y - (H - 1) * k };
  }

  const MAKERS = { house: houseSprite, tree: treeSprite, ruin: ruinSprite, arch: archSprite, fence: fenceSprite, lamp: lampSprite };

  // Immagine dell'oggetto e dove disegnarla nel mondo (in cache sull'oggetto).
  const cache = new WeakMap();
  RG.obstacleSprite = function (o) {
    let spr = cache.get(o);
    if (!spr) {
      const m = MAKERS[o.kind];
      if (!m) return null;
      const { pb, wx, wy } = m(o);
      spr = { img: pb.toCanvas(false), x: wx, y: wy };
      cache.set(o, spr);
    }
    return spr;
  };
})(window.RG);
