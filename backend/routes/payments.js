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

    db.transaction(() => {
      db.prepare(`
        INSERT INTO payments (payment_number, order_id, booking_id, amount, method, notes, created_by, sync_id)
        VALUES (?,?,?,?,?,?,?,?)
      `).run(paymentNumber, order_id || null, booking_id || null, parseFloat(amount), method || 'Cash', notes || '', req.user.id, randomUUID());

      if (order_id) {
        db.prepare("UPDATE orders SET status='closed', updated_at=datetime('now') WHERE id=?").run(order_id);
        const order = db.prepare('SELECT * FROM orders WHERE id=?').get(order_id);
        if (order.table_id) db.prepare("UPDATE restaurant_tables SET status='available' WHERE id=?").run(order.table_id);
      }
    })();

    res.status(201).json({ message: 'Payment recorded', payment_number: paymentNumber });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
