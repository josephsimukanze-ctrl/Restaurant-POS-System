const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { buildZReport, printReceiptPrinter } = require('../utils/escpos');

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
        COALESCE(SUM(o.total_amount), 0) as revenue,
        COALESCE(SUM(bl.qty_used * i.avg_cost), 0) as ingredient_cost,
        COALESCE((
          SELECT SUM(cr.difference)
          FROM cash_reports cr
          WHERE cr.date = date(o.created_at)
        ), 0) as cash_difference,
        COALESCE((
          SELECT SUM(sci.variance * COALESCE(ing.avg_cost, 0))
          FROM stock_count_items sci
          JOIN stock_counts sc ON sc.id = sci.count_id
          JOIN ingredients ing ON ing.id = sci.ingredient_id
          WHERE sc.count_date = date(o.created_at)
        ), 0) as stock_variance_value,
        COALESCE((
          SELECT SUM(pv.amount)
          FROM payment_vouchers pv
          WHERE pv.payment_date = date(o.created_at)
        ), 0) as pv_expenses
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
    const { from, to, cashier_id } = req.query;

    let sql = `
      SELECT
        b.id,
        b.booking_number,
        b.check_in_date,
        b.check_out_date,
        r.number AS room_number,
        rt.name AS room_type,
        b.guest_name,
        b.num_nights,
        b.rate_per_night,
        b.room_charge,
        b.status,
        u.first_name || ' ' || u.last_name AS checked_in_by
      FROM bookings b
      JOIN rooms r ON r.id = b.room_id
      LEFT JOIN room_types rt ON rt.id = r.room_type_id
      LEFT JOIN users u ON u.id = b.created_by
      WHERE 1 = 1
    `;

    const params = [];

    // Filter by check-out date because this report measures
    // room revenue by the date the guest checks out.
    if (from) {
      sql += ' AND b.check_out_date >= ?';
      params.push(from);
    }

    if (to) {
      sql += ' AND b.check_out_date <= ?';
      params.push(to);
    }

    if (cashier_id) {
      sql += ' AND b.created_by = ?';
      params.push(cashier_id);
    }

    sql += ' ORDER BY b.check_out_date DESC, b.created_at DESC';

    const rows = db.prepare(sql).all(...params);

    res.json(rows);
  } catch (err) {
    console.error('Room revenue report error:', err);
    res.status(500).json({ error: err.message });
  }
});


// Transactions list (individual closed/reversed orders)
router.get('/transactions', auth, (req, res) => {
  try {
    const { from, to, cashier_id, location } = req.query;
    const params = [
      from || null, from || null,
      to || null, to || null
    ];

    let sql;

    if (location === 'kitchen' || location === 'bar') {
      const productJoin = location === 'bar'
        ? `JOIN bar_products bp ON bp.id = oi.bar_product_id`
        : `JOIN menu_items mi ON mi.id = oi.menu_item_id
           AND mi.routes_to = 'kitchen'`;

      sql = `
        SELECT
          o.id, o.order_number, o.type, o.status,
          o.created_at, o.notes,
          t.number AS table_number,
          b.guest_name,
          u.first_name || ' ' || u.last_name AS cashier_name,
          COUNT(oi.id) AS item_count,
          COALESCE(SUM(oi.line_total), 0) AS total_amount,
          COALESCE(SUM(oi.line_total), 0) AS subtotal
        FROM orders o
        JOIN order_items oi ON oi.order_id = o.id
        ${productJoin}
        LEFT JOIN restaurant_tables t ON t.id = o.table_id
        LEFT JOIN bookings b ON b.id = o.booking_id
        LEFT JOIN users u ON u.id = o.created_by
        WHERE o.status IN ('closed', 'reversed')
          AND (? IS NULL OR date(o.created_at) >= ?)
          AND (? IS NULL OR date(o.created_at) <= ?)
      `;

      if (cashier_id) {
        sql += ' AND o.created_by = ?';
        params.push(cashier_id);
      }

      sql += `
        GROUP BY o.id
        HAVING item_count > 0
        ORDER BY o.created_at DESC
      `;
    } else {
      sql = `
        SELECT
          o.id, o.order_number, o.type, o.status,
          o.subtotal, o.total_amount, o.created_at, o.notes,
          t.number AS table_number,
          b.guest_name,
          u.first_name || ' ' || u.last_name AS cashier_name,
          COUNT(oi.id) AS item_count
        FROM orders o
        LEFT JOIN restaurant_tables t ON t.id = o.table_id
        LEFT JOIN bookings b ON b.id = o.booking_id
        LEFT JOIN users u ON u.id = o.created_by
        LEFT JOIN order_items oi ON oi.order_id = o.id
        WHERE o.status IN ('closed', 'reversed')
          AND (? IS NULL OR date(o.created_at) >= ?)
          AND (? IS NULL OR date(o.created_at) <= ?)
      `;

      if (cashier_id) {
        sql += ' AND o.created_by = ?';
        params.push(cashier_id);
      }

      if (location === 'lodge') {
        sql += " AND o.type = 'room_service'";
      }

      sql += ' GROUP BY o.id ORDER BY o.created_at DESC';
    }

    res.json(db.prepare(sql).all(...params));
  } catch (err) {
    console.error('Transactions report error:', err);
    res.status(500).json({ error: err.message });
  }
});


