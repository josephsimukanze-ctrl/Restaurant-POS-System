const path = require('path');
const Database = require('better-sqlite3');
const fs = require('fs');

const masterDbPath = process.env.MASTER_DB_PATH
  || path.join(__dirname, '..', '..', 'master.db');

let masterDb = null;
try {
  const dir = path.dirname(masterDbPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  masterDb = new Database(masterDbPath);
  masterDb.pragma('journal_mode = WAL');
  masterDb.pragma('foreign_keys = ON');

  masterDb.exec(`
    CREATE TABLE IF NOT EXISTS tenants (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      slug          TEXT UNIQUE NOT NULL,
      business_name TEXT NOT NULL,
      email         TEXT,
      is_active     INTEGER NOT NULL DEFAULT 1,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  // Migration: add tenant_id UUID column if not exists
  try { masterDb.exec("ALTER TABLE tenants ADD COLUMN tenant_id TEXT"); } catch(_) {}
  // Backfill existing tenants that have no tenant_id
  const { randomUUID } = require('crypto');
  const noId = masterDb.prepare("SELECT id FROM tenants WHERE tenant_id IS NULL").all();
  for (const row of noId) {
    masterDb.prepare("UPDATE tenants SET tenant_id=? WHERE id=?").run(randomUUID(), row.id);
  }
  masterDb.exec(`

    CREATE TABLE IF NOT EXISTS licenses (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      key           TEXT UNIQUE NOT NULL,
      max_branches  INTEGER NOT NULL DEFAULT 1,
      expires_at    TEXT NOT NULL,
      notes         TEXT,
      is_active     INTEGER NOT NULL DEFAULT 1,
      tenant_email  TEXT,
      tenant_id     TEXT,
      activated_at  TEXT,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS branches (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id   TEXT NOT NULL,
      branch_id   TEXT NOT NULL UNIQUE,
      branch_name TEXT NOT NULL,
      slug        TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  console.log('[master] Master DB ready:', masterDbPath);
} catch (e) {
  console.warn('[master] Could not open master DB:', e.message);
  masterDb = null;
}

function isRegistered(slug) {
  if (!masterDb) return false;
  const row = masterDb.prepare('SELECT id FROM tenants WHERE slug = ? AND is_active = 1').get(slug);
  return !!row;
}

function getTenant(slug) {
  if (!masterDb) return null;
  return masterDb.prepare('SELECT * FROM tenants WHERE slug = ? AND is_active = 1').get(slug);
}

function registerTenant(slug, businessName, email) {
  if (!masterDb) return;
  const { randomUUID } = require('crypto');
  masterDb.prepare('INSERT INTO tenants (slug, business_name, email, tenant_id) VALUES (?, ?, ?, ?)').run(slug, businessName, email || null, randomUUID());
}

function listTenants() {
  if (!masterDb) return [];
  return masterDb.prepare('SELECT * FROM tenants ORDER BY created_at DESC').all();
}

function deactivateTenant(slug) {
  if (!masterDb) return;
  masterDb.prepare('UPDATE tenants SET is_active = 0 WHERE slug = ?').run(slug);
}

function getLicense(key) {
  if (!masterDb) return null;
  return masterDb.prepare('SELECT * FROM licenses WHERE key = ?').get(key);
}

function createLicense(key, maxBranches, expiresAt, notes) {
  if (!masterDb) return;
  masterDb.prepare('INSERT INTO licenses (key, max_branches, expires_at, notes) VALUES (?, ?, ?, ?)').run(key, maxBranches, expiresAt, notes || null);
}

function listLicenses() {
  if (!masterDb) return [];
  return masterDb.prepare('SELECT * FROM licenses ORDER BY created_at DESC').all();
}

function activateLicense(key, email, tenantId) {
  if (!masterDb) return;
  masterDb.prepare("UPDATE licenses SET tenant_email=?, tenant_id=?, activated_at=datetime('now') WHERE key=?").run(email || null, tenantId, key);
}

function registerBranch(tenantId, branchId, branchName, slug) {
  if (!masterDb) return;
  try {
    masterDb.prepare('INSERT OR IGNORE INTO branches (tenant_id, branch_id, branch_name, slug) VALUES (?, ?, ?, ?)').run(tenantId, branchId, branchName, slug || null);
  } catch (_) {}
}

module.exports = {
  isRegistered, getTenant, registerTenant, listTenants, deactivateTenant,
  getLicense, createLicense, listLicenses, activateLicense, registerBranch,
  masterDb,
};
