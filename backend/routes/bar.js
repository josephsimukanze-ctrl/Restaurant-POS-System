
const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

// ─── Active bar orders ────────────────────────────────────────────────────────
router.get('/orders', auth, (req, res) => {
  try {
    const orders = db.prepare(`
      SELECT
        o.id,
        o.order_number,
        o.type,
        t.number AS table_number,
        b.guest_name,
        o.created_at,
        o.notes
      FROM orders o
      LEFT JOIN restaurant_tables t ON t.id = o.table_id
      LEFT JOIN bookings b ON b.id = o.booking_id
      WHERE COALESCE(o.status, '') != 'reversed'
      ORDER BY o.created_at ASC
    `).all();

    const getItems = db.prepare(`
      SELECT
        oi.*,
        COALESCE(mi.name, bp.name) AS item_name,
        COALESCE(mi.routes_to, 'bar') AS routes_to,
        bp.image AS bar_product_image,
        bp.base_unit AS bar_product_unit,
        CASE
          WHEN oi.bar_product_id IS NOT NULL THEN 'bar'
          ELSE 'menu'
        END AS item_type
      FROM order_items oi
      LEFT JOIN menu_items mi
        ON mi.id = oi.menu_item_id
      LEFT JOIN bar_products bp
        ON bp.id = oi.bar_product_id
      WHERE oi.order_id = ?
        AND (
          oi.bar_product_id IS NOT NULL
          OR mi.routes_to IN ('bar', 'both')
        )
        AND oi.status IN ('in_bar', 'ready')
      ORDER BY oi.id ASC
    `);

    const result = orders
      .map(order => ({
        ...order,
        items: getItems.all(order.id)
      }))
      .filter(order => order.items.length > 0);

    res.json(result);
  } catch (err) {
    console.error('Failed to load active bar orders:', err);
    res.status(500).json({
      error: 'Failed to load bar orders',
      details: err.message
    });
  }
});

// ─── Mark bar item as ready ───────────────────────────────────────────────────
router.patch('/items/:itemId/ready', auth, (req, res) => {
  try {
    const itemId = Number(req.params.itemId);

    if (!Number.isInteger(itemId) || itemId <= 0) {
      return res.status(400).json({ error: 'Invalid item ID' });
    }

    const item = db.prepare(`
      SELECT
        oi.id,
        oi.status,
        oi.bar_product_id,
        mi.routes_to
      FROM order_items oi
      LEFT JOIN menu_items mi
        ON mi.id = oi.menu_item_id
      WHERE oi.id = ?
    `).get(itemId);

    if (!item) {
      return res.status(404).json({ error: 'Order item not found' });
    }

    if (
      item.bar_product_id == null &&
      !['bar', 'both'].includes(item.routes_to)
    ) {
      return res.status(400).json({
        error: 'This item is not assigned to the bar'
      });
    }

    if (item.status === 'ready') {
      return res.json({ message: 'Item is already marked as ready' });
    }

    if (item.status !== 'in_bar') {
      return res.status(400).json({
        error: 'Only items currently in the bar queue can be marked ready'
      });
    }

    db.prepare(`
      UPDATE order_items
      SET status = 'ready',
          updated_at = datetime('now')
      WHERE id = ?
    `).run(itemId);

    const io = req.app.get('io');

    if (io) {
      io.emit('item-ready', { itemId });
    }

    res.json({ message: 'Marked as ready' });
  } catch (err) {
    console.error('Failed to mark bar item ready:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─── Bar consumption for a date ───────────────────────────────────────────────
router.get('/consumption', auth, (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().slice(0, 10);

    const rows = db.prepare(`
      SELECT
        i.id,
        i.name,
        i.unit,
        SUM(bl.qty_used) AS used_today,
        i.bar_stock AS remaining
      FROM bom_log bl
      JOIN ingredients i
        ON i.id = bl.ingredient_id
      WHERE bl.location = 'bar'
        AND date(bl.created_at) = ?
      GROUP BY i.id
      ORDER BY i.name
    `).all(date);

    res.json(rows);
  } catch (err) {
    console.error('Failed to load bar consumption:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─── Per-order breakdown for a specific ingredient on a date ──────────────────
router.get('/consumption/breakdown', auth, (req, res) => {
  try {
    const { ingredient_id, date } = req.query;
    const d = date || new Date().toISOString().slice(0, 10);

    if (!ingredient_id) {
      return res.status(400).json({
        error: 'ingredient_id is required'
      });
    }

    const rows = db.prepare(`
      SELECT
        o.order_number,
        t.number AS table_number,
        b.guest_name,
        mi.name AS item_name,
        oi.qty AS order_qty,
        bl.qty_used,
        bl.created_at
      FROM bom_log bl
      JOIN order_items oi
        ON oi.id = bl.order_item_id
      JOIN orders o
        ON o.id = oi.order_id
      JOIN menu_items mi
        ON mi.id = oi.menu_item_id
      LEFT JOIN restaurant_tables t
        ON t.id = o.table_id
      LEFT JOIN bookings b
        ON b.id = o.booking_id
      WHERE bl.ingredient_id = ?
        AND bl.location = 'bar'
        AND date(bl.created_at) = ?
      ORDER BY bl.created_at ASC
    `).all(ingredient_id, d);

    res.json(rows);
  } catch (err) {
    console.error('Failed to load bar consumption breakdown:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
