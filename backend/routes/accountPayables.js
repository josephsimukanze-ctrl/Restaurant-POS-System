const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

// GET supplier-level ledger (one row per supplier, like Butchery)
router.get('/', auth, (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT
        s.id,
        s.name AS supplier_name,
        s.phone,
        COALESCE(g.total_purchases, 0) AS total_purchases,
        COALESCE(g.grn_count, 0)       AS grn_count,
        g.last_grn_date,
        COALESCE(p.total_paid, 0)      AS total_paid,
        COALESCE(g.total_purchases, 0) - COALESCE(p.total_paid, 0) AS balance,
        CASE
          WHEN COALESCE(g.total_purchases, 0) = 0                                                THEN 'No Purchases'
          WHEN COALESCE(g.total_purchases, 0) - COALESCE(p.total_paid, 0) <= 0                  THEN 'Paid'
          WHEN COALESCE(p.total_paid, 0) > 0                                                     THEN 'Partial'
          ELSE 'Unpaid'
        END AS status
      FROM suppliers s
      LEFT JOIN (
        SELECT supplier_id, SUM(total_amount) AS total_purchases,
               COUNT(*) AS grn_count, MAX(date) AS last_grn_date
        FROM grn GROUP BY supplier_id
      ) g ON g.supplier_id = s.id
      LEFT JOIN (
        SELECT supplier_id, SUM(amount) AS total_paid
        FROM ap_supplier_payments GROUP BY supplier_id
      ) p ON p.supplier_id = s.id
      WHERE s.status = 'Active'
      ORDER BY balance DESC
    `).all();
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET stats
router.get('/stats', auth, (req, res) => {
  try {
    const row = db.prepare(`
      SELECT
        COALESCE(SUM(g.total_purchases), 0) AS total_purchases,
        COALESCE(SUM(p.total_paid), 0)      AS total_paid,
        COALESCE(SUM(g.total_purchases), 0) - COALESCE(SUM(p.total_paid), 0) AS outstanding,
        COUNT(DISTINCT s.id) AS suppliers
      FROM suppliers s
      LEFT JOIN (SELECT supplier_id, SUM(total_amount) AS total_purchases FROM grn GROUP BY supplier_id) g ON g.supplier_id = s.id
      LEFT JOIN (SELECT supplier_id, SUM(amount) AS total_paid FROM ap_supplier_payments GROUP BY supplier_id) p ON p.supplier_id = s.id
      WHERE s.status = 'Active'
    `).get();
    res.json(row);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET breakdown for one supplier (GRNs oldest first + payments)
router.get('/breakdown/:supplierId', auth, (req, res) => {
  try {
    const sid = parseInt(req.params.supplierId);
    const supplier = db.prepare('SELECT * FROM suppliers WHERE id=?').get(sid);
    if (!supplier) return res.status(404).json({ error: 'Supplier not found' });

    const grns = db.prepare(`
      SELECT g.id, g.grn_number, g.date, g.total_amount, g.notes
      FROM grn g WHERE g.supplier_id = ? ORDER BY g.date ASC, g.id ASC
    `).all(sid);

    const payments = db.prepare(`
      SELECT * FROM ap_supplier_payments WHERE supplier_id = ? ORDER BY payment_date ASC, id ASC
    `).all(sid);

    res.json({ supplier, grns, payments });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST pay supplier — FIFO distribution across oldest unpaid GRNs
router.post('/pay', auth, (req, res) => {
  try {
    const { supplier_id, amount, payment_date, description } = req.body;
    if (!supplier_id || !amount || parseFloat(amount) <= 0)
      return res.status(400).json({ error: 'Supplier and amount required' });

    const paid = parseFloat(amount);
    const date = payment_date || new Date().toISOString().slice(0, 10);
    const payNum = 'APR-' + Date.now();

    db.transaction(() => {
      // Record supplier-level payment
      db.prepare(`
        INSERT INTO ap_supplier_payments (payment_number, supplier_id, amount, payment_date, description, created_by, sync_id)
        VALUES (?,?,?,?,?,?,?)
      `).run(payNum, supplier_id, paid, date, description || '', req.user.id, randomUUID());

      // FIFO: apply to oldest unpaid account_payables
      let remaining = paid;
      const unpaidAPs = db.prepare(`
        SELECT ap.* FROM account_payables ap
        JOIN grn g ON g.id = ap.grn_id
        WHERE ap.supplier_id = ? AND ap.status != 'paid'
        ORDER BY g.date ASC, g.id ASC
      `).all(supplier_id);

      for (const ap of unpaidAPs) {
        if (remaining <= 0) break;
        const apBalance = parseFloat(ap.balance);
        const apply = Math.min(remaining, apBalance);
        const newPaid = parseFloat(ap.paid_amount) + apply;
        const newBalance = parseFloat(ap.amount) - newPaid;
        const status = newBalance <= 0.001 ? 'paid' : 'partial';
        db.prepare(`UPDATE account_payables SET paid_amount=?, balance=?, status=?, updated_at=datetime('now') WHERE id=?`)
          .run(newPaid, Math.max(0, newBalance), status, ap.id);
        // Legacy ap_payments record
        db.prepare(`INSERT INTO ap_payments (ap_id, amount, payment_date, notes, created_by, sync_id) VALUES (?,?,?,?,?,?)`)
          .run(ap.id, apply, date, description || '', req.user.id, randomUUID());
        remaining -= apply;
      }

      // Update supplier outstanding
      db.prepare(`UPDATE suppliers SET outstanding = MAX(0, outstanding - ?), updated_at=datetime('now') WHERE id=?`)
        .run(paid, supplier_id);
    })();

    res.status(201).json({ message: 'Payment recorded', payment_number: payNum });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// EDIT supplier payment
router.put('/payment/:id', auth, (req, res) => {
  try {
    const { amount, payment_date, description } = req.body;
    const pmt = db.prepare('SELECT * FROM ap_supplier_payments WHERE id=?').get(req.params.id);
    if (!pmt) return res.status(404).json({ error: 'Payment not found' });
    if (!amount || parseFloat(amount) <= 0) return res.status(400).json({ error: 'Valid amount required' });

    db.transaction(() => {
      db.prepare('UPDATE ap_supplier_payments SET amount=?, payment_date=?, description=? WHERE id=?')
        .run(parseFloat(amount), payment_date || pmt.payment_date, description ?? pmt.description, req.params.id);

      // Recalculate FIFO with updated totals
      const totalPaid = db.prepare('SELECT COALESCE(SUM(amount),0) AS t FROM ap_supplier_payments WHERE supplier_id=?').get(pmt.supplier_id).t;
      const grns = db.prepare('SELECT ap.* FROM account_payables ap JOIN grn g ON g.id=ap.grn_id WHERE ap.supplier_id=? ORDER BY g.date ASC, g.id ASC').all(pmt.supplier_id);
      let remaining = parseFloat(totalPaid);
      for (const ap of grns) {
        const allocated = Math.min(remaining, parseFloat(ap.amount));
        const balance   = parseFloat(ap.amount) - allocated;
        const status    = balance <= 0.001 ? 'paid' : allocated > 0 ? 'partial' : 'unpaid';
        db.prepare("UPDATE account_payables SET paid_amount=?, balance=?, status=?, updated_at=datetime('now') WHERE id=?")
          .run(allocated, Math.max(0, balance), status, ap.id);
        remaining -= allocated;
      }
      db.prepare("UPDATE suppliers SET outstanding = (SELECT COALESCE(SUM(balance),0) FROM account_payables WHERE supplier_id=?), updated_at=datetime('now') WHERE id=?")
        .run(pmt.supplier_id, pmt.supplier_id);
    })();

    res.json({ message: 'Payment updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// DELETE supplier payment
router.delete('/payment/:id', auth, (req, res) => {
  try {
    const pmt = db.prepare('SELECT * FROM ap_supplier_payments WHERE id=?').get(req.params.id);
    if (!pmt) return res.status(404).json({ error: 'Payment not found' });

    db.transaction(() => {
      db.prepare('DELETE FROM ap_supplier_payments WHERE id=?').run(req.params.id);
      // Reverse FIFO on account_payables (simple: mark all as recalculated)
      const totalPaid = db.prepare('SELECT COALESCE(SUM(amount),0) AS t FROM ap_supplier_payments WHERE supplier_id=?').get(pmt.supplier_id).t;
      const grns = db.prepare('SELECT ap.* FROM account_payables ap JOIN grn g ON g.id=ap.grn_id WHERE ap.supplier_id=? ORDER BY g.date ASC, g.id ASC').all(pmt.supplier_id);
      let remaining = parseFloat(totalPaid);
      for (const ap of grns) {
        const allocated = Math.min(remaining, parseFloat(ap.amount));
        const balance   = parseFloat(ap.amount) - allocated;
        const status    = balance <= 0.001 ? 'paid' : allocated > 0 ? 'partial' : 'unpaid';
        db.prepare("UPDATE account_payables SET paid_amount=?, balance=?, status=?, updated_at=datetime('now') WHERE id=?")
          .run(allocated, Math.max(0, balance), status, ap.id);
        remaining -= allocated;
      }
      db.prepare("UPDATE suppliers SET outstanding = (SELECT COALESCE(SUM(balance),0) FROM account_payables WHERE supplier_id=?), updated_at=datetime('now') WHERE id=?")
        .run(pmt.supplier_id, pmt.supplier_id);
    })();

    res.json({ message: 'Payment deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
