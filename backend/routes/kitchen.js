
const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

// ============================================================
// ACTIVE KITCHEN ORDERS
// Includes individual customer name, table number and room.
// Each order remains separate, even when sharing a table.
// ============================================================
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
        r.number AS room_number,
        o.created_at,
        o.notes
      FROM orders o
      LEFT JOIN restaurant_tables t
        ON t.id = o.table_id
      LEFT JOIN bookings b
        ON b.id = o.booking_id
      LEFT JOIN rooms r
        ON r.id = b.room_id
      WHERE LOWER(o.status) = 'open'
      ORDER BY o.created_at ASC
    `).all();

    const getItems = db.prepare(`
      SELECT
        oi.*,
        mi.name AS item_name
      FROM order_items oi
      JOIN menu_items mi
        ON mi.id = oi.menu_item_id
      WHERE oi.order_id = ?
        AND mi.routes_to = 'kitchen'
        AND oi.status IN ('in_kitchen', 'ready')
      ORDER BY oi.id ASC
    `);

    const result = orders
      .map(order => {
        const items = getItems.all(order.id);

        return {
          ...order,
          customer_name:
            order.customer_name ||
            order.guest_name ||
            null,
          items
        };
      })
      .filter(order => order.items.length > 0);

    res.set('Cache-Control', 'no-store');
    res.json(result);

  } catch (err) {
    console.error('Kitchen orders error:', err);

    res.status(500).json({
      error: 'Failed to load kitchen orders',
      details: err.message
    });
  }
});


// ============================================================
// MARK ORDER ITEM AS READY
// ============================================================
router.patch('/items/:itemId/ready', auth, (req, res) => {
  try {
    const result = db.prepare(`
      UPDATE order_items
      SET
        status = 'ready',
        updated_at = datetime('now')
      WHERE id = ?
        AND status = 'in_kitchen'
    `).run(req.params.itemId);

    if (result.changes === 0) {
      return res.status(404).json({
        error: 'Kitchen item not found or already marked ready'
      });
    }

    const io = req.app.get('io');

    if (io) {
      io.emit('item-ready', {
        itemId: req.params.itemId
      });
    }

    res.json({
      message: 'Marked as ready'
    });

  } catch (err) {
    console.error('Mark item ready error:', err);

    res.status(500).json({
      error: err.message
    });
  }
});


// ============================================================
// KITCHEN CONSUMPTION FOR A DATE
// ============================================================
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
        i.kitchen_stock AS remaining
      FROM bom_log bl
      JOIN ingredients i
        ON i.id = bl.ingredient_id
      WHERE bl.location = 'kitchen'
        AND date(bl.created_at) = ?
      GROUP BY i.id
      ORDER BY i.name
    `).all(date);

    res.json(rows);

  } catch (err) {
    console.error('Kitchen consumption error:', err);

    res.status(500).json({
      error: err.message
    });
  }
});


// ============================================================
// PER-ORDER CONSUMPTION BREAKDOWN
// ============================================================
router.get('/consumption/breakdown', auth, (req, res) => {
  try {
    const { ingredient_id, date } = req.query;

    const d =
      date ||
      new Date().toISOString().slice(0, 10);

    const rows = db.prepare(`
      SELECT
        o.order_number,
        o.customer_name,
        t.number AS table_number,
        r.number AS room_number,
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
      LEFT JOIN rooms r
        ON r.id = b.room_id
      WHERE bl.ingredient_id = ?
        AND bl.location = 'kitchen'
        AND date(bl.created_at) = ?
      ORDER BY bl.created_at ASC
    `).all(ingredient_id, d);

    res.json(rows);

  } catch (err) {
    console.error('Kitchen consumption breakdown error:', err);

    res.status(500).json({
      error: err.message
    });
  }
});


// ============================================================
// KITCHEN SALES & TRANSACTIONS
// ============================================================
router.get('/sales', auth, (req, res) => {
  try {
    const { from, to } = req.query;

    const orders = db.prepare(`
      SELECT
        o.id,
        o.order_number,
        o.type,
        o.status,
        o.created_at,
        o.updated_at,
        o.customer_name,
        o.notes,
        t.number AS table_number,
        b.guest_name,
        r.number AS room_number,
        u.first_name || ' ' || u.last_name AS cashier_name
      FROM orders o
      LEFT JOIN restaurant_tables t
        ON t.id = o.table_id
      LEFT JOIN bookings b
        ON b.id = o.booking_id
      LEFT JOIN rooms r
        ON r.id = b.room_id
      LEFT JOIN users u
        ON u.id = o.created_by
      WHERE LOWER(o.status) IN (
        'closed',
        'reversed',
        'cancelled',
        'canceled',
        'voided',
        'refunded'
      )
      AND (? IS NULL OR date(o.created_at) >= date(?))
      AND (? IS NULL OR date(o.created_at) <= date(?))
      AND EXISTS (
        SELECT 1
        FROM order_items oi
        JOIN menu_items mi
          ON mi.id = oi.menu_item_id
        WHERE oi.order_id = o.id
          AND mi.routes_to = 'kitchen'
          AND (
            oi.bar_product_id IS NULL
            OR oi.bar_product_id = 0
          )
      )
      ORDER BY o.created_at DESC
    `).all(
      from || null,
      from || null,
      to || null,
      to || null
    );

    const getItems = db.prepare(`
      SELECT
        oi.id,
        oi.menu_item_id,
        mi.name AS item_name,
        oi.qty,
        oi.unit_price,
        oi.modifier_price,
        oi.line_total,
        oi.status,
        oi.voided_at,
        oi.void_reason,
        oi.modifier_summary,
        NULL AS bar_product_id,
        'kitchen' AS item_type
      FROM order_items oi
      JOIN menu_items mi
        ON mi.id = oi.menu_item_id
      WHERE oi.order_id = ?
        AND mi.routes_to = 'kitchen'
        AND (
          oi.bar_product_id IS NULL
          OR oi.bar_product_id = 0
        )
      ORDER BY oi.id
    `);

    const getPayments = db.prepare(`
      SELECT
        method,
        amount,
        created_at
      FROM payments
      WHERE order_id = ?
      ORDER BY created_at DESC
    `);

    const result = orders.map(order => {
      const items = getItems.all(order.id);
      const payments = getPayments.all(order.id);

      const voidedItem = items.find(
        item => item.void_reason
      );

      return {
        ...order,

        customer_name:
          order.customer_name ||
          order.guest_name ||
          null,

        items,
        payments,

        payment_method:
          payments[0]?.method || '',

        total_amount: items.reduce(
          (sum, item) =>
            sum + Number(item.line_total || 0),
          0
        ),

        void_reason:
          voidedItem?.void_reason || ''
      };
    });

    res.set('Cache-Control', 'no-store');
    res.json(result);

  } catch (err) {
    console.error('Kitchen sales error:', err);

    res.status(500).json({
      error: 'Failed to load kitchen sales',
      details: err.message
    });
  }
});


module.exports = router;
