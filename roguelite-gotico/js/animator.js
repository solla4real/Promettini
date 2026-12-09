// Animazioni a fotogrammi: caricamento dei PNG e macchina a stati.
// Non disegna nulla: dice quale fotogramma mostrare e manda gli eventi
// (impatto dell'attacco, fine di un'animazione). Il disegno è in renderer.js.
(function (RG) {
  'use strict';

  // Carica i PNG di un personaggio (vedi js/animations.js).
  // Ogni fotogramma diventa { img, flash, ghost }: flash è la sagoma chiara
  // per quando viene colpito, ghost quella dorata per la scia del pugno.
  // Restituisce subito l'insieme; set.ready diventa true a caricamento finito.
  RG.loadAnimSet = function (def) {
    const set = { def, frames: {}, ready: false, missing: [] };
    let left = 0;
    const tinted = (im, color) => {
      const c = document.createElement('canvas');
      c.width = def.frameW; c.height = def.frameH;
      const g = c.getContext('2d');
      g.drawImage(im, 0, 0);
      if (color) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); }
      return c;
    };
    for (const [name, a] of Object.entries(def.anims)) {
      set.frames[name] = [];
      for (let i = 0; i < a.frames; i++) {
        left++;
        const im = new Image();
        const file = `${def.path}${name}_${i}.png`;
        im.onload = () => {
          set.frames[name][i] = { img: tinted(im), flash: tinted(im, '#fff6e0'), ghost: tinted(im, '#f2c14e'), red: tinted(im, '#ff3048') };
          if (--left === 0) set.ready = set.missing.length === 0;
        };
        im.onerror = () => {
          set.missing.push(file);
          console.warn('Fotogramma mancante:', file);
          --left;
        };
        im.src = file;
      }
    }
    return set;
  };

  // Macchina a stati delle animazioni di un personaggio.
  //   play(name, { restart, speed })  chiede un'animazione; false se bloccata
  //   update(dt)                      avanza e manda gli eventi
  //   on.frame(name, i)               a ogni cambio di fotogramma
  //   on.impact(name)                 al fotogramma d'impatto (impactFrame)
  //   on.complete(name)               a fine animazione (non loop)
  RG.createAnimator = function (def) {
    const A = {
      name: null, index: 0, t: 0, speed: 1, finished: false, impacted: false,
      on: { frame: null, impact: null, complete: null },
    };

    A.canPlay = function (name) {
      if (!def.anims[name]) return false;
      const cur = def.anims[A.name];
      if (!cur) return true;
      if (cur.hold && A.finished) return false;                 // a terra resta a terra
      if (cur.lock && !A.finished) return (cur.interruptBy || []).includes(name);
      return true;
    };

    A.play = function (name, opts) {
      opts = opts || {};
      if (name === A.name && !opts.restart && !A.finished) return true;
      if (name === A.name && !opts.restart && def.anims[name].hold) return true;
      if (!A.canPlay(name)) return false;
      A.name = name; A.index = 0; A.t = 0; A.finished = false; A.impacted = false;
      A.speed = opts.speed || 1;
      emitFrame();
      return true;
    };

    A.update = function (dt) {
      const a = def.anims[A.name];
      if (!a || A.finished) return;
      A.t += dt * A.speed;
      const n = Math.floor(A.t * a.fps);
      let idx;
      if (a.loop) idx = n % a.frames;
      else idx = Math.min(n, a.frames - 1);
      if (idx !== A.index) { A.index = idx; emitFrame(); }
      if (!a.loop && n >= a.frames) {
        A.finished = true;
        const done = A.name;
        if (A.on.complete) A.on.complete(done);
        if (!a.hold && A.name === done) {
          A.name = null;                 // sblocca, poi passa alla successiva
          A.play(a.next || 'idle');
        }
      }
    };

    A.reset = function () { A.name = null; A.index = 0; A.t = 0; A.finished = false; A.play('idle'); };

    function emitFrame() {
      const a = def.anims[A.name];
      if (A.on.frame) A.on.frame(A.name, A.index);
      if (a.impactFrame != null && !A.impacted && A.index >= a.impactFrame) {
        A.impacted = true;
        if (A.on.impact) A.on.impact(A.name);
      }
    }

    A.reset();
    return A;
  };

  // Tempi dell'attacco (in secondi) dalla configurazione: li usa anche la
  // simulazione, così il colpo ai nemici cade sul fotogramma d'impatto.
  RG.attackTiming = function (def) {
    const a = def.anims.attack;
    return { duration: a.frames / a.fps, impact: a.impactFrame / a.fps };
  };
})(window.RG);
