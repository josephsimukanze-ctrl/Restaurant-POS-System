const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

// Get full room bill for a booking
router.get('/:bookingId', auth, (req, res) => {
  try {
    const booking = db.prepare(`
      SELECT b.*, r.number as room_number, rt.name as room_type_name
      FROM bookings b JOIN rooms r ON r.id=b.room_id LEFT JOIN room_types rt ON rt.id=r.room_type_id
      WHERE b.id=?
    `).get(req.params.bookingId);
    if (!booking) return res.status(404).json({ error: 'Not found' });

    // Get all orders charged to this room, grouped by date
    const orders = db.prepare(`
      SELECT o.id, o.order_number, o.total_amount, date(o.created_at) as order_date, o.created_at
      FROM orders o
      WHERE o.booking_id = ? AND o.status IN ('open','closed')
      ORDER BY o.created_at ASC
    `).all(req.params.bookingId);

    const ordersByDate = {};
    for (const order of orders) {
      const d = order.order_date;
      if (!ordersByDate[d]) ordersByDate[d] = { date: d, food_total: 0, bar_total: 0, orders: [] };

      const items = db.prepare(`
        SELECT oi.*, mi.name as item_name, mi.routes_to
        FROM order_items oi JOIN menu_items mi ON mi.id=oi.menu_item_id
        WHERE oi.order_id=?
      `).all(order.id);

      const foodTotal = items.filter(i => i.routes_to === 'kitchen').reduce((s, i) => s + i.line_total, 0);
      const barTotal  = items.filter(i => i.routes_to === 'bar').reduce((s, i) => s + i.line_total, 0);

      ordersByDate[d].food_total += foodTotal;
      ordersByDate[d].bar_total  += barTotal;
      ordersByDate[d].orders.push({ ...order, items });
    }

    const dailySummary = Object.values(ordersByDate);
    const totalFood    = dailySummary.reduce((s, d) => s + d.food_total, 0);
    const totalBar     = dailySummary.reduce((s, d) => s + d.bar_total, 0);

    // Use actual nights stayed (today vs check-in) if guest has overstayed
    const today        = new Date().toISOString().slice(0, 10);
    const checkInDate  = new Date(booking.check_in_date);
    const endDate      = new Date(today > booking.check_out_date ? today : booking.check_out_date);
    const actualNights = Math.max(booking.num_nights, Math.ceil((endDate - checkInDate) / (1000 * 60 * 60 * 24)));
    const actualRoomCharge = actualNights * parseFloat(booking.rate_per_night || 0);
    const grandTotal   = actualRoomCharge + totalFood + totalBar;

    const payments = db.prepare('SELECT * FROM payments WHERE booking_id=?').all(req.params.bookingId);

    // Also count payments already made against individual room service orders
    const orderIds = orders.map(o => o.id);
    const orderPayments = orderIds.length > 0
      ? db.prepare(`SELECT * FROM payments WHERE order_id IN (${orderIds.map(() => '?').join(',')})`).all(...orderIds)
      : [];

    const totalPaid = payments.reduce((s, p) => s + p.amount, 0)
                    + orderPayments.reduce((s, p) => s + p.amount, 0);

    res.json({
      booking,
      dailySummary,
      totals: {
        room_charge:    actualRoomCharge,
        actual_nights:  actualNights,
        food_total:     totalFood,
        bar_total:      totalBar,
        grand_total:    grandTotal,
        total_paid:     totalPaid,
        balance:        grandTotal - totalPaid
      },
      payments: [...payments, ...orderPayments]
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
