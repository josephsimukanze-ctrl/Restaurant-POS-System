const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

// Sales report
router.get('/sales', auth, (req, res) => {
  try {
    const { from, to } = req.query;
    const rows = db.prepare(`
      SELECT date(o.created_at) as date, COUNT(o.id) as order_count, SUM(o.total_amount) as total_sales
      FROM orders o
      WHERE o.status = 'closed'
      AND (? IS NULL OR date(o.created_at) >= ?)
      AND (? IS NULL OR date(o.created_at) <= ?)
      GROUP BY date(o.created_at)
      ORDER BY date(o.created_at) DESC
    `).all(from || null, from || null, to || null, to || null);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Profit report (revenue vs ingredient cost via avg_cost at time of BOM log)
router.get('/profit', auth, (req, res) => {
  try {
    const { from, to } = req.query;
    const rows = db.prepare(`
      SELECT
        date(o.created_at) as date,
        SUM(o.total_amount) as revenue,
        SUM(bl.qty_used * i.avg_cost) as ingredient_cost
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      JOIN bom_log bl ON bl.order_item_id = oi.id
      JOIN ingredients i ON i.id = bl.ingredient_id
      WHERE o.status = 'closed'
      AND (? IS NULL OR date(o.created_at) >= ?)
      AND (? IS NULL OR date(o.created_at) <= ?)
      GROUP BY date(o.created_at)
      ORDER BY date(o.created_at) DESC
    `).all(from || null, from || null, to || null, to || null);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Room revenue report
router.get('/room-revenue', auth, (req, res) => {
  try {
    const { from, to } = req.query;
    const rows = db.prepare(`
      SELECT b.check_out_date as date, r.number as room_number,
             rt.name as room_type, b.guest_name, b.num_nights,
             b.rate_per_night, b.room_charge, b.status
      FROM bookings b
      JOIN rooms r ON r.id=b.room_id
      LEFT JOIN room_types rt ON rt.id=r.room_type_id
      WHERE (? IS NULL OR b.check_in_date >= ?)
      AND (? IS NULL OR b.check_out_date <= ?)
      ORDER BY b.created_at DESC
    `).all(from || null, from || null, to || null, to || null);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Dashboard summary
router.get('/dashboard', auth, (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const todaySales     = db.prepare("SELECT COALESCE(SUM(total_amount),0) as total FROM orders WHERE status='closed' AND date(created_at)=?").get(today);
    const openOrders     = db.prepare("SELECT COUNT(*) as n FROM orders WHERE status='open'").get();
    const occupiedTables = db.prepare("SELECT COUNT(*) as n FROM restaurant_tables WHERE status='occupied'").get();
    const occupiedRooms  = db.prepare("SELECT COUNT(*) as n FROM rooms WHERE status='occupied'").get();
    const lowStock       = db.prepare("SELECT COUNT(*) as n FROM ingredients WHERE store_stock <= reorder_level AND deleted_at IS NULL AND reorder_level > 0").get();

    res.json({
      today_sales:      todaySales.total,
      open_orders:      openOrders.n,
      occupied_tables:  occupiedTables.n,
      occupied_rooms:   occupiedRooms.n,
      low_stock_alerts: lowStock.n
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
