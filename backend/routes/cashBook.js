const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

// GET cash book for a date range
// Opening balance for a filtered view = stored OB + all transactions BEFORE 'from'
router.get('/', auth, (req, res) => {
  try {
    const from = req.query.from || null;
    const to   = req.query.to   || null;
    const dateFrom = from || '0000-01-01';
    const dateTo   = to   || '9999-12-31';

    // Stored opening balance
    const obRow = db.prepare("SELECT value FROM settings WHERE key='cash_book_opening_balance'").get();
    const storedOB = parseFloat(obRow?.value || 0);

    // Calculated opening balance = stored OB + all prior transactions before 'from'
    // When no from date, opening balance is just the stored OB
    const openingBalance = from
      ? storedOB
        + parseFloat(db.prepare("SELECT COALESCE(SUM(amount),0) AS t FROM cash_receipts WHERE receipt_date < ?").get(from).t)
        - parseFloat(db.prepare("SELECT COALESCE(SUM(amount),0) AS t FROM payment_vouchers WHERE payment_date < ?").get(from).t)
        - parseFloat(db.prepare("SELECT COALESCE(SUM(asp.amount),0) AS t FROM ap_supplier_payments asp WHERE asp.payment_date < ?").get(from).t)
      : storedOB;

    // Transactions within the date range
    const receipts = db.prepare(`
      SELECT 'CR' as type, cr_number as ref, source as description,
             amount as receipt_amount, 0.0 as payment_amount,
             receipt_date as date, created_at
      FROM cash_receipts WHERE receipt_date BETWEEN ? AND ? ORDER BY created_at
    `).all(dateFrom, dateTo);

    const pvs = db.prepare(`
      SELECT 'PV' as type, pv_number as ref, payee as description,
             0.0 as receipt_amount, amount as payment_amount,
             payment_date as date, created_at
      FROM payment_vouchers WHERE payment_date BETWEEN ? AND ? ORDER BY created_at
    `).all(dateFrom, dateTo);

    const apPays = db.prepare(`
      SELECT 'AP' as type, 'AP-'||asp.id as ref,
             'Payment to '||s.name as description,
             0.0 as receipt_amount, asp.amount as payment_amount,
             asp.payment_date as date, asp.created_at
      FROM ap_supplier_payments asp
      JOIN suppliers s ON s.id = asp.supplier_id
      WHERE asp.payment_date BETWEEN ? AND ? ORDER BY asp.created_at
    `).all(dateFrom, dateTo);

    // Merge and sort
    const all = [...receipts, ...pvs, ...apPays].sort((a, b) => {
      const d = a.date.localeCompare(b.date);
      return d !== 0 ? d : (a.created_at || '').localeCompare(b.created_at || '');
    });

    // Running balance from opening
    let balance = openingBalance;
    const entries = all.map(e => {
      balance += parseFloat(e.receipt_amount || 0) - parseFloat(e.payment_amount || 0);
      return { ...e, balance: parseFloat(balance.toFixed(2)) };
    });

    const totalIn  = receipts.reduce((s, r) => s + parseFloat(r.receipt_amount || 0), 0);
    const totalOut = [...pvs, ...apPays].reduce((s, r) => s + parseFloat(r.payment_amount || 0), 0);

    res.json({
      stored_opening:   storedOB,
      opening_balance:  parseFloat(openingBalance.toFixed(2)),
      entries,
      total_in:         parseFloat(totalIn.toFixed(2)),
      total_out:        parseFloat(totalOut.toFixed(2)),
      current_balance:  parseFloat((openingBalance + totalIn - totalOut).toFixed(2)),
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Set stored opening balance
router.put('/opening-balance', auth, (req, res) => {
  try {
    const val = parseFloat(req.body.value) || 0;
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('cash_book_opening_balance', ?)").run(String(val));
    res.json({ message: 'Opening balance updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
