const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

// GET all GRNs with optional date filter (defaults to today)
router.get('/', auth, (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const from  = req.query.from || today;
    const to    = req.query.to   || today;
    const rows  = db.prepare(`
      SELECT g.*, s.name as supplier_name,
             ap.id as ap_id, ap.paid_amount, ap.balance, ap.status as ap_status
      FROM grn g
      LEFT JOIN suppliers s ON s.id = g.supplier_id
      LEFT JOIN account_payables ap ON ap.grn_id = g.id
      WHERE g.date BETWEEN ? AND ?
      ORDER BY g.date DESC, g.created_at DESC
    `).all(from, to);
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
    const { supplier_id, date, notes, items } = req.body;

    db.transaction(() => {
      const totalAmount = items.reduce((sum, i) => sum + parseFloat(i.total_cost || 0), 0);
      const grnNumber   = 'GRN-' + Date.now();

      const grnInfo = db.prepare(`
        INSERT INTO grn (grn_number, supplier_id, date, total_amount, notes, created_by, sync_id)
        VALUES (?,?,?,?,?,?,?)
      `).run(grnNumber, supplier_id || null, date, totalAmount, notes || '', req.user.id, randomUUID());

      const grnId = grnInfo.lastInsertRowid;

      for (const item of items) {
        const qty       = parseFloat(item.qty || 0);
        const unitCost  = parseFloat(item.unit_cost || 0);
        const totalCost = parseFloat(item.total_cost || qty * unitCost);

        db.prepare('INSERT INTO grn_items (grn_id, ingredient_id, qty, unit_cost, total_cost, sync_id) VALUES (?,?,?,?,?,?)').run(grnId, item.ingredient_id, qty, unitCost, totalCost, randomUUID());

        const ing        = db.prepare('SELECT * FROM ingredients WHERE id=?').get(item.ingredient_id);
        const newStock   = (ing.store_stock || 0) + qty;
        const oldValue   = (ing.avg_cost || 0) * (ing.store_stock || 0);
        const newAvgCost = newStock > 0 ? (oldValue + totalCost) / newStock : unitCost;

        db.prepare("UPDATE ingredients SET store_stock=?, avg_cost=?, updated_at=datetime('now') WHERE id=?").run(newStock, newAvgCost, item.ingredient_id);
        db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, reference_id, reference_type) VALUES (?,?,?,?,?,?)').run(item.ingredient_id, 'store', 'grn', qty, grnId, 'grn');
      }

      if (supplier_id) {
        db.prepare(`INSERT INTO account_payables (grn_id, supplier_id, amount, paid_amount, balance, status) VALUES (?,?,?,0,?,'unpaid')`).run(grnId, supplier_id, totalAmount, totalAmount);
        db.prepare("UPDATE suppliers SET outstanding = outstanding + ?, updated_at=datetime('now') WHERE id=?").run(totalAmount, supplier_id);
      }
    })();

    res.status(201).json({ message: 'GRN posted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Edit GRN — full edit (header + items)
// If AP has payments, only header can change. If no payments, items can be changed too.
router.put('/:id', auth, (req, res) => {
  try {
    const { supplier_id, date, notes, items } = req.body;
    const grn = db.prepare('SELECT * FROM grn WHERE id=?').get(req.params.id);
    if (!grn) return res.status(404).json({ error: 'GRN not found' });

    const ap       = db.prepare('SELECT * FROM account_payables WHERE grn_id=?').get(req.params.id);
    const hasPaid  = ap && parseFloat(ap.paid_amount || 0) > 0;

    db.transaction(() => {
      // Always update header
      db.prepare("UPDATE grn SET supplier_id=?, date=?, notes=?, updated_at=datetime('now') WHERE id=?")
        .run(supplier_id || null, date, notes || '', req.params.id);

      // If supplier changed, move AP and supplier outstanding
      if (supplier_id && supplier_id != grn.supplier_id && ap) {
        const remaining = parseFloat(ap.balance || 0);
        if (grn.supplier_id && remaining > 0) db.prepare("UPDATE suppliers SET outstanding = MAX(0, outstanding - ?), updated_at=datetime('now') WHERE id=?").run(remaining, grn.supplier_id);
        db.prepare("UPDATE account_payables SET supplier_id=?, updated_at=datetime('now') WHERE id=?").run(supplier_id, ap.id);
        if (remaining > 0) db.prepare("UPDATE suppliers SET outstanding = outstanding + ?, updated_at=datetime('now') WHERE id=?").run(remaining, supplier_id);
      }

      // Update items only if no payments have been made
      if (!hasPaid && items && items.length > 0) {
        // Reverse old stock
        const oldItems = db.prepare('SELECT * FROM grn_items WHERE grn_id=?').all(req.params.id);
        for (const old of oldItems) {
          db.prepare("UPDATE ingredients SET store_stock = MAX(0, store_stock - ?), updated_at=datetime('now') WHERE id=?").run(parseFloat(old.qty), old.ingredient_id);
        }
        db.prepare("DELETE FROM stock_movements WHERE reference_id=? AND reference_type='grn'").run(req.params.id);
        db.prepare('DELETE FROM grn_items WHERE grn_id=?').run(req.params.id);

        // Apply new items
        let newTotal = 0;
        for (const item of items) {
          const qty       = parseFloat(item.qty || 0);
          const unitCost  = parseFloat(item.unit_cost || 0);
          const totalCost = parseFloat((qty * unitCost).toFixed(4));
          newTotal += totalCost;
          db.prepare('INSERT INTO grn_items (grn_id, ingredient_id, qty, unit_cost, total_cost, sync_id) VALUES (?,?,?,?,?,?)').run(req.params.id, item.ingredient_id, qty, unitCost, totalCost, randomUUID());
          const ing        = db.prepare('SELECT * FROM ingredients WHERE id=?').get(item.ingredient_id);
          const newStock   = (ing.store_stock || 0) + qty;
          const newAvgCost = newStock > 0 ? ((ing.avg_cost || 0) * (ing.store_stock || 0) + totalCost) / newStock : unitCost;
          db.prepare("UPDATE ingredients SET store_stock=?, avg_cost=?, updated_at=datetime('now') WHERE id=?").run(newStock, newAvgCost, item.ingredient_id);
          db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, reference_id, reference_type) VALUES (?,?,?,?,?,?)').run(item.ingredient_id, 'store', 'grn', qty, req.params.id, 'grn');
        }

        db.prepare("UPDATE grn SET total_amount=?, updated_at=datetime('now') WHERE id=?").run(newTotal, req.params.id);
        if (ap) {
          const newBalance = newTotal - parseFloat(ap.paid_amount || 0);
          const status = newBalance <= 0.001 ? 'paid' : parseFloat(ap.paid_amount || 0) > 0 ? 'partial' : 'unpaid';
          db.prepare("UPDATE account_payables SET amount=?, balance=?, status=?, updated_at=datetime('now') WHERE id=?").run(newTotal, Math.max(0, newBalance), status, ap.id);
          if (grn.supplier_id) {
            const diff = newTotal - parseFloat(grn.total_amount);
            if (diff !== 0) db.prepare("UPDATE suppliers SET outstanding = outstanding + ?, updated_at=datetime('now') WHERE id=?").run(diff, grn.supplier_id);
          }
        }
      }
    })();

    res.json({ message: 'GRN updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Delete GRN — blocked if AP has any payments
router.delete('/:id', auth, (req, res) => {
  try {
    const grn = db.prepare('SELECT * FROM grn WHERE id=?').get(req.params.id);
    if (!grn) return res.status(404).json({ error: 'GRN not found' });

    const ap = db.prepare('SELECT * FROM account_payables WHERE grn_id=?').get(req.params.id);
    if (ap && parseFloat(ap.paid_amount || 0) > 0) {
      return res.status(400).json({ error: `Cannot delete — payments of $${parseFloat(ap.paid_amount).toFixed(2)} have been recorded against this GRN.` });
    }

    db.transaction(() => {
      const items = db.prepare('SELECT * FROM grn_items WHERE grn_id=?').all(req.params.id);

      // Reverse stock
      for (const item of items) {
        const qty = parseFloat(item.qty || 0);
        db.prepare("UPDATE ingredients SET store_stock = MAX(0, store_stock - ?), updated_at=datetime('now') WHERE id=?").run(qty, item.ingredient_id);
      }

      db.prepare("DELETE FROM stock_movements WHERE reference_id=? AND reference_type='grn'").run(req.params.id);

      if (ap) {
        db.prepare('DELETE FROM ap_payments WHERE ap_id=?').run(ap.id);
        if (grn.supplier_id) db.prepare("UPDATE suppliers SET outstanding = MAX(0, outstanding - ?), updated_at=datetime('now') WHERE id=?").run(grn.total_amount, grn.supplier_id);
        db.prepare('DELETE FROM account_payables WHERE id=?').run(ap.id);
      }

      db.prepare('DELETE FROM grn_items WHERE grn_id=?').run(req.params.id);
      db.prepare('DELETE FROM grn WHERE id=?').run(req.params.id);
    })();

    res.json({ message: 'GRN deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Pay directly from GRN
router.post('/:id/pay', auth, (req, res) => {
  try {
    const { amount, payment_date, notes } = req.body;
    const paid = parseFloat(amount);

    const grn = db.prepare('SELECT * FROM grn WHERE id=?').get(req.params.id);
    if (!grn) return res.status(404).json({ error: 'GRN not found' });

    const ap = db.prepare('SELECT * FROM account_payables WHERE grn_id=?').get(req.params.id);
    if (!ap)             return res.status(404).json({ error: 'No AP found for this GRN' });
    if (ap.status === 'paid') return res.status(400).json({ error: 'Already fully paid' });

    db.transaction(() => {
      db.prepare('INSERT INTO ap_payments (ap_id, amount, payment_date, notes, created_by, sync_id) VALUES (?,?,?,?,?,?)').run(ap.id, paid, payment_date || new Date().toISOString().slice(0,10), notes || '', req.user.id, randomUUID());

      const newPaid    = (ap.paid_amount || 0) + paid;
      const newBalance = ap.amount - newPaid;
      const status     = newBalance <= 0 ? 'paid' : 'partial';

      db.prepare("UPDATE account_payables SET paid_amount=?, balance=?, status=?, updated_at=datetime('now') WHERE id=?").run(newPaid, Math.max(0, newBalance), status, ap.id);
      db.prepare("UPDATE suppliers SET outstanding = outstanding - ?, updated_at=datetime('now') WHERE id=?").run(paid, ap.supplier_id);
    })();

    res.json({ message: 'Payment recorded' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
