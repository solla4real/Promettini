// Classifica di Flappy Bar su un Foglio Google.
// Si incolla in un nuovo progetto su script.google.com (o in Estensioni → Apps Script di un Foglio),
// si esegue setup() una volta e si pubblica come applicazione web (Esegui come: Me · Chi ha accesso: Chiunque). Il gioco legge la top 10 e invia i record a questo indirizzo.
// I giocatori non vedono il Foglio: possono solo leggere la top 10 e migliorare il proprio punteggio.

const SHEET = "Classifica";
const HEADER = ["id", "nick", "best", "char", "at"];
const MAX_SCORE = 5000;        // un punteggio sopra questo è sicuramente finto
const MIN_GAP_S = 2;           // al massimo un invio ogni 2 secondi per giocatore
const CHARS = ["andrea", "dada", "nick", "matteo"];
// Record già fatti nella versione su Claude, copiati qui la prima volta che il Foglio viene creato.
const IMPORTED = [["claude-u_ygEpCWQ4KbkJEiU631rfRw", "Si punta a Matte", 163, "dada", "2026-10-29T11:40:53.678Z"]];

// The Sheet: the one the script is attached to, or else one it creates itself the first time
// ("Classifica Flappy Bar", in your Google Drive), so the script also works when made straight from script.google.com.
function spreadsheet_() {
  const bound = SpreadsheetApp.getActiveSpreadsheet();
  if (bound) return bound;
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty("SHEET_ID");
  if (id) return SpreadsheetApp.openById(id);
  const ss = SpreadsheetApp.create("Classifica Flappy Bar");
  props.setProperty("SHEET_ID", ss.getId());
  return ss;
}

// Run this once from the editor (▶ Esegui) to create the Sheet and approve the permissions; the log shows its link.
function setup() {
  const ss = spreadsheet_();
  sheet_();
  Logger.log("Foglio della classifica: " + ss.getUrl());
}

function sheet_() {
  const ss = spreadsheet_();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.appendRow(HEADER);
    sh.setFrozenRows(1);
    IMPORTED.forEach(r => sh.appendRow(r));
  }
  return sh;
}

function rows_(sh) {
  const n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, HEADER.length).getValues() : [];
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Top 10 plus the caller's own row. Player ids are never sent back: they are the only "password" a player has.
function top_(rows, id) {
  const all = rows
    .filter(r => r[0] && Number(r[2]) > 0)
    .map(r => ({ id: String(r[0]), nick: String(r[1]), best: Math.floor(Number(r[2])), char: String(r[3]) }))
    .sort((a, b) => b.best - a.best);
  const out = r => ({ nick: r.nick, best: r.best, char: r.char, me: !!id && r.id === id });
  const mine = all.find(r => id && r.id === id);
  return { top: all.slice(0, 10).map(out), me: mine ? out(mine) : null };
}

// Nicknames: no control characters, at most 16 characters, and never read as a formula by the Sheet.
function clean_(s) {
  s = String(s || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 16);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function doGet(e) {
  const id = String((e && e.parameter && e.parameter.id) || "");
  return json_(top_(rows_(sheet_()), id));
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_();
    let d;
    try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ error: "json", ...top_(rows_(sh), "") }); }
    const id = String(d.id || "");
    if (!/^[a-z0-9]{12,40}$/.test(id)) return json_({ error: "id", ...top_(rows_(sh), "") });
    const nick = clean_(d.nick);
    const best = Math.floor(Number(d.best) || 0);
    const char = CHARS.indexOf(d.char) >= 0 ? d.char : "andrea";
    if (!nick) return json_({ error: "nick", ...top_(rows_(sh), id) });
    if (best < 0 || best > MAX_SCORE) return json_({ error: "score", ...top_(rows_(sh), id) });

    const cache = CacheService.getScriptCache();
    if (cache.get("t" + id)) return json_({ error: "slow", ...top_(rows_(sh), id) });
    cache.put("t" + id, "1", MIN_GAP_S);

    const rows = rows_(sh);
    const i = rows.findIndex(r => String(r[0]) === id);
    const now = new Date().toISOString();
    if (i < 0) {
      const row = [id, nick, best, char, now];
      sh.appendRow(row);
      rows.push(row);
    } else {
      const old = rows[i], better = best > Number(old[2]);
      const row = [id, nick, better ? best : old[2], better ? char : old[3], better ? now : old[4]];
      sh.getRange(i + 2, 1, 1, HEADER.length).setValues([row]);   // a new nickname is kept even without a new record
      rows[i] = row;
    }
    return json_(top_(rows, id));
  } finally {
    lock.releaseLock();
  }
}
