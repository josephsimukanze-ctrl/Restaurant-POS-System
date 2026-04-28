const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    const { status, date } = req.query;
    let sql = 'SELECT o.*, t.number as table_number, b.guest_name FROM orders o LEFT JOIN restaurant_tables t ON t.id=o.table_id LEFT JOIN bookings b ON b.id=o.booking_id WHERE 1=1';
    const params = [];
    if (status) { sql += ' AND o.status=?'; params.push(status); }
    if (date)   { sql += ' AND date(o.created_at)=?'; params.push(date); }
    sql += ' ORDER BY o.created_at DESC';
    res.json(db.prepare(sql).all(...params));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', auth, (req, res) => {
  try {
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Not found' });
    const items = db.prepare(`
      SELECT oi.*, mi.name as item_name, mi.routes_to
      FROM order_items oi JOIN menu_items mi ON mi.id=oi.menu_item_id
      WHERE oi.order_id=?
    `).all(order.id);
    res.json({ ...order, items });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const { type, table_id, booking_id, items, notes } = req.body;
    const io = req.app.get('io');

    // Validate BOM exists for all items before placing order
    const missingBOM = [];
    for (const item of items) {
      const menuItem = db.prepare('SELECT * FROM menu_items WHERE id=?').get(item.menu_item_id);
      if (!menuItem) continue;
      const bomCount = db.prepare('SELECT COUNT(*) as n FROM bom WHERE menu_item_id=?').get(item.menu_item_id);
      if (bomCount.n === 0) missingBOM.push(menuItem.name);
    }
    if (missingBOM.length > 0) {
      return res.status(400).json({
        error: `The following items have no recipe (BOM) set up: ${missingBOM.join(', ')}. Please ask the manager to add BOM before ordering.`
      });
    }

    const orderId = db.transaction(() => {
      const orderNumber = 'ORD-' + Date.now();
      let subtotal = 0;

      const orderInfo = db.prepare(`
        INSERT INTO orders (order_number, type, table_id, booking_id, notes, created_by, sync_id)
        VALUES (?,?,?,?,?,?,?)
      `).run(orderNumber, type || 'table', table_id || null, booking_id || null, notes || '', req.user.id, randomUUID());

      const orderId = orderInfo.lastInsertRowid;

      for (const item of items) {
        const menuItem = db.prepare('SELECT * FROM menu_items WHERE id=?').get(item.menu_item_id);
        if (!menuItem) continue;

        const qty          = parseInt(item.qty || 1);
        const unitPrice    = parseFloat(menuItem.price);
        const modPrice     = parseFloat(item.modifier_price || 0);
        const lineTotal    = qty * (unitPrice + modPrice);
        subtotal          += lineTotal;

        const itemStatus = menuItem.routes_to === 'kitchen' ? 'in_kitchen' : 'in_bar';

        const itemInfo = db.prepare(`
          INSERT INTO order_items (order_id, menu_item_id, qty, unit_price, modifier_price, line_total, modifier_summary, status, notes, sync_id)
          VALUES (?,?,?,?,?,?,?,?,?,?)
        `).run(orderId, item.menu_item_id, qty, unitPrice, modPrice, lineTotal, item.modifier_summary || '', itemStatus, item.notes || '', randomUUID());

        const orderItemId = itemInfo.lastInsertRowid;

        // BOM deduction + logging
        // Always deduct from the location the menu item routes to (kitchen or bar)
        // 'both' routes to kitchen for deduction purposes
        const deductLocation = menuItem.routes_to === 'bar' ? 'bar' : 'kitchen';
        const bomRows = db.prepare('SELECT * FROM bom WHERE menu_item_id=?').all(item.menu_item_id);
        for (const bom of bomRows) {
          const totalQty    = bom.quantity * qty;
          const location    = deductLocation;
          const stockField  = location + '_stock';

          db.prepare(`UPDATE ingredients SET ${stockField} = ${stockField} - ?, updated_at=datetime('now') WHERE id=?`).run(totalQty, bom.ingredient_id);
          db.prepare('INSERT INTO bom_log (order_item_id, ingredient_id, location, qty_used) VALUES (?,?,?,?)').run(orderItemId, bom.ingredient_id, location, totalQty);
          db.prepare('INSERT INTO stock_movements (ingredient_id, location, movement_type, qty, reference_id, reference_type) VALUES (?,?,?,?,?,?)').run(bom.ingredient_id, location, 'bom_deduction', -totalQty, orderItemId, 'order_item');
        }
      }

      db.prepare("UPDATE orders SET subtotal=?, total_amount=?, updated_at=datetime('now') WHERE id=?").run(subtotal, subtotal, orderId);

      // Update table status
      if (table_id) db.prepare("UPDATE restaurant_tables SET status='occupied' WHERE id=?").run(table_id);

      return orderId;
    })();

    // Emit to kitchen/bar screens
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    const items2 = db.prepare('SELECT oi.*, mi.name as item_name, mi.routes_to FROM order_items oi JOIN menu_items mi ON mi.id=oi.menu_item_id WHERE oi.order_id=?').all(orderId);
    if (io) {
      io.to('kitchen').emit('new-order', { ...order, items: items2.filter(i => i.routes_to === 'kitchen') });
      io.to('bar').emit('new-order',     { ...order, items: items2.filter(i => i.routes_to === 'bar') });
    }

    res.status(201).json({ id: orderId, message: 'Order placed' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Update order status
router.patch('/:id/status', auth, (req, res) => {
  try {
    const { status } = req.body;
    db.prepare("UPDATE orders SET status=?, updated_at=datetime('now') WHERE id=?").run(status, req.params.id);
    if (status === 'closed') {
      const order = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id);
      if (order.table_id) db.prepare("UPDATE restaurant_tables SET status='available' WHERE id=?").run(order.table_id);
    }
    res.json({ message: 'Status updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
