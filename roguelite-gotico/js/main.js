// Avvio e ciclo principale: simulazione a passo fisso (60 al secondo),
// disegno su requestAnimationFrame.
(function (RG) {
  'use strict';
  const canvas = document.getElementById('game');
  const input = RG.createInput(canvas);
  const renderer = RG.createRenderer(canvas);
  const STEP = 1 / 60;

  let state = RG.sim.newGame();
  let screen = 'title';          // 'title' | 'game'
  let acc = 0;
  let last = performance.now();

  function frame(now) {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    const cmd = input.read();

    if (screen === 'title') {
      if (cmd.confirm) screen = 'game';
    } else if (state.mode === 'dead' && cmd.confirm && RG.sim.canRestart(state)) {
      state = RG.sim.newGame();     // nuova zona generata a caso
      acc = 0;
    } else {
      acc += dt;
      while (acc >= STEP) { RG.sim.step(state, cmd, STEP); acc -= STEP; }
    }
    renderer.draw(state, input.view(), screen === 'title' ? 'title' : null, dt);
    requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => { last = performance.now(); acc = 0; });
  requestAnimationFrame(frame);
})(window.RG);
