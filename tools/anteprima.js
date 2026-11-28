// Rebuilds anteprima.png (the 1200x630 link preview) from the game's own pixel art: node tools/anteprima.js
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1300, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file:///home/user/Promettini/flappy-bar.html'); await p.waitForTimeout(500);
  const url = await p.evaluate(async () => {
    await document.fonts.load('56px "Press Start 2P"'); await document.fonts.load('40px VT323'); await document.fonts.ready;
    const SW = 200, SH = 105, K = 6;
    const scene = document.createElement('canvas'); scene.width = SW; scene.height = SH;
    const g = scene.getContext('2d'); g.imageSmoothingEnabled = false;
    const gameCtx = ctx; ctx = g;
    // wall, one shelf of bottles, ceiling strip, lamps, counter
    // the burgundy wall, one continuous shade across the whole image (same texture as the game's)
    const [wa, wb] = [PAL.wallLeft, PAL.wallRight];
    for (let x = 0; x < SW; x++) {
      const rgb = wa.map((v, i) => Math.round(v + (wb[i] - v) * x / (SW - 1)));
      g.fillStyle = `rgb(${rgb})`; g.fillRect(x, 0, 1, SH);
      for (let y = (x % 6 < 3 ? 0 : 2); y < SH; y += 4) {
        if (x % 3 === 0) { g.fillStyle = `rgb(${rgb.map(v => v + 9)})`; g.fillRect(x, y, 1, 1); }
        else if (x % 3 === 1) { g.fillStyle = `rgb(${rgb.map(v => v - 7)})`; g.fillRect(x, y + 1, 1, 1); }
      }
    }
    for (let x = -30; x < SW; x += SHELF_TILE) ctx.drawImage(shelfLayer, x, -8);
    for (let x = 0; x < SW; x += W) ctx.drawImage(ceilLayer, 0, CEIL_Y - 12, W, 12, x, 0, W, 12);
    ctx.fillStyle = PAL.lamp; ctx.globalAlpha = 0.04;   // warm glow behind the title
    for (let r = 40; r > 0; r -= 3) { ctx.beginPath(); ctx.ellipse(127, 30, r * 1.6, r * 0.7, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    const sy = 14; ctx.drawImage(signLayer, 12, sy - 6);
    const CY = 90;
    px(0, CY, SW, 4, PAL.counterTop); px(0, CY, SW, 1, PAL.counterLight); px(0, CY + 4, SW, SH - CY - 4, PAL.counterFront);
    for (let x = 0; x < SW; x += 8) px(x, CY + 6, 2, SH - CY - 6, PAL.counterSlat);
    px(0, CY + 4, SW, 2, PAL.counterSlat);
    // the four of them flying with their trays
    [["andrea", 80, 58, -0.35, true], ["dada", 112, 64, 0, false], ["nick", 144, 55, -0.35, true], ["matteo", 176, 62, 0.26, false]]
      .forEach(([id, x, y, tilt, up]) => drawPlayer(id, x, y, tilt, up));
    ctx = gameCtx;
    // scale up crisp, then the title in the game's pixel font
    const out = document.createElement('canvas'); out.width = SW * K; out.height = SH * K;
    const o = out.getContext('2d'); o.imageSmoothingEnabled = false;
    o.drawImage(scene, 0, 0, out.width, out.height);
    const title = (t, x, y, size) => {
      o.font = `${size}px "Press Start 2P"`; o.textAlign = 'center'; o.textBaseline = 'top';
      o.fillStyle = '#4a2d18'; o.fillText(t, x + 12, y + 12);
      o.fillStyle = '#8c2a2a'; o.fillText(t, x + 6, y + 6);
      o.fillStyle = '#ffcf7a'; o.fillText(t, x, y);
    };
    title('FLAPPY BAR', 760, 92, 64);
    o.font = '44px VT323'; o.textAlign = 'center'; o.fillStyle = '#1a1210';
    o.fillText('Vola tra le colonne del Baratie', 762, 192);
    o.fillStyle = '#fff3dc'; o.fillText('Vola tra le colonne del Baratie', 760, 190);
    o.font = '40px VT323'; o.fillStyle = '#ffe6b0';
    o.fillText('e scala la classifica!', 600, 572);
    return out.toDataURL('image/png');
  });
  require('fs').writeFileSync('/home/user/Promettini/anteprima.png', Buffer.from(url.split(',')[1], 'base64'));
  console.log('errors', errs); await b.close();
})();
