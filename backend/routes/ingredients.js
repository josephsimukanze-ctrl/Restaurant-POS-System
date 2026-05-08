const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT i.*, ic.name as category_name
      FROM ingredients i
      LEFT JOIN ingredient_categories ic
        ON (i.category_sync_id IS NOT NULL AND ic.sync_id = i.category_sync_id)
        OR (i.category_sync_id IS NULL AND ic.id = i.category_id)
      WHERE i.deleted_at IS NULL
      ORDER BY i.name
    `).all();
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const { name, category_id, unit, location, reorder_level,
            opening_cost_price,
            opening_balance_store, opening_balance_kitchen, opening_balance_bar } = req.body;

    const obStore    = parseFloat(opening_balance_store   || 0);
    const obKitchen  = parseFloat(opening_balance_kitchen || 0);
    const obBar      = parseFloat(opening_balance_bar     || 0);
    const avgCost    = parseFloat(opening_cost_price      || 0);

    const categorySyncId = category_id
      ? (db.prepare('SELECT sync_id FROM ingredient_categories WHERE id = ?').get(category_id)?.sync_id || null)
      : null;

    const info = db.prepare(`
      INSERT INTO ingredients (name, category_id, category_sync_id, unit, location, reorder_level,
        avg_cost,
        opening_balance_store, opening_balance_kitchen, opening_balance_bar,
        store_stock, kitchen_stock, bar_stock, sync_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(name, category_id || null, categorySyncId, unit || 'kg', location || 'store',
           parseFloat(reorder_level || 0),
           avgCost,
           obStore, obKitchen, obBar,
           obStore, obKitchen, obBar,
           randomUUID());

    // Log opening balance stock movements
    const id = info.lastInsertRowid;
    if (obStore > 0)   db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, notes) VALUES (?,?,?,?,?)').run(id, 'store',   'opening_balance', obStore,   'Opening balance');
    if (obKitchen > 0) db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, notes) VALUES (?,?,?,?,?)').run(id, 'kitchen', 'opening_balance', obKitchen, 'Opening balance');
    if (obBar > 0)     db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, notes) VALUES (?,?,?,?,?)').run(id, 'bar',     'opening_balance', obBar,     'Opening balance');

    res.status(201).json({ id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Bulk delete must come before /:id to avoid being matched as id='bulk-imported'
router.delete('/bulk-imported', auth, (req, res) => {
  try {
    const targets = db.prepare(`
      SELECT id FROM ingredients
      WHERE imported_at IS NOT NULL AND deleted_at IS NULL
    `).all();

    let deleted = 0;
    db.transaction(() => {
      for (const ing of targets) {
        db.prepare(`
          UPDATE ingredients
          SET deleted_at = datetime('now'), synced = 0, updated_at = datetime('now')
          WHERE id = ?
        `).run(ing.id);
        deleted++;
      }
    })();

    res.json({ deleted });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', auth, (req, res) => {
  try {
    const { name, category_id, unit, reorder_level, status,
            opening_cost_price,
            opening_balance_store, opening_balance_kitchen, opening_balance_bar } = req.body;

    const cur = db.prepare('SELECT * FROM ingredients WHERE id=?').get(req.params.id);
    if (!cur) return res.status(404).json({ error: 'Ingredient not found' });

    const categorySyncId = category_id
      ? (db.prepare('SELECT sync_id FROM ingredient_categories WHERE id = ?').get(category_id)?.sync_id || null)
      : null;

    // Field semantics:
    //   undefined  → field wasn't in payload, keep current value
    //   "" or NaN  → user cleared the input, treat as 0 (intentional clear)
    //   "0" / "5"  → use that number
    const num = (v, fallback) => {
      if (v === undefined || v === null) return fallback;
      const n = parseFloat(v);
      return isNaN(n) ? 0 : n;
    };
    const newAvgCost   = num(opening_cost_price,      cur.avg_cost);
    const newOBStore   = num(opening_balance_store,   cur.opening_balance_store);
    const newOBKitchen = num(opening_balance_kitchen, cur.opening_balance_kitchen);
    const newOBBar     = num(opening_balance_bar,     cur.opening_balance_bar);

    const dStore   = newOBStore   - (cur.opening_balance_store   || 0);
    const dKitchen = newOBKitchen - (cur.opening_balance_kitchen || 0);
    const dBar     = newOBBar     - (cur.opening_balance_bar     || 0);

    db.prepare(`
      UPDATE ingredients SET
        name=?, category_id=?, category_sync_id=?, unit=?, reorder_level=?, status=?,
        avg_cost=?,
        opening_balance_store=?, opening_balance_kitchen=?, opening_balance_bar=?,
        store_stock = store_stock + ?, kitchen_stock = kitchen_stock + ?, bar_stock = bar_stock + ?,
        synced=0, updated_at=datetime('now')
      WHERE id=?
    `).run(
      name, category_id || null, categorySyncId, unit, parseFloat(reorder_level || 0), status || 'Active',
      newAvgCost,
      newOBStore, newOBKitchen, newOBBar,
      dStore, dKitchen, dBar,
      req.params.id
    );

    const id = parseInt(req.params.id, 10);
    if (dStore   !== 0) db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, notes) VALUES (?,?,?,?,?)').run(id, 'store',   'adjustment', dStore,   'Opening balance edit');
    if (dKitchen !== 0) db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, notes) VALUES (?,?,?,?,?)').run(id, 'kitchen', 'adjustment', dKitchen, 'Opening balance edit');
    if (dBar     !== 0) db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, notes) VALUES (?,?,?,?,?)').run(id, 'bar',     'adjustment', dBar,     'Opening balance edit');

    res.json({ message: 'Updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', auth, (req, res) => {
  try {
    db.prepare("UPDATE ingredients SET deleted_at=datetime('now') WHERE id=?").run(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

const VALID_UNITS = ['kg','g','L','ml','pcs','bottle','box','bag','bunch'];

router.post('/import', auth, (req, res) => {
  try {
    const { rows } = req.body;
    if (!Array.isArray(rows)) return res.status(400).json({ error: 'rows array required' });

    const skipped = [];
    let inserted = 0;
    const seen = new Set();

    db.transaction(() => {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowNum = i + 2; // header is row 1, first data row is row 2
        const name = (row.name || '').trim();

        if (!name) { skipped.push({ row: rowNum, name: '', reason: 'Name is required', original: row }); continue; }

        const key = name.toLowerCase();
        if (seen.has(key)) { skipped.push({ row: rowNum, name, reason: 'Duplicate in CSV', original: row }); continue; }
        seen.add(key);

        const exists = db.prepare('SELECT id FROM ingredients WHERE LOWER(name) = LOWER(?) AND deleted_at IS NULL').get(name);
        if (exists) { skipped.push({ row: rowNum, name, reason: 'Already exists', original: row }); continue; }

        let categoryId = null, categorySyncId = null;
        const categoryName = (row.category || '').trim();
        if (categoryName) {
          const cat = db.prepare('SELECT id, sync_id FROM ingredient_categories WHERE LOWER(name) = LOWER(?) AND deleted_at IS NULL').get(categoryName);
          if (!cat) { skipped.push({ row: rowNum, name, reason: `Category "${categoryName}" not found`, original: row }); continue; }
          categoryId = cat.id;
          categorySyncId = cat.sync_id;
        }

        const unit = (row.unit || 'kg').trim();
        if (!VALID_UNITS.includes(unit)) {
          skipped.push({ row: rowNum, name, reason: `Unit "${unit}" not valid (use ${VALID_UNITS.join(', ')})`, original: row });
          continue;
        }

        const reorder   = parseFloat(row.reorder_level         || 0) || 0;
        const cost      = parseFloat(row.opening_cost_price    || 0) || 0;
        const obStore   = parseFloat(row.opening_balance_store || 0) || 0;
        const obKitchen = parseFloat(row.opening_balance_kitchen || 0) || 0;
        const obBar     = parseFloat(row.opening_balance_bar   || 0) || 0;
        const status    = (row.status || 'Active').trim();

        const info = db.prepare(`
          INSERT INTO ingredients (name, category_id, category_sync_id, unit, reorder_level, status,
            avg_cost,
            opening_balance_store, opening_balance_kitchen, opening_balance_bar,
            store_stock, kitchen_stock, bar_stock, sync_id, imported_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))
        `).run(name, categoryId, categorySyncId, unit, reorder, status,
               cost,
               obStore, obKitchen, obBar,
               obStore, obKitchen, obBar,
               randomUUID());

        const id = info.lastInsertRowid;
        if (obStore   > 0) db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, notes) VALUES (?,?,?,?,?)').run(id, 'store',   'opening_balance', obStore,   'Opening balance (CSV import)');
        if (obKitchen > 0) db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, notes) VALUES (?,?,?,?,?)').run(id, 'kitchen', 'opening_balance', obKitchen, 'Opening balance (CSV import)');
        if (obBar     > 0) db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, notes) VALUES (?,?,?,?,?)').run(id, 'bar',     'opening_balance', obBar,     'Opening balance (CSV import)');

        inserted++;
      }
    })();

    res.json({ inserted, skipped });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
