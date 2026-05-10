const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');
const { buildCheckoutReceipt, buildCheckInReceipt, printReceiptPrinter } = require('../utils/escpos');

router.get('/', auth, (req, res) => {
  try {
    const { status } = req.query;
    let sql = `SELECT b.*, r.number as room_number, rt.name as room_type_name
               FROM bookings b
               JOIN rooms r ON r.id = b.room_id
               LEFT JOIN room_types rt ON rt.id = r.room_type_id
               WHERE 1=1`;
    const params = [];
    if (status) { sql += ' AND b.status=?'; params.push(status); }
    sql += ' ORDER BY b.created_at DESC';
    res.json(db.prepare(sql).all(...params));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', auth, (req, res) => {
  try {
    const booking = db.prepare(`
      SELECT b.*, r.number as room_number, rt.name as room_type_name, rt.rate_per_night as type_rate
      FROM bookings b
      JOIN rooms r ON r.id = b.room_id
      LEFT JOIN room_types rt ON rt.id = r.room_type_id
      WHERE b.id=?
    `).get(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Not found' });
    res.json(booking);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Check-in
router.post('/', auth, (req, res) => {
  try {
    const { room_id, guest_name, guest_phone, guest_id_number, check_in_date, check_out_date, rate_per_night, notes,
            amount_paid, payment_method } = req.body;

    const room = db.prepare('SELECT * FROM rooms WHERE id=?').get(room_id);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (room.status !== 'available') return res.status(400).json({ error: 'Room is not available' });

    const checkIn  = new Date(check_in_date);
    const checkOut = new Date(check_out_date);
    const numNights = Math.max(1, Math.round((checkOut - checkIn) / (1000 * 60 * 60 * 24)));
    const rate      = parseFloat(rate_per_night || 0);
    const roomCharge = numNights * rate;
    const paidAmount = parseFloat(amount_paid || 0);
    const payMethod  = payment_method || 'Cash';

    const bookingNumber = require('../config/numberGen').generateNumber('BKG', 'booking');
    const info = db.prepare(`
      INSERT INTO bookings (booking_number, room_id, guest_name, guest_phone, guest_id_number, check_in_date, check_out_date, num_nights, rate_per_night, room_charge, notes, created_by, sync_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(bookingNumber, room_id, guest_name, guest_phone || '', guest_id_number || '', check_in_date, check_out_date, numNights, rate, roomCharge, notes || '', req.user.id, randomUUID());

    db.prepare("UPDATE rooms SET status='occupied', synced=0 WHERE id=?").run(room_id);

    const bookingId = info.lastInsertRowid;
    res.status(201).json({ id: bookingId, booking_number: bookingNumber });

    // Silent check-in receipt print (fire and forget — never blocks the response)
    setImmediate(async () => {
      try {
        const settings = db.prepare('SELECT key, value FROM settings').all().reduce((o, r) => { o[r.key] = r.value; return o; }, {});
        const booking  = db.prepare(`
          SELECT b.*, r.number as room_number FROM bookings b JOIN rooms r ON r.id=b.room_id WHERE b.id=?
        `).get(bookingId);
        if (!booking) return;
        const ticket = buildCheckInReceipt({
          booking,
          amountPaid:    paidAmount,
          paymentMethod: payMethod,
          companyName:   settings.company_name    || 'SIDAN HUB',
          address:       settings.company_address || '',
          phone:         settings.company_phone   || '',
          tagline:       settings.company_tagline || '',
        });
        await printReceiptPrinter(ticket, settings);
      } catch (_) { /* printer errors never affect check-in */ }
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Extend stay
router.patch('/:id/extend', auth, (req, res) => {
  try {
    const { extra_nights } = req.body;
    const n = parseInt(extra_nights);
    if (!n || n < 1) return res.status(400).json({ error: 'extra_nights must be at least 1' });
    const booking = db.prepare('SELECT * FROM bookings WHERE id=?').get(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Not found' });
    const newNights = (booking.num_nights || 0) + n;
    const checkOut  = new Date(booking.check_out_date);
    checkOut.setDate(checkOut.getDate() + n);
    const newCheckOut   = checkOut.toISOString().slice(0, 10);
    const newRoomCharge = newNights * parseFloat(booking.rate_per_night || 0);
    db.prepare("UPDATE bookings SET num_nights=?, check_out_date=?, room_charge=?, updated_at=datetime('now') WHERE id=?")
      .run(newNights, newCheckOut, newRoomCharge, req.params.id);
    res.json({ message: 'Stay extended', num_nights: newNights, check_out_date: newCheckOut, room_charge: newRoomCharge });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Check-out
router.patch('/:id/checkout', auth, (req, res) => {
  try {
    const booking = db.prepare(`
      SELECT b.*, r.number as room_number
      FROM bookings b JOIN rooms r ON r.id=b.room_id
      WHERE b.id=?
    `).get(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Not found' });

    // Close any room-service orders that were paid at checkout (still status='open').
    // The orders keep their original created_at, so they show up in the sales report
    // for the day the food/drink was actually ordered, not the checkout day.
    db.prepare(`
      UPDATE orders
      SET status='closed', synced=0, updated_at=datetime('now')
      WHERE booking_id=? AND status='open'
    `).run(req.params.id);

    db.prepare("UPDATE bookings SET status='checked_out', synced=0, updated_at=datetime('now') WHERE id=?").run(req.params.id);
    db.prepare("UPDATE rooms SET status='available', synced=0, updated_at=datetime('now') WHERE id=?").run(booking.room_id);

    res.json({ message: 'Checked out' });

    // Silent receipt print (fire and forget)
    setImmediate(async () => {
      try {
        const settings   = db.prepare('SELECT key, value FROM settings').all().reduce((o, r) => { o[r.key] = r.value; return o; }, {});

        const orders = db.prepare(`
          SELECT o.id, o.total_amount FROM orders o
          WHERE o.booking_id=? AND o.status IN ('open','closed')
        `).all(booking.id);

        let foodTotal = 0, barTotal = 0;
        for (const order of orders) {
          const items = db.prepare(`
            SELECT oi.line_total, mi.routes_to
            FROM order_items oi JOIN menu_items mi ON mi.id=oi.menu_item_id
            WHERE oi.order_id=?
          `).all(order.id);
          foodTotal += items.filter(i => i.routes_to === 'kitchen').reduce((s, i) => s + i.line_total, 0);
          barTotal  += items.filter(i => i.routes_to === 'bar').reduce((s, i) => s + i.line_total, 0);
        }

        const payments  = db.prepare('SELECT * FROM payments WHERE booking_id=?').all(booking.id);
        const totalPaid = payments.reduce((s, p) => s + p.amount, 0);
        const grandTotal = booking.room_charge + foodTotal + barTotal;

        const totals = {
          room_charge: booking.room_charge,
          food_total:  foodTotal,
          bar_total:   barTotal,
          grand_total: grandTotal,
          total_paid:  totalPaid,
          balance:     grandTotal - totalPaid,
        };

        const ticket = buildCheckoutReceipt({
          booking,
          totals,
          companyName: settings.company_name    || 'SIDAN HUB',
          address:     settings.company_address || '',
          phone:       settings.company_phone   || '',
          tagline:     settings.company_tagline || '',
        });

        await printReceiptPrinter(ticket, settings);
      } catch (_) { /* printer errors never affect checkout */ }
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Reverse a checked-out booking — requires manager password + reason.
// Sets status='reversed' so reports exclude it, but keeps the booking row
// and its payments for the audit trail.
router.post('/:id/reverse', auth, async (req, res) => {
  try {
    const { manager_password, reason } = req.body;
    if (!reason || !reason.trim()) return res.status(400).json({ error: 'A reason is required to reverse a booking' });
    if (!manager_password)         return res.status(400).json({ error: 'Manager password is required' });

    const booking = db.prepare('SELECT * FROM bookings WHERE id=?').get(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    if (booking.status === 'reversed')    return res.status(400).json({ error: 'Booking already reversed' });
    if (booking.status !== 'checked_out') return res.status(400).json({ error: 'Only checked-out bookings can be reversed' });

    const bcrypt   = require('bcrypt');
    const managers = db.prepare("SELECT * FROM users WHERE role IN ('Manager','Administrator') AND status='Active'").all();
    let approvedBy = null;
    for (const mgr of managers) {
      if (await bcrypt.compare(manager_password, mgr.password)) { approvedBy = mgr.id; break; }
    }
    if (!approvedBy) return res.status(401).json({ error: 'Invalid manager password' });

    db.transaction(() => {
      db.prepare("UPDATE bookings SET status='reversed', synced=0, updated_at=datetime('now') WHERE id=?").run(req.params.id);
      db.prepare(
        "INSERT INTO booking_audit_log (booking_id, action, reason, requested_by, approved_by) VALUES (?,?,?,?,?)"
      ).run(req.params.id, 'reversed', reason.trim(), req.user.id, approvedBy);
    })();

    res.json({ message: 'Booking reversed' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
