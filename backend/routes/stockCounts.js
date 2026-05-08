const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

// GET history — optionally filtered by location
router.get('/', auth, (req, res) => {
  try {
    const { location } = req.query;
    let sql = `
      SELECT sc.*, u.first_name || ' ' || u.last_name as created_by_name,
             COUNT(sci.id) as item_count,
             SUM(CASE WHEN sci.variance <> 0 THEN 1 ELSE 0 END) as variance_count,
             COALESCE(SUM(sci.variance * COALESCE(i.avg_cost, 0)), 0) as variance_value
      FROM stock_counts sc
      LEFT JOIN users u ON u.id = sc.created_by
      LEFT JOIN stock_count_items sci ON sci.count_id = sc.id
      LEFT JOIN ingredients i ON i.id = sci.ingredient_id
      WHERE 1=1
    `;
    const params = [];
    if (location) { sql += ' AND sc.location = ?'; params.push(location); }
    sql += ' GROUP BY sc.id ORDER BY sc.created_at DESC LIMIT 60';
    res.json(db.prepare(sql).all(...params));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET items for a specific count session
router.get('/:id/items', auth, (req, res) => {
  try {
    const items = db.prepare(`
      SELECT sci.*, i.name as ingredient_name, i.unit, i.avg_cost
      FROM stock_count_items sci
      JOIN ingredients i ON i.id = sci.ingredient_id
      WHERE sci.count_id = ?
      ORDER BY i.name
    `).all(req.params.id);
    res.json(items);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET bin card summary for a location — OB, qty in, qty used, per ingredient
router.get('/bin-card', auth, (req, res) => {
  try {
    const { location, from, to } = req.query;
    if (!location) return res.status(400).json({ error: 'location required' });
    const dateFrom = from || '0000-01-01';
    const dateTo   = to   || '9999-12-31';
    const stockField = location + '_stock';

    // Get all active ingredients for this location
    const ingredients = db.prepare(
      "SELECT * FROM ingredients WHERE status='Active' AND deleted_at IS NULL ORDER BY name"
    ).all();

    const rows = ingredients.map(ing => {
      // Opening balance = current stock MINUS all movements in range (reverse them back)
      const movementsInRange = db.prepare(`
        SELECT COALESCE(SUM(qty),0) AS t FROM stock_movements
        WHERE ingredient_id=? AND location=? AND date(created_at) BETWEEN ? AND ?
      `).get(ing.id, location, dateFrom, dateTo);

      const currentStock = parseFloat(ing[stockField] || 0);
      const netInRange   = parseFloat(movementsInRange.t || 0);
      const openingBalance = currentStock - netInRange;

      // Qty in — siv_in movements in range
      const qtyIn = db.prepare(`
        SELECT COALESCE(SUM(qty),0) AS t FROM stock_movements
        WHERE ingredient_id=? AND location=? AND movement_type='siv_in'
        AND date(created_at) BETWEEN ? AND ?
      `).get(ing.id, location, dateFrom, dateTo).t;

      // Qty used — negative movements (consumption, bom_deduction, etc.)
      const qtyUsed = db.prepare(`
        SELECT COALESCE(SUM(ABS(qty)),0) AS t FROM stock_movements
        WHERE ingredient_id=? AND location=? AND qty < 0
        AND movement_type NOT IN ('adjustment')
        AND date(created_at) BETWEEN ? AND ?
      `).get(ing.id, location, dateFrom, dateTo).t;

      // Adjustments in range
      const adjustments = db.prepare(`
        SELECT COALESCE(SUM(qty),0) AS t FROM stock_movements
        WHERE ingredient_id=? AND location=? AND movement_type='adjustment'
        AND date(created_at) BETWEEN ? AND ?
      `).get(ing.id, location, dateFrom, dateTo).t;

      const closingBalance = parseFloat(openingBalance) + parseFloat(qtyIn) - parseFloat(qtyUsed) + parseFloat(adjustments);

      return {
        id:               ing.id,
        name:             ing.name,
        unit:             ing.unit,
        opening_balance:  parseFloat(openingBalance.toFixed(4)),
        qty_in:           parseFloat(qtyIn),
        qty_used:         parseFloat(qtyUsed),
        adjustments:      parseFloat(adjustments),
        closing_balance:  parseFloat(closingBalance.toFixed(4)),
        current_stock:    currentStock,
      };
    });

    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST — submit a new stock count
router.post('/', auth, (req, res) => {
  try {
    const { location, count_date, items } = req.body;

    db.transaction(() => {
      const info = db.prepare(
        'INSERT INTO stock_counts (count_date, location, status, created_by) VALUES (?,?,?,?)'
      ).run(count_date || new Date().toISOString().slice(0, 10), location, 'posted', req.user.id);
      const countId = info.lastInsertRowid;

      for (const item of (items || [])) {
        const stockField  = location + '_stock';
        const ing         = db.prepare('SELECT * FROM ingredients WHERE id=?').get(item.ingredient_id);
        const systemQty   = ing ? parseFloat(ing[stockField] || 0) : 0;
        const physicalQty = parseFloat(item.physical_qty || 0);
        const variance    = parseFloat((physicalQty - systemQty).toFixed(6));

        db.prepare(
          'INSERT INTO stock_count_items (count_id, ingredient_id, system_qty, physical_qty, variance) VALUES (?,?,?,?,?)'
        ).run(countId, item.ingredient_id, systemQty, physicalQty, variance);

        db.prepare(`UPDATE ingredients SET ${stockField}=?, synced=0, updated_at=datetime('now') WHERE id=?`).run(physicalQty, item.ingredient_id);

        if (Math.abs(variance) > 0.0001) {
          const ingSyncId = ing?.sync_id || null;
          db.prepare(`
            INSERT INTO stock_movements (ingredient_id, ingredient_sync_id, location, movement_type, qty, reference_id, reference_type, notes, sync_id, synced)
            VALUES (?,?,?,?,?,?,?,?,?,0)
          `).run(item.ingredient_id, ingSyncId, location, 'adjustment', variance, countId, 'stock_count', 'Physical count adjustment', require('crypto').randomUUID());
        }
      }
    })();

    res.status(201).json({ message: 'Stock count posted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
