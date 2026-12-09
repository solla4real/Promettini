// Progressi permanenti: monete in banca e livelli della bottega.
// Si salvano in localStorage. Ogni accesso è protetto: se la memoria non
// c'è (navigazione privata, pagina in un riquadro protetto) o è piena,
// il gioco continua e i progressi restano finché la pagina è aperta.
// Non sa nulla di canvas o input.
(function (RG) {
  'use strict';
  const KEY = 'albaCremisi.salvataggio';
  const VERSION = 1;
  const S = () => RG.CONFIG.shop;

  function item(id) {
    for (const it of S().items) if (it.id === id) return it;
    return null;
  }

  function fresh() {
    return { coins: 0, levels: {}, runs: 0, bestTime: 0, bestKills: 0, bossKills: {}, bestZone: 1 };
  }

  const count = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

  // Un salvataggio letto da fuori non è affidabile: si tiene solo ciò che ha senso.
  function sanitize(raw) {
    const d = fresh();
    if (!raw || typeof raw !== 'object') return d;
    d.coins = count(raw.coins);
    d.runs = count(raw.runs);
    d.bestTime = count(raw.bestTime);
    d.bestKills = count(raw.bestKills);
    d.bestZone = Math.max(1, count(raw.bestZone));
    // boss battuti almeno una volta, per id (servirà alle imprese)
    if (raw.bossKills && typeof raw.bossKills === 'object')
      for (const id in RG.CONFIG.bosses) { const n = count(raw.bossKills[id]); if (n) d.bossKills[id] = n; }
    if (raw.levels && typeof raw.levels === 'object') {
      for (const it of S().items) {
        const lv = count(raw.levels[it.id]);
        if (lv) d.levels[it.id] = Math.min(lv, it.max);
      }
    }
    return d;
  }

  function load() {
    const meta = { data: fresh(), storage: true, warning: null, saveFailed: false };
    let raw = null;
    try {
      raw = window.localStorage.getItem(KEY);
    } catch (e) {
      meta.storage = false;
      meta.warning = 'Salvataggio non disponibile: i progressi durano finché la pagina resta aperta.';
      return meta;
    }
    if (raw == null) return meta;
    try {
      const parsed = JSON.parse(raw);
      meta.data = sanitize(parsed && parsed.data);
    } catch (e) {
      // salvataggio rovinato: se ne tiene una copia e si riparte da zero
      try { window.localStorage.setItem(KEY + '.danneggiato', raw); } catch (_) { /* pazienza */ }
      meta.warning = 'Il salvataggio era danneggiato: si riparte da zero.';
    }
    return meta;
  }

  function save(meta) {
    if (!meta.storage) return false;
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ v: VERSION, data: meta.data }));
      meta.saveFailed = false;
      return true;
    } catch (e) {
      meta.saveFailed = true;
      meta.warning = 'Salvataggio non riuscito: memoria del browser piena o bloccata.';
      return false;
    }
  }

  function level(meta, id) { return meta.data.levels[id] || 0; }

  // Prezzo per passare dal livello `lv` al successivo.
  function cost(id, lv) {
    const it = item(id);
    return Math.round(it.cost * Math.pow(S().growth, lv) / 5) * 5;
  }

  // Monete spese finora: è quanto restituisce il rimborso.
  function spent(meta) {
    let tot = 0;
    for (const it of S().items) for (let i = 0; i < level(meta, it.id); i++) tot += cost(it.id, i);
    return tot;
  }

  // 'ok' | 'max' | 'poor'
  function buy(meta, id) {
    const it = item(id);
    if (!it) return 'max';
    const lv = level(meta, id);
    if (lv >= it.max) return 'max';
    const price = cost(id, lv);
    if (meta.data.coins < price) return 'poor';
    meta.data.coins -= price;
    meta.data.levels[id] = lv + 1;
    save(meta);
    return 'ok';
  }

  function refund(meta) {
    const back = spent(meta);
    meta.data.coins += back;
    meta.data.levels = {};
    save(meta);
    return back;
  }

  // Le monete della partita vanno in banca alla morte.
  function bank(meta, run) {
    const d = meta.data;
    d.coins += count(run.coins);
    d.runs++;
    d.bestTime = Math.max(d.bestTime, count(run.time));
    d.bestKills = Math.max(d.bestKills, count(run.kills));
    d.bestZone = Math.max(d.bestZone, count(run.zone) || 1);
    for (const id of run.bosses || []) d.bossKills[id] = (d.bossKills[id] || 0) + 1;
    save(meta);
  }

  // Bonus permanenti per la simulazione: { hp: 20, damage: 0.1, revive: 1, … }.
  function perks(meta) {
    const p = {};
    for (const it of S().items) p[it.id] = level(meta, it.id) * it.per;
    return p;
  }

  // Testo di una voce per l'interfaccia.
  function describe(meta, id) {
    const it = item(id), lv = level(meta, id);
    const maxed = lv >= it.max;
    const shown = Math.round(it.per * Math.max(1, maxed ? lv : lv + 1) * 100) / 100;
    return {
      id, icon: it.icon, name: it.name, level: lv, max: it.max, maxed,
      price: maxed ? 0 : cost(id, lv),
      afford: !maxed && meta.data.coins >= cost(id, lv),
      desc: it.desc(shown),          // effetto col prossimo livello (o quello finale)
    };
  }

  RG.meta = { load, save, buy, refund, bank, perks, describe, spent, cost, level, sanitize, KEY };
})(window.RG);
