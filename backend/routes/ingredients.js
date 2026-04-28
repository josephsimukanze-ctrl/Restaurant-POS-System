const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT i.*, ic.name as category_name
      FROM ingredients i
      LEFT JOIN ingredient_categories ic ON ic.id = i.category_id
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

    const info = db.prepare(`
      INSERT INTO ingredients (name, category_id, unit, location, reorder_level,
        avg_cost,
        opening_balance_store, opening_balance_kitchen, opening_balance_bar,
        store_stock, kitchen_stock, bar_stock, sync_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(name, category_id || null, unit || 'kg', location || 'store',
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

router.put('/:id', auth, (req, res) => {
  try {
    const { name, category_id, unit, location, reorder_level, status } = req.body;
    db.prepare(`
      UPDATE ingredients SET name=?, category_id=?, unit=?, location=?, reorder_level=?, status=?, updated_at=datetime('now')
      WHERE id=?
    `).run(name, category_id || null, unit, location, parseFloat(reorder_level || 0), status || 'Active', req.params.id);
    res.json({ message: 'Updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', auth, (req, res) => {
  try {
    db.prepare("UPDATE ingredients SET deleted_at=datetime('now') WHERE id=?").run(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
