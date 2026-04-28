const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    const { date } = req.query;
    let sql = 'SELECT * FROM payments WHERE 1=1';
    const params = [];
    if (date) { sql += ' AND date(created_at)=?'; params.push(date); }
    sql += ' ORDER BY created_at DESC';
    res.json(db.prepare(sql).all(...params));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const { order_id, booking_id, amount, method, notes } = req.body;
    const paymentNumber = 'PAY-' + Date.now();

    // Block payment if any order item is not yet ready
    if (order_id) {
      const notReady = db.prepare(`
        SELECT COUNT(*) as n FROM order_items
        WHERE order_id = ? AND status NOT IN ('ready','served')
      `).get(order_id);
      if (notReady.n > 0) {
        return res.status(400).json({ error: `${notReady.n} item(s) are not ready yet. Please wait for the kitchen/bar to mark them ready before payment.` });
      }
    }

    db.transaction(() => {
      db.prepare(`
        INSERT INTO payments (payment_number, order_id, booking_id, amount, method, notes, created_by, sync_id)
        VALUES (?,?,?,?,?,?,?,?)
      `).run(paymentNumber, order_id || null, booking_id || null, parseFloat(amount), method || 'Cash', notes || '', req.user.id, randomUUID());

      if (order_id) {
        db.prepare("UPDATE orders SET status='closed', updated_at=datetime('now') WHERE id=?").run(order_id);
        const order = db.prepare('SELECT * FROM orders WHERE id=?').get(order_id);
        if (order.table_id) db.prepare("UPDATE restaurant_tables SET status='available' WHERE id=?").run(order.table_id);

        // Auto-create CR entry for table order payment
        const crNumber = 'CR-' + Date.now();
        const source   = order.table_id
          ? `Table Order ${paymentNumber}`
          : `Room Service ${paymentNumber}`;
        db.prepare(`
          INSERT INTO cash_receipts (cr_number, source, amount, notes, receipt_date, created_by, sync_id)
          VALUES (?,?,?,?,date('now'),?,?)
        `).run(crNumber, source, parseFloat(amount), method || 'Cash', req.user.id, randomUUID());
      }

      if (booking_id) {
        // Auto-create CR entry for room checkout payment
        const crNumber = 'CR-' + Date.now();
        db.prepare(`
          INSERT INTO cash_receipts (cr_number, source, amount, notes, receipt_date, created_by, sync_id)
          VALUES (?,?,?,?,date('now'),?,?)
        `).run(crNumber, `Room Checkout ${paymentNumber}`, parseFloat(amount), method || 'Cash', req.user.id, randomUUID());
      }
    })();

    res.status(201).json({ message: 'Payment recorded', payment_number: paymentNumber });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
