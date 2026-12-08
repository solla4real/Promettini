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
  let selected = 0;              // carta evidenziata nella scelta del level up
  let levelUpOpen = 0;           // secondi da quando è aperta la scelta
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
    } else if (state.mode === 'levelup') {
      // tempo fermo: si sceglie un potenziamento. Breve attesa all'apertura
      // così un pugno dato un attimo prima non sceglie per sbaglio.
      levelUpOpen += dt;
      if (levelUpOpen >= RG.CONFIG.levelUpDelay) {
        let pick = -1;
        if (cmd.pick) pick = cmd.pick - 1;
        else if (cmd.tap) pick = renderer.cardAt(cmd.tap.x, cmd.tap.y);
        else if (cmd.confirm) pick = selected;
        if (cmd.nav) selected = (selected + cmd.nav + 3) % 3;
        if (pick >= 0 && RG.sim.choose(state, pick)) { selected = 0; levelUpOpen = 0; }
      }
      acc = 0;
    } else {
      levelUpOpen = 0;
      acc += dt;
      // il level up ferma il tempo a metà di un passo: i passi restanti si scartano
      while (acc >= STEP && state.mode !== 'levelup') { RG.sim.step(state, cmd, STEP); acc -= STEP; }
    }
    renderer.draw(state, Object.assign(input.view(), { selected }), screen === 'title' ? 'title' : null, dt);
    requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => { last = performance.now(); acc = 0; });
  requestAnimationFrame(frame);
})(window.RG);
