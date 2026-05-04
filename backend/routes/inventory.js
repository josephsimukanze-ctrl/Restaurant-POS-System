const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

router.get('/', auth, (req, res) => {
  try {
    const { location } = req.query;
    let sql = `
      SELECT i.*, ic.name as category_name
      FROM ingredients i LEFT JOIN ingredient_categories ic ON ic.id = i.category_id
      WHERE i.deleted_at IS NULL
    `;
    const params = [];

    // Show all items that have ever had stock in this location (including negatives)
    if (location === 'store')   { sql += ' AND i.store_stock != 0';   }
    if (location === 'kitchen') { sql += ' AND i.kitchen_stock != 0'; }
    if (location === 'bar')     { sql += ' AND i.bar_stock != 0';     }

    sql += ' ORDER BY i.name';
    res.json(db.prepare(sql).all(...params));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Stock movements for an ingredient (bin card)
router.get('/:id/movements', auth, (req, res) => {
  try {
    const { location, from, to } = req.query;
    const fromDate = from || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
    const toDate   = to   || new Date().toISOString().slice(0, 10);

    const joinSql = `
      FROM stock_movements sm
      LEFT JOIN grn g            ON sm.reference_type = 'grn'        AND g.id = sm.reference_id
      LEFT JOIN siv s            ON sm.reference_type = 'siv'        AND s.id = sm.reference_id
      LEFT JOIN order_items oi   ON sm.reference_type = 'order_item' AND oi.id = sm.reference_id
      LEFT JOIN orders o         ON oi.order_id = o.id
      LEFT JOIN menu_items mi    ON oi.menu_item_id = mi.id
      LEFT JOIN restaurant_tables t ON o.table_id = t.id
      LEFT JOIN bookings b       ON o.booking_id = b.id
    `;

    // Opening balance (Butchery approach):
    // ALL opening_balance movements (any date) + non-opening movements before fromDate
    let obSql, obParams;
    if (from) {
      obSql = `SELECT COALESCE(SUM(sm.qty), 0) as total ${joinSql}
        WHERE sm.ingredient_id = ?
        AND (sm.movement_type = 'opening_balance' OR date(sm.created_at) < ?)`;
      obParams = [req.params.id, fromDate];
    } else {
      obSql = `SELECT COALESCE(SUM(sm.qty), 0) as total ${joinSql} WHERE sm.ingredient_id = ?`;
      obParams = [req.params.id];
    }
    if (location) { obSql += ' AND sm.location = ?'; obParams.push(location); }
    const obRow = db.prepare(obSql).get(...obParams);
    const opening_balance = obRow ? obRow.total : 0;

    // Period movements: exclude opening_balance records (folded into OB number above)
    let sql = `
      SELECT sm.*,
        CASE sm.reference_type
          WHEN 'grn'         THEN g.grn_number
          WHEN 'siv'         THEN s.siv_number
          WHEN 'order_item'  THEN o.order_number
          WHEN 'stock_count' THEN 'Count #' || sm.reference_id
          ELSE sm.notes
        END as reference_label,
        mi.name as menu_item_name,
        t.number as table_number,
        b.guest_name
      ${joinSql}
      WHERE sm.ingredient_id = ?
        AND sm.movement_type != 'opening_balance'
        AND date(sm.created_at) >= ? AND date(sm.created_at) <= ?
    `;
    const params = [req.params.id, fromDate, toDate];
    if (location) { sql += ' AND sm.location = ?'; params.push(location); }
    sql += ' ORDER BY sm.created_at ASC LIMIT 500';
    const rows = db.prepare(sql).all(...params);

    res.json({ opening_balance, rows });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
