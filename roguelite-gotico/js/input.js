// Input: tastiera, mouse e touch tradotti in un unico comando
// { mx, my, attack, defend, confirm, pick, nav, navX, navY, tap }.
// defend (scatto o parata) vale una volta per pressione. Il comando non dipende dal dispositivo.
// pick, nav, navX/navY e tap servono per i menu (level up, titolo, bottega) e valgono una volta per pressione.
(function (RG) {
  'use strict';

  RG.createInput = function (canvas) {
    const keys = new Set();
    let mouseAttack = false;
    let confirm = false;
    let pick = 0;          // 1, 2 o 3 premuto sulla tastiera
    let nav = 0;           // -1 / +1 con le frecce o WASD
    let navX = 0, navY = 0; // direzione dell'ultima freccia (menu a griglia)
    let tap = null;        // {x, y} in px CSS dell'ultimo clic o tocco
    let defend = false;    // tasto difesa premuto (una volta per pressione)
    const JOY_RADIUS = 56;                // px CSS
    const touch = {
      joyId: null, joyX: 0, joyY: 0, joyDX: 0, joyDY: 0,
      attackIds: new Set(), defendIds: new Set(),
    };
    // pulsante difesa sul telefono: sopra e a sinistra di quello dei pugni (px CSS dal basso a destra)
    const DEF_BTN = { right: 30 + 46 + 62, bottom: 40 + 46 + 66, r: 34 };
    const defBtnAt = (w, h) => ({ x: w - DEF_BTN.right, y: h - DEF_BTN.bottom, r: DEF_BTN.r });
    let usingTouch = false;
    let usedKeys = false;   // la tastiera è stata usata: nei menu si mostra il riquadro di selezione

    const MOVE = {
      ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
      ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
    };
    const ATTACK_KEYS = ['KeyJ', 'KeyZ'];
    const DEFEND_KEYS = ['Space', 'KeyK', 'KeyX', 'ShiftLeft', 'ShiftRight'];
    const CONFIRM_KEYS = ['Enter', 'Space', 'KeyJ', 'KeyZ'];

    window.addEventListener('keydown', (e) => {
      if (MOVE[e.code] || CONFIRM_KEYS.includes(e.code) || DEFEND_KEYS.includes(e.code)) e.preventDefault();
      if (!e.repeat && CONFIRM_KEYS.includes(e.code)) confirm = true;
      if (!e.repeat && DEFEND_KEYS.includes(e.code)) defend = true;
      if (!e.repeat) {
        const d = { Digit1: 1, Digit2: 2, Digit3: 3, Numpad1: 1, Numpad2: 2, Numpad3: 3 }[e.code];
        if (d) pick = d;
        if (MOVE[e.code]) { nav = MOVE[e.code][0] + MOVE[e.code][1]; navX = MOVE[e.code][0]; navY = MOVE[e.code][1]; }
      }
      keys.add(e.code);
      usingTouch = false;
      usedKeys = true;
    });
    window.addEventListener('keyup', (e) => keys.delete(e.code));
    window.addEventListener('blur', () => { keys.clear(); mouseAttack = false; resetTouch(); });

    function resetTouch() { touch.joyId = null; touch.joyDX = touch.joyDY = 0; touch.attackIds.clear(); touch.defendIds.clear(); }

    function local(e) {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
    }

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      confirm = true;
      usedKeys = false;
      const p0 = local(e);
      tap = { x: p0.x, y: p0.y };
      if (e.pointerType === 'mouse') {
        if (e.button === 0) mouseAttack = true;
        if (e.button === 2) defend = true;           // tasto destro: difesa
        return;
      }
      usingTouch = true;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* non tutti i browser */ }
      const p = local(e);
      const B = defBtnAt(p.w, p.h);
      if (Math.hypot(p.x - B.x, p.y - B.y) < B.r + 14) {
        // pulsante difesa
        touch.defendIds.add(e.pointerId); defend = true;
      } else if (p.x < p.w * 0.5 && touch.joyId === null) {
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
      touch.defendIds.delete(e.pointerId);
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
        const out = { mx, my, attack, defend, confirm, pick, nav, navX, navY, tap };
        confirm = false; pick = 0; nav = 0; navX = navY = 0; tap = null; defend = false;
        return out;
      },
      // Solo per il renderer: dove disegnare i comandi touch.
      view() {
        return {
          usingTouch, usedKeys, joyRadius: JOY_RADIUS,
          joy: touch.joyId !== null ? { x: touch.joyX, y: touch.joyY, dx: touch.joyDX, dy: touch.joyDY } : null,
          attackHeld: touch.attackIds.size > 0,
          defendHeld: touch.defendIds.size > 0,
          defBtn: (() => { const r = canvas.getBoundingClientRect(); return defBtnAt(r.width, r.height); })(),
        };
      },
    };
  };
})(window.RG);
