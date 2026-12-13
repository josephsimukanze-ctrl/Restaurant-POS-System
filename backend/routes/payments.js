
const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');
const {
  buildCustomerBill,
  printReceiptPrinter,
} = require('../utils/escpos');

// ============================================================
// GET /api/payments
//
// Supports:
//   ?date=2026-12-13
//   ?from=2026-12-07&to=2026-12-13
//
// Returns payment records with linked booking information.
// ============================================================
router.get('/', auth, (req, res) => {
  try {
    const { date, from, to } = req.query;

    let sql = `
      SELECT
        p.*,
        b.guest_name AS guest_name,
        b.booking_number AS booking_number,
        r.number AS room_number
      FROM payments p
      LEFT JOIN bookings b
        ON b.id = p.booking_id
      LEFT JOIN rooms r
        ON r.id = b.room_id
      WHERE 1=1
    `;

    const params = [];

    if (date) {
      sql += ' AND date(p.created_at) = date(?)';
      params.push(date);
    } else {
      if (from) {
        sql += ' AND date(p.created_at) >= date(?)';
        params.push(from);
      }

      if (to) {
        sql += ' AND date(p.created_at) <= date(?)';
        params.push(to);
      }
    }

    sql += ' ORDER BY p.created_at DESC';

    const payments = db.prepare(sql).all(...params);

    res.json(payments);
  } catch (err) {
    console.error('[payments] GET error:', err);

    res.status(500).json({
      error: err.message,
    });
  }
});

// ============================================================
// POST /api/payments
//
// Supports:
// - Single payments
// - Split payments
// - Booking payments
// - Restaurant order payments
// ============================================================
router.post('/', auth, (req, res) => {
  try {
    const {
      order_id,
      booking_id,
      amount,
      tendered,
      method,
      notes,
      payments,
    } = req.body;

    // Normalize payment lines.
    const lines = Array.isArray(payments) && payments.length > 0
      ? payments
          .filter(p =>
            Number.isFinite(Number(p.amount)) &&
            Number(p.amount) > 0
          )
          .map(p => ({
            method: p.method || 'Cash',
            amount: Number(p.amount),
          }))
      : [{
          method: method || 'Cash',
          amount: Number(amount || 0),
        }];

    // Validate payment lines.
    if (
      lines.length === 0 ||
      lines.some(line =>
        !Number.isFinite(line.amount) || line.amount <= 0
      )
    ) {
      return res.status(400).json({
        error: 'No valid payment lines',
      });
    }

    const totalAmount = lines.reduce(
      (sum, line) => sum + line.amount,
      0
    );

    const generateNumber =
      require('../config/numberGen').generateNumber;

    const paymentNumbers = [];

    // Record payments in one transaction.
    db.transaction(() => {
      for (const line of lines) {
        const paymentNumber = generateNumber('PAY', 'payment');

        paymentNumbers.push(paymentNumber);

        db.prepare(`
          INSERT INTO payments (
            payment_number,
            order_id,
            booking_id,
            amount,
            method,
            notes,
            created_by,
            sync_id
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          paymentNumber,
          order_id || null,
          booking_id || null,
          line.amount,
          line.method,
          notes || '',
          req.user.id,
          randomUUID()
        );
      }

      // Close order and release table after payment.
      if (order_id) {
        db.prepare(`
          UPDATE orders
          SET
            status = 'closed',
            synced = 0,
            updated_at = datetime('now')
          WHERE id = ?
        `).run(order_id);

        const order = db.prepare(
          'SELECT * FROM orders WHERE id = ?'
        ).get(order_id);

        if (order && order.table_id) {
          db.prepare(`
            UPDATE restaurant_tables
            SET
              status = 'available',
              synced = 0
            WHERE id = ?
          `).run(order.table_id);
        }
      }
    })();

    // Return successful payment response.
    res.status(201).json({
      message: 'Payment recorded',
      payment_numbers: paymentNumbers,
      payment_number: paymentNumbers[0],
      total: totalAmount,
    });

    // ========================================================
    // Print receipt for restaurant order payments.
    // ========================================================
    if (order_id) {
      setImmediate(async () => {
        try {
          const settings = db.prepare(`
            SELECT key, value FROM settings
          `).all().reduce((result, row) => {
            result[row.key] = row.value;
            return result;
          }, {});

          const order = db.prepare(
            'SELECT * FROM orders WHERE id = ?'
          ).get(order_id);

          if (!order) return;

          const items = db.prepare(`
            SELECT
              oi.*,
              mi.name AS item_name
            FROM order_items oi
            JOIN menu_items mi
              ON mi.id = oi.menu_item_id
            WHERE oi.order_id = ?
          `).all(order_id);

          const table = order.table_id
            ? db.prepare(`
                SELECT number
                FROM restaurant_tables
                WHERE id = ?
              `).get(order.table_id)
            : null;

          const booking = order.booking_id
            ? db.prepare(`
                SELECT r.number AS room_number
                FROM bookings b
                JOIN rooms r
                  ON r.id = b.room_id
                WHERE b.id = ?
              `).get(order.booking_id)
            : null;

          const tableName = table
            ? `Table ${table.number}`
            : booking
              ? `Room ${booking.room_number}`
              : 'Take Away';

          const tenderedAmount = tendered
            ? parseFloat(tendered)
            : totalAmount;

          const changeAmount = Math.max(
            0,
            tenderedAmount - totalAmount
          );

          const ticket = buildCustomerBill({
            order,
            items,
            tableName,

            companyName:
              settings.company_name || 'SIDAN HUB',

            address:
              settings.company_address || '',

            phone:
              settings.company_phone || '',

            tagline:
              settings.company_tagline || '',

            tendered: tenderedAmount,
            change: changeAmount,
            paymentLines: lines,
          });

          await printReceiptPrinter(ticket, settings);
        } catch (err) {
          console.error(
            '[payments] Receipt printing error:',
            err.message
          );
        }
      });
    }
  } catch (err) {
    console.error('[payments] POST error:', err);

    res.status(500).json({
      error: err.message,
    });
  }
});

module.exports = router;
