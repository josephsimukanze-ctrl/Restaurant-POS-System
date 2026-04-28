const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

router.get('/', auth, (req, res) => {
  try {
    const { location } = req.query;
    let sql = `
      SELECT i.*, ic.name as category_name
      FROM ingredients i LEFT JOIN ingredient_categories ic ON ic.id = i.category_id
      WHERE i.deleted_at IS NULL
    `;
    const params = [];

    // Filter by stock quantity in the given location, not by primary location
    if (location === 'store')   { sql += ' AND i.store_stock > 0';   }
    if (location === 'kitchen') { sql += ' AND i.kitchen_stock > 0'; }
    if (location === 'bar')     { sql += ' AND i.bar_stock > 0';     }

    sql += ' ORDER BY i.name';
    res.json(db.prepare(sql).all(...params));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Stock movements for an ingredient
router.get('/:id/movements', auth, (req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM stock_movements WHERE ingredient_id=? ORDER BY created_at DESC LIMIT 100').all(req.params.id);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
