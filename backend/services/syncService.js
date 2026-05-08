'use strict';
const https = require('https');
const http  = require('http');
const fs    = require('fs');
const os    = require('os');
const path  = require('path');

const logFile = path.join(os.tmpdir(), 'restaurant-startup.log');
function slog(msg) {
  try { fs.appendFileSync(logFile, `[${new Date().toISOString()}] [Sync] ${msg}\n`); } catch (_) {}
}

const SYNC_TABLES = [
  'users', 'suppliers',
  'ingredient_categories', 'menu_categories',
  'ingredients', 'menu_items', 'modifiers', 'modifier_options', 'bom',
  'restaurant_tables', 'room_types', 'rooms',
  'grn', 'grn_items', 'siv', 'siv_items',
  'bookings', 'orders', 'order_items', 'payments',
  'account_payables', 'ap_payments', 'ap_supplier_payments',
  'payment_vouchers', 'cash_receipts',
  'stock_movements', 'settings',
];

const SYNC_INTERVAL  = 30_000;
const HEALTH_TIMEOUT = 5_000;
const REQ_TIMEOUT    = 20_000;

let _db         = null;
let _syncConfig = null;
let _timer      = null;
let _status     = { state: 'idle', lastSynced: null, error: null };

function request(url, method = 'GET', body = null, timeoutMs = REQ_TIMEOUT) {
  return new Promise((resolve, reject) => {
    const parsed  = new URL(url);
    const lib     = parsed.protocol === 'https:' ? https : http;
    const options = {
      hostname: parsed.hostname,
      port:     parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path:     parsed.pathname + parsed.search,
      method,
      headers:  { 'Content-Type': 'application/json' },
      timeout:  timeoutMs,
    };
    const req = lib.request(options, (res) => {
      let data = '';
      res.on('data', chunk => (data += chunk));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function isOnline(vpsUrl) {
  try {
    const r = await request(`${vpsUrl}/api/health`, 'GET', null, HEALTH_TIMEOUT);
    return r.status === 200;
  } catch { return false; }
}

async function push(vpsUrl) {
  const cfg = _syncConfig.getConfig();
  const { tenantId, branchId, deviceId } = cfg;
  if (!tenantId || tenantId === 'local-only') return;

  const records = {};
  for (const table of SYNC_TABLES) {
    try {
      const cols = _db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
      if (!cols.includes('sync_id') || !cols.includes('synced')) continue;
      const rows = _db.prepare(`SELECT * FROM ${table} WHERE synced = 0`).all();
      if (rows.length > 0) records[table] = rows;
    } catch (_) {}
  }

  if (Object.keys(records).length === 0) return;

  const r = await request(`${vpsUrl}/api/sync/push`, 'POST', { tenantId, branchId, deviceId, records });
  if (r.status === 200) {
    for (const table of Object.keys(records)) {
      try {
        const cols = _db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
        if (!cols.includes('synced')) continue;
        _db.prepare(`UPDATE ${table} SET synced=1 WHERE synced=0`).run();
      } catch (_) {}
    }
    slog(`Push OK — ${Object.values(records).reduce((s, r) => s + r.length, 0)} records`);
  }
}

async function pull(vpsUrl) {
  const cfg = _syncConfig.getConfig();
  const { tenantId } = cfg;
  if (!tenantId || tenantId === 'local-only') return;

  const since = cfg.lastPullTime || '1970-01-01T00:00:00.000Z';
  const r = await request(`${vpsUrl}/api/sync/pull?tenantId=${tenantId}&since=${encodeURIComponent(since)}`);
  if (r.status !== 200) return;

  const { records, serverTime } = r.body;
  if (!records) return;

  _db.pragma('foreign_keys = OFF');
  _db.transaction(() => {
    for (const [table, rows] of Object.entries(records)) {
      if (!SYNC_TABLES.includes(table)) continue;
      const cols = _db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
      if (!cols.includes('sync_id')) continue;

      for (const row of rows) {
        if (!row.sync_id) continue;
        const existing = _db.prepare(`SELECT id FROM ${table} WHERE sync_id = ?`).get(row.sync_id);
        if (!existing) {
          const insertCols = cols.filter(c => c !== 'id' && row[c] !== undefined);
          _db.prepare(
            `INSERT OR IGNORE INTO ${table} (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')})`
          ).run(...insertCols.map(c => row[c]));
        } else {
          const updateCols = cols.filter(c => c !== 'id' && c !== 'sync_id' && row[c] !== undefined);
          if (updateCols.length > 0) {
            _db.prepare(
              `UPDATE ${table} SET ${updateCols.map(c => c + '=?').join(',')}, synced=1 WHERE sync_id=?`
            ).run(...updateCols.map(c => row[c]), row.sync_id);
          }
        }
      }
    }

    // Re-resolve every <parent>_id from its <parent>_sync_id. Local autoincrement
    // ids differ between devices, so after a pull we map sync_id → local id.
    const resolve = (childTable, syncCol, idCol, parentTable) => {
      _db.exec(`
        UPDATE ${childTable}
        SET ${idCol} = (SELECT id FROM ${parentTable} WHERE sync_id = ${childTable}.${syncCol})
        WHERE ${syncCol} IS NOT NULL
      `);
    };

    resolve('ingredients',      'category_sync_id',     'category_id',     'ingredient_categories');
    resolve('menu_items',       'category_sync_id',     'category_id',     'menu_categories');
    resolve('rooms',            'room_type_sync_id',    'room_type_id',    'room_types');
    resolve('modifiers',        'menu_item_sync_id',    'menu_item_id',    'menu_items');
    resolve('modifier_options', 'modifier_sync_id',     'modifier_id',     'modifiers');
    resolve('bom',              'menu_item_sync_id',    'menu_item_id',    'menu_items');
    resolve('bom',              'ingredient_sync_id',   'ingredient_id',   'ingredients');
    resolve('grn_items',        'grn_sync_id',          'grn_id',          'grn');
    resolve('grn_items',        'ingredient_sync_id',   'ingredient_id',   'ingredients');
    resolve('siv_items',        'siv_sync_id',          'siv_id',          'siv');
    resolve('siv_items',        'ingredient_sync_id',   'ingredient_id',   'ingredients');
    resolve('order_items',      'order_sync_id',        'order_id',        'orders');
    resolve('order_items',      'menu_item_sync_id',    'menu_item_id',    'menu_items');
    resolve('stock_movements',  'ingredient_sync_id',   'ingredient_id',   'ingredients');
  })();
  _db.pragma('foreign_keys = ON');

  _syncConfig.set('lastPullTime', serverTime);
  slog(`Pull OK — ${Object.values(records).reduce((s, r) => s + r.length, 0)} records`);
}

async function syncCycle() {
  const cfg    = _syncConfig.getConfig();
  const vpsUrl = (cfg.vps_url || process.env.VPS_URL || '').replace(/\/$/, '');
  if (!vpsUrl || !cfg.tenantId || cfg.tenantId === 'local-only') return;

  _status.state = 'syncing';
  try {
    if (!(await isOnline(vpsUrl))) { _status.state = 'offline'; return; }
    await push(vpsUrl);
    await pull(vpsUrl);
    _status.state      = 'idle';
    _status.lastSynced = new Date().toISOString();
    _status.error      = null;
  } catch (err) {
    slog('Sync error: ' + err.message);
    _status.state = 'error';
    _status.error = err.message;
  }
}

function start(db, syncConfigModule) {
  _db         = db;
  _syncConfig = syncConfigModule;

  // Ensure install_date is set (for trial)
  if (!syncConfigModule.get('install_date')) {
    syncConfigModule.set('install_date', new Date().toISOString());
  }

  slog('Sync service started');
  syncCycle(); // immediate first run
  _timer = setInterval(syncCycle, SYNC_INTERVAL);
}

function stop() {
  if (_timer) { clearInterval(_timer); _timer = null; }
}

function getStatus() {
  return { ..._status };
}

module.exports = { start, stop, getStatus };
