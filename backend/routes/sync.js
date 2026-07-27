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
  'account_payables', 'ap_payments', 'ap_supplier_payments',
  'payment_vouchers', 'cash_receipts',
  'stock_movements', 'settings',
];

// ─── Push guardrails (ported from Liquor v1.5.7) ─────────────────────────────
// A sync PUSH is never allowed to un-reverse an order, decrease a partial
// reverse quantity, blank a Reversed/Partial order status, or un-soft-delete
// a row. Legitimate un-reverse / restore must go through explicit routes.
function pushWouldRegress(table, existing, row) {
  if (!existing || !row) return null;
  if (existing.deleted_at && !row.deleted_at && 'deleted_at' in row) {
    return 'would un-delete a soft-deleted row';
  }
  if (table === 'order_items') {
    if (existing.reversed === 1 && row.reversed === 0) {
      return 'would un-reverse a fully-reversed order_item';
    }
    if (parseFloat(existing.reversed_quantity || 0) > parseFloat(row.reversed_quantity || 0)) {
      return 'would decrease reversed_quantity';
    }
  }
  if (table === 'orders') {
    const cur = String(existing.status || '').toLowerCase();
    const nxt = String(row.status || '').toLowerCase();
    if ((cur === 'reversed' || cur === 'partial') && (nxt === '' || nxt === 'completed')) {
      return `would blank order.status (was '${existing.status}')`;
    }
  }
  return null;
}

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

    const conflicts = [];
    db.pragma('foreign_keys = OFF');
    db.transaction(() => {
      for (const [table, rows] of Object.entries(records || {})) {
        if (!SYNC_TABLES.includes(table)) continue;
        const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
        if (!cols.includes('sync_id')) continue;
        const hasUpdatedAt = cols.includes('updated_at');

        for (const row of rows) {
          if (!row.sync_id) continue;
          // Fetch the FULL existing row so pushWouldRegress can inspect its
          // status / reversed / deleted_at fields. Previously we only pulled
          // `id`, which was enough for the blind UPDATE but not for the guard.
          const existing = db.prepare(`SELECT * FROM ${table} WHERE sync_id = ?`).get(row.sync_id);

          if (!existing) {
            const insertCols = cols.filter(c => c !== 'id' && row[c] !== undefined);
            db.prepare(
              `INSERT OR IGNORE INTO ${table} (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')})`
            ).run(...insertCols.map(c => row[c]));
          } else {
            // v1.4.23 (ported from Sosna v1.8.89 + v1.8.91) — TIMESTAMP CHECK.
            // Reject any pushed row whose updated_at <= server's. Closes the
            // whole class of stale-device-overwrites-newer-server bugs.
            if (hasUpdatedAt && existing.updated_at && row.updated_at) {
              const parse = (s) => new Date(typeof s === 'string' && !s.includes('T') ? s.replace(' ', 'T') + 'Z' : s).getTime();
              const incomingMs = parse(row.updated_at);
              const existingMs = parse(existing.updated_at);
              if (isFinite(incomingMs) && isFinite(existingMs) && incomingMs <= existingMs) {
                conflicts.push({ table, sync_id: row.sync_id, reason: `stale updated_at (incoming ${row.updated_at} <= server ${existing.updated_at})` });
                continue;
              }
            }
            const stale = pushWouldRegress(table, existing, row);
            if (stale) {
              conflicts.push({ table, sync_id: row.sync_id, reason: stale });
              continue;
            }
            const updateCols = cols.filter(c => c !== 'id' && c !== 'sync_id' && row[c] !== undefined);
            if (updateCols.length > 0) {
              db.prepare(
                `UPDATE ${table} SET ${updateCols.map(c => c + '=?').join(',')} WHERE sync_id=?`
              ).run(...updateCols.map(c => row[c]), row.sync_id);
            }
          }
          // v1.4.23 (ported from Sosna v1.9.5) — no longer re-stamp
          // updated_at on receive. Would break the timestamp check above
          // by making the server clock newer than every incoming row.
        }
      }
    })();
    db.pragma('foreign_keys = ON');

    if (conflicts.length > 0) {
      console.warn(`[sync-push] ${conflicts.length} row(s) rejected as regressions:`, JSON.stringify(conflicts.slice(0, 20)));
    }
    res.json({ success: true, conflicts, rejected: conflicts.length });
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