// Cashiers who had sales in a period
router.get('/cashiers', auth, (req, res) => {
  try {
    const { from, to } = req.query;
    const rows = db.prepare(`
      SELECT DISTINCT u.id, u.first_name || ' ' || u.last_name as full_name
      FROM orders o JOIN users u ON u.id = o.created_by
      WHERE o.status IN ('closed','reversed')
      AND (? IS NULL OR date(o.created_at) >= ?)
      AND (? IS NULL OR date(o.created_at) <= ?)
      ORDER BY full_name
    `).all(from || null, from || null, to || null, to || null);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});


router.get('/item-summary', auth, (req, res) => {
  try {
    const { from, to, location } = req.query;

    const params = [
      from || null, from || null,
      to || null, to || null
    ];

    let sql;

    if (location === 'bar') {
      sql = `
        SELECT
          bp.id,
          bp.name AS item_name,
          bc.name AS category_name,
          'bar' AS routes_to,
          SUM(oi.qty) AS total_qty,
          AVG(oi.unit_price + oi.modifier_price) AS avg_price,
          SUM(oi.line_total) AS total_revenue,
          bp.buying_price AS unit_cost
        FROM order_items oi
        JOIN bar_products bp ON bp.id = oi.bar_product_id
        LEFT JOIN bar_categories bc ON bc.id = bp.category_id
        JOIN orders o ON o.id = oi.order_id
        WHERE o.status = 'closed'
          AND (? IS NULL OR date(o.created_at) >= ?)
          AND (? IS NULL OR date(o.created_at) <= ?)
        GROUP BY bp.id
        ORDER BY total_revenue DESC
      `;
    } else {
      sql = `
        SELECT
          mi.id,
          mi.name AS item_name,
          mc.name AS category_name,
          mi.routes_to,
          SUM(oi.qty) AS total_qty,
          AVG(oi.unit_price + oi.modifier_price) AS avg_price,
          SUM(oi.line_total) AS total_revenue,
          COALESCE((
            SELECT SUM(b.quantity * COALESCE(i.avg_cost, 0))
            FROM bom b
            JOIN ingredients i ON i.id = b.ingredient_id
            WHERE b.menu_item_id = mi.id
          ), 0) AS unit_cost
        FROM order_items oi
        JOIN menu_items mi ON mi.id = oi.menu_item_id
        LEFT JOIN menu_categories mc ON mc.id = mi.category_id
        JOIN orders o ON o.id = oi.order_id
        WHERE o.status = 'closed'
          AND (? IS NULL OR date(o.created_at) >= ?)
          AND (? IS NULL OR date(o.created_at) <= ?)
      `;

      if (location === 'restaurant') {
        sql += " AND o.type = 'table'";
      }

      if (location === 'lodge') {
        sql += " AND o.type = 'room_service'";
      }

      sql += ' GROUP BY mi.id ORDER BY total_revenue DESC';
    }

    const rows = db.prepare(sql).all(...params);

    const result = rows.map(r => {
      const totalCost =
        parseFloat(r.unit_cost || 0) *
        parseFloat(r.total_qty || 0);

      const revenue = parseFloat(r.total_revenue || 0);
      const grossProfit = revenue - totalCost;

      const margin = revenue > 0
        ? (grossProfit / revenue) * 100
        : 0;

      return {
        ...r,
        total_cost: totalCost,
        gross_profit: grossProfit,
        margin
      };
    });

    res.json(result);
  } catch (err) {
    console.error('Item summary report error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Breakdown for a specific menu item
router.get('/item-breakdown', auth, (req, res) => {
  try {
    const { menu_item_id, from, to } = req.query;
    const rows = db.prepare(`
      SELECT o.order_number, o.type, o.created_at,
             t.number as table_number, b.guest_name,
             oi.qty, oi.unit_price, oi.modifier_price, oi.line_total
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      LEFT JOIN restaurant_tables t ON t.id = o.table_id
      LEFT JOIN bookings b ON b.id = o.booking_id
      WHERE oi.menu_item_id = ? AND o.status = 'closed'
      AND (? IS NULL OR date(o.created_at) >= ?)
      AND (? IS NULL OR date(o.created_at) <= ?)
      ORDER BY o.created_at DESC
    `).all(menu_item_id, from || null, from || null, to || null, to || null);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Dashboard summary
// Z-Report — cashier end-of-shift summary
router.get('/z-report', auth, (req, res) => {
  try {
    const date      = req.query.date || new Date().toISOString().slice(0, 10);
    const cashierId = req.query.cashier_id ? parseInt(req.query.cashier_id) : null;

    const baseWhere = cashierId
      ? "o.status IN ('closed','reversed') AND date(o.created_at) = ? AND o.created_by = ?"
      : "o.status IN ('closed','reversed') AND date(o.created_at) = ?";
    const baseParams = cashierId ? [date, cashierId] : [date];

    // Cashier info
    const cashier = cashierId
      ? db.prepare("SELECT id, first_name || ' ' || last_name AS full_name, role FROM users WHERE id = ?").get(cashierId)
      : null;

    // Transaction list
    const orders = db.prepare(`
      SELECT o.id, o.order_number, o.type, o.status, o.total_amount, o.created_at,
             t.number as table_number, b.guest_name,
             COUNT(oi.id) as item_count
      FROM orders o
      LEFT JOIN restaurant_tables t ON t.id = o.table_id
      LEFT JOIN bookings b ON b.id = o.booking_id
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE ${baseWhere}
      GROUP BY o.id ORDER BY o.created_at ASC
    `).all(...baseParams);

    // Payment method breakdown
    const payments = db.prepare(`
      SELECT p.method, COALESCE(SUM(p.amount), 0) as total, COUNT(*) as count
      FROM payments p
      JOIN orders o ON o.id = p.order_id
      WHERE ${baseWhere}
      GROUP BY p.method
    `).all(...baseParams);

    const closed   = orders.filter(o => o.status === 'closed');
    const reversed = orders.filter(o => o.status === 'reversed');
    const totalRev = closed.reduce((s, o) => s + parseFloat(o.total_amount || 0), 0);

    res.json({
      date, cashier,
      orders,
      payments,
      summary: {
        total_orders:    closed.length,
        total_reversals: reversed.length,
        total_revenue:   parseFloat(totalRev.toFixed(2)),
      },
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Print Z-Report directly to the receipt printer (raw ESC/POS, no browser)
router.post('/z-report/print', auth, async (req, res) => {
  try {
    const date      = req.query.date || new Date().toISOString().slice(0, 10);
    const cashierId = req.query.cashier_id ? parseInt(req.query.cashier_id) : null;

    const baseWhere = cashierId
      ? "o.status IN ('closed','reversed') AND date(o.created_at) = ? AND o.created_by = ?"
      : "o.status IN ('closed','reversed') AND date(o.created_at) = ?";
    const baseParams = cashierId ? [date, cashierId] : [date];

    const cashier = cashierId
      ? db.prepare("SELECT id, first_name || ' ' || last_name AS full_name, role FROM users WHERE id = ?").get(cashierId)
      : null;

    const orders = db.prepare(`
      SELECT o.id, o.order_number, o.type, o.status, o.total_amount, o.created_at,
             t.number as table_number, b.guest_name,
             COUNT(oi.id) as item_count
      FROM orders o
      LEFT JOIN restaurant_tables t ON t.id = o.table_id
      LEFT JOIN bookings b ON b.id = o.booking_id
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE ${baseWhere}
      GROUP BY o.id ORDER BY o.created_at ASC
    `).all(...baseParams);

    const payments = db.prepare(`
      SELECT p.method, COALESCE(SUM(p.amount), 0) as total, COUNT(*) as count
      FROM payments p
      JOIN orders o ON o.id = p.order_id
      WHERE ${baseWhere}
      GROUP BY p.method
    `).all(...baseParams);

    const closed   = orders.filter(o => o.status === 'closed');
    const reversed = orders.filter(o => o.status === 'reversed');
    const totalRev = closed.reduce((s, o) => s + parseFloat(o.total_amount || 0), 0);

    const settings = db.prepare('SELECT key, value FROM settings').all().reduce((o, r) => { o[r.key] = r.value; return o; }, {});
    const ticket = buildZReport({
      date, cashier, orders, payments,
      summary: {
        total_orders:    closed.length,
        total_reversals: reversed.length,
        total_revenue:   parseFloat(totalRev.toFixed(2)),
      },
      companyName: settings.company_name    || 'SIDAN HUB',
      address:     settings.company_address || '',
      phone:       settings.company_phone   || '',
      tagline:     settings.company_tagline || '',
    });

    await printReceiptPrinter(ticket, settings);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/dashboard', auth, (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const todaySales     = db.prepare("SELECT COALESCE(SUM(total_amount),0) as total FROM orders WHERE status='closed' AND date(created_at)=?").get(today);
    const weeklyRevenue  = db.prepare("SELECT COALESCE(SUM(total_amount),0) as total FROM orders WHERE status='closed' AND date(created_at) >= date('now','-7 days')").get();
    const openOrders     = db.prepare("SELECT COUNT(*) as n FROM orders WHERE status='open'").get();
    const occupiedTables = db.prepare("SELECT COUNT(*) as n FROM restaurant_tables WHERE status='occupied'").get();
    const occupiedRooms  = db.prepare("SELECT COUNT(*) as n FROM rooms WHERE status='occupied'").get();
    const lowStock       = db.prepare("SELECT COUNT(*) as n FROM ingredients WHERE store_stock <= reorder_level AND deleted_at IS NULL AND reorder_level > 0").get();

    const salesTrend = db.prepare(`
      SELECT date(created_at) as date, COALESCE(SUM(total_amount),0) as total
      FROM orders WHERE status='closed' AND date(created_at) >= date('now','-6 days')
      GROUP BY date(created_at) ORDER BY date(created_at)
    `).all();

    const salesByCategory = db.prepare(`
      SELECT COALESCE(mc.name,'Uncategorized') as category, COALESCE(SUM(oi.line_total),0) as total
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      JOIN menu_items mi ON mi.id = oi.menu_item_id
      LEFT JOIN menu_categories mc ON mc.id = mi.category_id
      WHERE o.status='closed' AND date(o.created_at) >= date('now','-6 days')
      GROUP BY mc.name ORDER BY total DESC
    `).all();

    const topItems = db.prepare(`
      SELECT mi.name as item_name, SUM(oi.qty) as units_sold, SUM(oi.line_total) as revenue
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      JOIN menu_items mi ON mi.id = oi.menu_item_id
      WHERE o.status='closed' AND date(o.created_at) >= date('now','-6 days')
      GROUP BY mi.id ORDER BY revenue DESC LIMIT 5
    `).all();

    const lowStockItems = db.prepare(`
      SELECT name, store_stock, unit, reorder_level
      FROM ingredients
      WHERE store_stock <= reorder_level AND deleted_at IS NULL AND reorder_level > 0
      ORDER BY store_stock ASC LIMIT 8
    `).all();

    res.json({
      today_sales:      todaySales.total,
      weekly_revenue:   weeklyRevenue.total,
      open_orders:      openOrders.n,
      occupied_tables:  occupiedTables.n,
      occupied_rooms:   occupiedRooms.n,
      low_stock_alerts: lowStock.n,
      sales_trend:      salesTrend,
      sales_by_category: salesByCategory,
      top_items:        topItems,
      low_stock_items:  lowStockItems,
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});


// Sales trend for a selected date range
router.get('/sales-trend', auth, (req, res) => {
  try {
    const { from, to } = req.query;

    const datePattern = /^\d{4}-\d{2}-\d{2}$/;

    if (!from || !to || !datePattern.test(from) || !datePattern.test(to)) {
      return res.status(400).json({ error: 'Valid from and to dates are required.' });
    }

    if (from > to) {
      return res.status(400).json({ error: 'From date must be on or before To date.' });
    }

    const salesTrend = db.prepare(`
      SELECT
        date(created_at) AS date,
        COALESCE(SUM(total_amount), 0) AS total
      FROM orders
      WHERE status = 'closed'
        AND date(created_at) >= date(?)
        AND date(created_at) <= date(?)
      GROUP BY date(created_at)
      ORDER BY date(created_at)
    `).all(from, to);

    const salesByCategory = db.prepare(`
      SELECT
        COALESCE(mc.name, 'Uncategorized') AS category,
        COALESCE(SUM(oi.line_total), 0) AS total
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      JOIN menu_items mi ON mi.id = oi.menu_item_id
      LEFT JOIN menu_categories mc ON mc.id = mi.category_id
      WHERE o.status = 'closed'
        AND date(o.created_at) >= date(?)
        AND date(o.created_at) <= date(?)
      GROUP BY mc.name
      ORDER BY total DESC
    `).all(from, to);

    res.json({
      sales_trend: salesTrend,
      sales_by_category: salesByCategory
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
