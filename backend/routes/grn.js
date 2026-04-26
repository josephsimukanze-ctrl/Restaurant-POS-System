const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT g.*, s.name as supplier_name
      FROM grn g LEFT JOIN suppliers s ON s.id = g.supplier_id
      ORDER BY g.created_at DESC
    `).all();
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', auth, (req, res) => {
  try {
    const grn = db.prepare('SELECT * FROM grn WHERE id=?').get(req.params.id);
    if (!grn) return res.status(404).json({ error: 'Not found' });
    const items = db.prepare(`
      SELECT gi.*, i.name as ingredient_name, i.unit
      FROM grn_items gi JOIN ingredients i ON i.id = gi.ingredient_id
      WHERE gi.grn_id=?
    `).all(grn.id);
    res.json({ ...grn, items });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const { supplier_id, date, payment_type, notes, items } = req.body;

    db.transaction(() => {
      const totalAmount = items.reduce((sum, i) => sum + parseFloat(i.total_cost || 0), 0);
      const grnNumber = 'GRN-' + Date.now();

      const grnInfo = db.prepare(`
        INSERT INTO grn (grn_number, supplier_id, date, total_amount, payment_type, notes, created_by, sync_id)
        VALUES (?,?,?,?,?,?,?,?)
      `).run(grnNumber, supplier_id || null, date, totalAmount, payment_type || 'cash', notes || '', req.user.id, randomUUID());

      const grnId = grnInfo.lastInsertRowid;

      for (const item of items) {
        const qty       = parseFloat(item.qty || 0);
        const unitCost  = parseFloat(item.unit_cost || 0);
        const totalCost = parseFloat(item.total_cost || qty * unitCost);

        db.prepare('INSERT INTO grn_items (grn_id, ingredient_id, qty, unit_cost, total_cost, sync_id) VALUES (?,?,?,?,?,?)').run(grnId, item.ingredient_id, qty, unitCost, totalCost, randomUUID());

        // Update store stock + recalculate avg cost
        const ing = db.prepare('SELECT * FROM ingredients WHERE id=?').get(item.ingredient_id);
        const newStock   = (ing.store_stock || 0) + qty;
        const oldValue   = (ing.avg_cost || 0) * (ing.store_stock || 0);
        const newValue   = oldValue + totalCost;
        const newAvgCost = newStock > 0 ? newValue / newStock : unitCost;

        db.prepare("UPDATE ingredients SET store_stock=?, avg_cost=?, updated_at=datetime('now') WHERE id=?").run(newStock, newAvgCost, item.ingredient_id);
        db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, reference_id, reference_type) VALUES (?,?,?,?,?,?)').run(item.ingredient_id, 'store', 'grn', qty, grnId, 'grn');
      }

      // Create AP if credit
      if (payment_type === 'credit' && supplier_id) {
        db.prepare(`
          INSERT INTO account_payables (grn_id, supplier_id, amount, paid_amount, balance, status)
          VALUES (?,?,?,0,?,'unpaid')
        `).run(grnId, supplier_id, totalAmount, totalAmount);
        db.prepare("UPDATE suppliers SET outstanding = outstanding + ?, updated_at=datetime('now') WHERE id=?").run(totalAmount, supplier_id);
      }
    })();

    res.status(201).json({ message: 'GRN posted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
