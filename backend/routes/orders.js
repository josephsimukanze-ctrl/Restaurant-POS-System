const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');
const { buildKitchenTicket, buildBarTicket, buildCustomerBill, printReceiptPrinter, printToPrinter, printTicket } = require('../utils/escpos');
function refreshTableAvailability(tableId) {
  if (!tableId) return;

  const activeOrders = db.prepare(`
    SELECT COUNT(*) AS total
    FROM orders
    WHERE table_id = ?
      AND status = 'open'
  `).get(tableId);

  db.prepare(`
    UPDATE restaurant_tables
    SET status = ?
    WHERE id = ?
  `).run(
    activeOrders.total > 0 ? 'occupied' : 'available',
    tableId
  );
}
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
    const order = db.prepare(`
  SELECT
    o.*,
    b.guest_name,
    r.number AS room_number,
    t.number AS table_number
  FROM orders o
  LEFT JOIN bookings b ON b.id = o.booking_id
  LEFT JOIN rooms r ON r.id = b.room_id
  LEFT JOIN restaurant_tables t ON t.id = o.table_id
  WHERE o.id = ?
`).get(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Not found' });
    }

    const items = db.prepare(`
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
      LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
      LEFT JOIN bar_products bp ON bp.id = oi.bar_product_id
      WHERE oi.order_id = ?
    `).all(order.id);

    res.json({ ...order, items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', auth, (req, res) => {
  try {
    const {
  type,
  table_id,
  booking_id,
  customer_name,
  items,
  notes,
} = req.body;

let customerName = String(customer_name || '').trim();

// For room-service orders, use the registered booking guest.
if (!customerName && booking_id) {
  const booking = db.prepare(`
    SELECT guest_name
    FROM bookings
    WHERE id = ?
  `).get(booking_id);

  customerName = booking?.guest_name || '';
}

if (!customerName) {
  return res.status(400).json({
    error: 'Customer name is required before placing an order',
  });
}
    const io = req.app.get('io');

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Add at least one item' });
    }

    // Validate menu BOMs and independent bar products.
    const missingBOM = [];

    for (const item of items) {
      const isBarProduct =
        item.item_type === 'bar' || item.bar_product_id != null;

      const qty = Number(item.qty || 1);

      if (!Number.isInteger(qty) || qty <= 0) {
        return res.status(400).json({
          error: 'Item quantities must be positive whole numbers',
        });
      }

      if (isBarProduct) {
        const product = db.prepare(`
          SELECT id, name, stock_quantity
          FROM bar_products
          WHERE id = ?
            AND status = 'Active'
            AND deleted_at IS NULL
        `).get(item.bar_product_id);

        if (!product) {
          return res.status(400).json({
            error: `Bar product not found or inactive (ID: ${item.bar_product_id})`,
          });
        }

        if (Number(product.stock_quantity) < qty) {
          return res.status(400).json({
            error: `Insufficient stock for ${product.name}. Available: ${product.stock_quantity}`,
          });
        }

        continue;
      }

      const menuItem = db.prepare(`
        SELECT * FROM menu_items WHERE id = ?
      `).get(item.menu_item_id);

      if (!menuItem) {
        return res.status(400).json({
          error: `Menu item not found (ID: ${item.menu_item_id})`,
        });
      }

      const bomCount = db.prepare(`
        SELECT COUNT(*) AS n
        FROM bom
        WHERE menu_item_id = ?
      `).get(item.menu_item_id);

      if (bomCount.n === 0) {
        missingBOM.push(menuItem.name);
      }
    }

    if (missingBOM.length > 0) {
      return res.status(400).json({
        error: `The following items have no recipe (BOM) set up: ${missingBOM.join(', ')}. Please ask the manager to add BOM before ordering.`,
      });
    }

    const orderId = db.transaction(() => {
      const orderNumber = require('../config/numberGen')
        .generateNumber('ORD', 'order');

      let subtotal = 0;

      const orderSyncId = randomUUID();

      const orderInfo = db.prepare(`
      INSERT INTO orders (
        order_number,
        type,
        table_id,
        booking_id,
        customer_name,
        notes,
        created_by,
        sync_id,
        synced
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(
      orderNumber,
      type || 'table',
      table_id || null,
      booking_id || null,
      customerName,
      notes || '',
      req.user.id,
      orderSyncId
    );

      const orderId = orderInfo.lastInsertRowid;

      const ingSyncStmt = db.prepare(`
        SELECT sync_id FROM ingredients WHERE id = ?
      `);

      for (const item of items) {
        const qty = Number(item.qty || 1);
        const modPrice = Number(item.modifier_price || 0);
        const orderItemSyncId = randomUUID();

        const isBarProduct =
          item.item_type === 'bar' || item.bar_product_id != null;

        // Independent bar product.
        if (isBarProduct) {
          const product = db.prepare(`
            SELECT *
            FROM bar_products
            WHERE id = ?
              AND status = 'Active'
              AND deleted_at IS NULL
          `).get(item.bar_product_id);

          if (!product) {
            throw new Error('Bar product is no longer available');
          }

          const stockBefore = Number(product.stock_quantity);
          const stockAfter = stockBefore - qty;

          if (stockBefore < qty) {
            throw new Error(
              `Insufficient stock for ${product.name}. Available: ${stockBefore}`
            );
          }

          const unitPrice = Number(product.selling_price);
          const lineTotal = qty * (unitPrice + modPrice);

          subtotal += lineTotal;

          const itemInfo = db.prepare(`
            INSERT INTO order_items (
              order_id,
              order_sync_id,
              menu_item_id,
              menu_item_sync_id,
              bar_product_id,
              qty,
              unit_price,
              modifier_price,
              line_total,
              modifier_summary,
              status,
              notes,
              sync_id,
              synced
            )
            VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, 'in_bar', ?, ?, 0)
          `).run(
            orderId,
            orderSyncId,
            product.id,
            qty,
            unitPrice,
            modPrice,
            lineTotal,
            item.modifier_summary || '',
            item.notes || '',
            orderItemSyncId
          );

          const orderItemId = Number(itemInfo.lastInsertRowid);

          const stockUpdate = db.prepare(`
            UPDATE bar_products
            SET stock_quantity = ?,
                synced = 0,
                updated_at = datetime('now')
            WHERE id = ?
              AND stock_quantity >= ?
          `).run(stockAfter, product.id, qty);

          if (stockUpdate.changes !== 1) {
            throw new Error(`Could not deduct stock for ${product.name}`);
          }

          db.prepare(`
            INSERT INTO bar_stock_movements (
              product_id,
              movement_type,
              quantity,
              quantity_before,
              quantity_after,
              reference_type,
              reference_id,
              note,
              user_id,
              sync_id,
              synced
            )
            VALUES (?, 'SALE', ?, ?, ?, 'ORDER_ITEM', ?, ?, ?, ?, 0)
          `).run(
            product.id,
            qty,
            stockBefore,
            stockAfter,
            orderItemId,
            `Sale on order ${orderNumber}`,
            req.user.id,
            randomUUID()
          );

          continue;
        }

        // Normal kitchen/bar menu item: existing BOM behavior.
        const menuItem = db.prepare(`
          SELECT * FROM menu_items WHERE id = ?
        `).get(item.menu_item_id);

        if (!menuItem) {
          throw new Error(`Menu item not found: ${item.menu_item_id}`);
        }

        const unitPrice = Number(menuItem.price);
        const lineTotal = qty * (unitPrice + modPrice);

        subtotal += lineTotal;

        const itemStatus =
          menuItem.routes_to === 'kitchen' ? 'in_kitchen' : 'in_bar';

        const itemInfo = db.prepare(`
          INSERT INTO order_items (
            order_id,
            order_sync_id,
            menu_item_id,
            menu_item_sync_id,
            qty,
            unit_price,
            modifier_price,
            line_total,
            modifier_summary,
            status,
            notes,
            sync_id,
            synced
          )
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0)
        `).run(
          orderId,
          orderSyncId,
          item.menu_item_id,
          menuItem.sync_id || null,
          qty,
          unitPrice,
          modPrice,
          lineTotal,
          item.modifier_summary || '',
          itemStatus,
          item.notes || '',
          orderItemSyncId
        );

        const orderItemId = Number(itemInfo.lastInsertRowid);

        // Existing kitchen/bar ingredient BOM deduction.
        const deductLocation =
          menuItem.routes_to === 'bar' ? 'bar' : 'kitchen';

        const bomRows = db.prepare(`
          SELECT * FROM bom WHERE menu_item_id = ?
        `).all(item.menu_item_id);

        for (const bom of bomRows) {
          const totalQty = bom.quantity * qty;
          const stockField = deductLocation + '_stock';
          const ingSyncId =
            ingSyncStmt.get(bom.ingredient_id)?.sync_id || null;

          db.prepare(`
            UPDATE ingredients
            SET ${stockField} = ${stockField} - ?,
                synced = 0,
                updated_at = datetime('now')
            WHERE id = ?
          `).run(totalQty, bom.ingredient_id);

          db.prepare(`
            INSERT INTO bom_log (
              order_item_id, ingredient_id, location, qty_used
            )
            VALUES (?,?,?,?)
          `).run(
            orderItemId,
            bom.ingredient_id,
            deductLocation,
            totalQty
          );

          db.prepare(`
            INSERT INTO stock_movements (
              ingredient_id,
              ingredient_sync_id,
              location,
              movement_type,
              qty,
              reference_id,
              reference_sync_id,
              reference_type,
              sync_id,
              synced
            )
            VALUES (?,?,?,?,?,?,?,?,?,0)
          `).run(
            bom.ingredient_id,
            ingSyncId,
            deductLocation,
            'bom_deduction',
            -totalQty,
            orderItemId,
            orderItemSyncId,
            'order_item',
            randomUUID()
          );
        }
      }

      db.prepare(`
        UPDATE orders
        SET subtotal = ?,
            total_amount = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(subtotal, subtotal, orderId);

      if (table_id) {
        db.prepare(`
          UPDATE restaurant_tables
          SET status = 'occupied'
          WHERE id = ?
        `).run(table_id);
      }

      return orderId;
    })();

    // Retrieve both menu items and independent bar products.
    const order = db.prepare(`
      SELECT * FROM orders WHERE id = ?
    `).get(orderId);

    const items2 = db.prepare(`
      SELECT
        oi.*,
        COALESCE(mi.name, bp.name) AS item_name,
        COALESCE(mi.routes_to, 'bar') AS routes_to,
        CASE
          WHEN oi.bar_product_id IS NOT NULL THEN 'bar'
          ELSE 'menu'
        END AS item_type
      FROM order_items oi
      LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
      LEFT JOIN bar_products bp ON bp.id = oi.bar_product_id
      WHERE oi.order_id = ?
    `).all(orderId);

    if (io) {
      io.to('kitchen').emit('new-order', {
        ...order,
        items: items2.filter(
          i => i.routes_to === 'kitchen' || i.routes_to === 'both'
        ),
      });

      io.to('bar').emit('new-order', {
        ...order,
        items: items2.filter(
          i => i.routes_to === 'bar' || i.routes_to === 'both'
        ),
      });
    }

    // Auto-print kitchen/bar tickets.
    setImmediate(async () => {
      try {
        const settings = db.prepare(`
          SELECT key, value FROM settings
        `).all().reduce((o, r) => {
          o[r.key] = r.value;
          return o;
        }, {});

        const companyName = settings.company_name || 'SIDAN HUB';
        const address = settings.company_address || '';
        const phone = settings.company_phone || '';
        const tagline = settings.company_tagline || '';

        const waiter = db.prepare(`
          SELECT first_name || ' ' || last_name AS name
          FROM users WHERE id = ?
        `).get(order.created_by);

        const waiterName = waiter?.name || '—';

        const table = order.table_id
          ? db.prepare(`
              SELECT number FROM restaurant_tables WHERE id = ?
            `).get(order.table_id)
          : null;

        const booking = order.booking_id
          ? db.prepare(`
              SELECT r.number AS room_number
              FROM bookings b
              JOIN rooms r ON r.id = b.room_id
              WHERE b.id = ?
            `).get(order.booking_id)
          : null;

        const tableName = table
          ? `Table ${table.number}`
          : booking
            ? `Room ${booking.room_number}`
            : 'Take Away';

        const kitchenItems = items2.filter(
          i => i.routes_to === 'kitchen' || i.routes_to === 'both'
        );

        const barItems = items2.filter(
          i => i.routes_to === 'bar' || i.routes_to === 'both'
        );

        if (kitchenItems.length > 0) {
          const ticket = buildKitchenTicket({
            order, items: kitchenItems, waiterName, tableName,
            companyName, address, phone, tagline,
          });

          await printToPrinter('kitchen', ticket, settings);
        }

        if (barItems.length > 0) {
          const ticket = buildBarTicket({
            order, items: barItems, waiterName, tableName,
            companyName, address, phone, tagline,
          });

          await printToPrinter('bar', ticket, settings);
        }
      } catch (_) {
        // Printer errors never affect the order.
      }
    });

  res.status(201).json({
    id: orderId,
    order_number: order.order_number,
    customer_name: order.customer_name,
    total_amount: order.total_amount,
    message: 'Order placed',
  });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// Add items to an existing open order
router.post('/:id/items', auth, (req, res) => {
  try {
    const { items } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Add at least one item' });
    }

    const order = db.prepare(
      'SELECT * FROM orders WHERE id=?'
    ).get(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (order.status !== 'open') {
      return res.status(400).json({ error: 'Order is not open' });
    }

    const missingBOM = [];

    // Validate all items before modifying stock or the order.
    for (const item of items) {
      const isBarProduct =
        item.item_type === 'bar' || item.bar_product_id != null;

      const qty = Number(item.qty || 1);

      if (!Number.isInteger(qty) || qty <= 0) {
        return res.status(400).json({
          error: 'Item quantities must be positive whole numbers',
        });
      }

      if (isBarProduct) {
        if (!item.bar_product_id) {
          return res.status(400).json({
            error: 'Bar product ID is required',
          });
        }

        const product = db.prepare(`
          SELECT id, name, stock_quantity
          FROM bar_products
          WHERE id = ?
            AND status = 'Active'
            AND deleted_at IS NULL
        `).get(item.bar_product_id);

        if (!product) {
          return res.status(400).json({
            error: `Bar product not found or inactive (ID: ${item.bar_product_id})`,
          });
        }

        if (Number(product.stock_quantity) < qty) {
          return res.status(400).json({
            error: `Insufficient stock for ${product.name}. Available: ${product.stock_quantity}`,
          });
        }

        continue;
      }

      const menuItem = db.prepare(`
        SELECT * FROM menu_items WHERE id = ?
      `).get(item.menu_item_id);

      if (!menuItem) {
        return res.status(400).json({
          error: `Menu item not found (ID: ${item.menu_item_id})`,
        });
      }

      const bomCount = db.prepare(`
        SELECT COUNT(*) AS n
        FROM bom
        WHERE menu_item_id = ?
      `).get(item.menu_item_id);

      if (bomCount.n === 0) {
        missingBOM.push(menuItem.name);
      }
    }

    if (missingBOM.length > 0) {
      return res.status(400).json({
        error: `No recipe (BOM) set up for: ${missingBOM.join(', ')}`,
      });
    }

    const io = req.app.get('io');
    const orderSyncId = order.sync_id || null;

    const ingSyncStmt = db.prepare(`
      SELECT sync_id FROM ingredients WHERE id = ?
    `);

    const newItems = db.transaction(() => {
      let addedSubtotal = 0;
      const addedItems = [];

      for (const item of items) {
        const qty = Number(item.qty || 1);
        const modPrice = Number(item.modifier_price || 0);
        const orderItemSyncId = randomUUID();

        const isBarProduct =
          item.item_type === 'bar' || item.bar_product_id != null;

        // Independent bar product.
        if (isBarProduct) {
          const product = db.prepare(`
            SELECT *
            FROM bar_products
            WHERE id = ?
              AND status = 'Active'
              AND deleted_at IS NULL
          `).get(item.bar_product_id);

          if (!product) {
            throw new Error('Bar product is no longer available');
          }

          const stockBefore = Number(product.stock_quantity);
          const stockAfter = stockBefore - qty;

          if (stockBefore < qty) {
            throw new Error(
              `Insufficient stock for ${product.name}. Available: ${stockBefore}`
            );
          }

          const unitPrice = Number(product.selling_price);
          const lineTotal = qty * (unitPrice + modPrice);

          addedSubtotal += lineTotal;

          const itemInfo = db.prepare(`
            INSERT INTO order_items (
              order_id,
              order_sync_id,
              menu_item_id,
              menu_item_sync_id,
              bar_product_id,
              qty,
              unit_price,
              modifier_price,
              line_total,
              modifier_summary,
              status,
              notes,
              sync_id,
              synced
            )
            VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, 'in_bar', ?, ?, 0)
          `).run(
            order.id,
            orderSyncId,
            product.id,
            qty,
            unitPrice,
            modPrice,
            lineTotal,
            item.modifier_summary || '',
            item.notes || '',
            orderItemSyncId
          );

          const orderItemId = Number(itemInfo.lastInsertRowid);

          const stockUpdate = db.prepare(`
            UPDATE bar_products
            SET stock_quantity = ?,
                synced = 0,
                updated_at = datetime('now')
            WHERE id = ?
              AND stock_quantity >= ?
          `).run(stockAfter, product.id, qty);

          if (stockUpdate.changes !== 1) {
            throw new Error(`Could not deduct stock for ${product.name}`);
          }

          db.prepare(`
            INSERT INTO bar_stock_movements (
              product_id,
              movement_type,
              quantity,
              quantity_before,
              quantity_after,
              reference_type,
              reference_id,
              note,
              user_id,
              sync_id,
              synced
            )
            VALUES (?, 'SALE', ?, ?, ?, 'ORDER_ITEM', ?, ?, ?, ?, 0)
          `).run(
            product.id,
            qty,
            stockBefore,
            stockAfter,
            orderItemId,
            `Sale on order ${order.order_number}`,
            req.user.id,
            randomUUID()
          );

          addedItems.push({
            ...db.prepare(`
              SELECT * FROM order_items WHERE id = ?
            `).get(orderItemId),
            item_name: product.name,
            routes_to: 'bar',
            item_type: 'bar',
          });

          continue;
        }

        // Normal menu item with existing BOM deduction.
        const menuItem = db.prepare(`
          SELECT * FROM menu_items WHERE id = ?
        `).get(item.menu_item_id);

        if (!menuItem) {
          throw new Error(`Menu item not found: ${item.menu_item_id}`);
        }

        const unitPrice = Number(menuItem.price);
        const lineTotal = qty * (unitPrice + modPrice);

        addedSubtotal += lineTotal;

        const itemStatus =
          menuItem.routes_to === 'kitchen' ? 'in_kitchen' : 'in_bar';

        const itemInfo = db.prepare(`
          INSERT INTO order_items (
            order_id,
            order_sync_id,
            menu_item_id,
            menu_item_sync_id,
            qty,
            unit_price,
            modifier_price,
            line_total,
            modifier_summary,
            status,
            notes,
            sync_id,
            synced
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        `).run(
          order.id,
          orderSyncId,
          menuItem.id,
          menuItem.sync_id || null,
          qty,
          unitPrice,
          modPrice,
          lineTotal,
          item.modifier_summary || '',
          itemStatus,
          item.notes || '',
          orderItemSyncId
        );

        const orderItemId = Number(itemInfo.lastInsertRowid);

        const deductLocation =
          menuItem.routes_to === 'bar' ? 'bar' : 'kitchen';

        const bomRows = db.prepare(`
          SELECT * FROM bom WHERE menu_item_id = ?
        `).all(menuItem.id);

        for (const bom of bomRows) {
          const totalQty = bom.quantity * qty;
          const stockField = deductLocation + '_stock';

          const ingSyncId =
            ingSyncStmt.get(bom.ingredient_id)?.sync_id || null;

          db.prepare(`
            UPDATE ingredients
            SET ${stockField} = ${stockField} - ?,
                synced = 0,
                updated_at = datetime('now')
            WHERE id = ?
          `).run(totalQty, bom.ingredient_id);

          db.prepare(`
            INSERT INTO bom_log (
              order_item_id, ingredient_id, location, qty_used
            )
            VALUES (?, ?, ?, ?)
          `).run(
            orderItemId,
            bom.ingredient_id,
            deductLocation,
            totalQty
          );

          db.prepare(`
            INSERT INTO stock_movements (
              ingredient_id,
              ingredient_sync_id,
              location,
              movement_type,
              qty,
              reference_id,
              reference_sync_id,
              reference_type,
              sync_id,
              synced
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
          `).run(
            bom.ingredient_id,
            ingSyncId,
            deductLocation,
            'bom_deduction',
            -totalQty,
            orderItemId,
            orderItemSyncId,
            'order_item',
            randomUUID()
          );
        }

        addedItems.push({
          ...db.prepare(`
            SELECT * FROM order_items WHERE id = ?
          `).get(orderItemId),
          item_name: menuItem.name,
          routes_to: menuItem.routes_to,
          item_type: 'menu',
        });
      }

      // Update the existing order balance.
      db.prepare(`
        UPDATE orders
        SET subtotal = COALESCE(subtotal, 0) + ?,
            total_amount = COALESCE(total_amount, 0) + ?,
            synced = 0,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(addedSubtotal, addedSubtotal, order.id);

      return addedItems;
    })();

    // Send newly added items to the appropriate stations.
    if (io) {
      const kitchenItems = newItems.filter(
        i => i.routes_to === 'kitchen' || i.routes_to === 'both'
      );

      const barItems = newItems.filter(
        i => i.routes_to === 'bar' || i.routes_to === 'both'
      );

      if (kitchenItems.length > 0) {
        io.to('kitchen').emit('new-order', {
          ...order,
          items: kitchenItems,
        });
      }

      if (barItems.length > 0) {
        io.to('bar').emit('new-order', {
          ...order,
          items: barItems,
        });
      }
    }

    // Auto-print newly added items.
    setImmediate(async () => {
      try {
        const settings = db.prepare(`
          SELECT key, value FROM settings
        `).all().reduce((o, r) => {
          o[r.key] = r.value;
          return o;
        }, {});

        const companyName = settings.company_name || 'SIDAN HUB';
        const address = settings.company_address || '';
        const phone = settings.company_phone || '';
        const tagline = settings.company_tagline || '';

        const waiter = db.prepare(`
          SELECT first_name || ' ' || last_name AS name
          FROM users WHERE id = ?
        `).get(order.created_by);

        const waiterName = waiter?.name || '—';

        const table = order.table_id
          ? db.prepare(`
              SELECT number FROM restaurant_tables WHERE id = ?
            `).get(order.table_id)
          : null;

        const booking = order.booking_id
          ? db.prepare(`
              SELECT r.number AS room_number
              FROM bookings b
              JOIN rooms r ON r.id = b.room_id
              WHERE b.id = ?
            `).get(order.booking_id)
          : null;

        const tableName = table
          ? `Table ${table.number}`
          : booking
            ? `Room ${booking.room_number}`
            : 'Take Away';

        const kitchenItems = newItems.filter(
          i => i.routes_to === 'kitchen' || i.routes_to === 'both'
        );

        const barItems = newItems.filter(
          i => i.routes_to === 'bar' || i.routes_to === 'both'
        );

        if (kitchenItems.length > 0) {
          const ticket = buildKitchenTicket({
            order,
            items: kitchenItems,
            waiterName,
            tableName,
            companyName,
            address,
            phone,
            tagline,
            addOn: true,
          });

          await printToPrinter('kitchen', ticket, settings);
        }

        if (barItems.length > 0) {
          const ticket = buildBarTicket({
            order,
            items: barItems,
            waiterName,
            tableName,
            companyName,
            address,
            phone,
            tagline,
            addOn: true,
          });

          await printToPrinter('bar', ticket, settings);
        }
      } catch (err) {
        console.error('Add-on printing error:', err.message);
      }
    });

    // Return the updated order balance and added items.
    const updatedOrder = db.prepare(`
      SELECT * FROM orders WHERE id = ?
    `).get(order.id);

    res.status(201).json({
      message: 'Items added',
      count: newItems.length,
      order_number: updatedOrder.order_number,
      id: updatedOrder.id,
      total_amount: updatedOrder.total_amount,
      items: newItems,
    });

  } catch (err) {
    console.error('Add order items error:', err);
    res.status(500).json({ error: err.message });
  }
});



// Cancel an OPEN order — requires manager password + mandatory reason
router.post('/:id/cancel', auth, async (req, res) => {
  try {
    const { manager_password, reason } = req.body;

    if (!reason || !reason.trim()) {
      return res.status(400).json({
        error: 'A reason is required to cancel an order',
      });
    }

    if (!manager_password) {
      return res.status(400).json({
        error: 'Manager password is required',
      });
    }

    const order = db.prepare(
      'SELECT * FROM orders WHERE id = ?'
    ).get(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (order.status !== 'open') {
      return res.status(400).json({
        error: 'Only open orders can be cancelled',
      });
    }

    const bcrypt = require('bcrypt');

    const managers = db.prepare(`
      SELECT id, password
      FROM users
      WHERE LOWER(role) IN ('manager', 'administrator')
        AND status = 'Active'
    `).all();

    let approvedBy = null;

    for (const manager of managers) {
      if (await bcrypt.compare(manager_password, manager.password)) {
        approvedBy = manager.id;
        break;
      }
    }

    if (!approvedBy) {
      return res.status(401).json({
        error: 'Invalid manager password',
      });
    }

    db.transaction(() => {
      const activeItems = db.prepare(`
        SELECT *
        FROM order_items
        WHERE order_id = ?
          AND voided_at IS NULL
      `).all(order.id);

      const ingSyncStmt = db.prepare(`
        SELECT sync_id
        FROM ingredients
        WHERE id = ?
      `);

      for (const item of activeItems) {
        // Restore independent bar product stock.
        if (item.bar_product_id != null) {
          const product = db.prepare(`
            SELECT *
            FROM bar_products
            WHERE id = ?
          `).get(item.bar_product_id);

          if (!product) {
            throw new Error(
              `Bar product not found for order item ${item.id}`
            );
          }

          const before = Number(product.stock_quantity);
          const restored = Number(item.qty);
          const after = before + restored;

          db.prepare(`
            UPDATE bar_products
            SET stock_quantity = ?,
                synced = 0,
                updated_at = datetime('now')
            WHERE id = ?
          `).run(after, product.id);

          db.prepare(`
            INSERT INTO bar_stock_movements (
              product_id,
              movement_type,
              quantity,
              quantity_before,
              quantity_after,
              reference_type,
              reference_id,
              note,
              user_id,
              sync_id,
              synced
            )
            VALUES (?, 'CANCEL', ?, ?, ?, 'ORDER_ITEM', ?, ?, ?, ?, 0)
          `).run(
            product.id,
            restored,
            before,
            after,
            item.id,
            `Order ${order.order_number} cancelled`,
            req.user.id,
            randomUUID()
          );

          continue;
        }

        // Restore ingredient stock from original BOM logs.
        const logs = db.prepare(`
          SELECT *
          FROM bom_log
          WHERE order_item_id = ?
        `).all(item.id);

        for (const log of logs) {
          const stockField = log.location + '_stock';

          if (!['kitchen_stock', 'bar_stock'].includes(stockField)) {
            throw new Error(`Invalid stock location: ${log.location}`);
          }

          const syncId =
            ingSyncStmt.get(log.ingredient_id)?.sync_id || null;

          db.prepare(`
            UPDATE ingredients
            SET ${stockField} = ${stockField} + ?,
                synced = 0,
                updated_at = datetime('now')
            WHERE id = ?
          `).run(log.qty_used, log.ingredient_id);

          db.prepare(`
            INSERT INTO stock_movements (
              ingredient_id,
              ingredient_sync_id,
              location,
              movement_type,
              qty,
              reference_id,
              reference_sync_id,
              reference_type,
              notes,
              sync_id,
              synced
            )
            VALUES (?, ?, ?, 'adjustment', ?, ?, ?, ?, ?, ?, 0)
          `).run(
            log.ingredient_id,
            syncId,
            log.location,
            log.qty_used,
            item.id,
            item.sync_id || null,
            'order_item_cancel',
            `Order ${order.order_number} cancelled`,
            randomUUID()
          );
        }
      }

      // Mark the order cancelled after restoring all its items.
      db.prepare(`
        UPDATE orders
        SET status = 'cancelled',
            synced = 0,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(order.id);

      // Keep a permanent cancellation audit record.
      db.prepare(`
        INSERT INTO order_audit_log (
          order_id,
          action,
          reason,
          requested_by,
          approved_by
        )
        VALUES (?, ?, ?, ?, ?)
      `).run(
        order.id,
        'cancel',
        reason.trim(),
        req.user.id,
        approvedBy
      );

      // Keep the table occupied if another open order remains.
      if (order.table_id) {
        const remainingOrders = db.prepare(`
          SELECT COUNT(*) AS total
          FROM orders
          WHERE table_id = ?
            AND status = 'open'
        `).get(order.table_id);

        db.prepare(`
          UPDATE restaurant_tables
          SET status = ?
          WHERE id = ?
        `).run(
          remainingOrders.total > 0 ? 'occupied' : 'available',
          order.table_id
        );
      }
    })();

    res.json({
      message: 'Order cancelled successfully',
      order_id: order.id,
      order_number: order.order_number,
    });

  } catch (err) {
    console.error('Cancel order error:', err);

    res.status(500).json({
      error: err.message || 'Failed to cancel order',
    });
  }
});



// Void one item from an OPEN order.
// Requires manager/admin password and a mandatory reason.
router.post('/:id/items/:itemId/void', auth, async (req, res) => {
  try {
    const { manager_password, reason } = req.body;

    if (!reason || !reason.trim()) {
      return res.status(400).json({
        error: 'A reason is required to remove an item',
      });
    }

    if (!manager_password) {
      return res.status(400).json({
        error: 'Manager password is required',
      });
    }

    const order = db.prepare(`
      SELECT *
      FROM orders
      WHERE id = ?
    `).get(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (order.status !== 'open') {
      return res.status(400).json({
        error: 'Items can only be removed from open orders',
      });
    }

    const item = db.prepare(`
      SELECT
        oi.*,
        COALESCE(mi.name, bp.name) AS item_name
      FROM order_items oi
      LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
      LEFT JOIN bar_products bp ON bp.id = oi.bar_product_id
      WHERE oi.id = ?
        AND oi.order_id = ?
    `).get(req.params.itemId, order.id);

    if (!item) {
      return res.status(404).json({
        error: 'Order item not found',
      });
    }

    if (item.voided_at) {
      return res.status(400).json({
        error: 'This item has already been removed',
      });
    }

    if (['ready', 'served'].includes(
      String(item.status || '').toLowerCase()
    )) {
      return res.status(400).json({
        error: 'Prepared or served items cannot be removed through this operation',
      });
    }

    const bcrypt = require('bcrypt');

    const managers = db.prepare(`
      SELECT id, password
      FROM users
      WHERE LOWER(role) IN ('manager', 'administrator')
        AND status = 'Active'
    `).all();

    let approvedBy = null;

    for (const manager of managers) {
      if (await bcrypt.compare(manager_password, manager.password)) {
        approvedBy = manager.id;
        break;
      }
    }

    if (!approvedBy) {
      return res.status(401).json({
        error: 'Invalid manager password',
      });
    }

    const result = db.transaction(() => {
      // Recheck the order and item inside the transaction.
      const currentOrder = db.prepare(`
        SELECT status
        FROM orders
        WHERE id = ?
      `).get(order.id);

      if (!currentOrder || currentOrder.status !== 'open') {
        throw new Error('Order is no longer open');
      }

      const currentItem = db.prepare(`
        SELECT *
        FROM order_items
        WHERE id = ?
          AND order_id = ?
          AND voided_at IS NULL
      `).get(item.id, order.id);

      if (!currentItem) {
        throw new Error('Item has already been removed');
      }

      // Restore independent bar product stock.
      if (currentItem.bar_product_id != null) {
        const product = db.prepare(`
          SELECT *
          FROM bar_products
          WHERE id = ?
        `).get(currentItem.bar_product_id);

        if (!product) {
          throw new Error('Original bar product could not be found');
        }

        const before = Number(product.stock_quantity);
        const restored = Number(currentItem.qty);
        const after = before + restored;

        db.prepare(`
          UPDATE bar_products
          SET stock_quantity = ?,
              synced = 0,
              updated_at = datetime('now')
          WHERE id = ?
        `).run(after, product.id);

        db.prepare(`
          INSERT INTO bar_stock_movements (
            product_id,
            movement_type,
            quantity,
            quantity_before,
            quantity_after,
            reference_type,
            reference_id,
            note,
            user_id,
            sync_id,
            synced
          )
          VALUES (?, 'VOID', ?, ?, ?, 'ORDER_ITEM', ?, ?, ?, ?, 0)
        `).run(
          product.id,
          restored,
          before,
          after,
          currentItem.id,
          `Item removed from order ${order.order_number}`,
          req.user.id,
          randomUUID()
        );

      } else {
        // Restore original BOM deductions.
        const logs = db.prepare(`
          SELECT *
          FROM bom_log
          WHERE order_item_id = ?
        `).all(currentItem.id);

        const ingSyncStmt = db.prepare(`
          SELECT sync_id
          FROM ingredients
          WHERE id = ?
        `);

        for (const log of logs) {
          const stockField = log.location + '_stock';

          if (!['kitchen_stock', 'bar_stock'].includes(stockField)) {
            throw new Error(`Invalid stock location: ${log.location}`);
          }

          const syncId =
            ingSyncStmt.get(log.ingredient_id)?.sync_id || null;

          db.prepare(`
            UPDATE ingredients
            SET ${stockField} = ${stockField} + ?,
                synced = 0,
                updated_at = datetime('now')
            WHERE id = ?
          `).run(log.qty_used, log.ingredient_id);

          db.prepare(`
            INSERT INTO stock_movements (
              ingredient_id,
              ingredient_sync_id,
              location,
              movement_type,
              qty,
              reference_id,
              reference_sync_id,
              reference_type,
              notes,
              sync_id,
              synced
            )
            VALUES (?, ?, ?, 'adjustment', ?, ?, ?, ?, ?, ?, 0)
          `).run(
            log.ingredient_id,
            syncId,
            log.location,
            log.qty_used,
            currentItem.id,
            currentItem.sync_id || null,
            'order_item_void',
            `Item removed from order ${order.order_number}`,
            randomUUID()
          );
        }
      }

      // Soft void. Never delete the original order item.
      const voidedAt = new Date().toISOString();

      const update = db.prepare(`
        UPDATE order_items
        SET voided_at = ?,
            voided_by = ?,
            void_reason = ?,
            synced = 0,
            updated_at = datetime('now')
        WHERE id = ?
          AND voided_at IS NULL
      `).run(
        voidedAt,
        req.user.id,
        reason.trim(),
        currentItem.id
      );

      if (update.changes !== 1) {
        throw new Error('Item could not be marked as removed');
      }

      // Preserve a permanent audit snapshot.
      db.prepare(`
        INSERT INTO order_item_audit_log (
          order_id,
          order_item_id,
          item_name,
          original_qty,
          original_unit_price,
          original_line_total,
          reason,
          requested_by,
          approved_by
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        order.id,
        currentItem.id,
        item.item_name || 'Unknown item',
        currentItem.qty,
        currentItem.unit_price,
        currentItem.line_total,
        reason.trim(),
        req.user.id,
        approvedBy
      );

      // Recalculate the order from active items.
      const totals = db.prepare(`
        SELECT COALESCE(SUM(line_total), 0) AS subtotal
        FROM order_items
        WHERE order_id = ?
          AND voided_at IS NULL
      `).get(order.id);

      db.prepare(`
        UPDATE orders
        SET subtotal = ?,
            total_amount = ?,
            synced = 0,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(totals.subtotal, totals.subtotal, order.id);

      return totals.subtotal;
    })();

    res.json({
      message: 'Item removed successfully',
      order_id: order.id,
      order_number: order.order_number,
      item_id: item.id,
      item_name: item.item_name,
      restored_stock: true,
      new_total: result,
    });

  } catch (err) {
    console.error('Void order item error:', err);

    res.status(500).json({
      error: err.message || 'Failed to remove order item',
    });
  }
});


// Reverse a CLOSED order.
// Restores stock only for items that have not already been voided.
router.post('/:id/reverse', auth, (req, res) => {
  try {
    const order = db.prepare(`
      SELECT *
      FROM orders
      WHERE id = ?
    `).get(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (order.status === 'reversed') {
      return res.status(400).json({
        error: 'Order already reversed',
      });
    }

    if (order.status !== 'closed') {
      return res.status(400).json({
        error: 'Only closed orders can be reversed',
      });
    }

    db.transaction(() => {
      const activeItems = db.prepare(`
        SELECT *
        FROM order_items
        WHERE order_id = ?
          AND voided_at IS NULL
      `).all(order.id);

      const ingSyncStmt = db.prepare(`
        SELECT sync_id
        FROM ingredients
        WHERE id = ?
      `);

      for (const item of activeItems) {
        if (item.bar_product_id != null) {
          const product = db.prepare(`
            SELECT *
            FROM bar_products
            WHERE id = ?
          `).get(item.bar_product_id);

          if (!product) {
            throw new Error(
              `Bar product not found for order item ${item.id}`
            );
          }

          const before = Number(product.stock_quantity);
          const restored = Number(item.qty);
          const after = before + restored;

          db.prepare(`
            UPDATE bar_products
            SET stock_quantity = ?,
                synced = 0,
                updated_at = datetime('now')
            WHERE id = ?
          `).run(after, product.id);

          db.prepare(`
            INSERT INTO bar_stock_movements (
              product_id,
              movement_type,
              quantity,
              quantity_before,
              quantity_after,
              reference_type,
              reference_id,
              note,
              user_id,
              sync_id,
              synced
            )
            VALUES (?, 'REVERSAL', ?, ?, ?, 'ORDER_ITEM', ?, ?, ?, ?, 0)
          `).run(
            product.id,
            restored,
            before,
            after,
            item.id,
            `Reversal of order ${order.order_number}`,
            req.user.id,
            randomUUID()
          );

          continue;
        }

        const logs = db.prepare(`
          SELECT *
          FROM bom_log
          WHERE order_item_id = ?
        `).all(item.id);

        for (const log of logs) {
          const stockField = log.location + '_stock';

          if (!['kitchen_stock', 'bar_stock'].includes(stockField)) {
            throw new Error(`Invalid stock location: ${log.location}`);
          }

          const syncId =
            ingSyncStmt.get(log.ingredient_id)?.sync_id || null;

          db.prepare(`
            UPDATE ingredients
            SET ${stockField} = ${stockField} + ?,
                synced = 0,
                updated_at = datetime('now')
            WHERE id = ?
          `).run(log.qty_used, log.ingredient_id);

          db.prepare(`
            INSERT INTO stock_movements (
              ingredient_id,
              ingredient_sync_id,
              location,
              movement_type,
              qty,
              reference_id,
              reference_sync_id,
              reference_type,
              notes,
              sync_id,
              synced
            )
            VALUES (?, ?, ?, 'adjustment', ?, ?, ?, ?, ?, ?, 0)
          `).run(
            log.ingredient_id,
            syncId,
            log.location,
            log.qty_used,
            item.id,
            item.sync_id || null,
            'order_reversal',
            `Reversal of ${order.order_number}`,
            randomUUID()
          );
        }
      }

      db.prepare(`
        UPDATE orders
        SET status = 'reversed',
            synced = 0,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(order.id);

      const payment = db.prepare(`
        SELECT *
        FROM payments
        WHERE order_id = ?
      `).get(order.id);

      if (payment) {
        db.prepare(`
          DELETE FROM cash_receipts
          WHERE source LIKE ?
        `).run(`%${payment.payment_number}%`);

        db.prepare(`
          DELETE FROM payments
          WHERE id = ?
        `).run(payment.id);
      }
    })();

    res.json({
      message: 'Order reversed successfully',
    });

  } catch (err) {
    console.error('Reverse order error:', err);

    res.status(500).json({
      error: err.message || 'Failed to reverse order',
    });
  }
});

// // Reverse a closed order — restores stock, marks reversed, removes CR
// router.post('/:id/reverse', auth, (req, res) => {
//   try {
//     const order = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id);
//     if (!order) return res.status(404).json({ error: 'Order not found' });
//     if (order.status === 'reversed') return res.status(400).json({ error: 'Order already reversed' });
//     if (order.status !== 'closed') return res.status(400).json({ error: 'Only closed orders can be reversed' });

//     db.transaction(() => {
//       // Restore stock for every BOM deduction on this order
//       const bomLogs = db.prepare(`
//         SELECT bl.* FROM bom_log bl
//         JOIN order_items oi ON oi.id = bl.order_item_id
//         WHERE oi.order_id = ?
//       `).all(order.id);

//       const ingSyncStmt = db.prepare('SELECT sync_id FROM ingredients WHERE id = ?');
//       for (const log of bomLogs) {
//         const stockField = log.location + '_stock';
//         const ingSyncId  = ingSyncStmt.get(log.ingredient_id)?.sync_id || null;
//         db.prepare(`UPDATE ingredients SET ${stockField} = ${stockField} + ?, synced=0, updated_at=datetime('now') WHERE id=?`).run(log.qty_used, log.ingredient_id);
//         db.prepare(`
//           INSERT INTO stock_movements (ingredient_id, ingredient_sync_id, location, movement_type, qty, reference_id, reference_sync_id, reference_type, notes, sync_id, synced)
//           VALUES (?,?,?,?,?,?,?,?,?,?,0)
//         `).run(log.ingredient_id, ingSyncId, log.location, 'adjustment', log.qty_used, order.id, order.sync_id || null, 'order_reversal', `Reversal of ${order.order_number}`, randomUUID());
//       }

//       // Mark order reversed
//       db.prepare("UPDATE orders SET status='reversed', updated_at=datetime('now') WHERE id=?").run(order.id);

//       // Remove associated payment and CR entry
//       const payment = db.prepare('SELECT * FROM payments WHERE order_id=?').get(order.id);
//       if (payment) {
//         db.prepare("DELETE FROM cash_receipts WHERE source LIKE ?").run(`%${payment.payment_number}%`);
//         db.prepare('DELETE FROM payments WHERE id=?').run(payment.id);
//       }
//     })();

//     res.json({ message: 'Order reversed successfully' });
//   } catch (err) { res.status(500).json({ error: err.message }); }
// });

// Update order status

// Update order status
router.patch('/:id/status', auth, (req, res) => {
  try {
    const { status } = req.body;

    const allowedStatuses = [
      'open',
      'closed',
      'cancelled',
      'reversed',
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        error: 'Invalid order status',
      });
    }

    const order = db.prepare(`
      SELECT *
      FROM orders
      WHERE id = ?
    `).get(req.params.id);

    if (!order) {
      return res.status(404).json({
        error: 'Order not found',
      });
    }

    db.transaction(() => {
      db.prepare(`
        UPDATE orders
        SET status = ?,
            synced = 0,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(status, order.id);

      // Update table availability based on ALL remaining open orders.
      if (order.table_id && ['closed', 'cancelled', 'reversed', 'open'].includes(status)) {
        const remaining = db.prepare(`
          SELECT COUNT(*) AS total
          FROM orders
          WHERE table_id = ?
            AND status = 'open'
        `).get(order.table_id);

        db.prepare(`
          UPDATE restaurant_tables
          SET status = ?
          WHERE id = ?
        `).run(
          remaining.total > 0 ? 'occupied' : 'available',
          order.table_id
        );
      }
    })();

    res.json({
      message: 'Status updated successfully',
    });

  } catch (err) {
    console.error('Update order status error:', err);

    res.status(500).json({
      error: err.message,
    });
  }
});

// Silent thermal print of customer bill
router.post('/:id/print-bill', auth, async (req, res) => {
  try {
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Not found' });

    const settings = db.prepare('SELECT key, value FROM settings').all().reduce((o, r) => { o[r.key] = r.value; return o; }, {});

   
const items = db.prepare(`
  SELECT
    oi.*,
    COALESCE(mi.name, bp.name) AS item_name,
    COALESCE(mi.routes_to, 'bar') AS routes_to,
    CASE
      WHEN oi.bar_product_id IS NOT NULL THEN 'bar'
      ELSE 'menu'
    END AS item_type
  FROM order_items oi
  LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
  LEFT JOIN bar_products bp ON bp.id = oi.bar_product_id
  WHERE oi.order_id = ?
    AND oi.voided_at IS NULL
  ORDER BY oi.id ASC
`).all(order.id);

    const table   = order.table_id   ? db.prepare('SELECT number FROM restaurant_tables WHERE id=?').get(order.table_id) : null;
    const booking = order.booking_id ? db.prepare('SELECT r.number as room_number FROM bookings b JOIN rooms r ON r.id=b.room_id WHERE b.id=?').get(order.booking_id) : null;
    const tableName = table ? `Table ${table.number}` : booking ? `Room ${booking.room_number}` : 'Take Away';

    const vatEnabled = ['true', '1', 'yes', 'on'].includes(
  String(settings.vat_enabled || '').trim().toLowerCase()
);

const parsedVatRate = Number(settings.vat_rate);
const vatRate = Number.isFinite(parsedVatRate)
  ? Math.min(100, Math.max(0, parsedVatRate))
  : 0;

const ticket = buildCustomerBill({
  order,
  items,
  tableName,
  companyName: settings.company_name || 'SIDAN HUB',
  address: settings.company_address || '',
  phone: settings.company_phone || '',
  tagline: settings.company_tagline || '',
  vatEnabled,
  vatRate,
});

    await printReceiptPrinter(ticket, settings);
    res.json({ message: 'Printed' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
