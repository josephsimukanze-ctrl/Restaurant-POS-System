
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const { AsyncLocalStorage } = require('async_hooks');
const { initTenantDb } = require('./migrations');

const als = new AsyncLocalStorage();
const dbPool = new Map();

function verifyDatabaseSchema(database, dbPath) {
  const tables = database.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
      AND name = 'orders'
  `).get();

  if (!tables) {
    throw new Error(
      `[db] Orders table was not created in: ${dbPath}`
    );
  }

  const columns = database
    .prepare('PRAGMA table_info(orders)')
    .all()
    .map(column => column.name);

  if (!columns.includes('customer_name')) {
    throw new Error(
      `[db] Migration incomplete: customer_name column is missing in ${dbPath}. Check backend/config/migrations.js`
    );
  }

  console.log('[db] Schema verification passed: orders.customer_name exists');
}

function openDb(dbPath) {
  if (!dbPath) {
    throw new Error('A database path is required');
  }

  const resolvedPath = path.resolve(dbPath);

  // Reuse an existing initialized database connection.
  if (dbPool.has(resolvedPath)) {
    return dbPool.get(resolvedPath);
  }

  const dir = path.dirname(resolvedPath);

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  console.log(`[db] Opening database: ${resolvedPath}`);

  const database = new Database(resolvedPath);

  try {
    database.pragma('journal_mode = WAL');
    database.pragma('foreign_keys = ON');
    database.pragma('busy_timeout = 5000');

    // Initialize database tables and run migrations.
    console.log(`[db] Running migrations: ${resolvedPath}`);

    initTenantDb(database);

    // Confirm that the required customer identification column exists.
    verifyDatabaseSchema(database, resolvedPath);

    // Only pool the connection after successful initialization.
    dbPool.set(resolvedPath, database);

    console.log(`[db] Opened and initialized successfully: ${resolvedPath}`);

    return database;
  } catch (err) {
    console.error(
      `[db] Database initialization failed: ${resolvedPath}`,
      err
    );

    try {
      database.close();
    } catch (_) {
      // Ignore close errors.
    }

    throw err;
  }
}

// Determine the default database path.
let defaultDbPath;

if (process.env.DB_PATH) {
  defaultDbPath = process.env.DB_PATH;
} else if (process.env.ELECTRON_USER_DATA) {
  defaultDbPath = path.join(
    process.env.ELECTRON_USER_DATA,
    'restaurant.db'
  );
} else {
  defaultDbPath = path.join(
    __dirname,
    '..',
    'restaurant.db'
  );
}

// Open and initialize the default database.
const defaultDb = openDb(defaultDbPath);

console.log('[db] Connected to SQLite database');

// Database proxy helper properties.
const helpers = {};

const HELPER_KEYS = new Set([
  'openDb',
  'defaultDb',
  'runWithDb',
]);

const proxy = new Proxy(helpers, {
  get(target, prop) {
    if (HELPER_KEYS.has(prop)) {
      return target[prop];
    }

    const database = als.getStore() || defaultDb;
    const value = database[prop];

    return typeof value === 'function'
      ? value.bind(database)
      : value;
  },

  set(target, prop, value) {
    target[prop] = value;
    return true;
  },

  has(target, prop) {
    if (HELPER_KEYS.has(prop)) {
      return true;
    }

    const database = als.getStore() || defaultDb;

    return prop in database;
  },
});

proxy.openDb = openDb;
proxy.defaultDb = defaultDb;

proxy.runWithDb = (database, callback) => {
  if (!database || typeof callback !== 'function') {
    throw new Error(
      'A valid database connection and callback are required'
    );
  }

  return als.run(database, callback);
};

module.exports = proxy;
