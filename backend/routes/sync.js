const router      = require('express').Router();
const db          = require('../config/database');
const syncConfig  = require('../config/syncConfig');
const { randomUUID } = require('crypto');
const { getLicense, activateLicense, registerBranch, getTenant, masterDb } = require('../config/masterDb');

const SYNC_TABLES = [
  'users', 'suppliers',
  'ingredient_categories', 'menu_categories',
  'ingredients', 'menu_items', 'modifiers', 'modifier_options', 'bom',
  'restaurant_tables', 'room_types', 'rooms',
  'grn', 'grn_items', 'siv', 'siv_items',
  'bookings', 'orders', 'order_items', 'payments',
  'account_payables', 'ap_payments',
  'payment_vouchers', 'cash_receipts',
  'stock_movements', 'settings',
];

// ── GET /api/sync/status ──────────────────────────────────────────────────────
router.get('/status', (req, res) => {
  try {
    const cfg = syncConfig.getConfig();
    res.json({
      isConfigured: !!cfg.isConfigured,
      tenantId:     cfg.tenantId || null,
      branchId:     cfg.branchId || null,
      deviceId:     cfg.deviceId || null,
      lastPullTime: cfg.lastPullTime || null,
      vpsUrl:       cfg.vps_url || null,
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── GET /api/sync/current-status — live sync service state ───────────────────
router.get('/current-status', (req, res) => {
  try {
    const syncService = require('../services/syncService');
    res.json(syncService.getStatus());
  } catch { res.json({ state: 'idle', lastSynced: null, error: null }); }
});

// ── POST /api/sync/register — new device registers with VPS ──────────────────
router.post('/register', (req, res) => {
  try {
    const { branchName, licenseKey } = req.body;
    if (!branchName || !licenseKey) return res.status(400).json({ error: 'branchName and licenseKey are required' });

    const slug   = (req.headers['x-tenant'] || req.hostname || '').toLowerCase().split('.')[0];
    const tenant = getTenant ? getTenant(slug) : null;
    if (!tenant) return res.status(403).json({ error: 'Subdomain not registered. Contact your administrator.' });

    const license = getLicense ? getLicense(licenseKey.trim().toUpperCase()) : null;
    if (!license)           return res.status(403).json({ error: 'Invalid license key.' });
    if (!license.is_active) return res.status(403).json({ error: 'License deactivated.' });
    if (license.expires_at < new Date().toISOString()) return res.status(403).json({ error: 'License expired.' });

    let tenantRow = db.prepare('SELECT * FROM sync_config WHERE key = ?').get(`tenant:${slug}`);
    let tenantId;
    if (tenantRow) {
      tenantId = tenantRow.value;
    } else {
      tenantId = randomUUID();
      db.prepare('INSERT INTO sync_config (key, value) VALUES (?, ?)').run(`tenant:${slug}`, tenantId);
    }

    const branchId = randomUUID();
    db.prepare('INSERT INTO sync_config (key, value) VALUES (?, ?)').run(`branch:${tenantId}:${branchId}`, branchName);
    if (registerBranch) registerBranch(tenantId, branchId, branchName, slug);
    if (!license.tenant_email && activateLicense) activateLicense(licenseKey.trim().toUpperCase(), tenant.email || slug, tenantId);

    res.json({ tenantId, branchId, expiresAt: license.expires_at });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── POST /api/sync/configure — save tenantId/branchId on device ──────────────
router.post('/configure', (req, res) => {
  try {
    const { tenantId, branchId, vpsUrl } = req.body;
    if (!tenantId || !branchId) return res.status(400).json({ error: 'tenantId and branchId required' });
    syncConfig.setRegistration(tenantId, branchId);
    if (vpsUrl) syncConfig.set('vps_url', vpsUrl);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── POST /api/sync/push — device pushes unsynced records to VPS ──────────────
router.post('/push', (req, res) => {
  try {
    const { tenantId, branchId, deviceId, records } = req.body;
    if (!tenantId) return res.status(400).json({ error: 'tenantId is required' });

    db.pragma('foreign_keys = OFF');
    db.transaction(() => {
      for (const [table, rows] of Object.entries(records || {})) {
        if (!SYNC_TABLES.includes(table)) continue;
        const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
        if (!cols.includes('sync_id')) continue;
        const hasUpdatedAt = cols.includes('updated_at');

        for (const row of rows) {
          if (!row.sync_id) continue;
          const existing = db.prepare(`SELECT id FROM ${table} WHERE sync_id = ?`).get(row.sync_id);

          if (!existing) {
            const insertCols = cols.filter(c => c !== 'id' && row[c] !== undefined);
            db.prepare(
              `INSERT OR IGNORE INTO ${table} (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')})`
            ).run(...insertCols.map(c => row[c]));
          } else {
            const updateCols = cols.filter(c => c !== 'id' && c !== 'sync_id' && row[c] !== undefined);
            if (updateCols.length > 0) {
              db.prepare(
                `UPDATE ${table} SET ${updateCols.map(c => c + '=?').join(',')} WHERE sync_id=?`
              ).run(...updateCols.map(c => row[c]), row.sync_id);
            }
          }
          if (hasUpdatedAt) {
            db.prepare(`UPDATE ${table} SET updated_at=datetime('now') WHERE sync_id=?`).run(row.sync_id);
          }
        }
      }
    })();
    db.pragma('foreign_keys = ON');

    res.json({ success: true });
  } catch (err) {
    db.pragma('foreign_keys = ON');
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/sync/pull — device pulls records updated since last pull ─────────
router.get('/pull', (req, res) => {
  try {
    const { tenantId, since } = req.query;
    if (!tenantId) return res.status(400).json({ error: 'tenantId is required' });

    const sinceTs     = since || '1970-01-01T00:00:00.000Z';
    const sinceSQLite = sinceTs.replace('T', ' ').replace('Z', '').substring(0, 19);
    const isInitial   = sinceTs === '1970-01-01T00:00:00.000Z';
    const result      = {};

    for (const table of SYNC_TABLES) {
      const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
      if (!cols.includes('sync_id')) continue;
      const hasUpdatedAt = cols.includes('updated_at');
      const hasCreatedAt = cols.includes('created_at');

      let rows;
      if (isInitial) {
        rows = db.prepare(`SELECT * FROM ${table}`).all();
      } else if (hasUpdatedAt) {
        rows = db.prepare(`SELECT * FROM ${table} WHERE updated_at >= ?`).all(sinceSQLite);
      } else if (hasCreatedAt) {
        rows = db.prepare(`SELECT * FROM ${table} WHERE created_at >= ?`).all(sinceSQLite);
      } else {
        rows = db.prepare(`SELECT * FROM ${table}`).all();
      }

      if (rows.length > 0) result[table] = rows;
    }

    res.json({ records: result, serverTime: new Date().toISOString() });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── POST /api/sync/force-resync — mark all records unsynced ──────────────────
router.post('/force-resync', (req, res) => {
  try {
    let total = 0;
    for (const table of SYNC_TABLES) {
      const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
      if (cols.includes('synced')) {
        total += db.prepare(`UPDATE ${table} SET synced=0`).run().changes;
      }
    }
    syncConfig.set('lastPullTime', null);
    res.json({ success: true, recordsMarked: total });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── GET /api/sync/trial-status ────────────────────────────────────────────────
router.get('/trial-status', (_req, res) => {
  try {
    const cfg = syncConfig.getConfig();
    if (cfg.tenantId && cfg.tenantId !== 'local-only') return res.json({ trialApplicable: false });
    const installDate = cfg.install_date;
    const TRIAL_DAYS  = 30;
    if (!installDate) return res.json({ trialApplicable: true, daysUsed: 0, daysRemaining: TRIAL_DAYS, isExpired: false });
    const daysUsed      = Math.floor((Date.now() - new Date(installDate).getTime()) / (1000 * 60 * 60 * 24));
    const daysRemaining = Math.max(0, TRIAL_DAYS - daysUsed);
    res.json({ trialApplicable: true, daysUsed, daysRemaining, isExpired: daysRemaining <= 0, installDate });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
