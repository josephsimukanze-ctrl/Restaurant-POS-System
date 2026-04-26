const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

router.get('/', auth, (req, res) => {
  try {
    res.json(db.prepare('SELECT * FROM stock_counts ORDER BY created_at DESC').all());
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const { location, count_date, items } = req.body;

    db.transaction(() => {
      const info = db.prepare(
        'INSERT INTO stock_counts (count_date, location, status, created_by) VALUES (?,?,?,?)'
      ).run(count_date || new Date().toISOString().slice(0,10), location, 'posted', req.user.id);
      const countId = info.lastInsertRowid;

      for (const item of (items || [])) {
        const stockField = location + '_stock';
        const ing = db.prepare('SELECT * FROM ingredients WHERE id=?').get(item.ingredient_id);
        const systemQty   = ing ? (ing[stockField] || 0) : 0;
        const physicalQty = parseFloat(item.physical_qty || 0);
        const variance    = physicalQty - systemQty;

        db.prepare('INSERT INTO stock_count_items (count_id, ingredient_id, system_qty, physical_qty, variance) VALUES (?,?,?,?,?)').run(countId, item.ingredient_id, systemQty, physicalQty, variance);

        // Adjust stock to physical count
        db.prepare(`UPDATE ingredients SET ${stockField}=?, updated_at=datetime('now') WHERE id=?`).run(physicalQty, item.ingredient_id);
        if (variance !== 0) {
          db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, reference_id, reference_type, notes) VALUES (?,?,?,?,?,?,?)').run(item.ingredient_id, location, 'adjustment', variance, countId, 'stock_count', 'Physical count adjustment');
        }
      }
    })();

    res.status(201).json({ message: 'Stock count posted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
