const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const { AsyncLocalStorage } = require('async_hooks');
const { initTenantDb } = require('./migrations');

const als = new AsyncLocalStorage();
const dbPool = new Map();

function openDb(dbPath) {
  if (!dbPool.has(dbPath)) {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const d = new Database(dbPath);
    d.pragma('journal_mode = WAL');
    d.pragma('foreign_keys = ON');
    dbPool.set(dbPath, d);
    console.log(`[db] Opened: ${dbPath}`);
  }
  return dbPool.get(dbPath);
}

let defaultDbPath;
if (process.env.DB_PATH) {
  defaultDbPath = process.env.DB_PATH;
} else if (process.env.ELECTRON_USER_DATA) {
  defaultDbPath = path.join(process.env.ELECTRON_USER_DATA, 'restaurant.db');
} else {
  defaultDbPath = path.join(__dirname, '..', 'restaurant.db');
}

const defaultDb = openDb(defaultDbPath);
initTenantDb(defaultDb);
console.log('Connected to SQLite database');

const _helpers = {};
const HELPER_KEYS = new Set(['openDb', 'defaultDb', 'runWithDb']);

const proxy = new Proxy(_helpers, {
  get(target, prop) {
    if (HELPER_KEYS.has(prop)) return target[prop];
    const db = als.getStore() || defaultDb;
    const val = db[prop];
    return typeof val === 'function' ? val.bind(db) : val;
  },
  set(target, prop, value) {
    target[prop] = value;
    return true;
  }
});

proxy.openDb = openDb;
proxy.defaultDb = defaultDb;
proxy.runWithDb = (db, fn) => als.run(db, fn);

module.exports = proxy;