// ── POST /api/sync/join-branch ────────────────────────────────────────────────
router.post('/join-branch', (req, res) => {
  try {
    const { branchCode, licenseKey } = req.body;
    if (!branchCode || !licenseKey) return res.status(400).json({ error: 'branchCode and licenseKey are required' });

    const allBranches = masterDb ? masterDb.prepare('SELECT * FROM branches').all() : [];
    let foundTenantId = null, foundBranchId = null;
    for (const row of allBranches) {
      const code = row.branch_id.replace(/-/g, '').substring(0, 8).toUpperCase();
      if (code === branchCode.trim().toUpperCase()) {
        foundTenantId = row.tenant_id;
        foundBranchId = row.branch_id;
        break;
      }
    }
    if (!foundTenantId) return res.status(404).json({ error: 'Branch not found. Check your Branch Code.' });

    const license = getLicense ? getLicense(licenseKey.trim().toUpperCase()) : null;
    if (!license)           return res.status(403).json({ error: 'Invalid license key.' });
    if (!license.is_active) return res.status(403).json({ error: 'License deactivated.' });
    if (license.expires_at < new Date().toISOString()) return res.status(403).json({ error: 'License expired.' });
    if (license.tenant_id && license.tenant_id !== foundTenantId) return res.status(403).json({ error: 'License does not belong to this branch.' });

    res.json({ tenantId: foundTenantId, branchId: foundBranchId, expiresAt: license.expires_at });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── GET /api/sync/identity ────────────────────────────────────────────────────
router.get('/identity', (req, res) => {
  try {
    const { tenantId, branchId } = req.query;
    if (!tenantId || !branchId) return res.status(400).json({ error: 'tenantId and branchId required' });

    const branch  = masterDb ? masterDb.prepare('SELECT * FROM branches WHERE branch_id = ?').get(branchId) : null;
    const slug    = branch?.slug || null;
    const tenant  = slug && masterDb ? masterDb.prepare('SELECT * FROM tenants WHERE slug = ?').get(slug) : null;
    const license = masterDb ? masterDb.prepare('SELECT * FROM licenses WHERE tenant_id = ?').get(tenantId) : null;

    const now  = new Date();
    const expiry = license ? new Date(license.expires_at) : null;
    const daysRemaining = expiry ? Math.ceil((expiry - now) / (1000 * 60 * 60 * 24)) : null;

    res.json({
      email:         tenant?.email ?? null,
      branchName:    branch?.branch_name ?? null,
      expiresAt:     license?.expires_at ?? null,
      daysRemaining: daysRemaining !== null ? Math.max(0, daysRemaining) : null,
      isExpired:     daysRemaining !== null ? daysRemaining <= 0 : false,
      maxBranches:   license?.max_branches ?? null,
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── GET /api/sync/license-status ──────────────────────────────────────────────
router.get('/license-status', (req, res) => {
  try {
    const { tenantId } = req.query;
    if (!tenantId || tenantId === 'local-only') return res.json({ valid: true, localOnly: true });

    const license = masterDb ? masterDb.prepare('SELECT * FROM licenses WHERE tenant_id = ?').get(tenantId) : null;
    if (!license) return res.json({ valid: false, reason: 'License not found' });
    if (!license.is_active) return res.json({ valid: false, reason: 'License deactivated' });

    const daysRemaining = Math.ceil((new Date(license.expires_at) - new Date()) / (1000 * 60 * 60 * 24));
    res.json({ valid: daysRemaining > 0, isExpired: daysRemaining <= 0, daysRemaining: Math.max(0, daysRemaining), expiresAt: license.expires_at });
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

// ── POST /api/sync/reset — wipe sync config so Setup screen appears ───────────
router.post('/reset', (req, res) => {
  try {
    syncConfig.setConfig({ tenantId: null, branchId: null, isConfigured: false, vps_url: null, lastPullTime: null });
    res.json({ success: true });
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
