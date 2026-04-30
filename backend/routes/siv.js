const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

// GET all SIVs with optional date filter (defaults to today)
router.get('/', auth, (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const from  = req.query.from || today;
    const to    = req.query.to   || today;
    const rows  = db.prepare(`
      SELECT * FROM siv
      WHERE date BETWEEN ? AND ?
      ORDER BY date DESC, created_at DESC
    `).all(from, to);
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
    if (!['kitchen', 'bar'].includes(to_location)) return res.status(400).json({ error: 'to_location must be kitchen or bar' });

    db.transaction(() => {
      const sivNumber = 'SIV-' + Date.now();
      const sivInfo   = db.prepare(`
        INSERT INTO siv (siv_number, from_location, to_location, date, notes, created_by, sync_id)
        VALUES (?,?,?,?,?,?,?)
      `).run(sivNumber, 'store', to_location, date, notes || '', req.user.id, randomUUID());

      const sivId = sivInfo.lastInsertRowid;

      for (const item of items) {
        const qty        = parseFloat(item.qty || 0);
        const stockField = to_location + '_stock';
        db.prepare('INSERT INTO siv_items (siv_id, ingredient_id, qty, sync_id) VALUES (?,?,?,?)').run(sivId, item.ingredient_id, qty, randomUUID());
        db.prepare(`UPDATE ingredients SET store_stock = store_stock - ?, ${stockField} = ${stockField} + ?, updated_at=datetime('now') WHERE id=?`).run(qty, qty, item.ingredient_id);
        db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, reference_id, reference_type) VALUES (?,?,?,?,?,?)').run(item.ingredient_id, 'store',      'siv_out', -qty, sivId, 'siv');
        db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, reference_id, reference_type) VALUES (?,?,?,?,?,?)').run(item.ingredient_id, to_location, 'siv_in',  qty,  sivId, 'siv');
      }
    })();

    res.status(201).json({ message: 'SIV posted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Edit SIV — full edit (header + items)
router.put('/:id', auth, (req, res) => {
  try {
    const { date, notes, to_location, items } = req.body;
    const siv = db.prepare('SELECT * FROM siv WHERE id=?').get(req.params.id);
    if (!siv) return res.status(404).json({ error: 'SIV not found' });

    db.transaction(() => {
      // If items provided, reverse old and apply new
      if (items && items.length > 0) {
        const oldItems   = db.prepare('SELECT * FROM siv_items WHERE siv_id=?').all(req.params.id);
        const oldField   = siv.to_location + '_stock';
        // Reverse old movements
        for (const old of oldItems) {
          const qty = parseFloat(old.qty);
          db.prepare(`UPDATE ingredients SET store_stock = store_stock + ?, ${oldField} = MAX(0, ${oldField} - ?), updated_at=datetime('now') WHERE id=?`).run(qty, qty, old.ingredient_id);
        }
        db.prepare("DELETE FROM stock_movements WHERE reference_id=? AND reference_type='siv'").run(req.params.id);
        db.prepare('DELETE FROM siv_items WHERE siv_id=?').run(req.params.id);

        const dest = to_location || siv.to_location;
        const destField = dest + '_stock';
        for (const item of items) {
          const qty = parseFloat(item.qty || 0);
          db.prepare('INSERT INTO siv_items (siv_id, ingredient_id, qty, sync_id) VALUES (?,?,?,?)').run(req.params.id, item.ingredient_id, qty, randomUUID());
          db.prepare(`UPDATE ingredients SET store_stock = store_stock - ?, ${destField} = ${destField} + ?, updated_at=datetime('now') WHERE id=?`).run(qty, qty, item.ingredient_id);
          db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, reference_id, reference_type) VALUES (?,?,?,?,?,?)').run(item.ingredient_id, 'store', 'siv_out', -qty, req.params.id, 'siv');
          db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, reference_id, reference_type) VALUES (?,?,?,?,?,?)').run(item.ingredient_id, dest, 'siv_in', qty, req.params.id, 'siv');
        }
        db.prepare("UPDATE siv SET date=?, notes=?, to_location=?, updated_at=datetime('now') WHERE id=?").run(date, notes || '', dest, req.params.id);
      } else {
        db.prepare("UPDATE siv SET date=?, notes=?, updated_at=datetime('now') WHERE id=?").run(date, notes || '', req.params.id);
      }
    })();

    res.json({ message: 'SIV updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Delete SIV — reverse all stock movements
router.delete('/:id', auth, (req, res) => {
  try {
    const siv = db.prepare('SELECT * FROM siv WHERE id=?').get(req.params.id);
    if (!siv) return res.status(404).json({ error: 'SIV not found' });

    db.transaction(() => {
      const items      = db.prepare('SELECT * FROM siv_items WHERE siv_id=?').all(req.params.id);
      const stockField = siv.to_location + '_stock';

      for (const item of items) {
        const qty = parseFloat(item.qty || 0);
        db.prepare(`UPDATE ingredients SET store_stock = store_stock + ?, ${stockField} = MAX(0, ${stockField} - ?), updated_at=datetime('now') WHERE id=?`).run(qty, qty, item.ingredient_id);
      }

      db.prepare("DELETE FROM stock_movements WHERE reference_id=? AND reference_type='siv'").run(req.params.id);
      db.prepare('DELETE FROM siv_items WHERE siv_id=?').run(req.params.id);
      db.prepare('DELETE FROM siv WHERE id=?').run(req.params.id);
    })();

    res.json({ message: 'SIV deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
