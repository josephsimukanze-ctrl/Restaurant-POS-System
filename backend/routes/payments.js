const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');
const { buildCustomerBill, printReceiptPrinter } = require('../utils/escpos');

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
    const { order_id, booking_id, amount, tendered, method, notes, payments } = req.body;

    // Normalise to a list — accept either the new "payments" array (split) or
    // the legacy single { amount, method } shape (backwards compatibility).
    const lines = Array.isArray(payments) && payments.length > 0
      ? payments.filter(p => parseFloat(p.amount) > 0).map(p => ({
          method: p.method || 'Cash',
          amount: parseFloat(p.amount),
        }))
      : [{ method: method || 'Cash', amount: parseFloat(amount || 0) }];

    if (lines.length === 0 || lines.every(l => !(l.amount > 0))) {
      return res.status(400).json({ error: 'No valid payment lines' });
    }

    const totalAmount  = lines.reduce((s, l) => s + l.amount, 0);
    const generateNumber = require('../config/numberGen').generateNumber;
    const paymentNumbers = [];

    db.transaction(() => {
      for (const line of lines) {
        const num = generateNumber('PAY', 'payment');
        paymentNumbers.push(num);
        db.prepare(`
          INSERT INTO payments (payment_number, order_id, booking_id, amount, method, notes, created_by, sync_id)
          VALUES (?,?,?,?,?,?,?,?)
        `).run(num, order_id || null, booking_id || null, line.amount, line.method, notes || '', req.user.id, randomUUID());
      }

      if (order_id) {
        db.prepare("UPDATE orders SET status='closed', synced=0, updated_at=datetime('now') WHERE id=?").run(order_id);
        const order = db.prepare('SELECT * FROM orders WHERE id=?').get(order_id);
        if (order.table_id) db.prepare("UPDATE restaurant_tables SET status='available', synced=0 WHERE id=?").run(order.table_id);
      }
    })();

    res.status(201).json({
      message: 'Payment recorded',
      payment_numbers: paymentNumbers,
      payment_number: paymentNumbers[0], // legacy field
      total: totalAmount,
    });

    // Silent receipt print for order payments (fire and forget)
    if (order_id) {
      setImmediate(async () => {
        try {
          const settings = db.prepare('SELECT key, value FROM settings').all().reduce((o, r) => { o[r.key] = r.value; return o; }, {});
          const order    = db.prepare('SELECT * FROM orders WHERE id=?').get(order_id);
          const items    = db.prepare(`
            SELECT oi.*, mi.name as item_name
            FROM order_items oi JOIN menu_items mi ON mi.id=oi.menu_item_id
            WHERE oi.order_id=?
          `).all(order_id);
          const table    = order.table_id   ? db.prepare('SELECT number FROM restaurant_tables WHERE id=?').get(order.table_id)   : null;
          const booking  = order.booking_id ? db.prepare('SELECT r.number as room_number FROM bookings b JOIN rooms r ON r.id=b.room_id WHERE b.id=?').get(order.booking_id) : null;
          const tableName = table ? `Table ${table.number}` : booking ? `Room ${booking.room_number}` : 'Take Away';
          const tenderedAmt = tendered ? parseFloat(tendered) : totalAmount;
          const changeAmt   = Math.max(0, tenderedAmt - totalAmount);

          const ticket = buildCustomerBill({
            order, items, tableName,
            companyName: settings.company_name    || 'SIDAN HUB',
            address:     settings.company_address || '',
            phone:       settings.company_phone   || '',
            tagline:     settings.company_tagline || '',
            tendered:    tenderedAmt,
            change:      changeAmt,
            paymentLines: lines,
          });
          await printReceiptPrinter(ticket, settings);
        } catch (_) {}
      });
    }
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
