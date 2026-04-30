const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

const getStatus = (diff) => {
  if (diff === 0)               return 'OK';
  if (diff > 0 && diff < 10)   return 'Slight Surplus';
  if (diff >= 10)               return 'Surplus';
  if (diff < 0 && diff > -10)  return 'Slight Short';
  return 'Short';
};

// GET all reports (with optional date range filter)
router.get('/', auth, (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const from  = req.query.from || today;
    const to    = req.query.to   || today;
    const rows  = db.prepare(`
      SELECT cr.*,
             u.first_name || ' ' || u.last_name AS cashier_name,
             cb.first_name || ' ' || cb.last_name AS created_by_name
      FROM cash_reports cr
      JOIN users u ON u.id = cr.cashier_id
      LEFT JOIN users cb ON cb.id = cr.created_by
      WHERE cr.date BETWEEN ? AND ?
      ORDER BY cr.date DESC, cr.created_at DESC
    `).all(from, to);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET auto-populate data for a specific date + cashier from POS
router.get('/daily', auth, (req, res) => {
  try {
    const date      = req.query.date || new Date().toISOString().slice(0, 10);
    const cashierId = parseInt(req.query.cashier_id) || req.user.id;

    // Cash sales by this cashier (payments.method = 'Cash')
    const cashSales = db.prepare(`
      SELECT COALESCE(SUM(p.amount), 0) AS total
      FROM payments p
      JOIN orders o ON o.id = p.order_id
      WHERE DATE(o.created_at) = ? AND o.created_by = ?
        AND p.method = 'Cash' AND o.status != 'open'
    `).get(date, cashierId);

    // Card sales
    const cardSales = db.prepare(`
      SELECT COALESCE(SUM(p.amount), 0) AS total
      FROM payments p
      JOIN orders o ON o.id = p.order_id
      WHERE DATE(o.created_at) = ? AND o.created_by = ?
        AND p.method = 'Card' AND o.status != 'open'
    `).get(date, cashierId);

    // Mobile/transfer sales
    const mobileSales = db.prepare(`
      SELECT COALESCE(SUM(p.amount), 0) AS total
      FROM payments p
      JOIN orders o ON o.id = p.order_id
      WHERE DATE(o.created_at) = ? AND o.created_by = ?
        AND p.method NOT IN ('Cash', 'Card') AND o.status != 'open'
    `).get(date, cashierId);

    // Existing saved report for this date+cashier (if any)
    const existing = db.prepare(
      'SELECT * FROM cash_reports WHERE date = ? AND cashier_id = ?'
    ).get(date, cashierId);

    res.json({
      date,
      cashier_id:   cashierId,
      cash_sales:   parseFloat(cashSales.total),
      card_sales:   parseFloat(cardSales.total),
      mobile_sales: parseFloat(mobileSales.total),
      existing,
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET list of cashiers (users who have sales on a given date)
router.get('/cashiers', auth, (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    const rows = db.prepare(`
      SELECT DISTINCT o.created_by AS id,
             u.first_name || ' ' || u.last_name AS full_name
      FROM orders o
      JOIN users u ON u.id = o.created_by
      WHERE DATE(o.created_at) = ? AND o.status != 'open'
      ORDER BY u.first_name
    `).all(date);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST save / update cash report
router.post('/', auth, (req, res) => {
  try {
    const {
      date, cashier_id, opening_float, cash_sales,
      card_sales, mobile_sales, till_expenses,
      physical_count, comment,
    } = req.body;

    const cashierId = parseInt(cashier_id) || req.user.id;
    const float_    = parseFloat(opening_float  || 0);
    const cash_     = parseFloat(cash_sales     || 0);
    const card_     = parseFloat(card_sales     || 0);
    const mobile_   = parseFloat(mobile_sales   || 0);
    const expenses_ = parseFloat(till_expenses  || 0);
    const count_    = parseFloat(physical_count || 0);

    const expected   = parseFloat((float_ + cash_ - expenses_).toFixed(2));
    const difference = parseFloat((count_ - expected).toFixed(2));
    const status     = getStatus(difference);

    const existing = db.prepare(
      'SELECT id FROM cash_reports WHERE date = ? AND cashier_id = ?'
    ).get(date, cashierId);

    if (existing) {
      db.prepare(`
        UPDATE cash_reports SET
          opening_float=?, cash_sales=?, card_sales=?, mobile_sales=?,
          till_expenses=?, expected=?, physical_count=?, difference=?,
          status=?, comment=?, updated_at=datetime('now')
        WHERE date=? AND cashier_id=?
      `).run(float_, cash_, card_, mobile_, expenses_, expected, count_,
             difference, status, comment || '', date, cashierId);
    } else {
      db.prepare(`
        INSERT INTO cash_reports
          (date, cashier_id, opening_float, cash_sales, card_sales, mobile_sales,
           till_expenses, expected, physical_count, difference, status, comment,
           created_by, sync_id, created_at, updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'),datetime('now'))
      `).run(date, cashierId, float_, cash_, card_, mobile_, expenses_, expected,
             count_, difference, status, comment || '', req.user.id, randomUUID());
    }

    const saved = db.prepare(`
      SELECT cr.*, u.first_name || ' ' || u.last_name AS cashier_name
      FROM cash_reports cr JOIN users u ON u.id = cr.cashier_id
      WHERE cr.date=? AND cr.cashier_id=?
    `).get(date, cashierId);

    res.status(201).json(saved);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
