const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM siv ORDER BY created_at DESC').all();
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', auth, (req, res) => {
  try {
    const siv = db.prepare('SELECT * FROM siv WHERE id=?').get(req.params.id);
    if (!siv) return res.status(404).json({ error: 'Not found' });
    const items = db.prepare(`
      SELECT si.*, i.name as ingredient_name, i.unit
      FROM siv_items si JOIN ingredients i ON i.id = si.ingredient_id
      WHERE si.siv_id=?
    `).all(siv.id);
    res.json({ ...siv, items });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const { to_location, date, notes, items } = req.body;

    if (!['kitchen', 'bar'].includes(to_location)) {
      return res.status(400).json({ error: 'to_location must be kitchen or bar' });
    }

    db.transaction(() => {
      const sivNumber = 'SIV-' + Date.now();
      const sivInfo = db.prepare(`
        INSERT INTO siv (siv_number, from_location, to_location, date, notes, created_by, sync_id)
        VALUES (?,?,?,?,?,?,?)
      `).run(sivNumber, 'store', to_location, date, notes || '', req.user.id, randomUUID());

      const sivId = sivInfo.lastInsertRowid;

      for (const item of items) {
        const qty = parseFloat(item.qty || 0);
        db.prepare('INSERT INTO siv_items (siv_id, ingredient_id, qty, sync_id) VALUES (?,?,?,?)').run(sivId, item.ingredient_id, qty, randomUUID());

        // Deduct from store, add to kitchen/bar
        const stockField = to_location + '_stock';
        db.prepare(`UPDATE ingredients SET store_stock = store_stock - ?, ${stockField} = ${stockField} + ?, updated_at=datetime('now') WHERE id=?`).run(qty, qty, item.ingredient_id);

        db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, reference_id, reference_type) VALUES (?,?,?,?,?,?)').run(item.ingredient_id, 'store',       'siv_out', -qty, sivId, 'siv');
        db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, reference_id, reference_type) VALUES (?,?,?,?,?,?)').run(item.ingredient_id, to_location,  'siv_in',  qty,  sivId, 'siv');
      }
    })();

    res.status(201).json({ message: 'SIV posted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
