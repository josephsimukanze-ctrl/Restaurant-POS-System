const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.post('/', auth, (req, res) => {
  try {
    const { ap_id, amount, payment_date, notes } = req.body;
    const paid = parseFloat(amount);

    db.transaction(() => {
      db.prepare('INSERT INTO ap_payments (ap_id, amount, payment_date, notes, created_by, sync_id) VALUES (?,?,?,?,?,?)').run(ap_id, paid, payment_date, notes || '', req.user.id, randomUUID());

      const ap = db.prepare('SELECT * FROM account_payables WHERE id=?').get(ap_id);
      const newPaid    = (ap.paid_amount || 0) + paid;
      const newBalance = ap.amount - newPaid;
      const status     = newBalance <= 0 ? 'paid' : 'partial';

      db.prepare("UPDATE account_payables SET paid_amount=?, balance=?, status=?, updated_at=datetime('now') WHERE id=?").run(newPaid, Math.max(0, newBalance), status, ap_id);
      db.prepare("UPDATE suppliers SET outstanding = outstanding - ?, updated_at=datetime('now') WHERE id=?").run(paid, ap.supplier_id);
    })();

    res.status(201).json({ message: 'Payment recorded' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
