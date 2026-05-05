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
    const { order_id, booking_id, amount, tendered, method, notes } = req.body;
    const paymentNumber = require('../config/numberGen').generateNumber('PAY', 'payment');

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
        const crNumber = require('../config/numberGen').generateNumber('CR', 'cr');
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
        const crNumber = require('../config/numberGen').generateNumber('CR', 'cr');
        db.prepare(`
          INSERT INTO cash_receipts (cr_number, source, amount, notes, receipt_date, created_by, sync_id)
          VALUES (?,?,?,?,date('now'),?,?)
        `).run(crNumber, `Room Checkout ${paymentNumber}`, parseFloat(amount), method || 'Cash', req.user.id, randomUUID());
      }
    })();

    res.status(201).json({ message: 'Payment recorded', payment_number: paymentNumber });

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
          const paidAmt   = parseFloat(amount);
          const tenderedAmt = tendered ? parseFloat(tendered) : paidAmt;
          const changeAmt   = Math.max(0, tenderedAmt - paidAmt);

          const ticket = buildCustomerBill({
            order, items, tableName,
            companyName: settings.company_name    || 'SIDAN HUB',
            address:     settings.company_address || '',
            phone:       settings.company_phone   || '',
            tagline:     settings.company_tagline || '',
            tendered:    tenderedAmt,
            change:      changeAmt,
          });
          await printReceiptPrinter(ticket, settings);
        } catch (_) {}
      });
    }
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
