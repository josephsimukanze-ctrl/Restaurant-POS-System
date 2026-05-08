const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

const FIFO_SQL = (extraWhere, params) => `
  WITH supplier_paid AS (
    SELECT supplier_id, COALESCE(SUM(amount), 0) AS total_paid
    FROM ap_supplier_payments GROUP BY supplier_id
  ),
  grn_cumulative AS (
    SELECT g.*,
           SUM(g.total_amount) OVER (
             PARTITION BY g.supplier_id
             ORDER BY g.date ASC, g.id ASC
             ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
           ) AS cumulative_amount
    FROM grn g
  ),
  grn_with_avail AS (
    SELECT gc.*, s.name AS supplier_name,
           COALESCE(sp.total_paid, 0) AS supplier_total_paid,
           COALESCE(sp.total_paid, 0) - (gc.cumulative_amount - gc.total_amount) AS available_for_grn
    FROM grn_cumulative gc
    LEFT JOIN suppliers s ON s.id = gc.supplier_id
    LEFT JOIN supplier_paid sp ON sp.supplier_id = gc.supplier_id
  )
  SELECT gwa.*,
    CASE WHEN gwa.available_for_grn <= 0 THEN 0
         WHEN gwa.available_for_grn >= gwa.total_amount THEN gwa.total_amount
         ELSE gwa.available_for_grn END AS amount_paid_on_grn,
    gwa.total_amount - CASE
         WHEN gwa.available_for_grn <= 0 THEN 0
         WHEN gwa.available_for_grn >= gwa.total_amount THEN gwa.total_amount
         ELSE gwa.available_for_grn END AS balance_on_grn,
    CASE WHEN gwa.supplier_total_paid >= gwa.cumulative_amount THEN 'Paid'
         WHEN gwa.supplier_total_paid > gwa.cumulative_amount - gwa.total_amount THEN 'Partially Paid'
         ELSE 'Not Paid' END AS payment_status
  FROM grn_with_avail gwa
  ${extraWhere}
  ORDER BY gwa.date DESC, gwa.created_at DESC
`;

