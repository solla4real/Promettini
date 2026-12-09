// Avvio e ciclo principale: simulazione a passo fisso (60 al secondo),
// disegno su requestAnimationFrame. Qui si decide anche quale schermata
// è attiva: titolo, partita o bottega.
(function (RG) {
  'use strict';
  const canvas = document.getElementById('game');
  const input = RG.createInput(canvas);
  const renderer = RG.createRenderer(canvas);
  const meta = RG.meta.load();
  const STEP = 1 / 60;

  let state = RG.sim.newGame(null, RG.meta.perks(meta));
  let screen = 'title';          // 'title' | 'game' | 'shop'
  let acc = 0;
  let selected = 0;              // carta evidenziata nella scelta del level up
  let levelUpOpen = 0;           // secondi da quando è aperta la scelta
  let focus = 'play';            // pulsante evidenziato nei menu (tastiera)
  let msg = null;                // avviso breve nella bottega { text, color, t }
  let refundArmed = 0;           // secondi in cui un secondo tocco conferma il rimborso
  let shopOpen = 0;              // secondi da quando è aperta la bottega
  let lastRun = null;            // riepilogo dell'ultima partita, mostrato nella bottega
  let last = performance.now();

  function say(text, color) { msg = { text, color: color || '#f0e6ff', t: 0 }; }

  // Partenze di prova per i test: index.html#boss (subito prima del boss,
  // con 14 livelli) e index.html#zona2 (direttamente nella Magione).
  const testStart = { '#boss': 'boss', '#zona2': 'zona2', '#casse': 'casse' }[location.hash] || null;

  function newRun(start) {
    start = start || testStart;
    state = RG.sim.newGame(null, RG.meta.perks(meta), start ? { start } : null);   // nuova zona generata a caso
    acc = 0;
    screen = 'game';
  }

  // Dopo la morte si torna al menu principale (in futuro: scelta del personaggio).
  function toTitle() {
    screen = 'title';
    focus = 'play';
    shopOpen = 0;
  }

  function openShop() {
    screen = 'shop';
    focus = 'play';
    shopOpen = 0;
    refundArmed = 0;
    if (meta.warning) say(meta.warning, '#ffb36b');
  }

  // Pulsante attivato nei menu (titolo e bottega).
  function activate(id) {
    if (!id) return;
    const sfx = RG.audio ? RG.audio.ui : () => {};
    if (id === 'audio:music' || id === 'audio:sfx') {
      if (RG.audio) RG.audio.cycle(id === 'audio:music' ? 'music' : 'sfx');
      sfx('confirm');
      return;
    }
    if (id === 'play' || id === 'shop' || id.startsWith('test:')) sfx('confirm');
    if (id === 'play') { newRun(); return; }
    if (id === 'test:boss') { newRun('boss'); return; }
    if (id === 'test:zona2') { newRun('zona2'); return; }
    if (id === 'test:casse') { newRun('casse'); return; }
    if (id === 'shop') { openShop(); return; }
    if (id === 'refund') {
      if (RG.meta.spent(meta) === 0) { say('Non c\'è niente da rimborsare'); return; }
      if (refundArmed <= 0) { refundArmed = 3; sfx('confirm'); say('Tocca di nuovo per rimborsare tutto', '#ffd56b'); return; }
      sfx('buy');
      const back = RG.meta.refund(meta);
      refundArmed = 0;
      say(`Rimborsate ${back} monete`, '#9ff0ff');
      return;
    }
    if (id.startsWith('buy:')) {
      const key = id.slice(4);
      const before = RG.meta.describe(meta, key);
      const r = RG.meta.buy(meta, key);
      sfx(r === 'ok' ? 'buy' : 'error');
      if (r === 'ok') say(`${before.name}: livello ${before.level + 1}`, '#f2c14e');
      else if (r === 'poor') say(`Servono ${before.price - meta.data.coins} monete in più`, '#ff7a8a');
      else say(`${before.name} è già al massimo`, '#cdb8f0');
      if (r === 'ok' && meta.saveFailed) say('Comprato, ma il salvataggio non è riuscito', '#ffb36b');
    }
  }

  // Navigazione con le frecce tra i pulsanti che il renderer ha disegnato:
  // si va al pulsante più vicino nella direzione premuta.
  function move(dx, dy) {
    const list = renderer.buttons();
    const cur = list.find((b) => b.id === focus);
    if (!cur) { if (list.length) focus = list[0].id; return; }
    const cx = cur.x + cur.w / 2, cy = cur.y + cur.h / 2;
    let best = null, bestScore = Infinity;
    for (const b of list) {
      if (b === cur) continue;
      const bx = b.x + b.w / 2 - cx, by = b.y + b.h / 2 - cy;
      const along = bx * dx + by * dy;
      if (along <= 4) continue;
      const across = Math.abs(bx * dy - by * dx);
      const score = along + across * 2.5;
      if (score < bestScore) { bestScore = score; best = b; }
    }
    if (best) { focus = best.id; if (RG.audio) RG.audio.ui('move'); }
  }

  function menuInput(cmd) {
    if (cmd.navX || cmd.navY) move(cmd.navX, cmd.navY);
    if (cmd.tap) activate(renderer.buttonAt(cmd.tap.x, cmd.tap.y));
    else if (cmd.confirm) activate(focus);
  }

  function frame(now) {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    const cmd = input.read();
    if (msg) { msg.t += dt; if (msg.t > 3.2) msg = null; }
    refundArmed = Math.max(0, refundArmed - dt);

    if (screen === 'title') {
      shopOpen += dt;
      // breve attesa: il tocco che chiude la schermata di morte non avvia niente
      if (shopOpen > 0.3) menuInput(cmd);
    } else if (screen === 'shop') {
      shopOpen += dt;
      // breve attesa: il tocco che chiude la schermata di morte non compra niente
      if (shopOpen > 0.3) menuInput(cmd);
    } else if (state.mode === 'dead') {
      if (!state.banked) {
        // le monete della partita vanno in banca subito, anche se si chiude la pagina
        state.banked = true;
        const coins = Math.floor(state.coins);
        const bosses = [];
        for (const i in state.bossDone) if (RG.CONFIG.zones[i].boss) bosses.push(RG.CONFIG.zones[i].boss);
        RG.meta.bank(meta, { coins, time: state.time, kills: state.kills, zone: state.zoneIndex + 1, bosses });
        lastRun = { coins, time: state.time, kills: state.kills, zone: state.zoneIndex + 1 };
      }
      RG.sim.step(state, cmd, dt);
      if (cmd.confirm && RG.sim.canRestart(state)) { if (RG.audio) RG.audio.ui('confirm'); toTitle(); }
    } else if (state.mode === 'levelup') {
      // tempo fermo: si sceglie un potenziamento. Breve attesa all'apertura
      // così un pugno dato un attimo prima non sceglie per sbaglio.
      levelUpOpen += dt;
      if (levelUpOpen >= RG.CONFIG.levelUpDelay) {
        let pick = -1;
        if (cmd.pick) pick = cmd.pick - 1;
        else if (cmd.tap) pick = renderer.cardAt(cmd.tap.x, cmd.tap.y);
        else if (cmd.confirm) pick = selected;
        if (cmd.nav) { selected = (selected + cmd.nav + 3) % 3; if (RG.audio) RG.audio.ui('move'); }
        if (pick >= 0 && RG.sim.choose(state, pick)) { selected = 0; levelUpOpen = 0; }
      }
      acc = 0;
    } else {
      levelUpOpen = 0;
      acc += dt;
      // il level up ferma il tempo a metà di un passo: i passi restanti si scartano
      while (acc >= STEP && (state.mode === 'playing' || state.mode === 'transition' || state.mode === 'reward')) { RG.sim.step(state, cmd, STEP); acc -= STEP; }
    }
    // suoni dagli eventi della simulazione: prima del renderer, che li svuota
    if (RG.audio) RG.audio.update(screen, state);
    const ui = { screen, selected, focus, meta, msg, refundArmed, lastRun, audio: RG.audio && RG.audio.settings };
    renderer.draw(state, input.view(), ui, dt);
    requestAnimationFrame(frame);
  }

  // accesso allo stato per i test automatici (nessun effetto sul gioco)
  RG.debug = { get state() { return state; }, get screen() { return screen; }, newRun };

  document.addEventListener('visibilitychange', () => { last = performance.now(); acc = 0; });
  requestAnimationFrame(frame);
})(window.RG);
