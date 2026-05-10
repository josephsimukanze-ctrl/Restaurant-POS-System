const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');
const { generateNumber } = require('../config/numberGen');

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

    const byMethod = (method, tableId, bookingId) => {
      let sql = `SELECT COALESCE(SUM(p.amount), 0) AS total
        FROM payments p
        JOIN orders o ON o.id = p.order_id
        WHERE DATE(o.created_at) = ? AND o.created_by = ? AND o.status != 'open'`;
      const params = [date, cashierId];
      if (method === 'Cash')   sql += ` AND p.method = 'Cash'`;
      if (method === 'Card')   sql += ` AND p.method = 'Card'`;
      if (method === 'Mobile') sql += ` AND p.method NOT IN ('Cash','Card')`;
      if (tableId === true)    sql += ` AND o.table_id IS NOT NULL`;
      if (bookingId === true)  sql += ` AND o.booking_id IS NOT NULL AND o.table_id IS NULL`;
      return parseFloat(db.prepare(sql).get(...params).total);
    };

    // Lodge room payments (booking_id payments, no order)
    const lodgeCash = parseFloat(db.prepare(`
      SELECT COALESCE(SUM(p.amount), 0) AS total
      FROM payments p
      WHERE p.order_id IS NULL AND p.booking_id IS NOT NULL
        AND DATE(p.created_at) = ? AND p.created_by = ? AND p.method = 'Cash'
    `).get(date, cashierId).total);

    const lodgeCard = parseFloat(db.prepare(`
      SELECT COALESCE(SUM(p.amount), 0) AS total
      FROM payments p
      WHERE p.order_id IS NULL AND p.booking_id IS NOT NULL
        AND DATE(p.created_at) = ? AND p.created_by = ? AND p.method = 'Card'
    `).get(date, cashierId).total);

    const lodgeMobile = parseFloat(db.prepare(`
      SELECT COALESCE(SUM(p.amount), 0) AS total
      FROM payments p
      WHERE p.order_id IS NULL AND p.booking_id IS NOT NULL
        AND DATE(p.created_at) = ? AND p.created_by = ? AND p.method NOT IN ('Cash','Card')
    `).get(date, cashierId).total);

    const tableCash       = byMethod('Cash',   true,  false);
    const roomServiceCash = byMethod('Cash',   false, true);
    const tableCard       = byMethod('Card',   true,  false);
    const roomServiceCard = byMethod('Card',   false, true);
    const tableMobile     = byMethod('Mobile', true,  false);
    const roomServiceMob  = byMethod('Mobile', false, true);

    // Till expenses = sum of PVs created by this cashier on this date
    const pvExpenses = parseFloat(db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS total FROM payment_vouchers
      WHERE payment_date = ? AND created_by = ?
    `).get(date, cashierId).total);

    const existing = db.prepare('SELECT * FROM cash_reports WHERE date = ? AND cashier_id = ?').get(date, cashierId);

    res.json({
      date,
      cashier_id:        cashierId,
      table_cash:        tableCash,
      room_service_cash: roomServiceCash,
      lodge_cash:        lodgeCash,
      cash_sales:        tableCash + roomServiceCash + lodgeCash,
      card_sales:        tableCard + roomServiceCard + lodgeCard,
      mobile_sales:      tableMobile + roomServiceMob + lodgeMobile,
      till_expenses:     pvExpenses,
      existing,
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET cashier picker list. Default = active till-keepers (Cashier/Waiter/etc.)
// PLUS anyone (including admins/managers) who has order or payment activity on
// the given ?date=YYYY-MM-DD. Lets a manager who filled in for a cashier on a
// busy day still appear in the picker for that date.
router.get('/cashiers', auth, (req, res) => {
  try {
    const date = req.query.date || null;
    const rows = db.prepare(`
      SELECT u.id, u.first_name || ' ' || u.last_name AS full_name, u.role
      FROM users u
      WHERE (u.status = 'Active' OR u.status IS NULL)
        AND u.deleted_at IS NULL
        AND (
          u.role NOT IN ('Administrator', 'Manager')
          OR (? IS NOT NULL AND (
            EXISTS (SELECT 1 FROM orders   o WHERE o.created_by = u.id AND date(o.created_at) = ?) OR
            EXISTS (SELECT 1 FROM payments p WHERE p.created_by = u.id AND date(p.created_at) = ?)
          ))
        )
      ORDER BY
        CASE WHEN u.role IN ('Administrator', 'Manager') THEN 1 ELSE 0 END,
        u.first_name
    `).all(date, date, date);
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

    // Auto-create / update CR entry for the physical cash handed over
    const cashierName = saved.cashier_name || 'Cashier';
    const crSource    = `Cash Report — ${cashierName}`;
    const existingCR  = db.prepare('SELECT id FROM cash_receipts WHERE source=? AND receipt_date=?').get(crSource, date);
    if (existingCR) {
      db.prepare("UPDATE cash_receipts SET amount=?, updated_at=datetime('now') WHERE id=?").run(count_, existingCR.id);
    } else {
      const crNumber = generateNumber('CR', 'cr');
      db.prepare(`INSERT INTO cash_receipts (cr_number, source, amount, notes, receipt_date, created_by, sync_id) VALUES (?,?,?,?,?,?,?)`)
        .run(crNumber, crSource, count_, 'Cash handover', date, req.user.id, randomUUID());
    }

    res.status(201).json(saved);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
