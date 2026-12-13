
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
        o.customer_name,
        t.number AS table_number,
        b.guest_name,
        o.created_at,
        o.notes
      FROM orders o
      LEFT JOIN restaurant_tables t
        ON t.id = o.table_id
      LEFT JOIN bookings b
        ON b.id = o.booking_id
      WHERE COALESCE(LOWER(o.status), '') != 'reversed'
      ORDER BY o.created_at ASC, o.id ASC
    `).all();
    const debugOrder = orders.find(
  o => o.order_number === 'ORD-2026-83BD4B-0038'
);

console.log('[BAR ORDERS DEBUG]', {
  database: db.name,
  order: debugOrder || 'Order not found'
});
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
      .map(order => {
        const items = getItems.all(order.id);

        return {
          ...order,

          // Prefer the order's customer name.
          // If unavailable, use the lodge booking guest name.
          customer_name:
            order.customer_name ||
            order.guest_name ||
            null,

          guest_name: order.guest_name || null,

          items
        };
      })
      .filter(order => order.items.length > 0);

    res.set('Cache-Control', 'no-store');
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
      return res.status(400).json({
        error: 'Invalid item ID'
      });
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
      return res.status(404).json({
        error: 'Order item not found'
      });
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
      return res.json({
        message: 'Item is already marked as ready'
      });
    }

    if (item.status !== 'in_bar') {
      return res.status(400).json({
        error: 'Only items currently in the bar queue can be marked ready'
      });
    }

    db.prepare(`
      UPDATE order_items
      SET
        status = 'ready',
        updated_at = datetime('now')
      WHERE id = ?
    `).run(itemId);

    const io = req.app.get('io');

    if (io) {
      io.emit('item-ready', { itemId });
    }

    res.json({
      message: 'Marked as ready'
    });

  } catch (err) {
    console.error('Failed to mark bar item ready:', err);

    res.status(500).json({
      error: err.message
    });
  }
});


// ─── Bar consumption for a date ───────────────────────────────────────────────
router.get('/consumption', auth, (req, res) => {
  try {
    const date =
      req.query.date ||
      new Date().toISOString().slice(0, 10);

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

    res.status(500).json({
      error: err.message
    });
  }
});


// ─── Per-order breakdown for a specific ingredient on a date ──────────────────
router.get('/consumption/breakdown', auth, (req, res) => {
  try {
    const { ingredient_id, date } = req.query;

    const d =
      date ||
      new Date().toISOString().slice(0, 10);

    if (!ingredient_id) {
      return res.status(400).json({
        error: 'ingredient_id is required'
      });
    }

    const rows = db.prepare(`
      SELECT
        o.order_number,
        o.customer_name,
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

    res.json(
      rows.map(row => ({
        ...row,
        customer_name:
          row.customer_name ||
          row.guest_name ||
          null
      }))
    );

  } catch (err) {
    console.error('Failed to load bar consumption breakdown:', err);

    res.status(500).json({
      error: err.message
    });
  }
});


// ─── Bar sales report ────────────────────────────────────────────────────────
router.get('/sales', auth, (req, res) => {
  try {
    const { from, to } = req.query;

    const datePattern = /^\d{4}-\d{2}-\d{2}$/;

    if (
      !from ||
      !to ||
      !datePattern.test(from) ||
      !datePattern.test(to) ||
      from > to
    ) {
      return res.status(400).json({
        error: 'Valid from and to dates are required.'
      });
    }

    const orders = db.prepare(`
      SELECT
        o.id,
        o.order_number,
        o.status,
        o.customer_name,
        o.created_at,
        o.total_amount,
        t.number AS table_number,
        b.guest_name,

        (
          SELECT p.method
          FROM payments p
          WHERE p.order_id = o.id
          ORDER BY p.created_at DESC, p.id DESC
          LIMIT 1
        ) AS payment_method

      FROM orders o

      LEFT JOIN restaurant_tables t
        ON t.id = o.table_id

      LEFT JOIN bookings b
        ON b.id = o.booking_id

      WHERE
        date(o.created_at, '+2 hours') BETWEEN ? AND ?
        AND LOWER(COALESCE(o.status, '')) IN (
          'closed',
          'reversed',
          'cancelled',
          'canceled',
          'voided',
          'void',
          'refunded'
        )

      ORDER BY o.created_at DESC, o.id DESC
    `).all(from, to);

    if (!orders.length) {
      return res.json([]);
    }

    const ids = orders.map(o => o.id);
    const placeholders = ids.map(() => '?').join(',');

    const items = db.prepare(`
      SELECT
        oi.id,
        oi.order_id,
        oi.bar_product_id,
        oi.qty,
        oi.unit_price,
        oi.modifier_price,
        oi.line_total,
        oi.status,
        oi.voided_at,
        oi.void_reason,
        bp.name AS item_name

      FROM order_items oi

      LEFT JOIN bar_products bp
        ON bp.id = oi.bar_product_id

      WHERE
        oi.order_id IN (${placeholders})
        AND oi.bar_product_id IS NOT NULL

      ORDER BY oi.id ASC
    `).all(...ids);

    const itemsByOrder = {};

    for (const item of items) {
      if (!itemsByOrder[item.order_id]) {
        itemsByOrder[item.order_id] = [];
      }

      itemsByOrder[item.order_id].push({
        id: item.id,
        bar_product_id: item.bar_product_id,
        item_type: 'bar',
        item_name: item.item_name || 'Unknown bar product',
        name: item.item_name || 'Unknown bar product',
        qty: Number(item.qty) || 0,
        unit_price: Number(item.unit_price) || 0,
        modifier_price: Number(item.modifier_price) || 0,
        line_total: Number(item.line_total) || 0,
        status: item.status,
        voided_at: item.voided_at,
        void_reason: item.void_reason
      });
    }

    const result = orders
      .map(order => ({
        id: order.id,
        order_number: order.order_number,
        status: order.status,

        customer_name:
          order.customer_name ||
          order.guest_name ||
          '',

        guest_name: order.guest_name || '',
        table_number: order.table_number || null,

        total_amount: Number(order.total_amount) || 0,
        created_at: order.created_at,
        payment_method: order.payment_method || '',

        items: itemsByOrder[order.id] || []
      }))
      .filter(order => order.items.length > 0);

    res.set('Cache-Control', 'no-store');
    return res.json(result);

  } catch (err) {
    console.error('Bar sales report failed:', err);

    return res.status(500).json({
      error: 'Failed to load bar sales.',
      details: err.message
    });
  }
});


module.exports = router;
