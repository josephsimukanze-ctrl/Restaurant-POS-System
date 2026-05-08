const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');
const { buildKitchenTicket, buildBarTicket, buildCustomerBill, printReceiptPrinter, printToPrinter, printTicket } = require('../utils/escpos');

router.get('/', auth, (req, res) => {
  try {
    const { status, date } = req.query;
    const isPrivileged = ['administrator', 'manager'].includes((req.user.role || '').toLowerCase());
    let sql = 'SELECT o.*, t.number as table_number, b.guest_name FROM orders o LEFT JOIN restaurant_tables t ON t.id=o.table_id LEFT JOIN bookings b ON b.id=o.booking_id WHERE 1=1';
    const params = [];
    if (status) { sql += ' AND o.status=?'; params.push(status); }
    if (date)   { sql += ' AND date(o.created_at)=?'; params.push(date); }
    if (!isPrivileged) { sql += ' AND o.created_by=?'; params.push(req.user.id); }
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
      const orderNumber = require('../config/numberGen').generateNumber('ORD', 'order');
      let subtotal = 0;

      const orderSyncId = randomUUID();
      const orderInfo = db.prepare(`
        INSERT INTO orders (order_number, type, table_id, booking_id, notes, created_by, sync_id, synced)
        VALUES (?,?,?,?,?,?,?,0)
      `).run(orderNumber, type || 'table', table_id || null, booking_id || null, notes || '', req.user.id, orderSyncId);

      const orderId = orderInfo.lastInsertRowid;
      const ingSyncStmt = db.prepare('SELECT sync_id FROM ingredients WHERE id = ?');

      for (const item of items) {
        const menuItem = db.prepare('SELECT * FROM menu_items WHERE id=?').get(item.menu_item_id);
        if (!menuItem) continue;

        const qty          = parseInt(item.qty || 1);
        const unitPrice    = parseFloat(menuItem.price);
        const modPrice     = parseFloat(item.modifier_price || 0);
        const lineTotal    = qty * (unitPrice + modPrice);
        subtotal          += lineTotal;

        const itemStatus = menuItem.routes_to === 'kitchen' ? 'in_kitchen' : 'in_bar';
        const orderItemSyncId = randomUUID();

        const itemInfo = db.prepare(`
          INSERT INTO order_items (order_id, order_sync_id, menu_item_id, menu_item_sync_id, qty, unit_price, modifier_price, line_total, modifier_summary, status, notes, sync_id, synced)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0)
        `).run(orderId, orderSyncId, item.menu_item_id, menuItem.sync_id || null, qty, unitPrice, modPrice, lineTotal, item.modifier_summary || '', itemStatus, item.notes || '', orderItemSyncId);

        const orderItemId = itemInfo.lastInsertRowid;

        // BOM deduction + logging
        const deductLocation = menuItem.routes_to === 'bar' ? 'bar' : 'kitchen';
        const bomRows = db.prepare('SELECT * FROM bom WHERE menu_item_id=?').all(item.menu_item_id);
        for (const bom of bomRows) {
          const totalQty    = bom.quantity * qty;
          const location    = deductLocation;
          const stockField  = location + '_stock';
          const ingSyncId   = ingSyncStmt.get(bom.ingredient_id)?.sync_id || null;

          db.prepare(`UPDATE ingredients SET ${stockField} = ${stockField} - ?, synced=0, updated_at=datetime('now') WHERE id=?`).run(totalQty, bom.ingredient_id);
          db.prepare('INSERT INTO bom_log (order_item_id, ingredient_id, location, qty_used) VALUES (?,?,?,?)').run(orderItemId, bom.ingredient_id, location, totalQty);
          db.prepare(`
            INSERT INTO stock_movements (ingredient_id, ingredient_sync_id, location, movement_type, qty, reference_id, reference_sync_id, reference_type, sync_id, synced)
            VALUES (?,?,?,?,?,?,?,?,?,0)
          `).run(bom.ingredient_id, ingSyncId, location, 'bom_deduction', -totalQty, orderItemId, orderItemSyncId, 'order_item', randomUUID());
        }
      }

      db.prepare("UPDATE orders SET subtotal=?, total_amount=?, updated_at=datetime('now') WHERE id=?").run(subtotal, subtotal, orderId);

      // Update table status
      if (table_id) db.prepare("UPDATE restaurant_tables SET status='occupied' WHERE id=?").run(table_id);

      return orderId;
    })();

    // Emit to kitchen/bar screens
    const order  = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    const items2 = db.prepare('SELECT oi.*, mi.name as item_name, mi.routes_to FROM order_items oi JOIN menu_items mi ON mi.id=oi.menu_item_id WHERE oi.order_id=?').all(orderId);
    if (io) {
      io.to('kitchen').emit('new-order', { ...order, items: items2.filter(i => i.routes_to === 'kitchen') });
      io.to('bar').emit('new-order',     { ...order, items: items2.filter(i => i.routes_to === 'bar') });
    }

    // Auto-print to kitchen/bar printers (fire and forget — never blocks the response)
    setImmediate(async () => {
      try {
        const settings     = db.prepare('SELECT key, value FROM settings').all().reduce((o, r) => { o[r.key] = r.value; return o; }, {});
        const companyName  = settings.company_name    || 'SIDAN HUB';
        const address      = settings.company_address || '';
        const phone        = settings.company_phone   || '';
        const tagline      = settings.company_tagline || '';

        const waiter       = db.prepare("SELECT first_name || ' ' || last_name AS name FROM users WHERE id=?").get(order.created_by);
        const waiterName   = waiter?.name || '—';
        const table        = order.table_id ? db.prepare('SELECT number FROM restaurant_tables WHERE id=?').get(order.table_id) : null;
        const booking      = order.booking_id ? db.prepare('SELECT r.number as room_number FROM bookings b JOIN rooms r ON r.id=b.room_id WHERE b.id=?').get(order.booking_id) : null;
        const tableName    = table ? `Table ${table.number}` : booking ? `Room ${booking.room_number}` : 'Take Away';

        const kitchenItems = items2.filter(i => i.routes_to === 'kitchen' || i.routes_to === 'both');
        const barItems     = items2.filter(i => i.routes_to === 'bar'     || i.routes_to === 'both');

        if (kitchenItems.length > 0) {
          const ticket = buildKitchenTicket({ order, items: kitchenItems, waiterName, tableName, companyName, address, phone, tagline });
          await printToPrinter('kitchen', ticket, settings);
        }
        if (barItems.length > 0) {
          const ticket = buildBarTicket({ order, items: barItems, waiterName, tableName, companyName, address, phone, tagline });
          await printToPrinter('bar', ticket, settings);
        }
      } catch (_) { /* printer errors never affect the order */ }
    });

    res.status(201).json({ id: orderId, order_number: order.order_number, message: 'Order placed' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Add items to an existing open order
router.post('/:id/items', auth, (req, res) => {
  try {
    const { items } = req.body;
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.status !== 'open') return res.status(400).json({ error: 'Order is not open' });

    const missingBOM = [];
    for (const item of items) {
      const menuItem = db.prepare('SELECT * FROM menu_items WHERE id=?').get(item.menu_item_id);
      if (!menuItem) continue;
      const bomCount = db.prepare('SELECT COUNT(*) as n FROM bom WHERE menu_item_id=?').get(item.menu_item_id);
      if (bomCount.n === 0) missingBOM.push(menuItem.name);
    }
    if (missingBOM.length > 0) {
      return res.status(400).json({ error: `No recipe (BOM) set up for: ${missingBOM.join(', ')}` });
    }

    const io = req.app.get('io');
    const orderSyncId = order.sync_id || null;
    const ingSyncStmt = db.prepare('SELECT sync_id FROM ingredients WHERE id = ?');
    const newItems = db.transaction(() => {
      let addedSubtotal = 0;
      const addedItems = [];

      for (const item of items) {
        const menuItem = db.prepare('SELECT * FROM menu_items WHERE id=?').get(item.menu_item_id);
        if (!menuItem) continue;
        const qty         = parseInt(item.qty || 1);
        const unitPrice   = parseFloat(menuItem.price);
        const modPrice    = parseFloat(item.modifier_price || 0);
        const lineTotal   = qty * (unitPrice + modPrice);
        addedSubtotal    += lineTotal;

        const itemStatus = menuItem.routes_to === 'bar' ? 'in_bar' : 'in_kitchen';
        const orderItemSyncId = randomUUID();
        const itemInfo   = db.prepare(`
          INSERT INTO order_items (order_id, order_sync_id, menu_item_id, menu_item_sync_id, qty, unit_price, modifier_price, line_total, modifier_summary, status, notes, sync_id, synced)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0)
        `).run(order.id, orderSyncId, menuItem.id, menuItem.sync_id || null, qty, unitPrice, modPrice, lineTotal, item.modifier_summary || '', itemStatus, item.notes || '', orderItemSyncId);

        const orderItemId     = itemInfo.lastInsertRowid;
        const deductLocation  = menuItem.routes_to === 'bar' ? 'bar' : 'kitchen';
        const bomRows         = db.prepare('SELECT * FROM bom WHERE menu_item_id=?').all(menuItem.id);

        for (const bom of bomRows) {
          const totalQty   = bom.quantity * qty;
          const stockField = deductLocation + '_stock';
          const ingSyncId  = ingSyncStmt.get(bom.ingredient_id)?.sync_id || null;
          db.prepare(`UPDATE ingredients SET ${stockField} = ${stockField} - ?, synced=0, updated_at=datetime('now') WHERE id=?`).run(totalQty, bom.ingredient_id);
          db.prepare('INSERT INTO bom_log (order_item_id, ingredient_id, location, qty_used) VALUES (?,?,?,?)').run(orderItemId, bom.ingredient_id, deductLocation, totalQty);
          db.prepare(`
            INSERT INTO stock_movements (ingredient_id, ingredient_sync_id, location, movement_type, qty, reference_id, reference_sync_id, reference_type, sync_id, synced)
            VALUES (?,?,?,?,?,?,?,?,?,0)
          `).run(bom.ingredient_id, ingSyncId, deductLocation, 'bom_deduction', -totalQty, orderItemId, orderItemSyncId, 'order_item', randomUUID());
        }

        addedItems.push({ ...db.prepare('SELECT * FROM order_items WHERE id=?').get(orderItemId), item_name: menuItem.name, routes_to: menuItem.routes_to });
      }

      db.prepare("UPDATE orders SET subtotal=subtotal+?, total_amount=total_amount+?, updated_at=datetime('now') WHERE id=?").run(addedSubtotal, addedSubtotal, order.id);
      return addedItems;
    })();

    if (io) {
      const kitchenItems = newItems.filter(i => i.routes_to === 'kitchen');
      const barItems     = newItems.filter(i => i.routes_to === 'bar');
      if (kitchenItems.length > 0) io.to('kitchen').emit('new-order', { ...order, items: kitchenItems });
      if (barItems.length > 0)     io.to('bar').emit('new-order',     { ...order, items: barItems });
    }

    // Auto-print only the newly added items to kitchen/bar (mirrors the new-order flow)
    setImmediate(async () => {
      try {
        const settings    = db.prepare('SELECT key, value FROM settings').all().reduce((o, r) => { o[r.key] = r.value; return o; }, {});
        const companyName = settings.company_name    || 'SIDAN HUB';
        const address     = settings.company_address || '';
        const phone       = settings.company_phone   || '';
        const tagline     = settings.company_tagline || '';

        const waiter      = db.prepare("SELECT first_name || ' ' || last_name AS name FROM users WHERE id=?").get(order.created_by);
        const waiterName  = waiter?.name || '—';
        const table       = order.table_id   ? db.prepare('SELECT number FROM restaurant_tables WHERE id=?').get(order.table_id) : null;
        const booking     = order.booking_id ? db.prepare('SELECT r.number as room_number FROM bookings b JOIN rooms r ON r.id=b.room_id WHERE b.id=?').get(order.booking_id) : null;
        const tableName   = table ? `Table ${table.number}` : booking ? `Room ${booking.room_number}` : 'Take Away';

        const kitchenItems = newItems.filter(i => i.routes_to === 'kitchen' || i.routes_to === 'both');
        const barItems     = newItems.filter(i => i.routes_to === 'bar'     || i.routes_to === 'both');

        if (kitchenItems.length > 0) {
          const ticket = buildKitchenTicket({ order, items: kitchenItems, waiterName, tableName, companyName, address, phone, tagline, addOn: true });
          await printToPrinter('kitchen', ticket, settings);
        }
        if (barItems.length > 0) {
          const ticket = buildBarTicket({ order, items: barItems, waiterName, tableName, companyName, address, phone, tagline, addOn: true });
          await printToPrinter('bar', ticket, settings);
        }
      } catch (_) { /* printer errors never affect the response */ }
    });

    res.status(201).json({ message: 'Items added', count: newItems.length, order_number: order.order_number, id: order.id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Cancel an OPEN order — requires manager password + mandatory reason
router.post('/:id/cancel', auth, async (req, res) => {
  try {
    const { manager_password, reason } = req.body;
    if (!reason || !reason.trim()) return res.status(400).json({ error: 'A reason is required to cancel an order' });
    if (!manager_password)         return res.status(400).json({ error: 'Manager password is required' });

    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id);
    if (!order)                    return res.status(404).json({ error: 'Order not found' });
    if (order.status !== 'open')   return res.status(400).json({ error: 'Only open orders can be cancelled' });

    // Verify manager/admin password
    const bcrypt = require('bcrypt');
    const managers = db.prepare("SELECT * FROM users WHERE role IN ('Manager','Administrator') AND status='Active'").all();
    let approvedBy = null;
    for (const mgr of managers) {
      if (await bcrypt.compare(manager_password, mgr.password)) { approvedBy = mgr.id; break; }
    }
    if (!approvedBy) return res.status(401).json({ error: 'Invalid manager password' });

    db.transaction(() => {
      // Restore any BOM deductions already made for this order
      const bomLogs = db.prepare(`
        SELECT bl.* FROM bom_log bl
        JOIN order_items oi ON oi.id = bl.order_item_id
        WHERE oi.order_id = ?
      `).all(order.id);
      for (const log of bomLogs) {
        const stockField = log.location + '_stock';
        db.prepare(`UPDATE ingredients SET ${stockField} = ${stockField} + ?, synced=0, updated_at=datetime('now') WHERE id=?`).run(log.qty_used, log.ingredient_id);
      }

      // Mark order cancelled
      db.prepare("UPDATE orders SET status='cancelled', synced=0, updated_at=datetime('now') WHERE id=?").run(order.id);

      // Audit log
      db.prepare(
        "INSERT INTO order_audit_log (order_id, action, reason, requested_by, approved_by) VALUES (?,?,?,?,?)"
      ).run(order.id, 'cancel', reason.trim(), req.user.id, approvedBy);
    })();

    res.json({ message: 'Order cancelled' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Reverse a closed order — restores stock, marks reversed, removes CR
router.post('/:id/reverse', auth, (req, res) => {
  try {
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.status === 'reversed') return res.status(400).json({ error: 'Order already reversed' });
    if (order.status !== 'closed') return res.status(400).json({ error: 'Only closed orders can be reversed' });

    db.transaction(() => {
      // Restore stock for every BOM deduction on this order
      const bomLogs = db.prepare(`
        SELECT bl.* FROM bom_log bl
        JOIN order_items oi ON oi.id = bl.order_item_id
        WHERE oi.order_id = ?
      `).all(order.id);

      const ingSyncStmt = db.prepare('SELECT sync_id FROM ingredients WHERE id = ?');
      for (const log of bomLogs) {
        const stockField = log.location + '_stock';
        const ingSyncId  = ingSyncStmt.get(log.ingredient_id)?.sync_id || null;
        db.prepare(`UPDATE ingredients SET ${stockField} = ${stockField} + ?, synced=0, updated_at=datetime('now') WHERE id=?`).run(log.qty_used, log.ingredient_id);
        db.prepare(`
          INSERT INTO stock_movements (ingredient_id, ingredient_sync_id, location, movement_type, qty, reference_id, reference_sync_id, reference_type, notes, sync_id, synced)
          VALUES (?,?,?,?,?,?,?,?,?,?,0)
        `).run(log.ingredient_id, ingSyncId, log.location, 'adjustment', log.qty_used, order.id, order.sync_id || null, 'order_reversal', `Reversal of ${order.order_number}`, randomUUID());
      }

      // Mark order reversed
      db.prepare("UPDATE orders SET status='reversed', updated_at=datetime('now') WHERE id=?").run(order.id);

      // Remove associated payment and CR entry
      const payment = db.prepare('SELECT * FROM payments WHERE order_id=?').get(order.id);
      if (payment) {
        db.prepare("DELETE FROM cash_receipts WHERE source LIKE ?").run(`%${payment.payment_number}%`);
        db.prepare('DELETE FROM payments WHERE id=?').run(payment.id);
      }
    })();

    res.json({ message: 'Order reversed successfully' });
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

// Silent thermal print of customer bill
router.post('/:id/print-bill', auth, async (req, res) => {
  try {
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Not found' });

    const settings = db.prepare('SELECT key, value FROM settings').all().reduce((o, r) => { o[r.key] = r.value; return o; }, {});

    const items = db.prepare(`
      SELECT oi.*, mi.name as item_name
      FROM order_items oi JOIN menu_items mi ON mi.id=oi.menu_item_id
      WHERE oi.order_id=?
    `).all(order.id);

    const table   = order.table_id   ? db.prepare('SELECT number FROM restaurant_tables WHERE id=?').get(order.table_id) : null;
    const booking = order.booking_id ? db.prepare('SELECT r.number as room_number FROM bookings b JOIN rooms r ON r.id=b.room_id WHERE b.id=?').get(order.booking_id) : null;
    const tableName = table ? `Table ${table.number}` : booking ? `Room ${booking.room_number}` : 'Take Away';

    const ticket = buildCustomerBill({
      order,
      items,
      tableName,
      companyName: settings.company_name    || 'SIDAN HUB',
      address:     settings.company_address || '',
      phone:       settings.company_phone   || '',
      tagline:     settings.company_tagline || '',
    });

    await printReceiptPrinter(ticket, settings);
    res.json({ message: 'Printed' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
