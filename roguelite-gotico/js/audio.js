// Audio: musica ed effetti sonori generati al volo con Web Audio
// (nessun file da scaricare). Tutto è originale: melodie scritte qui sotto,
// strumenti sintetizzati (clavicembalo, organo, coro, carillon, tamburi).
//
// Per usare un file audio tuo al posto di un suono generato basta indicarlo
// in RG.CONFIG.audio.files (vedi js/config.js), per esempio
//   'musica.boss': 'assets/audio/boss.mp3'
//   'effetto.pugno': 'assets/audio/pugno.wav'
// I nomi possibili sono in RG.audio.NAMES (e nel README).
//
// Uso dal gioco: RG.audio.update(screen, state) a ogni fotogramma, prima che il
// renderer svuoti state.events; RG.audio.ui('move' | 'confirm' | ...) nei menu.
(function (RG) {
  'use strict';
  const CFG = (RG.CONFIG && RG.CONFIG.audio) || {};
  const FILES = CFG.files || {};
  const SAVE_KEY = 'albaCremisi.audio';

  // ---------- impostazioni (salvate a parte dal salvataggio della bottega) ----------
  const settings = { music: CFG.music != null ? CFG.music : 0.6, sfx: CFG.sfx != null ? CFG.sfx : 0.8, muted: false };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (typeof d.music === 'number') settings.music = Math.max(0, Math.min(1, d.music));
      if (typeof d.sfx === 'number') settings.sfx = Math.max(0, Math.min(1, d.sfx));
      settings.muted = !!d.muted;
    }
  } catch (e) { /* memoria non disponibile: valori predefiniti */ }
  function saveSettings() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(settings)); } catch (e) { /* pazienza */ }
  }

  // ---------- contesto e mixer ----------
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, master, musicBus, musicFilter, sfxBus, reverb, revSend, noiseBuf, echoIn;

  function init() {
    if (ctx || !AC) return;
    let c;
    try { c = new AC(); } catch (e) { return; }
    buildGraph(c);
    applyVolumes();
    setInterval(tick, 25);
  }
  // Costruisce il mixer su un contesto (quello vero o uno "offline" per i test).
  function buildGraph(c) {
    ctx = c;
    master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4;
    comp.attack.value = 0.004; comp.release.value = 0.2;
    master.connect(comp); comp.connect(ctx.destination);
    // la musica passa da un filtro: si chiude durante il level up (effetto "ovattato")
    musicFilter = ctx.createBiquadFilter();
    musicFilter.type = 'lowpass'; musicFilter.frequency.value = 18000;
    musicBus = ctx.createGain(); musicBus.connect(musicFilter); musicFilter.connect(master);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    // riverbero da chiesa: risposta all'impulso fatta di rumore che si spegne
    reverb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    reverb.buffer = ir;
    revSend = ctx.createGain(); revSend.gain.value = 0.32;
    revSend.connect(reverb); reverb.connect(master);
    // eco (per il synth misterioso): ritardo con ritorno filtrato
    echoIn = ctx.createGain();
    const dl = ctx.createDelay(1), fb = ctx.createGain(), ef = filt('lowpass', 2200), eo = ctx.createGain();
    dl.delayTime.value = 0.34; fb.gain.value = 0.4; eo.gain.value = 0.7;
    echoIn.connect(dl); dl.connect(ef); ef.connect(fb); fb.connect(dl); ef.connect(eo); eo.connect(musicBus);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }

  function applyVolumes() {
    const m = settings.muted ? 0 : 1;
    if (ctx) {
      const t = ctx.currentTime;
      musicBus.gain.setTargetAtTime(settings.music * settings.music * 0.9 * m, t, 0.05);
      sfxBus.gain.setTargetAtTime(settings.sfx * settings.sfx * 1.2 * m, t, 0.05);
    }
    for (const p of players) if (p.el) p.el.volume = elVolume(p);
  }

  // Il browser fa partire l'audio solo dopo un gesto: al primo tocco o tasto si accende.
  function unlock() {
    init();
    if (ctx && ctx.state === 'suspended') ctx.resume();
    for (const p of players) if (p.el && p.el.paused && !p.stopped) p.el.play().catch(() => {});
  }
  ['pointerdown', 'touchend', 'keydown', 'mousedown'].forEach((ev) => window.addEventListener(ev, unlock, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });
  // M: audio sì / no, da qualsiasi schermata
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat) toggleMute(); });

  // Sui telefoni ogni nota usa meno oscillatori (unisono ridotto), così l'audio non scatta.
  const LITE = 'ontouchstart' in window || (navigator.hardwareConcurrency || 8) <= 4;
  const UNI3 = LITE ? [0, 7] : [-9, 0, 8];       // stonature dell'unisono (cent)

  // ---------- note ----------
  const NAMES_ = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function midi(name) {                    // 'C#5', 'Eb4', 'A2' → numero MIDI
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
    if (!m) return null;
    return 12 * (+m[3] + 1) + NAMES_[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
  // accordo 'Am', 'F', 'E', 'Bb', 'A7', 'Ddim' → { root (MIDI ottava 3), notes (intervalli) }
  function chord(name) {
    const m = /^([A-G])(#|b)?(maj7|m7|m|dim|7)?$/.exec(name);
    const root = 48 + NAMES_[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    const iv = { m: [0, 3, 7], dim: [0, 3, 6], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11] }[m[3]] || [0, 4, 7];
    return { root, iv };
  }
  // Melodia scritta a battute: 'A4 . C5 E5 - D5 | ...'. Ogni gettone dura `slot`
  // sedicesimi; '-' tiene la nota precedente, '.' è una pausa.
  function melody(text, slot) {
    const out = [];
    let step = 0, last = null;
    for (const bar of text.split('|')) {
      for (const tok of bar.trim().split(/\s+/)) {
        if (!tok) continue;
        if (tok === '-') { if (last) last.len += slot; }
        else if (tok === '.') last = null;
        else { last = { step, n: midi(tok), len: slot }; out.push(last); }
        step += slot;
      }
    }
    const map = {};
    for (const e of out) map[e.step] = e;
    return { map, len: step };
  }

  // ---------- strumenti ----------
  // Ogni strumento crea i suoi nodi all'istante t e li lascia spegnere da soli.
  function env(g, t, a, peak, d, sustain, rel) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(sustain, t + a, d);
    if (rel != null) g.gain.setTargetAtTime(0.0001, rel, 0.06);
  }
  function osc(type, f, t, stop, dest, detune) {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (detune) o.detune.value = detune;
    o.connect(dest); o.start(t); o.stop(stop);
    return o;
  }
  function out(node, bus, rev) {
    node.connect(bus);
    if (rev) { const s = ctx.createGain(); s.gain.value = rev; node.connect(s); s.connect(revSend); }
  }
  function noise(t, stop, dest) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf; s.loop = true;
    s.connect(dest); s.start(t, Math.random() * 0.5); s.stop(stop);
    return s;
  }
  function filt(type, f, q) {
    const b = ctx.createBiquadFilter();
    b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q;
    return b;
  }

  const INST = {
    // clavicembalo: corde pizzicate brillanti che si spengono in fretta
    harpsi(n, t, d, v, bus) {
      const g = ctx.createGain(), lp = filt('lowpass', 5200, 1.5);
      lp.frequency.setValueAtTime(5200, t); lp.frequency.exponentialRampToValueAtTime(900, t + 0.35);
      env(g, t, 0.003, v, 0.2, 0.0001);
      osc('sawtooth', hz(n), t, t + 0.9, lp);
      if (!LITE) osc('square', hz(n + 12), t, t + 0.9, lp, 4);
      lp.connect(g); out(g, bus, 0.35);
    },
    // organo da chiesa: canne sovrapposte, suono tenuto
    organ(n, t, d, v, bus) {
      const g = ctx.createGain(), lp = filt('lowpass', 2600);
      env(g, t, 0.03, v, 0.4, v * 0.85, t + d);
      osc('sine', hz(n), t, t + d + 0.4, lp); osc('sine', hz(n + 12), t, t + d + 0.4, lp);
      const h = ctx.createGain(); h.gain.value = 0.35; h.connect(lp);
      osc('triangle', hz(n + 19), t, t + d + 0.4, h); osc('square', hz(n - 12), t, t + d + 0.4, h);
      lp.connect(g); out(g, bus, 0.5);
    },
    // coro / archi tenuti: tre seghe leggermente stonate, attacco lento
    pad(n, t, d, v, bus) {
      const g = ctx.createGain(), lp = filt('lowpass', 1300, 0.7);
      env(g, t, Math.min(0.5, d * 0.4), v, 0.6, v * 0.8, t + d);
      for (const dt of UNI3) osc('sawtooth', hz(n), t, t + d + 0.5, lp, dt);
      lp.connect(g); out(g, bus, 0.6);
    },
    // basso: quadra filtrata più sub
    bass(n, t, d, v, bus) {
      const g = ctx.createGain(), lp = filt('lowpass', 900, 3);
      lp.frequency.setValueAtTime(1100, t); lp.frequency.exponentialRampToValueAtTime(260, t + Math.max(0.08, d));
      env(g, t, 0.004, v, 0.2, v * 0.5, t + d);
      osc('square', hz(n), t, t + d + 0.3, lp); osc('sine', hz(n - 12), t, t + d + 0.3, lp);
      lp.connect(g); out(g, bus, 0.05);
    },
    // basso "cattivo" per il boss: seghe distorte
    grind(n, t, d, v, bus) {
      const g = ctx.createGain(), lp = filt('lowpass', 700, 6);
      lp.frequency.setValueAtTime(1500, t); lp.frequency.exponentialRampToValueAtTime(220, t + 0.12);
      env(g, t, 0.003, v, 0.08, v * 0.3, t + d);
      osc('sawtooth', hz(n), t, t + d + 0.2, lp, -6); osc('sawtooth', hz(n), t, t + d + 0.2, lp, 6);
      lp.connect(g); out(g, bus, 0.05);
    },
    // carillon: seno con armonico non intonato, lunga coda
    bell(n, t, d, v, bus) {
      const g = ctx.createGain();
      env(g, t, 0.002, v, 0.5, 0.0001);
      osc('sine', hz(n), t, t + 1.6, g);
      const h = ctx.createGain(); h.gain.setValueAtTime(0.4, t); h.gain.exponentialRampToValueAtTime(0.001, t + 0.6); h.connect(g);
      osc('sine', hz(n) * 2.76, t, t + 1, h);
      out(g, bus, 0.55);
    },
    // violino / ottone: due seghe con vibrato
    lead(n, t, d, v, bus) {
      const g = ctx.createGain(), lp = filt('lowpass', 2400, 1.2);
      env(g, t, 0.025, v, 0.3, v * 0.7, t + d);
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(14, t + 0.3);
      lfo.connect(lg); lfo.start(t); lfo.stop(t + d + 0.5);
      for (const dt of [-5, 5]) { const o = osc('sawtooth', hz(n), t, t + d + 0.5, lp, dt); lg.connect(o.detune); }
      lp.connect(g); out(g, bus, 0.4);
    },
    // archi pizzicati
    pizz(n, t, d, v, bus) {
      const g = ctx.createGain(), lp = filt('lowpass', 1400);
      env(g, t, 0.003, v, 0.12, 0.0001);
      osc('triangle', hz(n), t, t + 0.6, lp); osc('sawtooth', hz(n), t, t + 0.6, lp);
      lp.connect(g); out(g, bus, 0.3);
    },
  };

  // ---------- percussioni ----------
  const DRUM = {
    kick(t, v, bus) {
      const g = ctx.createGain(); env(g, t, 0.002, v, 0.09, 0.0001);
      const o = osc('sine', 150, t, t + 0.4, g);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      out(g, bus, 0.05);
    },
    snare(t, v, bus) {
      const g = ctx.createGain(); env(g, t, 0.002, v, 0.06, 0.0001);
      const bp = filt('bandpass', 1900, 0.8); noise(t, t + 0.3, bp); bp.connect(g);
      const g2 = ctx.createGain(); env(g2, t, 0.002, v * 0.6, 0.05, 0.0001);
      osc('triangle', 185, t, t + 0.2, g2);
      out(g, bus, 0.3); out(g2, bus, 0.1);
    },
    hat(t, v, bus, open) {
      const g = ctx.createGain(); env(g, t, 0.001, v, open ? 0.08 : 0.018, 0.0001);
      const hp = filt('highpass', 7500); noise(t, t + (open ? 0.45 : 0.12), hp); hp.connect(g); out(g, bus, 0.05);
    },
    tom(t, v, bus, f) {
      const g = ctx.createGain(); env(g, t, 0.002, v, 0.12, 0.0001);
      const o = osc('sine', f || 180, t, t + 0.5, g); o.frequency.exponentialRampToValueAtTime((f || 180) * 0.55, t + 0.25);
      out(g, bus, 0.3);
    },
    crash(t, v, bus) {
      const g = ctx.createGain(); env(g, t, 0.002, v, 0.45, 0.0001);
      const hp = filt('highpass', 4200); noise(t, t + 1.6, hp); hp.connect(g); out(g, bus, 0.4);
    },
    // ticchettio di pendolo
    tick(t, v, bus, hi) {
      const g = ctx.createGain(); env(g, t, 0.001, v, 0.015, 0.0001);
      const bp = filt('bandpass', hi ? 2600 : 1900, 8); noise(t, t + 0.1, bp); bp.connect(g);
      osc('sine', hi ? 1500 : 1150, t, t + 0.05, g);
      out(g, bus, 0.4);
    },
    timpani(t, v, bus, n) {
      const g = ctx.createGain(); env(g, t, 0.003, v, 0.35, 0.0001);
      const o = osc('sine', hz(n), t, t + 1.4, g); o.frequency.exponentialRampToValueAtTime(hz(n) * 0.97, t + 0.6);
      const lp = filt('lowpass', 500); noise(t, t + 0.08, lp); lp.connect(g);
      out(g, bus, 0.5);
    },
  };

  // ---------- brani ----------
  // Ogni brano: bpm, battiti per battuta, play(step, t, p) chiamata a ogni sedicesimo.
  // p.bus è l'uscita del brano, p.intensity (0..1) lo rende più incalzante.

  // MENU — "Notturno dell'Alba": valzer gotico in re minore, organo, clavicembalo e carillon.
  const titleChords = ['Dm', 'Dm', 'Bb', 'A', 'Gm', 'Dm', 'A7', 'Dm', 'Dm', 'Gm', 'C', 'F', 'Bb', 'Gm', 'A', 'A7'];
  const titleMel = melody(
    'A4 - - - D5 E5 | F5 - E5 - D5 - | D5 - - - F5 - | E5 - - - C#5 - |' +
    'Bb4 - - - D5 G5 | F5 - - - A4 - | G4 - E5 - C#5 - | D5 - - - - - |' +
    'A5 - - - G5 F5 | Bb5 - A5 - G5 - | E5 - - - G5 - | A5 - - - - - |' +
    'F5 - - - D5 - | Bb4 - D5 - G5 - | C#5 - - - E5 - | A4 - - - . .', 2);

  // ZONA 1 — "Rovine al chiaro di luna": cavalcata in la minore, galoppo di basso e violino.
  const borgoChords = ['Am', 'Am', 'F', 'F', 'G', 'G', 'Em', 'E'];
  const borgoA = melody(
    'A4 . C5 E5 - D5 C5 B4 | A4 - - - E4 - A4 B4 | C5 . A4 C5 - F5 E5 C5 | A4 - - - - - . . |' +
    'B4 . D5 G5 - F5 E5 D5 | B4 - G4 - D5 - B4 - | E5 . G5 E5 - B4 C5 D5 | G#4 - - - B4 - E5 - ', 2);
  const borgoB = melody(
    'E5 - - - D5 - C5 - | B4 - C5 - A4 - - - | F5 - - - E5 - C5 - | D5 - C5 - A4 - - - |' +
    'G5 - - - F5 - D5 - | B4 - D5 - G5 - - - | B5 - A5 - G5 - E5 - | G#5 - - - - - . . ', 2);

  // BOSS — "Il Barone": mi frigio, organo, coro e tamburi, più veloce quando si infuria.
  const bossChords = ['Em', 'Em', 'F', 'Em', 'Em', 'Em', 'C', 'B'];
  const bossMel = melody(
    'E5 - - - B4 - E5 - | G5 - F#5 - E5 - D5 - | F5 - - - E5 - C5 - | B4 - - - - - . . |' +
    'E5 - G5 - B5 - - - | A5 - G5 - F#5 - E5 - | E5 - - - G5 - C6 - | B5 - - - D#5 - F#5 - ', 2);

  // ZONA 2 — "Minuetto della Magione": clavicembalo e carillon in do minore, col ticchettio del pendolo.
  const magChords = ['Cm', 'G', 'Cm', 'Ab', 'Fm', 'Ddim', 'G7', 'Cm'];
  const magMel = melody(
    'G5 - Eb5 - C5 - | D5 - B4 - G4 - | C5 D5 Eb5 - G5 - | Ab5 - - - G5 - |' +
    'F5 - Ab5 - C5 - | D5 - F5 - Ab4 - | G4 - B4 D5 F5 - | Eb5 - - - C5 - ', 2);

  const GOTHIC = {
    title: {
      bpm: 84, meter: 3, gain: 1.8,
      play(step, t, p) {
        const spb = 12, bar = Math.floor(step / spb) % 16, pos = step % spb, s16 = p.s16, b = p.bus;
        const c = chord(titleChords[bar]);
        if (pos === 0) {
          INST.harpsi(c.root - 12, t, 0, 0.11, b);
          for (const i of c.iv.slice(0, 3)) INST.organ(c.root + 12 + i, t, s16 * 11.5, 0.025, b);
        }
        if (pos === 4 || pos === 8) for (const i of c.iv.slice(0, 3)) INST.harpsi(c.root + 12 + i, t, 0, 0.035, b);
        const m = titleMel.map[(step % titleMel.len)];
        if (m) INST.bell(m.n, t, m.len * s16, 0.1, b);
        if (bar >= 8 && pos % 2 === 0 && pos > 0) {   // seconda metà: arpeggio sotto la melodia
          const k = (pos / 2) % c.iv.length;
          INST.harpsi(c.root + 24 + c.iv[k], t, 0, 0.025, b);
        }
      },
    },
    borgo: {
      bpm: 128, meter: 4, gain: 1,
      play(step, t, p) {
        const spb = 16, bar = Math.floor(step / spb) % 16, pos = step % spb, s16 = p.s16, b = p.bus;
        const c = chord(borgoChords[bar % 8]);
        // tamburi
        if (pos === 0 || pos === 6 || pos === 8) DRUM.kick(t, 0.5, b);
        if (pos === 4 || pos === 12) DRUM.snare(t, 0.16, b);
        if (pos % 2 === 0) DRUM.hat(t, pos % 4 === 2 ? 0.05 : 0.03, b, pos === 14);
        if (bar % 8 === 7 && pos >= 12) DRUM.tom(t, 0.25, b, 220 - (pos - 12) * 25);
        // basso al galoppo
        if (pos % 4 !== 1) INST.bass(c.root - 12 + (pos === 8 ? 12 : 0), t, s16 * 0.9, 0.16, b);
        // coro tenuto
        if (pos === 0) for (const i of c.iv.slice(0, 3)) INST.pad(c.root + 12 + i, t, s16 * 15.5, 0.022, b);
        // melodia: prima A al violino, poi B con il clavicembalo che arpeggia
        const mel = bar < 8 ? borgoA : borgoB;
        const m = mel.map[(step % (16 * 8 * 1)) % mel.len];
        if (m) INST.lead(m.n, t, m.len * s16 * 0.92, 0.05, b);
        if (bar >= 8) {
          const arp = [0, 1, 2, 1];
          INST.harpsi(c.root + 12 + c.iv[arp[pos % 4] % c.iv.length] + (pos >= 8 ? 12 : 0), t, 0, 0.03, b);
        }
      },
    },
    boss: {
      bpm: 148, meter: 4, gain: 0.95,
      play(step, t, p) {
        const spb = 16, bar = Math.floor(step / spb) % 16, pos = step % spb, s16 = p.s16, b = p.bus;
        const c = chord(bossChords[bar % 8]), hot = p.intensity > 0.5;
        // tamburi incalzanti; furioso: doppia cassa
        if (hot ? pos % 2 === 0 : (pos === 0 || pos === 3 || pos === 6 || pos === 8 || pos === 11 || pos === 14)) DRUM.kick(t, 0.5, b);
        if (pos === 4 || pos === 12) DRUM.snare(t, 0.2, b);
        DRUM.hat(t, pos % 2 ? 0.02 : 0.04, b);
        if (pos === 0 && bar % 4 === 0) { DRUM.crash(t, 0.1, b); DRUM.timpani(t, 0.35, b, c.root - 12); }
        if (bar % 4 === 3 && pos >= 8 && pos % 2 === 0) DRUM.tom(t, 0.3, b, 240 - (pos - 8) * 18);
        // basso macinato a sedicesimi
        INST.grind(c.root - 12, t, s16 * 0.8, pos % 4 === 0 ? 0.13 : 0.08, b);
        // colpi d'organo in levare e coro
        if (pos === 2 || pos === 10) for (const i of c.iv.slice(0, 3)) INST.organ(c.root + 12 + i, t, s16 * 1.2, 0.03, b);
        if (pos === 0) for (const i of c.iv.slice(0, 3)) INST.pad(c.root + 12 + i, t, s16 * 15.5, 0.024, b);
        // melodia all'organo; nella seconda metà clavicembalo veloce sopra
        const m = bossMel.map[(step % (spb * 8)) % bossMel.len];
        if (m) INST.organ(m.n, t, m.len * s16 * 0.9, 0.055, b);
        if (bar >= 8 || hot) {
          const arp = [0, 1, 2, 1, 0, 2];
          INST.harpsi(c.root + 24 + c.iv[arp[pos % 6] % c.iv.length], t, 0, 0.025, b);
        }
      },
    },
    magione: {
      bpm: 104, meter: 3, gain: 2.2,
      play(step, t, p) {
        const spb = 12, bar = Math.floor(step / spb) % 16, pos = step % spb, s16 = p.s16, b = p.bus;
        const c = chord(magChords[bar % 8]);
        if (pos % 4 === 0) DRUM.tick(t, 0.05, b, pos === 0);
        if (pos === 0) INST.pizz(c.root - 12, t, 0, 0.18, b);
        if (pos === 4 || pos === 8) for (const i of c.iv.slice(0, 3)) INST.harpsi(c.root + 12 + i, t, 0, 0.03, b);
        const m = magMel.map[(step % (spb * 8)) % magMel.len];
        if (bar < 8) { if (m) INST.harpsi(m.n, t, 0, 0.07, b); }
        else {
          if (m) INST.bell(m.n + 12, t, m.len * s16, 0.07, b);
          if (pos === 0) for (const i of c.iv.slice(0, 3)) INST.pad(c.root + i, t, s16 * 11.5, 0.02, b);
          // filo di archi che scende di semitono: inquietudine
          if (pos === 0 && bar % 2 === 1) INST.lead(c.root + 24 + 1, t, s16 * 5, 0.018, b);
        }
      },
    },
  };


  // ---------- band rock "da sigla" ----------
  // Chitarre distorte, basso slap, ottoni e coro: lo stile delle sigle degli
  // anime d'azione. Melodie e riff sono originali, scritti qui sotto.
  let distCurve = null;
  function shaper() {
    if (!distCurve) {
      distCurve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) distCurve[i] = Math.tanh((i / 1023 * 2 - 1) * 5);
    }
    const w = ctx.createWaveShaper(); w.curve = distCurve; w.oversample = LITE ? 'none' : '2x';
    return w;
  }
  Object.assign(INST, {
    // accordo di potenza distorto (tonica, quinta, ottava); mute = stoppato col palmo
    guitar(n, t, d, v, bus, mute) {
      const pre = ctx.createGain(), ws = shaper(), hp = filt('highpass', 110), lp = filt('lowpass', mute ? 1100 : 3600, 0.9), g = ctx.createGain();
      pre.gain.value = 0.8;
      if (mute) env(g, t, 0.003, v, 0.045, 0.0001);
      else env(g, t, 0.004, v, 0.6, v * 0.75, t + d);
      const end = mute ? t + d + 0.22 : t + d + 0.35;
      for (const [iv, dt] of (LITE ? [[0, -6], [7, 5]] : [[0, -6], [7, 5], [12, 3]])) osc('sawtooth', hz(n + iv), t, end, pre, dt);
      pre.connect(ws); ws.connect(hp); hp.connect(lp); lp.connect(g); out(g, bus, 0.12);
    },
    // chitarra solista: attacco scivolato, vibrato, distorsione
    gtrLead(n, t, d, v, bus) {
      const pre = ctx.createGain(), ws = shaper(), lp = filt('lowpass', 3800, 1), g = ctx.createGain();
      pre.gain.value = 0.7;
      env(g, t, 0.008, v, 0.4, v * 0.85, t + d);
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(d > 0.25 ? 22 : 0, t + Math.min(d, 0.3));
      lfo.connect(lg); lfo.start(t); lfo.stop(t + d + 0.4);
      for (const [type, dt] of (LITE ? [['sawtooth', 0]] : [['sawtooth', 0], ['square', 7]])) {
        const o = osc(type, hz(n), t, t + d + 0.4, pre, dt);
        o.detune.setValueAtTime(dt - 90, t); o.detune.linearRampToValueAtTime(dt, t + 0.035);
        lg.connect(o.detune);
      }
      pre.connect(ws); ws.connect(lp); lp.connect(g); out(g, bus, 0.3);
    },
    // basso slap: pollice (tonica) e "pop" (corda tirata, più brillante)
    slap(n, t, d, v, bus, pop) {
      const g = ctx.createGain(), lp = filt('lowpass', 2000, 5);
      lp.frequency.setValueAtTime(pop ? 4200 : 2400, t); lp.frequency.exponentialRampToValueAtTime(320, t + 0.14);
      env(g, t, 0.002, v, 0.1, v * 0.3, t + Math.max(0.06, d));
      osc('square', hz(n), t, t + d + 0.3, lp);
      if (!LITE) osc('sawtooth', hz(n), t, t + d + 0.3, lp, 5);
      const s = ctx.createGain(); s.gain.value = 0.9; s.connect(g); osc('sine', hz(n), t, t + d + 0.3, s);
      lp.connect(g);
      const cg = ctx.createGain(); env(cg, t, 0.001, v * (pop ? 0.7 : 0.35), 0.008, 0.0001);
      const hp = filt('highpass', pop ? 2500 : 1200); noise(t, t + 0.04, hp); hp.connect(cg);
      out(g, bus, 0.05); out(cg, bus, 0);
    },
    // sezione di ottoni: seghe con il filtro che si apre di colpo
    brass(n, t, d, v, bus) {
      const g = ctx.createGain(), lp = filt('lowpass', 600, 1.5);
      lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(3200, t + 0.05);
      lp.frequency.setTargetAtTime(1700, t + 0.06, 0.15);
      env(g, t, 0.025, v, 0.2, v * 0.75, t + d);
      for (const dt of UNI3) osc('sawtooth', hz(n), t, t + d + 0.4, lp, dt);
      lp.connect(g); out(g, bus, 0.35);
    },
    // coro "aah": seghe con vibrato filtrate sulla vocale
    choir(n, t, d, v, bus) {
      const g = ctx.createGain(), bp = filt('bandpass', 850, 0.9), lp = filt('lowpass', 2600);
      env(g, t, 0.15, v, 0.5, v * 0.85, t + d);
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5; lg.gain.value = 12;
      lfo.connect(lg); lfo.start(t); lfo.stop(t + d + 0.6);
      for (const dt of UNI3) { const o = osc('sawtooth', hz(n), t, t + d + 0.6, bp, dt); lg.connect(o.detune); }
      bp.connect(lp); lp.connect(g); out(g, bus, 0.7);
    },
  });

  // Canzone a sezioni: ogni sezione ha battute, accordi, melodia (a crome),
  // stile (come suona la band) e tonalità (key, in semitoni).
  function song(def) {
    let total = 0;
    const secs = def.sections.map((s) => {
      const o = Object.assign({}, s, { m: s.mel ? melody(s.mel, 2) : null, start: total });
      total += s.bars;
      return o;
    });
    // dopo il primo giro si riparte dalla sezione loopFrom (l'introduzione suona una volta sola)
    const loopStart = def.loopFrom ? secs[def.loopFrom].start : 0;
    const band = def.band || rockBand;
    return {
      bpm: def.bpm, meter: 4, gain: def.gain,
      play(step, t, p) {
        const bar = Math.floor(step / 16), pos = step % 16;
        const barAbs = bar < total ? bar : loopStart + (bar - total) % (total - loopStart);
        const sec = secs.find((s) => barAbs >= s.start && barAbs < s.start + s.bars);
        const bi = barAbs - sec.start, hot = p.intensity > 0.5;
        const key = (sec.key || 0) + (hot && def.rageKey ? def.rageKey : 0);
        const c = chord(sec.chords[bi % sec.chords.length]);
        c.root += key;
        const mm = sec.m ? sec.m.map[(bi * 16 + pos) % sec.m.len] : null;
        band(sec.style, { c, pos, bi, bars: sec.bars, t, s: p.s16, b: p.bus, hot, last: bi === sec.bars - 1,
          m: mm ? { n: mm.n + key, len: mm.len } : null });
      },
    };
  }

  function rockBand(style, x) {
    const { c, pos, bi, t, s, b, m, hot, last } = x;
    const gr = c.root - (c.root >= 52 ? 12 : 0);          // tonica della chitarra (Mi2-Re#3)
    const br = c.root - 12;                                // tonica del basso
    const triad = c.iv.slice(0, 3);
    const beat = pos % 4 === 0;
    switch (style) {
      case 'intro':     // riff all'unisono: ottoni sopra, chitarre che seguono il ritmo
      case 'riff': {
        if (style === 'riff') {
          const k = hot ? pos % 2 === 0 : [0, 2, 3, 8, 10, 11].includes(pos);
          if (k) DRUM.kick(t, 0.55, b);
          if (pos === 4 || pos === 12) DRUM.snare(t, 0.24, b);
          DRUM.hat(t, 1.5 * (pos % 2 ? 0.015 : 0.035), b);
          if (pos === 0 && bi % 4 === 0) DRUM.crash(t, 0.1, b);
          // chitarre stoppate a sedicesimi con accenti aperti
          if (pos === 0 || pos === 6 || pos === 12) INST.guitar(gr, t, s * (pos === 12 ? 3.5 : 5.5), 0.09, b);
          else INST.guitar(gr, t, s, 0.07, b, true);
          INST.slap(br, t, s * 0.8, pos % 4 === 0 ? 0.16 : 0.1, b, false);
          if (pos === 0) for (const i of triad) INST.choir(c.root + 12 + i, t, s * 15.5, 0.022, b);
        } else {
          if (m) { INST.guitar(m.n - 24, t, m.len * s * 0.95, 0.1, b); DRUM.kick(t, 0.5, b); }
          if (pos === 4 || pos === 12) DRUM.snare(t, 0.24, b);
          if (pos % 2 === 0) DRUM.hat(t, 1.5 * (0.035), b, pos % 4 === 2);
          if (pos === 0 && bi % 2 === 0) DRUM.crash(t, 0.12, b);
          if (m) INST.slap(m.n - 36, t, m.len * s * 0.8, 0.16, b, false);
          if (last && pos >= 8 && pos % 2 === 0) DRUM.tom(t, 0.3, b, 240 - (pos - 8) * 18);
        }
        if (m) INST.brass(m.n, t, m.len * s * 0.9, 0.07, b);
        break;
      }
      case 'verse':     // strofa funky: slap e chitarra che punge in levare
      case 'groove': {
        if (pos === 0 || pos === 7 || pos === 10) DRUM.kick(t, 0.5, b);
        if (pos === 4 || pos === 12) DRUM.snare(t, 0.22, b);
        if (pos === 14 || pos === 15) DRUM.snare(t, 0.05, b);
        DRUM.hat(t, 1.5 * (pos % 2 ? 0.015 : 0.035), b, pos === 6);
        const slapAt = { 0: [0, false], 3: [12, true], 6: [0, false], 7: [0, false], 8: [0, false], 10: [12, true], 11: [7, false], 14: [10, true] };
        const sl = slapAt[pos];
        if (sl) INST.slap(br + sl[0], t, s * (pos === 0 ? 1.6 : 0.8), sl[1] ? 0.13 : 0.17, b, sl[1]);
        if (pos === 2 || pos === 6 || pos === 10 || pos === 14) INST.guitar(gr, t, s, 0.07, b, true);
        if (pos === 0 && style === 'groove') for (const i of triad) INST.choir(c.root + 12 + i, t, s * 15, 0.015, b);
        if (m) { if (style === 'groove') INST.brass(m.n, t, m.len * s * 0.8, 0.075, b); else INST.gtrLead(m.n, t, m.len * s * 0.95, 0.065, b); }
        break;
      }
      case 'pre': {     // ponte: cassa dritta, chitarre lunghe, rullante che sale nell'ultima battuta
        if (beat) DRUM.kick(t, 0.5, b);
        if (last ? pos >= 8 : (pos === 4 || pos === 12)) DRUM.snare(t, last ? 0.08 + (pos - 8) * 0.025 : 0.22, b);
        if (pos % 2 === 0) DRUM.hat(t, 1.5 * (0.03), b);
        if (pos === 0 || pos === 8) INST.guitar(gr, t, s * 7.6, 0.09, b);
        if (pos % 2 === 0) INST.slap(br, t, s * 1.6, 0.15, b, false);
        if (pos === 0) for (const i of triad) INST.choir(c.root + 12 + i, t, s * 15.5, 0.02, b);
        if (m) INST.gtrLead(m.n, t, m.len * s * 0.95, 0.07, b);
        break;
      }
      case 'chorus':    // ritornello: tutto al massimo, ottoni e chitarra solista insieme
      case 'drive':
      case 'climax': {
        if (beat || pos === 10 || (hot && pos % 2 === 0)) DRUM.kick(t, 0.55, b);
        if (pos === 4 || pos === 12) DRUM.snare(t, 0.26, b);
        if (pos % 2 === 0) DRUM.hat(t, 1.5 * (0.045), b, pos % 4 === 2);
        if (pos === 0 && bi % 4 === 0) DRUM.crash(t, 0.13, b);
        if (pos % 2 === 0) INST.guitar(gr, t, s * 1.7, pos % 8 === 0 ? 0.095 : 0.075, b);
        if (pos % 2 === 0) INST.slap(br + (pos === 14 ? 12 : 0), t, s * 1.6, 0.16, b, pos === 14);
        if (pos === 0) for (const i of triad) INST.choir(c.root + 12 + i, t, s * 15.5, style === 'climax' ? 0.03 : 0.022, b);
        if (style !== 'drive' && pos === 14 && bi % 2 === 1) for (const i of triad) INST.brass(c.root + 12 + i, t, s * 1.5, 0.03, b);
        if (last && pos >= 12) DRUM.tom(t, 0.3, b, 230 - (pos - 12) * 25);
        if (m) {
          INST.gtrLead(m.n, t, m.len * s * 0.95, 0.065, b);
          if (style !== 'drive') INST.brass(m.n - 12, t, m.len * s * 0.9, 0.04, b);
        }
        break;
      }
      case 'break': {   // stacchi tutti insieme, poi rullata: prepara il cambio di tonalità
        const hits = [0, 3, 6];
        if (hits.includes(pos) && !last) {
          DRUM.kick(t, 0.6, b); DRUM.crash(t, 0.08, b);
          INST.guitar(gr, t, s * 2.5, 0.1, b); INST.slap(br, t, s * 2, 0.17, b, false);
          for (const i of triad) INST.brass(c.root + 12 + i, t, s * 2.4, 0.035, b);
        }
        if (!last && pos >= 8 && pos % 2 === 0) DRUM.snare(t, 0.1 + (pos - 8) * 0.015, b);
        if (last) { DRUM.snare(t, 0.06 + pos * 0.012, b); if (pos % 4 === 0) DRUM.tom(t, 0.3, b, 200 - pos * 6); }
        if (last && pos === 0) for (const i of triad) INST.choir(c.root + 12 + i, t, s * 15.5, 0.03, b);
        break;
      }
    }
  }

  // MENU — "Alba Cremisi" (sigla): intro, strofa, ponte, ritornello, stacco e
  // ritornello finale un tono sopra, come nelle sigle d'azione.
  const sigla = song({
    bpm: 160, gain: 0.6,
    sections: [
      { bars: 4, style: 'intro', chords: ['Am', 'F', 'G', 'E'], mel:
        'A4 . A4 C5 . D5 E5 - | F5 - E5 D5 . C5 D5 - | D5 . D5 G5 . F5 E5 D5 | E5 - - - G#4 - B4 - ' },
      { bars: 8, style: 'verse', chords: ['Am', 'Am', 'F', 'F', 'Dm', 'Dm', 'E', 'E'], mel:
        '. . A4 B4 C5 - B4 A4 | E5 - - - . . C5 D5 | . . F4 A4 C5 - D5 C5 | A4 - - - . . . . |' +
        '. . D5 E5 F5 - E5 D5 | A5 - - - G5 - F5 - | E5 - - - D5 - C5 - | B4 - - - G#4 - . . ' },
      { bars: 4, style: 'pre', chords: ['F', 'G', 'E', 'E'], mel:
        'C5 - C5 - D5 - E5 - | D5 - D5 - E5 - G5 - | G#5 - - - B5 - - - | E5 - . . . . . . ' },
      { bars: 8, style: 'chorus', chords: ['F', 'G', 'Em', 'Am', 'F', 'G', 'E', 'Am'], mel:
        'C5 - D5 - E5 - - F5 | G5 - - - . . E5 D5 | E5 - G5 - B5 - A5 G5 | A5 - - - . . E5 G5 |' +
        'A5 - - - G5 - F5 - | E5 - F5 - G5 - - C6 | B5 - - - A5 - G#5 - | A5 - - - - - . . ' },
      { bars: 2, style: 'break', chords: ['E', 'E'] },
      { bars: 8, style: 'chorus', key: 2, chords: ['F', 'G', 'Em', 'Am', 'F', 'G', 'E', 'Am'], mel:
        'C5 - D5 - E5 - - F5 | G5 - - - . . E5 D5 | E5 - G5 - B5 - A5 G5 | A5 - - - . . E5 G5 |' +
        'A5 - - - G5 - F5 - | E5 - F5 - G5 - - C6 | B5 - - - A5 - G#5 - | A5 - - - - - . . ' },
    ],
  });

  // ZONA 1 — "Pugni all'alba": rock d'azione in re minore, slap e ottoni, poi chitarra solista.
  const borgoRock = song({
    bpm: 150, gain: 0.62,
    sections: [
      { bars: 8, style: 'groove', chords: ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Dm', 'Bb', 'A'], mel:
        'D5 . . F5 . . A5 . | G5 . F5 . E5 . D5 . | . . D5 F5 - - Bb5 - | A5 - G5 - E5 - C5 - |' +
        'D5 . . F5 . . A5 . | C6 . A5 . G5 . F5 . | F5 - - - G5 - - - | A5 - - - C#5 - E5 - ' },
      { bars: 8, style: 'drive', chords: ['Bb', 'C', 'Am', 'Dm', 'Gm', 'A', 'Dm', 'Dm'], mel:
        'F5 - - - D5 - F5 - | G5 - - - E5 - C5 - | E5 - - - C5 - E5 - | F5 - - - - - D5 E5 |' +
        'F5 - G5 - Bb5 - A5 G5 | A5 - - - E5 - C#5 - | D5 - - - F5 - A5 - | D6 - - - . . . . ' },
    ],
  });

  // BOSS — "Il Barone": riff pesante in mi minore con ottoni e coro. Quando si
  // infuria la canzone sale di mezzo tono e la cassa raddoppia.
  const bossRock = song({
    bpm: 156, gain: 0.55, rageKey: 1,
    sections: [
      { bars: 8, style: 'riff', chords: ['Em', 'Em', 'C', 'D', 'Em', 'Em', 'C', 'B'], mel:
        'E5 - - - . . B4 - | E5 - F#5 - G5 - - - | E5 - - - . . C5 - | D5 - E5 - F#5 - - - |' +
        'G5 - - - F#5 - E5 - | B5 - - - - - . . | C6 - B5 - A5 - G5 - | F#5 - - - D#5 - B4 - ' },
      { bars: 8, style: 'climax', chords: ['Am', 'B', 'Em', 'C', 'Am', 'B', 'C', 'B'], mel:
        'A5 - - - - - G5 - | F#5 - - - D#5 - - - | E5 - - - G5 - B5 - | C6 - - - B5 - A5 - |' +
        'A5 - - - C6 - E6 - | D#6 - - - B5 - - - | C6 - B5 - A5 - G5 - | F#5 - - - - - . . ' },
    ],
  });


  // ---------- colonna sonora "avventura bizzarra" (zona 1 e boss) ----------
  Object.assign(INST, {
    // archi: tenuti, a tremolo (trem) o staccati (stacc)
    strings(n, t, d, v, bus, mode) {
      const g = ctx.createGain(), lp = filt('lowpass', mode === 'stacc' ? 2600 : 2000, 0.8);
      if (mode === 'stacc') env(g, t, 0.006, v, 0.05, 0.0001);
      else env(g, t, Math.min(0.25, d * 0.3), v, 0.4, v * 0.9, t + d);
      const end = mode === 'stacc' ? t + 0.3 : t + d + 0.5;
      let dest = lp;
      if (mode === 'trem') {
        const tg = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
        tg.gain.value = 0.6; lfo.frequency.value = 12; lg.gain.value = 0.4;
        lfo.connect(lg); lg.connect(tg.gain); lfo.start(t); lfo.stop(end);
        tg.connect(lp); dest = tg;
      }
      for (const dt of UNI3) osc('sawtooth', hz(n), t, end, dest, dt);
      lp.connect(g); out(g, bus, 0.5);
    },
    // synth misterioso: onda quadra con filtro risonante ed eco
    synth(n, t, d, v, bus) {
      const g = ctx.createGain(), lp = filt('lowpass', 3000, 7);
      lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(500, t + Math.max(0.12, d));
      env(g, t, 0.004, v, Math.max(0.08, d * 0.5), 0.0001);
      osc('square', hz(n), t, t + d + 0.6, lp);
      lp.connect(g); out(g, bus, 0.3);
      const e = ctx.createGain(); e.gain.value = 0.55; g.connect(e); e.connect(echoIn);
    },
  });

  function advBand(style, x) {
    const { c, pos, bi, t, s, b, m, hot, last } = x;
    const gr = c.root - (c.root >= 52 ? 12 : 0), br = c.root - 12, triad = c.iv.slice(0, 3), beat = pos % 4 === 0;
    const arp = (v) => { if (pos % 2 === 0) { const k = [0, 1, 2, 3, 2, 1, 2, 3][(pos / 2) % 8] % c.iv.length; INST.synth(c.root + 24 + c.iv[k], t, s * 0.9, v, b); } };
    const funk = (v) => {
      const at = { 0: [0, false], 3: [12, true], 6: [0, false], 7: [0, false], 8: [0, false], 10: [12, true], 11: [7, false], 14: [10, true] }[pos];
      if (at) INST.slap(br + at[0], t, s * (pos === 0 ? 1.6 : 0.8), v * (at[1] ? 0.8 : 1), b, at[1]);
    };
    switch (style) {
      // ZONA 1 — introduzione misteriosa che cresce piano
      case 'mystery':
        if (pos === 0) { for (const i of triad) INST.strings(c.root + i, t, s * 15.5, 0.016, b); INST.bass(br, t, s * 14, 0.1, b); }
        arp(0.03);
        if (bi >= 4) { if (pos === 0 || pos === 10) DRUM.kick(t, 0.3, b); if (pos % 2 === 0) DRUM.hat(t, 0.025, b); }
        if (last && pos >= 8) DRUM.snare(t, 0.04 + (pos - 8) * 0.018, b);
        if (m) INST.synth(m.n, t, m.len * s, 0.07, b);
        break;
      case 'build':
        if (beat) DRUM.kick(t, 0.45, b);
        if (pos === 12 && !last) DRUM.snare(t, 0.2, b);
        if (last && pos % 2 === 0) DRUM.snare(t, 0.08 + pos * 0.012, b);
        if (pos % 2 === 0) DRUM.hat(t, 0.04, b, pos % 4 === 2);
        funk(0.13); arp(0.025);
        if (pos === 0) for (const i of triad) INST.strings(c.root + 12 + i, t, s * 15.5, 0.012 + bi * 0.004, b);
        if (pos === 0 && bi >= 2) for (const i of triad) INST.brass(c.root + 12 + i, t, s * 14, 0.018 + bi * 0.006, b);
        break;
      // tema d'avventura: ottoni jazz, slap e chitarra funky
      case 'hookA':
        if (pos === 0 || pos === 7 || pos === 10) DRUM.kick(t, 0.5, b);
        if (pos === 4 || pos === 12) DRUM.snare(t, 0.22, b);
        if (pos === 14) DRUM.snare(t, 0.05, b);
        DRUM.hat(t, pos % 2 ? 0.025 : 0.05, b, pos === 6);
        if (pos === 0 && bi % 4 === 0) DRUM.crash(t, 0.11, b);
        funk(0.17);
        if (pos === 2 || pos === 6 || pos === 10 || pos === 14) INST.guitar(gr, t, s, 0.06, b, true);
        if (pos === 0) for (const i of c.iv) INST.strings(c.root + 12 + i, t, s * 15.5, 0.008, b);
        if (m) { INST.brass(m.n, t, m.len * s * 0.85, 0.07, b); INST.brass(m.n - 12, t, m.len * s * 0.85, 0.035, b); }
        break;
      // ritornello: la chitarra canta, gli archi sostengono, gli ottoni rispondono
      case 'hookB':
        if (beat || pos === 10) DRUM.kick(t, 0.55, b);
        if (pos === 4 || pos === 12) DRUM.snare(t, 0.25, b);
        if (pos % 2 === 0) DRUM.hat(t, 0.06, b, pos % 4 === 2);
        if (pos === 0 && bi % 4 === 0) DRUM.crash(t, 0.13, b);
        if (pos % 2 === 0) INST.slap(br + (pos === 14 ? 12 : 0), t, s * 1.6, 0.16, b, pos === 14);
        if (pos % 4 === 2) INST.guitar(gr, t, s * 1.5, 0.06, b);
        if (pos === 0) for (const i of c.iv) INST.strings(c.root + 12 + i, t, s * 15.5, 0.016, b);
        if (pos === 14 && bi % 2 === 1) for (const i of c.iv) INST.brass(c.root + 12 + i, t, s * 1.5, 0.03, b);
        if (last && pos >= 12) DRUM.tom(t, 0.3, b, 230 - (pos - 12) * 25);
        if (m) INST.gtrLead(m.n, t, m.len * s * 0.95, 0.07, b);
        break;
      case 'interlude':  // torna il mistero sopra il groove
        if (pos === 0 || pos === 10) DRUM.kick(t, 0.4, b);
        if (pos === 12) DRUM.snare(t, 0.15, b);
        if (pos % 2 === 0) DRUM.hat(t, 0.03, b);
        if (last && pos >= 8) DRUM.snare(t, 0.06 + (pos - 8) * 0.02, b);
        if (pos === 0 || pos === 6 || pos === 8) INST.slap(br, t, s * 1.5, 0.14, b, false);
        arp(0.035);
        if (pos === 0 && bi % 2 === 0) for (const i of c.iv) INST.brass(c.root + 12 + i, t, s * 3, 0.03, b);
        if (pos === 0) for (const i of triad) INST.strings(c.root + i, t, s * 15.5, 0.014, b);
        break;

      // BOSS — introduzione oscura: archi a tremolo, timpani, ottoni gravi, poi una pausa
      case 'dark':
        if (!last) {
          if (pos === 0) { for (const i of triad) INST.strings(c.root + i, t, s * 15.5, 0.022, b, 'trem'); INST.grind(br - 12, t, s * 15, 0.06, b); }
          if (pos === 0 || (bi >= 1 && pos === 8) || (bi === 2 && pos >= 12 && pos % 2 === 0)) DRUM.timpani(t, 0.45, b, br - 12);
          if (pos === 0) for (const i of triad) INST.choir(c.root + i, t, s * 15.5, 0.02, b);
          if (m) INST.brass(m.n, t, m.len * s * 0.95, 0.06, b);
        } else if (pos === 0) {
          // colpo secco e poi silenzio: la pausa drammatica prima dell'esplosione
          DRUM.timpani(t, 0.7, b, br - 12); DRUM.crash(t, 0.12, b); DRUM.kick(t, 0.7, b);
          for (const i of triad) INST.brass(c.root + 12 + i, t, s * 3, 0.05, b);
          INST.guitar(gr, t, s * 3, 0.1, b);
        }
        break;
      case 'explode':    // esplode il tema della battaglia
      case 'theme': {
        const dbl = hot || style === 'theme';
        if (dbl ? pos % 2 === 0 || pos === 3 : [0, 2, 3, 8, 10, 11].includes(pos)) DRUM.kick(t, 0.55, b);
        if (pos === 4 || pos === 12) DRUM.snare(t, 0.26, b);
        DRUM.hat(t, pos % 2 ? 0.02 : 0.05, b);
        if (pos === 0 && bi % 4 === 0) DRUM.crash(t, 0.13, b);
        if (pos === 0 || pos === 6 || pos === 12) INST.guitar(gr, t, s * (pos === 12 ? 3.5 : 5.5), 0.09, b);
        else INST.guitar(gr, t, s, 0.065, b, true);
        if (pos % 2 === 0) INST.grind(br, t, s * 1.6, pos % 4 === 0 ? 0.13 : 0.09, b);
        if (style === 'theme') INST.strings(c.root + 24 + [0, 7, 12, 7][pos % 4], t, s, 0.03, b, 'stacc');
        if (pos === 0) for (const i of triad) INST.choir(c.root + 12 + i, t, s * 15.5, 0.022, b);
        if (last && pos >= 12) DRUM.tom(t, 0.32, b, 240 - (pos - 12) * 25);
        if (m) {
          if (style === 'theme') { INST.gtrLead(m.n, t, m.len * s * 0.95, 0.065, b); INST.brass(m.n - 12, t, m.len * s * 0.9, 0.05, b); }
          else { INST.brass(m.n, t, m.len * s * 0.9, 0.075, b); INST.brass(m.n - 12, t, m.len * s * 0.9, 0.04, b); }
        }
        break;
      }
      case 'stop': {     // stacchi improvvisi: colpi tutti insieme e silenzi, ritmo spezzato
        const hits = bi === 0 ? [0, 3] : [0, 3, 6, 9];
        if (hits.includes(pos)) {
          DRUM.kick(t, 0.7, b); DRUM.crash(t, 0.09, b); DRUM.timpani(t, 0.4, b, br - 12);
          INST.guitar(gr, t, s * 2.5, 0.1, b); INST.grind(br, t, s * 2, 0.15, b);
          for (const i of triad) INST.brass(c.root + 12 + i, t, s * 2.4, 0.04, b);
        }
        if (pos >= 12) DRUM.snare(t, 0.1 + (pos - 12) * 0.04, b);
        if (bi === 1 && pos >= 12) DRUM.tom(t, 0.3, b, 220 - (pos - 12) * 25);
        break;
      }
      case 'halftime':   // cambio di passo: mezzo tempo pesante con gli archi che corrono sotto
        if (pos === 0 || pos === 10 || (hot && pos === 3)) DRUM.kick(t, 0.6, b);
        if (pos === 8) DRUM.snare(t, 0.3, b);
        if (pos % 4 === 0) DRUM.hat(t, 0.05, b, true);
        if (pos === 0) { INST.guitar(gr, t, s * 15, 0.09, b); INST.grind(br, t, s * 15, 0.09, b); }
        INST.strings(c.root + 12 + [0, 7, 12, 7, 0, 3, 7, 3][pos % 8] , t, s, 0.03, b, 'stacc');
        if (pos === 0) for (const i of triad) INST.choir(c.root + 12 + i, t, s * 15.5, 0.028, b);
        if (m) INST.brass(m.n, t, m.len * s * 0.95, 0.07, b);
        if (last && pos >= 8 && pos % 2 === 0) DRUM.snare(t, 0.1 + (pos - 8) * 0.025, b);
        break;
    }
  }

  // ZONA 1 — "Viaggio bizzarro": comincia misteriosa (synth ed eco, archi),
  // cresce, poi esplode nel tema d'avventura (ottoni jazz, slap funky) e nel
  // ritornello alla chitarra. Dopo il primo giro riparte dal tema.
  const borgoAdv = song({
    bpm: 132, gain: 0.75, band: advBand, loopFrom: 2,
    sections: [
      { bars: 8, style: 'mystery', chords: ['Am', 'Am', 'Fmaj7', 'E7', 'Am', 'Am', 'Dm7', 'E7'], mel:
        'A4 - - - . . . . | C5 - B4 - Bb4 - A4 - | . . E5 - - - D#5 - | E5 - - - . . . . |' +
        'A4 - - - . . C5 - | E5 - D#5 - D5 - C#5 - | D5 - - - F5 - - - | G#4 - - - B4 - D5 - ' },
      { bars: 4, style: 'build', chords: ['Am7', 'Am7', 'Fmaj7', 'E7'] },
      { bars: 8, style: 'hookA', chords: ['Am7', 'D7', 'Am7', 'D7', 'Fmaj7', 'E7', 'Am7', 'E7'], mel:
        'E5 . G5 A5 . C6 - A5 | F#5 - - - . . E5 F#5 | A5 . G5 E5 . D5 - C5 | D5 - - - . . . . |' +
        'E5 . F5 A5 . C6 - E6 | D6 - - - B5 - G#5 - | A5 . E5 . G5 . A5 C6 | B5 - - - . . . . ' },
      { bars: 8, style: 'hookB', chords: ['Dm7', 'G7', 'Cmaj7', 'Fmaj7', 'Bdim', 'E7', 'Am7', 'E7'], mel:
        'F5 - - - E5 - D5 - | B4 - - - D5 - G5 - | E5 - - - - - G5 - | A5 - - - G5 - F5 - |' +
        'D5 - F5 - Ab5 - - - | G#5 - - - E5 - B4 - | C5 - E5 - A5 - - - | B5 - - - G#5 - . . ' },
      { bars: 4, style: 'interlude', chords: ['Am7', 'Am7', 'Fmaj7', 'E7'] },
    ],
  });

  // BOSS — "Scontro soprannaturale": introduzione oscura con pausa, esplosione,
  // stacchi e cambi di ritmo, mezzo tempo pesante e il tema ricorrente.
  // Quando il barone si infuria sale di mezzo tono e la cassa raddoppia.
  const bossAdv = song({
    bpm: 158, gain: 0.58, band: advBand, rageKey: 1, loopFrom: 1,
    sections: [
      { bars: 4, style: 'dark', chords: ['Em', 'F', 'Em', 'B'], mel:
        'E4 - - - - - - - | F4 - - - - - E4 - | E4 - - - G4 - F#4 - | . . . . . . . . ' },
      { bars: 8, style: 'explode', chords: ['Em', 'Em', 'C', 'B', 'Em', 'Em', 'F', 'B'], mel:
        'E5 - - B4 E5 - F5 - | G5 - F5 - E5 - - - | E5 - - C5 E5 - G5 - | F#5 - - - D#5 - B4 - |' +
        'E5 - - B4 E5 - F5 - | G5 - A5 - B5 - - - | C6 - B5 - A5 - F5 - | D#5 - - - - - . . ' },
      { bars: 2, style: 'stop', chords: ['C', 'B'] },
      { bars: 4, style: 'halftime', chords: ['Am', 'Am', 'Em', 'Em'], mel:
        'A4 - - - - - - - | C5 - - - B4 - - - | E5 - - - - - - - | G5 - - - F#5 - D#5 - ' },
      { bars: 8, style: 'theme', chords: ['Em', 'C', 'Am', 'B', 'Em', 'C', 'F', 'B'], mel:
        'B5 - - - G5 - E5 - | C6 - - - B5 - G5 - | A5 - - - C6 - E6 - | D#6 - - - B5 - - - |' +
        'E6 - D6 - B5 - G5 - | C6 - B5 - G5 - E5 - | F5 - A5 - C6 - B5 A5 | B5 - - - - - . . ' },
    ],
  });

  // Stile della musica (RG.CONFIG.audio.style): 'sigla' = rock da sigla anime
  // (predefinito), 'gotico' = organo e clavicembalo. La Magione resta un minuetto.
  const ROCK = { title: sigla, borgo: borgoAdv, boss: bossAdv, magione: GOTHIC.magione };
  const EXTRA = { 'sigla.borgoRock': borgoRock, 'sigla.bossRock': bossRock };   // versioni precedenti, per confronto
  const TRACKS = CFG.style === 'gotico' ? GOTHIC : ROCK;
  // tutte le versioni, per le prove: RG.audio.test('gotico.boss')
  const ALL = Object.assign({}, TRACKS);
  for (const k in GOTHIC) ALL['gotico.' + k] = GOTHIC[k];
  for (const k in ROCK) ALL['sigla.' + k] = ROCK[k];
  Object.assign(ALL, EXTRA);

  // ---------- lettore dei brani ----------
  const players = [];            // brano in corso e quelli che stanno sfumando
  let current = null;            // id del brano voluto
  let intensity = 0;

  function fileFor(kind, name) { return FILES[`${kind}.${name}`] || null; }
  function elVolume(p) {
    const base = p.music ? settings.music * settings.music : settings.sfx * settings.sfx;
    return settings.muted ? 0 : Math.max(0, Math.min(1, base * (p.fade == null ? 1 : p.fade)));
  }

  function startTrack(id) {
    // sfuma via quello che c'è
    for (const p of players) stopPlayer(p);
    current = id;
    if (!id) return;
    const file = fileFor('musica', id);
    if (file) {
      const el = new Audio(file);
      el.loop = true;
      const p = { id, el, music: true, fade: 0, stopped: false };
      el.volume = 0;
      el.play().catch(() => {});
      players.push(p);
      fadeEl(p, 1, 0.8);
      return;
    }
    if (!ctx) return;
    const tr = ALL[id];
    if (!tr) return;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.gain.linearRampToValueAtTime(tr.gain || 1, ctx.currentTime + 0.6);
    bus.connect(musicBus);
    players.push({ id, tr, bus, step: 0, next: ctx.currentTime + 0.08, s16: 60 / tr.bpm / 4, end: Infinity, intensity: 0, stopped: false });
  }
  function stopPlayer(p, fast) {
    if (p.stopped) return;
    p.stopped = true;
    if (p.el) { fadeEl(p, 0, fast ? 0.25 : 1, () => p.el.pause()); return; }
    const now = ctx.currentTime, dur = fast ? 0.25 : 1.2;
    p.bus.gain.cancelScheduledValues(now);
    p.bus.gain.setValueAtTime(p.bus.gain.value, now);
    p.bus.gain.linearRampToValueAtTime(0.0001, now + dur);
    p.end = now + dur;
  }
  function fadeEl(p, to, dur, done) {
    const from = p.fade, t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / (dur * 1000));
      p.fade = from + (to - from) * k;
      p.el.volume = elVolume(p);
      if (k < 1) requestAnimationFrame(step); else if (done) done();
    };
    step();
  }

  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    for (let i = players.length - 1; i >= 0; i--) {
      const p = players[i];
      if (p.el) { if (p.stopped && p.el.paused) players.splice(i, 1); continue; }
      if (now > p.end + 0.5) { p.bus.disconnect(); players.splice(i, 1); continue; }
      if (p.next < now - 0.1) p.next = now + 0.05;      // dopo una pausa non recupera tutte le note perse
      p.intensity = intensity;
      while (p.next < now + 0.14 && p.next < p.end) {
        p.tr.play(p.step, p.next, p);
        p.step++;
        p.next += p.s16;
      }
    }
  }

  // ---------- effetti sonori ----------
  const lastAt = {};
  // limita la frequenza di un suono (le raffiche di pugni ne chiedono tanti)
  function gate(name, gap) {
    const now = ctx.currentTime;
    if (lastAt[name] != null && now - lastAt[name] < gap) return false;
    lastAt[name] = now;
    return true;
  }
  const rnd = (a, b) => a + Math.random() * (b - a);

  // Effetti sintetizzati. Ognuno riceve t = adesso, b = uscita effetti, o = opzioni.
  const SFX = {
    // spostamento d'aria del pugno
    pugno(t, b) {
      const g = ctx.createGain(); env(g, t, 0.004, 0.45, 0.03, 0.0001);
      const bp = filt('bandpass', rnd(900, 1300), 1.4);
      bp.frequency.exponentialRampToValueAtTime(rnd(2600, 3400), t + 0.07);
      noise(t, t + 0.15, bp); bp.connect(g); out(g, b, 0.05);
    },
    // pugno a segno: tonfo + schiocco
    colpo(t, b, o) {
      const heavy = o && (o.boss || o.fin);
      const g = ctx.createGain(); env(g, t, 0.002, heavy ? 0.6 : 0.42, 0.05, 0.0001);
      const f = heavy ? 120 : rnd(150, 190);
      const k = osc('sine', f, t, t + 0.25, g); k.frequency.exponentialRampToValueAtTime(f * 0.4, t + 0.1);
      const g2 = ctx.createGain(); env(g2, t, 0.001, heavy ? 0.3 : 0.2, 0.018, 0.0001);
      const hp = filt('bandpass', heavy ? 1500 : 2400, 0.8); noise(t, t + 0.08, hp); hp.connect(g2);
      out(g, b, 0.08); out(g2, b, 0.08);
    },
    // il boss para: tintinnio metallico
    parata(t, b) {
      const g = ctx.createGain(); env(g, t, 0.001, 0.12, 0.08, 0.0001);
      osc('square', 1850, t, t + 0.3, g); osc('square', 2460, t, t + 0.3, g);
      out(g, b, 0.3);
    },
    // nemico sconfitto: si dissolve in cenere
    sconfitto(t, b, o) {
      const small = o && o.enemy === 'bat';
      const g = ctx.createGain(); env(g, t, 0.005, small ? 0.2 : 0.36, small ? 0.06 : 0.12, 0.0001);
      const lp = filt('lowpass', small ? 3000 : 1800, 1);
      lp.frequency.exponentialRampToValueAtTime(200, t + (small ? 0.15 : 0.35));
      noise(t, t + 0.5, lp); lp.connect(g); out(g, b, 0.2);
      if (small) { const g2 = ctx.createGain(); env(g2, t, 0.002, 0.06, 0.04, 0.0001); const o2 = osc('square', 1600, t, t + 0.12, g2); o2.frequency.exponentialRampToValueAtTime(700, t + 0.1); out(g2, b, 0.1); }
    },
    // Julius colpito
    ferito(t, b) {
      const g = ctx.createGain(); env(g, t, 0.002, 0.3, 0.09, 0.0001);
      const lp = filt('lowpass', 1400); lp.connect(g);
      const o = osc('square', 220, t, t + 0.3, lp); o.frequency.exponentialRampToValueAtTime(90, t + 0.2);
      const g2 = ctx.createGain(); env(g2, t, 0.001, 0.3, 0.04, 0.0001);
      const bp = filt('bandpass', 800, 1); noise(t, t + 0.12, bp); bp.connect(g2);
      out(g, b, 0.1); out(g2, b, 0.1);
    },
    // Julius cade: accordo che scende
    sconfitta(t, b) {
      const notes = ['E4', 'D4', 'C4', 'B3'];
      notes.forEach((n, i) => INST.organ(midi(n), t + i * 0.32, i === 3 ? 1.6 : 0.3, 0.09, b));
      INST.organ(midi('E3'), t + 0.96, 1.6, 0.06, b);
      INST.organ(midi('G#3'), t + 0.96, 1.6, 0.05, b);
      DRUM.timpani(t, 0.5, b, midi('E2'));
      DRUM.timpani(t + 0.96, 0.5, b, midi('E2'));
    },
    // gemma d'esperienza: blip che sale se se ne raccolgono tante di fila
    gemma(t, b) {
      const now = t;
      xpChain = now - xpLast < 0.5 ? Math.min(xpChain + 1, 12) : 0;
      xpLast = now;
      const n = 84 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28][xpChain];
      const g = ctx.createGain(); env(g, t, 0.002, 0.1, 0.04, 0.0001);
      osc('triangle', hz(n), t, t + 0.12, g); out(g, b, 0.2);
    },
    // moneta: due note brillanti
    moneta(t, b) {
      for (const [n, d] of [[88, 0], [95, 0.06]]) {
        const g = ctx.createGain(); env(g, t + d, 0.002, 0.08, 0.08, 0.0001);
        osc('square', hz(n), t + d, t + d + 0.25, g); out(g, b, 0.2);
      }
    },
    // level up: arpeggio di carillon
    livello(t, b) {
      ['C5', 'E5', 'G5', 'C6', 'E6'].forEach((n, i) => INST.bell(midi(n), t + i * 0.07, 0.4, 0.14, b));
      INST.pad(midi('C4'), t, 0.8, 0.04, b); INST.pad(midi('G4'), t, 0.8, 0.04, b);
    },
    // potenziamento scelto: accordo dorato
    potenziamento(t, b) {
      ['C5', 'E5', 'G5'].forEach((n) => INST.harpsi(midi(n), t, 0, 0.08, b));
      INST.bell(midi('C6'), t + 0.05, 0.5, 0.12, b);
    },
    // nuova ondata: rintocco di campana
    ondata(t, b) {
      INST.bell(midi('A3'), t, 2, 0.2, b); INST.bell(midi('E4'), t + 0.01, 2, 0.1, b);
      DRUM.timpani(t, 0.35, b, midi('A2'));
    },
    // ingresso in una zona: campana profonda
    zona(t, b) {
      INST.bell(midi('D3'), t, 3, 0.25, b); INST.bell(midi('A3'), t + 0.02, 3, 0.12, b);
      INST.pad(midi('D3'), t, 2, 0.04, b); INST.pad(midi('A3'), t, 2, 0.04, b);
    },
    // maggiordomo che prepara il lancio: luccichio
    luccichio(t, b) {
      const g = ctx.createGain(); env(g, t, 0.002, 0.05, 0.12, 0.0001);
      osc('sine', 3200, t, t + 0.4, g); osc('sine', 4270, t, t + 0.4, g); out(g, b, 0.4);
    },
    // coltello lanciato: sibilo
    coltello(t, b) {
      const g = ctx.createGain(); env(g, t, 0.003, 0.4, 0.05, 0.0001);
      const bp = filt('bandpass', 4200, 4); bp.frequency.exponentialRampToValueAtTime(2200, t + 0.15);
      noise(t, t + 0.2, bp); bp.connect(g); out(g, b, 0.15);
    },
    // coltello che si pianta o cade: tac metallico
    coltelloGiu(t, b, o) {
      const g = ctx.createGain(); env(g, t, 0.001, o && o.hit ? 0.2 : 0.1, 0.03, 0.0001);
      osc('triangle', rnd(1300, 1700), t, t + 0.12, g);
      const hp = filt('highpass', 3000); noise(t, t + 0.04, hp); hp.connect(g); out(g, b, 0.15);
    },
    // boss: entrata in scena (colpo di timpano, coro, pipistrelli)
    bossArriva(t, b) {
      DRUM.timpani(t, 0.7, b, midi('E2')); DRUM.crash(t, 0.15, b);
      for (const n of ['E3', 'B3', 'E4', 'G4']) INST.pad(midi(n), t, 2.2, 0.05, b);
      INST.organ(midi('E2'), t, 2.2, 0.08, b);
      for (let i = 0; i < 6; i++) {
        const g = ctx.createGain(), s = t + 0.3 + i * 0.09; env(g, s, 0.002, 0.03, 0.03, 0.0001);
        const o = osc('square', rnd(2200, 3200), s, s + 0.08, g); o.frequency.exponentialRampToValueAtTime(1200, s + 0.06); out(g, b, 0.3);
      }
    },
    // boss carica un attacco: nota che sale
    bossCarica(t, b, o) {
      const g = ctx.createGain(), d = o && o.attack === 'summon' ? 0.8 : 0.5;
      env(g, t, d * 0.8, 0.09, 0.1, 0.0001, t + d);
      const lp = filt('lowpass', 1600, 4);
      const v = osc('sawtooth', 110, t, t + d + 0.3, lp); v.frequency.exponentialRampToValueAtTime(o && (o.attack === 'nova' || o.attack === 'burst') ? 440 : 260, t + d);
      lp.connect(g); out(g, b, 0.3);
    },
    // scatto d'ombra
    scatto(t, b) {
      const g = ctx.createGain(); env(g, t, 0.01, 0.9, 0.1, 0.0001);
      const bp = filt('bandpass', 500, 1.2); bp.frequency.exponentialRampToValueAtTime(2200, t + 0.2);
      noise(t, t + 0.4, bp); bp.connect(g); out(g, b, 0.3);
    },
    // il boss sbatte contro un muro
    schianto(t, b) {
      DRUM.kick(t, 0.8, b); DRUM.crash(t, 0.08, b);
      const g = ctx.createGain(); env(g, t, 0.003, 0.25, 0.2, 0.0001);
      const lp = filt('lowpass', 700); noise(t, t + 0.6, lp); lp.connect(g); out(g, b, 0.3);
    },
    // fendente
    fendente(t, b) {
      const g = ctx.createGain(); env(g, t, 0.003, 0.8, 0.06, 0.0001);
      const bp = filt('bandpass', 2400, 2); bp.frequency.exponentialRampToValueAtTime(600, t + 0.18);
      noise(t, t + 0.3, bp); bp.connect(g); out(g, b, 0.3);
      const g2 = ctx.createGain(); env(g2, t, 0.002, 0.06, 0.1, 0.0001); osc('sawtooth', 2900, t, t + 0.2, g2); out(g2, b, 0.3);
    },
    // ventaglio di coltelli: tanti sibili in fila
    ventaglio(t, b) { for (let i = 0; i < 4; i++) SFX.coltello(t + i * 0.035, b); },
    // corona di sangue: esplosione che si apre
    corona(t, b) {
      const g = ctx.createGain(); env(g, t, 0.01, 0.35, 0.25, 0.0001);
      const lp = filt('lowpass', 300, 2); lp.frequency.exponentialRampToValueAtTime(3000, t + 0.25);
      noise(t, t + 0.8, lp); lp.connect(g); out(g, b, 0.5);
      DRUM.timpani(t, 0.5, b, midi('E2'));
    },
    // portale dell'evocazione: vibrato basso inquietante
    portale(t, b) {
      const g = ctx.createGain(); env(g, t, 0.1, 0.12, 0.4, 0.0001, t + 1.3);
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 7; lg.gain.value = 40;
      lfo.connect(lg); lfo.start(t); lfo.stop(t + 1.8);
      for (const n of [40, 46]) { const o = osc('sawtooth', hz(n), t, t + 1.8, g); lg.connect(o.detune); }
      out(g, b, 0.6);
    },
    // urlo del boss infuriato
    urlo(t, b) {
      const g = ctx.createGain(); env(g, t, 0.05, 0.35, 0.5, 0.0001, t + 1.1);
      const bp = filt('bandpass', 500, 2); bp.frequency.linearRampToValueAtTime(320, t + 1.1);
      noise(t, t + 1.4, bp); bp.connect(g);
      const g2 = ctx.createGain(); env(g2, t, 0.05, 0.12, 0.5, 0.0001, t + 1.1);
      for (const dt of [-30, 0, 25]) { const o = osc('sawtooth', 92, t, t + 1.4, g2, dt); o.frequency.linearRampToValueAtTime(70, t + 1.2); }
      out(g, b, 0.5); out(g2, b, 0.4);
      DRUM.crash(t, 0.15, b);
    },
    // boss che crolla: brontolio
    crollo(t, b) {
      const g = ctx.createGain(); env(g, t, 0.05, 0.6, 0.8, 0.0001, t + 2);
      const lp = filt('lowpass', 260); noise(t, t + 2.5, lp); lp.connect(g); out(g, b, 0.5);
    },
    // vittoria sul boss: fanfara
    vittoria(t, b) {
      const seq = [['A4', 0, 0.16], ['A4', 0.18, 0.1], ['C#5', 0.3, 0.16], ['E5', 0.48, 0.16], ['A5', 0.66, 1.1]];
      for (const [n, d, l] of seq) INST.lead(midi(n), t + d, l, 0.11, b);
      for (const n of ['A3', 'E4', 'C#5']) INST.organ(midi(n), t + 0.66, 1.4, 0.06, b);
      DRUM.timpani(t + 0.66, 0.6, b, midi('A2')); DRUM.crash(t + 0.66, 0.1, b);
    },
    // passaggio di luce aperto / attraversato
    passaggio(t, b) {
      ['E5', 'A5', 'C#6', 'E6', 'A6'].forEach((n, i) => INST.bell(midi(n), t + i * 0.09, 0.6, 0.08, b));
    },
    // onda dorata dopo il level up
    onda(t, b) {
      const g = ctx.createGain(); env(g, t, 0.01, 0.7, 0.12, 0.0001);
      const bp = filt('bandpass', 400, 1); bp.frequency.exponentialRampToValueAtTime(3000, t + 0.3);
      noise(t, t + 0.5, bp); bp.connect(g); out(g, b, 0.4);
    },
    // rinascita: coro che si apre
    rinascita(t, b) {
      for (const n of ['A3', 'E4', 'A4', 'C#5', 'E5']) INST.pad(midi(n), t, 1.8, 0.05, b);
      SFX.passaggio(t + 0.2, b);
    },
    // ---- casse ----
    // cassa comparsa: luccichio che scende dall'alto
    cassaAppare(t, b) {
      ['E6', 'B5', 'G#5', 'E5'].forEach((n, i) => INST.bell(midi(n), t + i * 0.06, 0.5, 0.06, b));
    },
    // cassa aperta: scricchiolio del legno, scatto della serratura, poi il premio
    cassaApre(t, b, o) {
      const g = ctx.createGain(); env(g, t, 0.01, 0.25, 0.08, 0.0001);
      const bp = filt('bandpass', 380, 6); bp.frequency.linearRampToValueAtTime(620, t + 0.22);
      noise(t, t + 0.3, bp); bp.connect(g); out(g, b, 0.1);
      const g2 = ctx.createGain(); env(g2, t + 0.24, 0.001, 0.18, 0.03, 0.0001);
      osc('square', 1200, t + 0.24, t + 0.3, g2); out(g2, b, 0.1);
      const loot = o && o.loot, s = t + 0.32;
      if (loot === 'coins') { for (let i = 0; i < 4; i++) SFX.moneta(s + i * 0.07, b); }
      else if (loot === 'xp') { ['C6', 'E6', 'G6', 'C7'].forEach((n, i) => INST.bell(midi(n), s + i * 0.05, 0.35, 0.07, b)); }
      else { ['C5', 'G5', 'C6'].forEach((n, i) => INST.bell(midi(n), s + i * 0.08, 0.7, o && o.rare ? 0.12 : 0.08, b)); }
    },
    // potenziamento dalla cassa: accordo dorato più pieno
    cassaPotere(t, b, o) {
      SFX.potenziamento(t, b);
      for (const n of ['C4', 'G4', 'E5']) INST.pad(midi(n), t, 1.2, 0.04, b);
      if (o && o.rare) DRUM.crash(t, 0.06, b);
    },
    // ---- difesa di Julius ----
    // scatto: soffio rapido
    schivata(t, b) {
      const g = ctx.createGain(); env(g, t, 0.005, 0.5, 0.05, 0.0001);
      const bp = filt('bandpass', 700, 1.5); bp.frequency.exponentialRampToValueAtTime(2600, t + 0.12);
      noise(t, t + 0.2, bp); bp.connect(g); out(g, b, 0.12);
    },
    // schivata perfetta: il tempo rallenta (nota che scende) e un rintocco
    schivataPerfetta(t, b) {
      const g = ctx.createGain(); env(g, t, 0.01, 0.12, 0.3, 0.0001, t + 0.5);
      const v = osc('sine', 880, t, t + 0.8, g); v.frequency.exponentialRampToValueAtTime(220, t + 0.5);
      out(g, b, 0.5);
      INST.bell(midi('E6'), t, 0.9, 0.08, b); INST.bell(midi('B5'), t + 0.02, 0.9, 0.05, b);
    },
    // guardia alzata: piccolo "shing" dorato
    guardia(t, b) {
      const g = ctx.createGain(); env(g, t, 0.002, 0.05, 0.1, 0.0001);
      osc('triangle', 1760, t, t + 0.25, g); osc('sine', 2640, t, t + 0.25, g); out(g, b, 0.2);
    },
    // parata riuscita: il colpo si infrange sul disco solare
    paratoSole(t, b) {
      DRUM.kick(t, 0.5, b);
      const g = ctx.createGain(); env(g, t, 0.001, 0.2, 0.25, 0.0001);
      for (const f of [1320, 1980, 2970]) osc('square', f, t, t + 0.6, g);
      const lp = filt('lowpass', 5000); g.connect(lp); out(lp, b, 0.4);
      ['A5', 'E6', 'A6'].forEach((n, i) => INST.bell(midi(n), t + 0.04 + i * 0.05, 0.6, 0.07, b));
    },
    // boss parato: barcolla con un rintocco grave
    barcolla(t, b) {
      DRUM.timpani(t, 0.6, b, midi('D2'));
      INST.bell(midi('D3'), t, 1.5, 0.15, b);
    },
    // nemico stordito: cinguettio che gira
    stordito(t, b) {
      for (let i = 0; i < 3; i++) { const g = ctx.createGain(), s = t + i * 0.08; env(g, s, 0.002, 0.04, 0.04, 0.0001); osc('sine', 2400 + i * 300, s, s + 0.1, g); out(g, b, 0.1); }
    },
    // ---- pugni e nemici ----
    // colpo finale della combo: aria spostata più pesante
    pugnoFinale(t, b) {
      SFX.pugno(t, b);
      const g = ctx.createGain(); env(g, t, 0.01, 0.5, 0.1, 0.0001);
      const lp = filt('lowpass', 500, 2); lp.frequency.exponentialRampToValueAtTime(1800, t + 0.12);
      noise(t, t + 0.3, lp); lp.connect(g); out(g, b, 0.15);
    },
    // nemico che prepara l'attacco: sibilo basso
    preavviso(t, b, o) {
      const g = ctx.createGain(); env(g, t, 0.08, 0.08, 0.1, 0.0001, t + 0.3);
      const f = o && o.enemy === 'hound' ? 160 : o && o.enemy === 'zombie' ? 110 : 240;
      const lp = filt('lowpass', 900, 3); const v = osc('sawtooth', f, t, t + 0.45, lp); v.frequency.linearRampToValueAtTime(f * 1.3, t + 0.3);
      lp.connect(g); out(g, b, 0.15);
    },
    // artigliata / morso: graffio
    artiglio(t, b) {
      const g = ctx.createGain(); env(g, t, 0.002, 0.35, 0.05, 0.0001);
      const bp = filt('bandpass', 3000, 2); bp.frequency.exponentialRampToValueAtTime(1100, t + 0.1);
      noise(t, t + 0.15, bp); bp.connect(g); out(g, b, 0.1);
    },
    // esplosione di sangue del boss
    esplosione(t, b, o) {
      DRUM.kick(t, 0.9, b); DRUM.crash(t, 0.12, b);
      SFX.corona(t, b);
      if (o && o.big) { DRUM.kick(t + 0.25, 0.7, b); DRUM.kick(t + 0.5, 0.6, b); }
    },
    // interfaccia
    sposta(t, b) { const g = ctx.createGain(); env(g, t, 0.001, 0.05, 0.02, 0.0001); osc('square', 880, t, t + 0.06, g); out(g, b, 0); },
    conferma(t, b) {
      for (const [n, d] of [[76, 0], [83, 0.05]]) { const g = ctx.createGain(); env(g, t + d, 0.002, 0.07, 0.05, 0.0001); osc('square', hz(n), t + d, t + d + 0.15, g); out(g, b, 0.1); }
    },
    compra(t, b) { SFX.moneta(t, b); SFX.moneta(t + 0.09, b); },
    errore(t, b) { const g = ctx.createGain(); env(g, t, 0.002, 0.08, 0.1, 0.0001); osc('square', 140, t, t + 0.22, g); osc('square', 147, t, t + 0.22, g); out(g, b, 0); },
  };
  let xpChain = 0, xpLast = -1;

  // Riproduce un effetto: file indicato in config oppure sintesi.
  const elCache = {};
  function sfx(name, o, gap) {
    if (!ctx || ctx.state !== 'running' || settings.muted) return;
    if (gap && !gate(name, gap)) return;
    const file = fileFor('effetto', name);
    if (file) {
      const base = elCache[name] || (elCache[name] = new Audio(file));
      const el = base.cloneNode();
      el.volume = Math.min(1, settings.sfx * settings.sfx);
      el.play().catch(() => {});
      return;
    }
    if (SFX[name]) SFX[name](ctx.currentTime + 0.005, sfxBus, o);
  }

  // ---------- dagli eventi della simulazione ai suoni ----------
  function onEvent(ev) {
    switch (ev.type) {
      case 'punch': if (ev.fin) sfx('pugnoFinale', null, 0.05); else sfx('pugno', null, 0.05); break;
      case 'hit': sfx('colpo', ev, ev.boss || ev.fin ? 0.06 : 0.035); break;
      case 'enemyWindup': sfx('preavviso', ev, 0.12); break;
      case 'enemyStrike': sfx('artiglio', null, 0.06); break;
      case 'chestSpawn': sfx('cassaAppare'); break;
      case 'chestOpen': sfx('cassaApre', ev, 0.1); break;
      case 'chestBoost': sfx('cassaPotere', ev); break;
      case 'dodge': sfx('schivata', null, 0.1); break;
      case 'perfectDodge': sfx('schivataPerfetta'); break;
      case 'parryStart': sfx('guardia', null, 0.1); break;
      case 'parry': sfx('paratoSole'); break;
      case 'stun': sfx('stordito', null, 0.15); break;
      case 'bossStagger': sfx('barcolla'); break;
      case 'blocked': sfx('parata', null, 0.12); break;
      case 'kill': sfx('sconfitto', ev, 0.03); break;
      case 'heroHurt': sfx('ferito', null, 0.1); break;
      case 'heroDied': sfx('sconfitta'); break;
      case 'xp': sfx('gemma', null, 0.03); break;
      case 'coin': sfx('moneta', null, 0.05); break;
      case 'levelUp': sfx('livello', null, 0.3); break;
      case 'upgrade': sfx('potenziamento'); break;
      case 'wave': if (ev.n > 1) sfx('ondata'); break;
      case 'zone': sfx('zona'); break;
      case 'windup': sfx('luccichio', null, 0.08); break;
      case 'throw': sfx('coltello', null, 0.05); break;
      case 'shotGone': if (ev.hit) sfx('coltelloGiu', ev, 0.05); break;
      case 'bossIntro': sfx('bossArriva'); break;
      case 'bossWindup': sfx('bossCarica', ev); break;
      case 'bossDash': sfx('scatto'); break;
      case 'bossCrash': sfx('schianto'); break;
      case 'bossCast':
        if (ev.attack === 'slash') { sfx('fendente'); if (ev.big) sfx('schianto'); }
        else if (ev.attack === 'burst') sfx('esplosione', ev);
        else if (ev.attack === 'fan') sfx('ventaglio', null, 0.1);
        else if (ev.attack === 'nova') sfx('corona');
        else if (ev.attack === 'summon') sfx('portale');
        break;
      case 'bossRage': sfx('urlo'); break;
      case 'bossDying': sfx('crollo'); break;
      case 'bossDefeated': sfx('vittoria'); break;
      case 'exitOpen': sfx('passaggio'); break;
      case 'transition': sfx('passaggio'); break;
      case 'push': sfx('onda'); break;
      case 'revive': sfx('rinascita'); break;
    }
  }

  // Quale brano suona adesso.
  function wantedTrack(screen, s) {
    if (screen !== 'game') return 'title';
    if (s.mode === 'dead') return null;
    if (s.boss && s.boss.state !== 'dying' && s.boss.state !== 'dead') return 'boss';
    if (s.boss || s.exit || s.mode === 'transition') return null;   // silenzio dopo la vittoria
    // ogni zona ha il suo brano (stesso nome dell'id della zona in config)
    const id = (s.zone && s.zone.def && s.zone.def.id) || 'borgo';
    return TRACKS[id] || fileFor('musica', id) ? id : 'borgo';
  }

  let duck = false;
  function update(screen, s) {
    if (screen === 'game' && s) {
      for (const ev of s.events) onEvent(ev);
      intensity = s.boss && s.boss.phase === 2 ? 1 : 0;
    }
    const want = wantedTrack(screen, s);
    if (want !== current) startTrack(want);
    // durante il level up la musica si fa ovattata
    const d = screen === 'game' && s && s.mode === 'levelup';
    if (ctx && d !== duck) {
      duck = d;
      musicFilter.frequency.setTargetAtTime(d ? 700 : 18000, ctx.currentTime, 0.08);
    }
  }

  function ui(kind) {
    const map = { move: 'sposta', confirm: 'conferma', buy: 'compra', error: 'errore' };
    sfx(map[kind] || kind, null, 0.03);
  }

  function setVolume(which, v) {
    settings[which] = Math.max(0, Math.min(1, v));
    if (settings[which] > 0) settings.muted = false;
    applyVolumes(); saveSettings();
  }
  // Pulsanti del menu: 0 → 25 → 50 → 75 → 100 → 0 %
  function cycle(which) {
    const steps = [0, 0.25, 0.5, 0.75, 1];
    const i = steps.findIndex((x) => Math.abs(x - settings[which]) < 0.13);
    setVolume(which, steps[(i + 1) % steps.length]);
    return settings[which];
  }
  function toggleMute() { settings.muted = !settings.muted; applyVolumes(); saveSettings(); }

  RG.audio = {
    update, ui, cycle, setVolume, toggleMute,
    get settings() { return settings; },
    // nomi da usare in RG.CONFIG.audio.files per mettere i tuoi file
    NAMES: { musica: Object.keys(ALL), effetto: Object.keys(SFX) },
    // per i test: ascolta un effetto o un brano dalla console (RG.audio.test('fendente'))
    test(name) { unlock(); if (ALL[name]) startTrack(name); else sfx(name); },
    // per i test: registra `secs` secondi di un brano o un effetto senza suonarli (Promise di AudioBuffer)
    render(name, secs, opts) {
      const saved = [ctx, master, musicBus, musicFilter, sfxBus, reverb, revSend, noiseBuf, echoIn];
      const off = new OfflineAudioContext(2, Math.ceil(44100 * secs), 44100);
      buildGraph(off);
      musicBus.gain.value = settings.music * settings.music * 0.9; sfxBus.gain.value = settings.sfx * settings.sfx;
      if (ALL[name]) {
        const tr = ALL[name], tb = ctx.createGain(); tb.gain.value = tr.gain || 1; tb.connect(musicBus);
        const p = { bus: tb, s16: 60 / tr.bpm / 4, intensity: (opts && opts.intensity) || 0 };
        for (let st = 0, t = 0.05; t < secs; st++, t += p.s16) tr.play(st, t, p);
      } else SFX[name](0.02, sfxBus, opts);
      [ctx, master, musicBus, musicFilter, sfxBus, reverb, revSend, noiseBuf, echoIn] = saved;
      return off.startRendering();
    },
  };
})(window.RG);
