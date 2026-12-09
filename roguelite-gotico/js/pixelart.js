// Piccolo motore per disegnare pixel art dal codice.
// Si disegna su una griglia di pixel (nessuna sfumatura): arti a capsula
// con luce e ombra, poligoni con bordi illuminati, griglie disegnate a mano,
// contorno scuro automatico. Il risultato diventa un canvas.
(function (RG) {
  'use strict';

  // luce dall'alto a sinistra, un po' davanti
  const L = (() => { const v = [-0.45, -0.65, 0.62]; const l = Math.hypot(...v); return v.map((x) => x / l); })();

  // w, h in unità logiche; s = pixel fisici per unità (2 = disegno a risoluzione doppia:
  // capsule, poligoni e linee usano i pixel fisici, le griglie a mano vengono
  // ingrandite con Scale2x che ammorbidisce le diagonali).
  function PB(w, h, s) {
    this.s = s || 1;
    this.w = w * this.s; this.h = h * this.s;
    this.px = new Array(this.w * this.h).fill(null);
  }
  // punto logico: riempie s×s pixel fisici
  PB.prototype.dot = function (x, y, c) {
    const s = this.s;
    x = Math.floor(x) * s; y = Math.floor(y) * s;
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) this.set(x + i, y + j, c);
  };
  PB.prototype.get = function (x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.px[y * this.w + x];
  };
  PB.prototype.set = function (x, y, c) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || !c) return;
    this.px[y * this.w + x] = c;
  };

  // Capsula da (ax,ay) a (bx,by) con raggio che passa da ra a rb.
  // ramp = [ombra, base, luce, riflesso]. I bordi sopra altri pixel
  // diventano ombra: così le parti sovrapposte restano leggibili.
  PB.prototype.capsule = function (ax, ay, bx, by, ra, rb, ramp, opt) {
    opt = opt || {};
    const S = this.s; ax *= S; ay *= S; bx *= S; by *= S; ra *= S; rb *= S;
    const r = Math.max(ra, rb);
    const x0 = Math.floor(Math.min(ax, bx) - r - 1), x1 = Math.ceil(Math.max(ax, bx) + r + 1);
    const y0 = Math.floor(Math.min(ay, by) - r - 1), y1 = Math.ceil(Math.max(ay, by) + r + 1);
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const cx = x + 0.5, cy = y + 0.5;
        let t = ((cx - ax) * dx + (cy - ay) * dy) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = ax + dx * t, qy = ay + dy * t;
        const rr = ra + (rb - ra) * t;
        const nx = (cx - qx) / rr, ny = (cy - qy) / rr;
        const d2 = nx * nx + ny * ny;
        if (d2 > 1) continue;
        const nz = Math.sqrt(1 - d2);
        const li = nx * L[0] + ny * L[1] + nz * L[2] + (opt.bias || 0);
        let i = li > 0.9 ? 3 : li > 0.6 ? 2 : li > 0.28 ? 1 : 0;
        if (d2 > 0.72 && this.get(x, y) && !opt.noEdge) i = 0;   // contorno interno
        this.set(x, y, ramp[Math.min(i, ramp.length - 1)]);
      }
    }
  };

  // Ellisse piena con la stessa luce delle capsule.
  PB.prototype.blob = function (cx, cy, rx, ry, ramp, opt) {
    opt = opt || {};
    const S = this.s; cx *= S; cy *= S; rx *= S; ry *= S;
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        const d2 = nx * nx + ny * ny;
        if (d2 > 1) continue;
        const nz = Math.sqrt(1 - d2);
        const li = nx * L[0] + ny * L[1] + nz * L[2] + (opt.bias || 0);
        let i = li > 0.9 ? 3 : li > 0.6 ? 2 : li > 0.28 ? 1 : 0;
        if (d2 > 0.75 && this.get(x, y) && !opt.noEdge) i = 0;
        this.set(x, y, ramp[Math.min(i, ramp.length - 1)]);
      }
    }
  };

  // Poligono pieno: bordo in alto/sinistra illuminato, in basso/destra in ombra.
  PB.prototype.poly = function (pts, ramp, opt) {
    opt = opt || {};
    const S = this.s; pts = pts.map(([x, y]) => [x * S, y * S]);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of pts) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const inside = (px, py) => {
      let c = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    const mask = [];
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++)
      for (let x = Math.floor(minX); x <= Math.ceil(maxX); x++)
        if (inside(x + 0.5, y + 0.5)) mask.push([x, y]);
    const has = new Set(mask.map(([x, y]) => x + ',' + y));
    const inM = (x, y) => has.has(x + ',' + y);
    for (const [x, y] of mask) {
      let c = ramp[1];
      const edgeDark = !inM(x + 1, y) || !inM(x, y + 1);
      const edgeLight = !inM(x - 1, y) || !inM(x, y - 1);
      if (opt.flat) c = ramp[1];
      else if (edgeLight && !edgeDark) c = ramp[2];
      else if (edgeDark) c = ramp[0];
      if (opt.shade) c = opt.shade(x, y, c) || c;
      this.set(x, y, c);
    }
  };

  // Linea di 1 pixel (Bresenham).
  PB.prototype.line = function (ax, ay, bx, by, c) {
    const S = this.s; ax *= S; ay *= S; bx *= S; by *= S;
    ax = Math.round(ax); ay = Math.round(ay); bx = Math.round(bx); by = Math.round(by);
    const dx = Math.abs(bx - ax), dy = -Math.abs(by - ay), sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(ax, ay, c);
      if (ax === bx && ay === by) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; ax += sx; }
      if (e2 <= dx) { err += dx; ay += sy; }
    }
  };

  // Griglia di caratteri ('.' = vuoto) con la sua palette.
  PB.prototype.grid = function (rows, pal, ox, oy) {
    if (this.s === 2) { rows = scale2x(rows); ox *= 2; oy *= 2; }
    for (let y = 0; y < rows.length; y++)
      for (let x = 0; x < rows[y].length; x++) {
        const ch = rows[y][x];
        if (ch === '.' || ch === ' ') continue;
        this.set(ox + x, oy + y, pal[ch] || '#ff00ff');
      }
  };

  // Scale2x (EPX): raddoppia una griglia di caratteri ammorbidendo le diagonali.
  function scale2x(rows) {
    const h = rows.length, w = Math.max(...rows.map((r) => r.length));
    const at = (x, y) => (y < 0 || y >= h || x < 0 || x >= w ? '.' : rows[y][x] || '.');
    const out = [];
    for (let y = 0; y < h; y++) {
      let r0 = '', r1 = '';
      for (let x = 0; x < w; x++) {
        const P = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1);
        let e0 = P, e1 = P, e2 = P, e3 = P;
        if (C === A && C !== D && A !== B) e0 = A;
        if (A === B && A !== C && B !== D) e1 = B;
        if (D === C && D !== B && C !== A) e2 = C;
        if (B === D && B !== A && D !== C) e3 = D;
        r0 += e0 + e1; r1 += e2 + e3;
      }
      out.push(r0, r1);
    }
    return out;
  }

  // Contorno scuro attorno alla figura.
  PB.prototype.outline = function (c) {
    const add = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y)) continue;
        if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push([x, y]);
      }
    for (const [x, y] of add) this.set(x, y, c);
  };

  const rgbCache = {};
  function rgb(c) {
    let v = rgbCache[c];
    if (!v) v = rgbCache[c] = [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    return v;
  }
  PB.prototype.toCanvas = function (flash) {
    const c = document.createElement('canvas');
    c.width = this.w; c.height = this.h;
    const g = c.getContext('2d');
    const img = g.createImageData(this.w, this.h), d = img.data;
    for (let i = 0; i < this.px.length; i++) {
      const p = this.px[i];
      if (!p) continue;
      const v = flash ? [255, 255, 255] : rgb(p);
      d[i * 4] = v[0]; d[i * 4 + 1] = v[1]; d[i * 4 + 2] = v[2]; d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  };

  // generatore pseudo-casuale con seme, per tile ripetibili
  function rnd(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  RG.px = { PB, rnd, scale2x, OUTLINE: '#120a16' };
})(window.RG);
