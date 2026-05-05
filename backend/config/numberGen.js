const crypto     = require('crypto');
const syncConfig = require('./syncConfig');

let _db = null;

function init(db) {
  _db = db;
}

function get(key) {
  if (!_db) return null;
  const row = _db.prepare('SELECT value FROM settings WHERE key=?').get(key);
  return row ? row.value : null;
}

function set(key, value) {
  if (!_db) return;
  _db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)').run(key, String(value));
}

function nextSeq(table) {
  const key  = `seq_${table}`;
  const next = parseInt(get(key) || '0') + 1;
  set(key, next);
  return next;
}

// e.g. ORD-2026-A1B2C3-0001
function generateNumber(prefix, table) {
  // Use the registered deviceId from syncConfig (same as sync identity)
  const cfg       = syncConfig.getConfig();
  const deviceId  = cfg.deviceId || cfg.device_id || crypto.randomUUID();
  const shortCode = deviceId.replace(/-/g, '').substring(0, 6).toUpperCase();
  const year      = new Date().getFullYear();
  const seq       = String(nextSeq(table)).padStart(4, '0');
  return `${prefix}-${year}-${shortCode}-${seq}`;
}

module.exports = { init, generateNumber };
