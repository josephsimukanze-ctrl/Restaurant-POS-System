const bcrypt = require('bcrypt');
const crypto = require('crypto');

function initTenantDb(db) {
  db.exec(`
    -- ── Users ──────────────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS users (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name  TEXT NOT NULL,
      last_name   TEXT NOT NULL,
      email       TEXT UNIQUE NOT NULL,
      password    TEXT NOT NULL,
      phone       TEXT,
      role        TEXT NOT NULL DEFAULT 'Cashier',
      permissions TEXT DEFAULT '[]',
      status      TEXT NOT NULL DEFAULT 'Active',
      last_login  TEXT,
      sync_id     TEXT UNIQUE,
      device_id   TEXT,
      synced      INTEGER DEFAULT 0,
      deleted_at  TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Settings ───────────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS sync_config (
      key   TEXT PRIMARY KEY,
      value TEXT
    );

    -- ── Suppliers ──────────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS suppliers (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      name           TEXT NOT NULL,
      phone          TEXT,
      email          TEXT,
      address        TEXT,
      contact_person TEXT,
      outstanding    REAL DEFAULT 0,
      status         TEXT NOT NULL DEFAULT 'Active',
      sync_id        TEXT UNIQUE,
      synced         INTEGER DEFAULT 0,
      deleted_at     TEXT,
      created_at     TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Ingredient Categories ──────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS ingredient_categories (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL,
      description TEXT,
      color       TEXT DEFAULT '#6B7280',
      status      TEXT NOT NULL DEFAULT 'Active',
      sync_id     TEXT UNIQUE,
      synced      INTEGER DEFAULT 0,
      deleted_at  TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Menu Categories ────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS menu_categories (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL,
      description TEXT,
      color       TEXT DEFAULT '#6B7280',
      icon        TEXT,
      status      TEXT NOT NULL DEFAULT 'Active',
      sync_id     TEXT UNIQUE,
      synced      INTEGER DEFAULT 0,
      deleted_at  TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Independent Bar Product Categories ───────────────────────────────────
    CREATE TABLE IF NOT EXISTS bar_categories (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL,
      description TEXT,
      color       TEXT DEFAULT '#6B7280',
      status      TEXT NOT NULL DEFAULT 'Active',
      sync_id     TEXT UNIQUE,
      synced      INTEGER DEFAULT 0,
      deleted_at  TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Independent Bar Products
    CREATE TABLE IF NOT EXISTS bar_products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      category_id INTEGER REFERENCES bar_categories(id) ON DELETE SET NULL,
      image TEXT,
      buying_price REAL NOT NULL DEFAULT 0,
      selling_price REAL NOT NULL DEFAULT 0,
      stock_quantity REAL NOT NULL DEFAULT 0,
      base_unit TEXT NOT NULL DEFAULT 'bottle',
      status TEXT NOT NULL DEFAULT 'Active',
      sync_id TEXT UNIQUE,
      synced INTEGER DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_bar_products_category
    ON bar_products(category_id);

    CREATE TABLE IF NOT EXISTS bar_stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES bar_products(id),
    movement_type TEXT NOT NULL,
    quantity REAL NOT NULL,
    quantity_before REAL NOT NULL DEFAULT 0,
    quantity_after REAL NOT NULL DEFAULT 0,
    supplier TEXT,
    reference TEXT,
    unit_cost REAL NOT NULL DEFAULT 0,
    total_cost REAL NOT NULL DEFAULT 0,
    reference_type TEXT,
    reference_id INTEGER,
    note TEXT,
    user_id INTEGER,
    sync_id TEXT UNIQUE,
    synced INTEGER DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

    CREATE INDEX IF NOT EXISTS idx_bar_stock_movements_product
    ON bar_stock_movements(product_id);


    -- ── Ingredients ────────────────────────────────────────────────────────────
    -- location: store | kitchen | bar (default location this ingredient is managed from)
    CREATE TABLE IF NOT EXISTS ingredients (
      id                      INTEGER PRIMARY KEY AUTOINCREMENT,
      name                    TEXT NOT NULL,
      category_id             INTEGER REFERENCES ingredient_categories(id) ON DELETE SET NULL,
      unit                    TEXT NOT NULL DEFAULT 'kg',
      location                TEXT NOT NULL DEFAULT 'store',
      avg_cost                REAL NOT NULL DEFAULT 0,
      store_stock             REAL NOT NULL DEFAULT 0,
      kitchen_stock           REAL NOT NULL DEFAULT 0,
      bar_stock               REAL NOT NULL DEFAULT 0,
      opening_balance_store   REAL NOT NULL DEFAULT 0,
      opening_balance_kitchen REAL NOT NULL DEFAULT 0,
      opening_balance_bar     REAL NOT NULL DEFAULT 0,
      reorder_level           REAL NOT NULL DEFAULT 0,
      status                  TEXT NOT NULL DEFAULT 'Active',
      sync_id                 TEXT UNIQUE,
      synced                  INTEGER DEFAULT 0,
      deleted_at              TEXT,
      created_at              TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at              TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Menu Items ─────────────────────────────────────────────────────────────
    -- routes_to: kitchen | bar | both
    CREATE TABLE IF NOT EXISTS menu_items (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      name             TEXT NOT NULL,
      category_id      INTEGER REFERENCES menu_categories(id) ON DELETE SET NULL,
      price            REAL NOT NULL DEFAULT 0,
      routes_to        TEXT NOT NULL DEFAULT 'kitchen',
      description      TEXT,
      image_url        TEXT,
      status           TEXT NOT NULL DEFAULT 'Active',
      sync_id          TEXT UNIQUE,
      synced           INTEGER DEFAULT 0,
      deleted_at       TEXT,
      created_at       TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Modifiers ──────────────────────────────────────────────────────────────
    -- type: single (radio) | multiple (checkbox)
    CREATE TABLE IF NOT EXISTS modifiers (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      menu_item_id        INTEGER NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      menu_item_sync_id   TEXT,
      name                TEXT NOT NULL,
      type                TEXT NOT NULL DEFAULT 'single',
      required            INTEGER NOT NULL DEFAULT 0,
      sync_id             TEXT UNIQUE,
      synced              INTEGER DEFAULT 0,
      deleted_at          TEXT,
      created_at          TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS modifier_options (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      modifier_id       INTEGER NOT NULL REFERENCES modifiers(id) ON DELETE CASCADE,
      modifier_sync_id  TEXT,
      name              TEXT NOT NULL,
      extra_price       REAL NOT NULL DEFAULT 0,
      sync_id           TEXT UNIQUE,
      synced            INTEGER DEFAULT 0,
      deleted_at        TEXT,
      created_at        TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Bill of Materials ──────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS bom (
      id                 INTEGER PRIMARY KEY AUTOINCREMENT,
      menu_item_id       INTEGER NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      menu_item_sync_id  TEXT,
      ingredient_id      INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      ingredient_sync_id TEXT,
      quantity           REAL NOT NULL DEFAULT 0,
      sync_id            TEXT UNIQUE,
      synced             INTEGER DEFAULT 0,
      deleted_at         TEXT,
      created_at         TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at         TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(menu_item_id, ingredient_id)
    );

    -- ── Tables (Restaurant Floor Plan) ─────────────────────────────────────────
    -- status: available | occupied | reserved
    CREATE TABLE IF NOT EXISTS restaurant_tables (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      number   TEXT NOT NULL UNIQUE,
      name     TEXT,
      capacity INTEGER NOT NULL DEFAULT 4,
      x_pos    REAL DEFAULT 0,
      y_pos    REAL DEFAULT 0,
      width    REAL DEFAULT 80,
      height   REAL DEFAULT 80,
      shape    TEXT DEFAULT 'square',
      status   TEXT NOT NULL DEFAULT 'available',
      sync_id  TEXT UNIQUE,
      synced   INTEGER DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Room Types ─────────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS room_types (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      name           TEXT NOT NULL,
      rate_per_night REAL NOT NULL DEFAULT 0,
      description    TEXT,
      status         TEXT NOT NULL DEFAULT 'Active',
      sync_id        TEXT UNIQUE,
      synced         INTEGER DEFAULT 0,
      deleted_at     TEXT,
      created_at     TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Rooms ──────────────────────────────────────────────────────────────────
    -- status: available | occupied | maintenance
    CREATE TABLE IF NOT EXISTS rooms (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      number       TEXT NOT NULL UNIQUE,
      room_type_id INTEGER REFERENCES room_types(id) ON DELETE SET NULL,
      room_type_sync_id TEXT,
      floor        INTEGER DEFAULT 1,
      status       TEXT NOT NULL DEFAULT 'available',
      sync_id      TEXT UNIQUE,
      synced       INTEGER DEFAULT 0,
      deleted_at   TEXT,
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── GRN ────────────────────────────────────────────────────────────────────
    -- payment_type: cash | credit
    CREATE TABLE IF NOT EXISTS grn (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      grn_number   TEXT UNIQUE NOT NULL,
      supplier_id  INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
      date         TEXT NOT NULL DEFAULT (date('now')),
      total_amount REAL NOT NULL DEFAULT 0,
      payment_type TEXT NOT NULL DEFAULT 'cash',
      notes        TEXT,
      status       TEXT NOT NULL DEFAULT 'posted',
      created_by   INTEGER REFERENCES users(id),
      sync_id      TEXT UNIQUE,
      synced       INTEGER DEFAULT 0,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS grn_items (
      id                 INTEGER PRIMARY KEY AUTOINCREMENT,
      grn_id             INTEGER NOT NULL REFERENCES grn(id) ON DELETE CASCADE,
      grn_sync_id        TEXT,
      ingredient_id      INTEGER NOT NULL REFERENCES ingredients(id),
      ingredient_sync_id TEXT,
      qty                REAL NOT NULL DEFAULT 0,
      unit_cost          REAL NOT NULL DEFAULT 0,
      total_cost         REAL NOT NULL DEFAULT 0,
      sync_id            TEXT UNIQUE,
      synced             INTEGER DEFAULT 0,
      created_at         TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── SIV ────────────────────────────────────────────────────────────────────
    -- to_location: kitchen | bar
    CREATE TABLE IF NOT EXISTS siv (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      siv_number    TEXT UNIQUE NOT NULL,
      from_location TEXT NOT NULL DEFAULT 'store',
      to_location   TEXT NOT NULL,
      date          TEXT NOT NULL DEFAULT (date('now')),
      notes         TEXT,
      status        TEXT NOT NULL DEFAULT 'posted',
      created_by    INTEGER REFERENCES users(id),
      sync_id       TEXT UNIQUE,
      synced        INTEGER DEFAULT 0,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS siv_items (
      id                 INTEGER PRIMARY KEY AUTOINCREMENT,
      siv_id             INTEGER NOT NULL REFERENCES siv(id) ON DELETE CASCADE,
      siv_sync_id        TEXT,
      ingredient_id      INTEGER NOT NULL REFERENCES ingredients(id),
      ingredient_sync_id TEXT,
      qty                REAL NOT NULL DEFAULT 0,
      sync_id            TEXT UNIQUE,
      synced             INTEGER DEFAULT 0,
      created_at         TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Bookings (Lodge) ───────────────────────────────────────────────────────
    -- status: checked_in | checked_out | cancelled
    CREATE TABLE IF NOT EXISTS bookings (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_number   TEXT UNIQUE NOT NULL,
      room_id          INTEGER NOT NULL REFERENCES rooms(id),
      guest_name       TEXT NOT NULL,
      guest_phone      TEXT,
      guest_id_number  TEXT,
      check_in_date    TEXT NOT NULL,
      check_out_date   TEXT NOT NULL,
      num_nights       INTEGER NOT NULL DEFAULT 1,
      rate_per_night   REAL NOT NULL DEFAULT 0,
      room_charge      REAL NOT NULL DEFAULT 0,
      status           TEXT NOT NULL DEFAULT 'checked_in',
      notes            TEXT,
      created_by       INTEGER REFERENCES users(id),
      sync_id          TEXT UNIQUE,
      synced           INTEGER DEFAULT 0,
      created_at       TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Orders ─────────────────────────────────────────────────────────────────
    -- type: table | room_service
    -- status: open | closed | cancelled
    CREATE TABLE IF NOT EXISTS orders (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT UNIQUE NOT NULL,
      type         TEXT NOT NULL DEFAULT 'table',
      table_id     INTEGER REFERENCES restaurant_tables(id) ON DELETE SET NULL,
      booking_id   INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
      status       TEXT NOT NULL DEFAULT 'open',
      subtotal     REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      notes        TEXT,
      created_by   INTEGER REFERENCES users(id),
      sync_id      TEXT UNIQUE,
      synced       INTEGER DEFAULT 0,
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

       -- ── Order Items ────────────────────────────────────────────────────────────
    -- Supports normal menu items and independent Bar Products.
    -- menu_item_id is NULL for independent Bar Products.
    -- bar_product_id is NULL for normal menu items.
    -- status: pending | in_kitchen | in_bar | ready | served

    CREATE TABLE IF NOT EXISTS order_items (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id          INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      order_sync_id     TEXT,
      menu_item_id      INTEGER REFERENCES menu_items(id),
      menu_item_sync_id TEXT,
      bar_product_id    INTEGER REFERENCES bar_products(id),
      qty               INTEGER NOT NULL DEFAULT 1,
      unit_price        REAL NOT NULL DEFAULT 0,
      modifier_price    REAL NOT NULL DEFAULT 0,
      line_total        REAL NOT NULL DEFAULT 0,
      modifier_summary  TEXT,
      status            TEXT NOT NULL DEFAULT 'pending',
      notes             TEXT,
      sync_id           TEXT UNIQUE,
      synced            INTEGER DEFAULT 0,
      created_at        TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_item_modifiers (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    order_item_id      INTEGER NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
    modifier_option_id INTEGER NOT NULL REFERENCES modifier_options(id),
    extra_price        REAL NOT NULL DEFAULT 0,
    created_at         TEXT NOT NULL DEFAULT (datetime('now'))
  );
    -- ── BOM Log (auto-logged per order item when order is placed) ──────────────
    CREATE TABLE IF NOT EXISTS bom_log (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      order_item_id INTEGER NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      location      TEXT NOT NULL,
      qty_used      REAL NOT NULL DEFAULT 0,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Payments (table bills) ─────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS payments (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_number TEXT UNIQUE NOT NULL,
      order_id       INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      booking_id     INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
      amount         REAL NOT NULL DEFAULT 0,
      method         TEXT NOT NULL DEFAULT 'Cash',
      notes          TEXT,
      created_by     INTEGER REFERENCES users(id),
      sync_id        TEXT UNIQUE,
      synced         INTEGER DEFAULT 0,
      created_at     TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Stock Movements ────────────────────────────────────────────────────────
    -- movement_type: grn | siv_out | siv_in | bom_deduction | opening_balance | adjustment
    CREATE TABLE IF NOT EXISTS stock_movements (
      id                 INTEGER PRIMARY KEY AUTOINCREMENT,
      ingredient_id      INTEGER NOT NULL REFERENCES ingredients(id),
      ingredient_sync_id TEXT,
      location           TEXT NOT NULL,
      movement_type      TEXT NOT NULL,
      qty                REAL NOT NULL DEFAULT 0,
      reference_id       INTEGER,
      reference_sync_id  TEXT,
      reference_type     TEXT,
      notes              TEXT,
      sync_id            TEXT UNIQUE,
      synced             INTEGER DEFAULT 0,
      created_at         TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Stock Counts (End of Day Physical Count) ───────────────────────────────
    CREATE TABLE IF NOT EXISTS stock_counts (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      count_date TEXT NOT NULL DEFAULT (date('now')),
      location   TEXT NOT NULL,
      status     TEXT NOT NULL DEFAULT 'draft',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stock_count_items (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      count_id     INTEGER NOT NULL REFERENCES stock_counts(id) ON DELETE CASCADE,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      system_qty   REAL NOT NULL DEFAULT 0,
      physical_qty REAL NOT NULL DEFAULT 0,
      variance     REAL NOT NULL DEFAULT 0,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Account Payables ───────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS account_payables (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      grn_id      INTEGER NOT NULL REFERENCES grn(id) ON DELETE CASCADE,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
      amount      REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      balance     REAL NOT NULL DEFAULT 0,
      due_date    TEXT,
      status      TEXT NOT NULL DEFAULT 'unpaid',
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ap_payments (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      ap_id       INTEGER NOT NULL REFERENCES account_payables(id) ON DELETE CASCADE,
      amount      REAL NOT NULL DEFAULT 0,
      payment_date TEXT NOT NULL DEFAULT (date('now')),
      notes       TEXT,
      created_by  INTEGER REFERENCES users(id),
      sync_id     TEXT UNIQUE,
      synced      INTEGER DEFAULT 0,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Payment Vouchers ───────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS payment_vouchers (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      pv_number    TEXT UNIQUE NOT NULL,
      payee        TEXT NOT NULL,
      amount       REAL NOT NULL DEFAULT 0,
      reason       TEXT,
      payment_date TEXT NOT NULL DEFAULT (date('now')),
      created_by   INTEGER REFERENCES users(id),
      sync_id      TEXT UNIQUE,
      synced       INTEGER DEFAULT 0,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Cash Receipts ──────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS cash_receipts (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      cr_number    TEXT UNIQUE NOT NULL,
      source       TEXT NOT NULL,
      amount       REAL NOT NULL DEFAULT 0,
      notes        TEXT,
      receipt_date TEXT NOT NULL DEFAULT (date('now')),
      created_by   INTEGER REFERENCES users(id),
      sync_id      TEXT UNIQUE,
      synced       INTEGER DEFAULT 0,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── AP Supplier Payments (supplier-level, not per-GRN) ───────────────────
    CREATE TABLE IF NOT EXISTS ap_supplier_payments (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_number TEXT UNIQUE NOT NULL,
      supplier_id    INTEGER NOT NULL REFERENCES suppliers(id),
      amount         REAL NOT NULL DEFAULT 0,
      payment_date   TEXT NOT NULL DEFAULT (date('now')),
      description    TEXT,
      created_by     INTEGER REFERENCES users(id),
      sync_id        TEXT UNIQUE,
      synced         INTEGER DEFAULT 0,
      created_at     TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Order Audit Log (cancel + reversal trail) ─────────────────────────────
    CREATE TABLE IF NOT EXISTS order_audit_log (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id     INTEGER NOT NULL REFERENCES orders(id),
      action       TEXT NOT NULL,
      reason       TEXT,
      requested_by INTEGER REFERENCES users(id),
      approved_by  INTEGER REFERENCES users(id),
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Booking Audit Log (reversal trail for room bookings) ──────────────────
    CREATE TABLE IF NOT EXISTS booking_audit_log (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id   INTEGER NOT NULL REFERENCES bookings(id),
      action       TEXT NOT NULL,
      reason       TEXT,
      requested_by INTEGER REFERENCES users(id),
      approved_by  INTEGER REFERENCES users(id),
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Cash Reports (end-of-shift till reconciliation per cashier) ────────────
    CREATE TABLE IF NOT EXISTS cash_reports (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      date           TEXT NOT NULL,
      cashier_id     INTEGER NOT NULL REFERENCES users(id),
      opening_float  REAL NOT NULL DEFAULT 0,
      cash_sales     REAL NOT NULL DEFAULT 0,
      card_sales     REAL NOT NULL DEFAULT 0,
      mobile_sales   REAL NOT NULL DEFAULT 0,
      till_expenses  REAL NOT NULL DEFAULT 0,
      expected       REAL NOT NULL DEFAULT 0,
      physical_count REAL NOT NULL DEFAULT 0,
      difference     REAL NOT NULL DEFAULT 0,
      status         TEXT NOT NULL DEFAULT 'OK',
      comment        TEXT,
      created_by     INTEGER REFERENCES users(id),
      sync_id        TEXT UNIQUE,
      synced         INTEGER DEFAULT 0,
      created_at     TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(date, cashier_id)
    );
  `);

  // ── Runtime migrations for existing DBs ─────────────────────────────────────
  // SQLite ALTER TABLE forbids non-constant defaults like (datetime('now')), so
  // we add columns with simple defaults (or none) and backfill values via UPDATE.
  // Wrapped in try/catch so a single migration failure can't block server startup.
  try {
    const ensureColumn = (table, col, def) => {
      const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
      if (!cols.includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    };

    // Customer identification for individual restaurant orders.
ensureColumn('orders', 'customer_name', 'TEXT');

// Preserve existing room guest names on their room-service orders.
db.exec(`
  UPDATE orders
  SET customer_name = (
    SELECT guest_name
    FROM bookings
    WHERE bookings.id = orders.booking_id
  )
  WHERE (customer_name IS NULL OR TRIM(customer_name) = '')
    AND booking_id IS NOT NULL
`);

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_orders_table_status
  ON orders(table_id, status)
`);
    // Individual order item voiding
    ensureColumn('order_items', 'voided_at', 'TEXT');
    ensureColumn('order_items', 'voided_by', 'INTEGER REFERENCES users(id)');
    ensureColumn('order_items', 'void_reason', 'TEXT');

    // Individual order item removal audit history
    db.exec(`
      CREATE TABLE IF NOT EXISTS order_item_audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL REFERENCES orders(id),
        order_item_id INTEGER NOT NULL REFERENCES order_items(id),
        item_name TEXT NOT NULL,
        original_qty INTEGER NOT NULL,
        original_unit_price REAL NOT NULL DEFAULT 0,
        original_line_total REAL NOT NULL DEFAULT 0,
        reason TEXT NOT NULL,
        requested_by INTEGER REFERENCES users(id),
        approved_by INTEGER REFERENCES users(id),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_order_item_audit_order
      ON order_item_audit_log(order_id);

      CREATE INDEX IF NOT EXISTS idx_order_item_audit_item
      ON order_item_audit_log(order_item_id);
    `);
    for (const t of ['ingredient_categories', 'menu_categories']) {
      ensureColumn(t, 'sync_id',    'TEXT');
      ensureColumn(t, 'synced',     'INTEGER DEFAULT 0');
      ensureColumn(t, 'deleted_at', 'TEXT');
      ensureColumn(t, 'updated_at', 'TEXT');
      db.prepare(`UPDATE ${t} SET updated_at = COALESCE(updated_at, created_at, datetime('now')) WHERE updated_at IS NULL`).run();
      const orphans = db.prepare(`SELECT id FROM ${t} WHERE sync_id IS NULL`).all();
      for (const r of orphans) {
        db.prepare(`UPDATE ${t} SET sync_id = ?, synced = 0 WHERE id = ?`).run(crypto.randomUUID(), r.id);
      }
    }

    ensureColumn('ingredients', 'category_sync_id', 'TEXT');
    db.exec(`
      UPDATE ingredients
      SET category_sync_id = (SELECT sync_id FROM ingredient_categories WHERE id = ingredients.category_id)
      WHERE category_sync_id IS NULL AND category_id IS NOT NULL
    `);

    ensureColumn('menu_items', 'category_sync_id', 'TEXT');
    db.exec(`
      UPDATE menu_items
      SET category_sync_id = (SELECT sync_id FROM menu_categories WHERE id = menu_items.category_id)
      WHERE category_sync_id IS NULL AND category_id IS NOT NULL
    `);

    // Source tracking — null = manual, timestamp = bulk-imported via CSV
    ensureColumn('ingredients', 'imported_at', 'TEXT');
    ensureColumn('menu_items',  'imported_at', 'TEXT');

    // Tables / Rooms / Room Types — same sync columns as categories.
    // These were missed in v1.4.6 so the sync service silently skipped them,
    // which is why tables created on the web never reached the desktop.
    for (const t of ['restaurant_tables', 'room_types', 'rooms']) {
      ensureColumn(t, 'sync_id',    'TEXT');
      ensureColumn(t, 'synced',     'INTEGER DEFAULT 0');
      ensureColumn(t, 'deleted_at', 'TEXT');
      ensureColumn(t, 'updated_at', 'TEXT');
      db.prepare(`UPDATE ${t} SET updated_at = COALESCE(updated_at, created_at, datetime('now')) WHERE updated_at IS NULL`).run();
      const orphans = db.prepare(`SELECT id FROM ${t} WHERE sync_id IS NULL`).all();
      for (const r of orphans) {
        db.prepare(`UPDATE ${t} SET sync_id = ?, synced = 0 WHERE id = ?`).run(crypto.randomUUID(), r.id);
      }
    }

    // rooms.room_type_id needs a sync_id mirror for cross-device linkage
    ensureColumn('rooms', 'room_type_sync_id', 'TEXT');
    db.exec(`
      UPDATE rooms
      SET room_type_sync_id = (SELECT sync_id FROM room_types WHERE id = rooms.room_type_id)
      WHERE room_type_sync_id IS NULL AND room_type_id IS NOT NULL
    `);

    // ── Modifiers / modifier_options / bom — full sync columns + parent links ──
    for (const t of ['modifiers', 'modifier_options', 'bom']) {
      ensureColumn(t, 'sync_id',    'TEXT');
      ensureColumn(t, 'synced',     'INTEGER DEFAULT 0');
      ensureColumn(t, 'deleted_at', 'TEXT');
      ensureColumn(t, 'updated_at', 'TEXT');
      db.prepare(`UPDATE ${t} SET updated_at = COALESCE(updated_at, created_at, datetime('now')) WHERE updated_at IS NULL`).run();
      const orphans = db.prepare(`SELECT id FROM ${t} WHERE sync_id IS NULL`).all();
      for (const r of orphans) db.prepare(`UPDATE ${t} SET sync_id = ?, synced = 0 WHERE id = ?`).run(crypto.randomUUID(), r.id);
    }

    // Parent-link columns for cross-device join survivability
    ensureColumn('modifiers', 'menu_item_sync_id', 'TEXT');
    db.exec(`UPDATE modifiers SET menu_item_sync_id = (SELECT sync_id FROM menu_items WHERE id = modifiers.menu_item_id) WHERE menu_item_sync_id IS NULL AND menu_item_id IS NOT NULL`);

    ensureColumn('modifier_options', 'modifier_sync_id', 'TEXT');
    db.exec(`UPDATE modifier_options SET modifier_sync_id = (SELECT sync_id FROM modifiers WHERE id = modifier_options.modifier_id) WHERE modifier_sync_id IS NULL AND modifier_id IS NOT NULL`);

    ensureColumn('bom', 'menu_item_sync_id',  'TEXT');
    ensureColumn('bom', 'ingredient_sync_id', 'TEXT');
    db.exec(`UPDATE bom SET menu_item_sync_id = (SELECT sync_id FROM menu_items WHERE id = bom.menu_item_id) WHERE menu_item_sync_id IS NULL AND menu_item_id IS NOT NULL`);
    db.exec(`UPDATE bom SET ingredient_sync_id = (SELECT sync_id FROM ingredients WHERE id = bom.ingredient_id) WHERE ingredient_sync_id IS NULL AND ingredient_id IS NOT NULL`);

    // ── Children of GRN / SIV / Orders — sync columns + parent_sync_id ─────────
    for (const t of ['grn_items', 'siv_items', 'order_items']) {
      ensureColumn(t, 'sync_id', 'TEXT');
      ensureColumn(t, 'synced',  'INTEGER DEFAULT 0');
      const orphans = db.prepare(`SELECT id FROM ${t} WHERE sync_id IS NULL`).all();
      for (const r of orphans) db.prepare(`UPDATE ${t} SET sync_id = ?, synced = 0 WHERE id = ?`).run(crypto.randomUUID(), r.id);
    }

    ensureColumn('grn_items', 'grn_sync_id',        'TEXT');
    ensureColumn('grn_items', 'ingredient_sync_id', 'TEXT');
    db.exec(`UPDATE grn_items SET grn_sync_id        = (SELECT sync_id FROM grn         WHERE id = grn_items.grn_id)        WHERE grn_sync_id        IS NULL AND grn_id        IS NOT NULL`);
    db.exec(`UPDATE grn_items SET ingredient_sync_id = (SELECT sync_id FROM ingredients WHERE id = grn_items.ingredient_id) WHERE ingredient_sync_id IS NULL AND ingredient_id IS NOT NULL`);

    ensureColumn('siv_items', 'siv_sync_id',        'TEXT');
    ensureColumn('siv_items', 'ingredient_sync_id', 'TEXT');
    db.exec(`UPDATE siv_items SET siv_sync_id        = (SELECT sync_id FROM siv         WHERE id = siv_items.siv_id)        WHERE siv_sync_id        IS NULL AND siv_id        IS NOT NULL`);
    db.exec(`UPDATE siv_items SET ingredient_sync_id = (SELECT sync_id FROM ingredients WHERE id = siv_items.ingredient_id) WHERE ingredient_sync_id IS NULL AND ingredient_id IS NOT NULL`);

    ensureColumn('order_items', 'order_sync_id',     'TEXT');
    ensureColumn('order_items', 'menu_item_sync_id', 'TEXT');
    db.exec(`UPDATE order_items SET order_sync_id     = (SELECT sync_id FROM orders     WHERE id = order_items.order_id)     WHERE order_sync_id     IS NULL AND order_id     IS NOT NULL`);
    db.exec(`UPDATE order_items SET menu_item_sync_id = (SELECT sync_id FROM menu_items WHERE id = order_items.menu_item_id) WHERE menu_item_sync_id IS NULL AND menu_item_id IS NOT NULL`);

    // ── Stock movements — full sync + reference_sync_id ────────────────────────
    ensureColumn('stock_movements', 'sync_id',            'TEXT');
    ensureColumn('stock_movements', 'synced',             'INTEGER DEFAULT 0');
    ensureColumn('stock_movements', 'ingredient_sync_id', 'TEXT');
    ensureColumn('stock_movements', 'reference_sync_id',  'TEXT');
    {
      const orphans = db.prepare(`SELECT id FROM stock_movements WHERE sync_id IS NULL`).all();
      for (const r of orphans) db.prepare(`UPDATE stock_movements SET sync_id = ?, synced = 0 WHERE id = ?`).run(crypto.randomUUID(), r.id);
    }
    db.exec(`UPDATE stock_movements SET ingredient_sync_id = (SELECT sync_id FROM ingredients WHERE id = stock_movements.ingredient_id) WHERE ingredient_sync_id IS NULL AND ingredient_id IS NOT NULL`);

    // ── Independent Bar Categories sync and timestamp migration ─────────────
    for (const col of [
      ['sync_id', 'TEXT'],
      ['synced', 'INTEGER DEFAULT 0'],
      ['deleted_at', 'TEXT'],
      ['updated_at', 'TEXT'],
    ]) {
      ensureColumn('bar_categories', col[0], col[1]);
    }

    db.prepare(`
      UPDATE bar_categories
      SET updated_at = COALESCE(updated_at, created_at, datetime('now'))
      WHERE updated_at IS NULL
    `).run();

    const barCategoryOrphans = db.prepare(
      'SELECT id FROM bar_categories WHERE sync_id IS NULL'
    ).all();

    for (const row of barCategoryOrphans) {
      db.prepare(
        'UPDATE bar_categories SET sync_id = ?, synced = 0 WHERE id = ?'
      ).run(crypto.randomUUID(), row.id);
    }

    // ── Independent Bar Products sync and timestamp migration ─────────────
    for (const col of [
      ['sync_id', 'TEXT'],
      ['synced', 'INTEGER DEFAULT 0'],
      ['deleted_at', 'TEXT'],
      ['updated_at', 'TEXT'],
    ]) {
      ensureColumn('bar_products', col[0], col[1]);
    }

    db.prepare(`
      UPDATE bar_products
      SET updated_at = COALESCE(updated_at, created_at, datetime('now'))
      WHERE updated_at IS NULL
    `).run();

    {
      const orphans = db.prepare(
        'SELECT id FROM bar_products WHERE sync_id IS NULL'
      ).all();

      for (const row of orphans) {
        db.prepare(
          'UPDATE bar_products SET sync_id = ?, synced = 0 WHERE id = ?'
        ).run(crypto.randomUUID(), row.id);
      }
    }
    // ── Independent Bar Stock Movements migration ────────────────────────
for (const col of [
  ['supplier', 'TEXT'],
  ['reference', 'TEXT'],
  ['unit_cost', 'REAL NOT NULL DEFAULT 0'],
  ['total_cost', 'REAL NOT NULL DEFAULT 0'],
  ['sync_id', 'TEXT'],
  ['synced', 'INTEGER DEFAULT 0'],
]) {
  ensureColumn('bar_stock_movements', col[0], col[1]);
}

// Backfill missing movement sync IDs
const barMovementOrphans = db.prepare(
  'SELECT id FROM bar_stock_movements WHERE sync_id IS NULL'
).all();

for (const row of barMovementOrphans) {
  db.prepare(
    'UPDATE bar_stock_movements SET sync_id = ?, synced = 0 WHERE id = ?'
  ).run(crypto.randomUUID(), row.id);
}

// ── Bar POS order item link ──────────────────────────────────────────
ensureColumn(
  'order_items',
  'bar_product_id',
  'INTEGER REFERENCES bar_products(id)'
);

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_order_items_bar_product
  ON order_items(bar_product_id)
`);



    // ── cash_reports — ensure new columns exist on older DBs ──────────────────
    // Older deployments created cash_reports without updated_at / sync_id / synced.
    // The CREATE TABLE later added them but IF NOT EXISTS skips altering existing
    // tables, so the cashReport routes UPDATE/INSERT updated_at blew up with
    // "no such column: updated_at" on edit.
    ensureColumn('cash_reports', 'sync_id',    'TEXT');
    ensureColumn('cash_reports', 'synced',     'INTEGER DEFAULT 0');
    ensureColumn('cash_reports', 'updated_at', 'TEXT');
    db.prepare(`UPDATE cash_reports SET updated_at = COALESCE(updated_at, created_at, datetime('now')) WHERE updated_at IS NULL`).run();
    {
      const orphans = db.prepare(`SELECT id FROM cash_reports WHERE sync_id IS NULL`).all();
      for (const r of orphans) db.prepare(`UPDATE cash_reports SET sync_id = ?, synced = 0 WHERE id = ?`).run(crypto.randomUUID(), r.id);
    }

    // ── One-time backfill: close room-service orders left open after checkout ──
    // Before v1.4.18 the checkout flow only marked the booking as checked_out
    // and never closed its room-service orders. They stayed status='open'
    // forever, so the Sales Report (which filters status='closed') never saw
    // them. Naturally idempotent — once closed, the WHERE clause excludes them.
    const fixed = db.prepare(`
      UPDATE orders
      SET status = 'closed', synced = 0, updated_at = datetime('now')
      WHERE status = 'open'
        AND booking_id IS NOT NULL
        AND booking_id IN (SELECT id FROM bookings WHERE status = 'checked_out')
    `).run();
    if (fixed.changes > 0) {
      console.log(`[migrations] Backfilled ${fixed.changes} room-service orders left open after checkout`);
    }
  } catch (err) {
    console.error('[migrations] Runtime migration failed:', err.message);
  }

  // No default admin — Setup flow handles first-time admin creation
}

module.exports = { initTenantDb };
