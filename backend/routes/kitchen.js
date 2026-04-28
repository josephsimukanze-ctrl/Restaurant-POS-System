const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

// Active kitchen orders
router.get('/orders', auth, (req, res) => {
  try {
    const orders = db.prepare(`
      SELECT o.id, o.order_number, o.type, t.number as table_number, b.guest_name,
             o.created_at, o.notes
      FROM orders o
      LEFT JOIN restaurant_tables t ON t.id = o.table_id
      LEFT JOIN bookings b ON b.id = o.booking_id
      WHERE o.status = 'open'
      ORDER BY o.created_at ASC
    `).all();

    const result = orders.map(order => {
      const items = db.prepare(`
        SELECT oi.*, mi.name as item_name
        FROM order_items oi JOIN menu_items mi ON mi.id = oi.menu_item_id
        WHERE oi.order_id = ? AND mi.routes_to = 'kitchen'
        AND oi.status IN ('in_kitchen', 'ready')
      `).all(order.id);
      return { ...order, items };
    }).filter(o => o.items.length > 0);

    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Mark order item as ready
router.patch('/items/:itemId/ready', auth, (req, res) => {
  try {
    db.prepare("UPDATE order_items SET status='ready', updated_at=datetime('now') WHERE id=?").run(req.params.itemId);
    const io = req.app.get('io');
    if (io) io.emit('item-ready', { itemId: req.params.itemId });
    res.json({ message: 'Marked as ready' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Kitchen consumption for a date
router.get('/consumption', auth, (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    const rows = db.prepare(`
      SELECT i.id, i.name, i.unit,
             SUM(bl.qty_used) as used_today,
             i.kitchen_stock as remaining
      FROM bom_log bl
      JOIN ingredients i ON i.id = bl.ingredient_id
      WHERE bl.location = 'kitchen' AND date(bl.created_at) = ?
      GROUP BY i.id
      ORDER BY i.name
    `).all(date);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Per-order breakdown for a specific ingredient on a date
router.get('/consumption/breakdown', auth, (req, res) => {
  try {
    const { ingredient_id, date } = req.query;
    const d = date || new Date().toISOString().slice(0, 10);
    const rows = db.prepare(`
      SELECT o.order_number, t.number as table_number, b.guest_name,
             mi.name as item_name, oi.qty as order_qty,
             bl.qty_used, strftime('%H:%M', bl.created_at) as time_used, bl.created_at
      FROM bom_log bl
      JOIN order_items oi ON oi.id = bl.order_item_id
      JOIN orders o ON o.id = oi.order_id
      JOIN menu_items mi ON mi.id = oi.menu_item_id
      LEFT JOIN restaurant_tables t ON t.id = o.table_id
      LEFT JOIN bookings b ON b.id = o.booking_id
      WHERE bl.ingredient_id = ? AND bl.location = 'kitchen' AND date(bl.created_at) = ?
      ORDER BY bl.created_at ASC
    `).all(ingredient_id, d);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