// GET all GRNs with optional date filter (defaults to today)
router.get('/', auth, (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const from  = req.query.from || today;
    const to    = req.query.to   || today;
    const rows  = db.prepare(FIFO_SQL('WHERE gwa.date BETWEEN ? AND ?')).all(from, to);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', auth, (req, res) => {
  try {
    const grn = db.prepare(FIFO_SQL('WHERE gwa.id = ?')).get(req.params.id);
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
      const grnNumber = require('../config/numberGen').generateNumber('GRN', 'grn');

      const grnSyncId = randomUUID();
      const grnInfo = db.prepare(`
        INSERT INTO grn (grn_number, supplier_id, date, total_amount, notes, created_by, sync_id, synced)
        VALUES (?,?,?,?,?,?,?,0)
      `).run(grnNumber, supplier_id || null, date, totalAmount, notes || '', req.user.id, grnSyncId);

      const grnId = grnInfo.lastInsertRowid;
      const ingSyncStmt = db.prepare('SELECT sync_id FROM ingredients WHERE id = ?');

      for (const item of items) {
        const qty       = parseFloat(item.qty || 0);
        const unitCost  = parseFloat(item.unit_cost || 0);
        const totalCost = parseFloat(item.total_cost || qty * unitCost);
        const ingSyncId = ingSyncStmt.get(item.ingredient_id)?.sync_id || null;

        db.prepare(`
          INSERT INTO grn_items (grn_id, grn_sync_id, ingredient_id, ingredient_sync_id, qty, unit_cost, total_cost, sync_id, synced)
          VALUES (?,?,?,?,?,?,?,?,0)
        `).run(grnId, grnSyncId, item.ingredient_id, ingSyncId, qty, unitCost, totalCost, randomUUID());

        const ing        = db.prepare('SELECT * FROM ingredients WHERE id=?').get(item.ingredient_id);
        const newStock   = (ing.store_stock || 0) + qty;
        const oldValue   = (ing.avg_cost || 0) * (ing.store_stock || 0);
        const newAvgCost = newStock > 0 ? (oldValue + totalCost) / newStock : unitCost;

        db.prepare("UPDATE ingredients SET store_stock=?, avg_cost=?, synced=0, updated_at=datetime('now') WHERE id=?").run(newStock, newAvgCost, item.ingredient_id);
        db.prepare(`
          INSERT INTO stock_movements (ingredient_id, ingredient_sync_id, location, movement_type, qty, reference_id, reference_sync_id, reference_type, sync_id, synced)
          VALUES (?,?,?,?,?,?,?,?,?,0)
        `).run(item.ingredient_id, ingSyncId, 'store', 'grn', qty, grnId, grnSyncId, 'grn', randomUUID());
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

    const ap = db.prepare('SELECT * FROM account_payables WHERE grn_id=?').get(req.params.id);

    db.transaction(() => {
      // Always update header
      db.prepare("UPDATE grn SET supplier_id=?, date=?, notes=? WHERE id=?")
        .run(supplier_id || null, date, notes || '', req.params.id);

      // If supplier changed, update AP record
      if (supplier_id && supplier_id != grn.supplier_id && ap) {
        db.prepare("UPDATE account_payables SET supplier_id=? WHERE id=?").run(supplier_id, ap.id);
      }

      // Always allow item editing
      if (items && items.length > 0) {
        // Reverse old stock
        const oldItems = db.prepare('SELECT * FROM grn_items WHERE grn_id=?').all(req.params.id);
        for (const old of oldItems) {
          db.prepare("UPDATE ingredients SET store_stock = MAX(0, store_stock - ?), updated_at=datetime('now') WHERE id=?").run(parseFloat(old.qty), old.ingredient_id);
        }
        db.prepare("DELETE FROM stock_movements WHERE reference_id=? AND reference_type='grn'").run(req.params.id);
        db.prepare('DELETE FROM grn_items WHERE grn_id=?').run(req.params.id);

        // Apply new items
        let newTotal = 0;
        const grnSyncId = grn.sync_id || null;
        const ingSyncStmt = db.prepare('SELECT sync_id FROM ingredients WHERE id = ?');
        for (const item of items) {
          const qty       = parseFloat(item.qty || 0);
          const unitCost  = parseFloat(item.unit_cost || 0);
          const totalCost = parseFloat((qty * unitCost).toFixed(4));
          newTotal += totalCost;
          const ingSyncId = ingSyncStmt.get(item.ingredient_id)?.sync_id || null;
          db.prepare(`
            INSERT INTO grn_items (grn_id, grn_sync_id, ingredient_id, ingredient_sync_id, qty, unit_cost, total_cost, sync_id, synced)
            VALUES (?,?,?,?,?,?,?,?,0)
          `).run(req.params.id, grnSyncId, item.ingredient_id, ingSyncId, qty, unitCost, totalCost, randomUUID());
          const ing        = db.prepare('SELECT * FROM ingredients WHERE id=?').get(item.ingredient_id);
          const newStock   = (ing.store_stock || 0) + qty;
          const newAvgCost = newStock > 0 ? ((ing.avg_cost || 0) * (ing.store_stock || 0) + totalCost) / newStock : unitCost;
          db.prepare("UPDATE ingredients SET store_stock=?, avg_cost=?, synced=0, updated_at=datetime('now') WHERE id=?").run(newStock, newAvgCost, item.ingredient_id);
          db.prepare(`
            INSERT INTO stock_movements (ingredient_id, ingredient_sync_id, location, movement_type, qty, reference_id, reference_sync_id, reference_type, sync_id, synced)
            VALUES (?,?,?,?,?,?,?,?,?,0)
          `).run(item.ingredient_id, ingSyncId, 'store', 'grn', qty, req.params.id, grnSyncId, 'grn', randomUUID());
        }

        db.prepare("UPDATE grn SET total_amount=?, synced=0 WHERE id=?").run(newTotal, req.params.id);
        if (ap) {
          db.prepare("UPDATE account_payables SET amount=?, balance=? WHERE id=?")
            .run(newTotal, Math.max(0, newTotal - parseFloat(ap.paid_amount || 0)), ap.id);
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
    if (!paid || paid <= 0) return res.status(400).json({ error: 'Valid amount required' });

    const grn = db.prepare('SELECT * FROM grn WHERE id=?').get(req.params.id);
    if (!grn) return res.status(404).json({ error: 'GRN not found' });
    if (!grn.supplier_id) return res.status(400).json({ error: 'GRN has no supplier — cannot record payment' });

    const payNum = 'APR-' + Date.now();
    const date   = payment_date || new Date().toISOString().slice(0, 10);

    db.prepare(`
      INSERT INTO ap_supplier_payments (payment_number, supplier_id, amount, payment_date, description, created_by, sync_id)
      VALUES (?,?,?,?,?,?,?)
    `).run(payNum, grn.supplier_id, paid, date, notes || '', req.user.id, randomUUID());

    res.json({ message: 'Payment recorded', payment_number: payNum });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
