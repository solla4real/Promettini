// Input: tastiera, mouse e touch tradotti in un unico comando
// { mx, my, attack, confirm }. Il comando non dipende dal dispositivo.
(function (RG) {
  'use strict';

  RG.createInput = function (canvas) {
    const keys = new Set();
    let mouseAttack = false;
    let confirm = false;
    const JOY_RADIUS = 56;                // px CSS
    const touch = {
      joyId: null, joyX: 0, joyY: 0, joyDX: 0, joyDY: 0,
      attackIds: new Set(),
    };
    let usingTouch = false;

    const MOVE = {
      ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
      ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
    };
    const ATTACK_KEYS = ['KeyJ', 'KeyZ'];
    const CONFIRM_KEYS = ['Enter', 'Space', 'KeyJ', 'KeyZ'];

    window.addEventListener('keydown', (e) => {
      if (MOVE[e.code] || CONFIRM_KEYS.includes(e.code)) e.preventDefault();
      if (!e.repeat && CONFIRM_KEYS.includes(e.code)) confirm = true;
      keys.add(e.code);
      usingTouch = false;
    });
    window.addEventListener('keyup', (e) => keys.delete(e.code));
    window.addEventListener('blur', () => { keys.clear(); mouseAttack = false; resetTouch(); });

    function resetTouch() { touch.joyId = null; touch.joyDX = touch.joyDY = 0; touch.attackIds.clear(); }

    function local(e) {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
    }

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      confirm = true;
      if (e.pointerType === 'mouse') {
        if (e.button === 0) mouseAttack = true;
        return;
      }
      usingTouch = true;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* non tutti i browser */ }
      const p = local(e);
      if (p.x < p.w * 0.5 && touch.joyId === null) {
        // joystick che compare dove si appoggia il pollice
        touch.joyId = e.pointerId; touch.joyX = p.x; touch.joyY = p.y;
        touch.joyDX = touch.joyDY = 0;
      } else {
        touch.attackIds.add(e.pointerId);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== touch.joyId) return;
      e.preventDefault();
      const p = local(e);
      let dx = p.x - touch.joyX, dy = p.y - touch.joyY;
      const d = Math.hypot(dx, dy);
      if (d > JOY_RADIUS) {
        // il centro del joystick segue il dito se esce dal cerchio
        touch.joyX += dx * (1 - JOY_RADIUS / d); touch.joyY += dy * (1 - JOY_RADIUS / d);
        dx = p.x - touch.joyX; dy = p.y - touch.joyY;
      }
      touch.joyDX = dx; touch.joyDY = dy;
    });
    function up(e) {
      if (e.pointerType === 'mouse') { mouseAttack = false; return; }
      if (e.pointerId === touch.joyId) { touch.joyId = null; touch.joyDX = touch.joyDY = 0; }
      touch.attackIds.delete(e.pointerId);
    }
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    return {
      // Comando per la simulazione. confirm vale una volta sola per pressione.
      read() {
        let mx = 0, my = 0;
        for (const code of keys) { const m = MOVE[code]; if (m) { mx += m[0]; my += m[1]; } }
        if (mx || my) { const l = Math.hypot(mx, my); mx /= l; my /= l; }
        if (touch.joyId !== null) {
          const d = Math.hypot(touch.joyDX, touch.joyDY);
          if (d > 6) { const k = Math.min(1, d / JOY_RADIUS) / d; mx = touch.joyDX * k; my = touch.joyDY * k; }
        }
        const attack = mouseAttack || touch.attackIds.size > 0 || ATTACK_KEYS.some((k) => keys.has(k));
        const c = confirm; confirm = false;
        return { mx, my, attack, confirm: c };
      },
      // Solo per il renderer: dove disegnare i comandi touch.
      view() {
        return {
          usingTouch, joyRadius: JOY_RADIUS,
          joy: touch.joyId !== null ? { x: touch.joyX, y: touch.joyY, dx: touch.joyDX, dy: touch.joyDY } : null,
          attackHeld: touch.attackIds.size > 0,
        };
      },
    };
  };
})(window.RG);
