const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

// GET cash book for a date range — defaults to today
router.get('/', auth, (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const from  = req.query.from || today;
    const to    = req.query.to   || today;

    // Opening balance from settings
    const obRow = db.prepare("SELECT value FROM settings WHERE key='cash_book_opening_balance'").get();
    const openingBalance = parseFloat(obRow?.value || 0);

    // Cash receipts (CR) — money in
    const receipts = db.prepare(`
      SELECT 'CR' as type, cr_number as ref, source as description,
             amount as receipt_amount, 0.0 as payment_amount,
             receipt_date as date, created_at
      FROM cash_receipts
      WHERE receipt_date BETWEEN ? AND ?
      ORDER BY created_at
    `).all(from, to);

    // Payment vouchers (PV) — money out
    const pvs = db.prepare(`
      SELECT 'PV' as type, pv_number as ref, payee as description,
             0.0 as receipt_amount, amount as payment_amount,
             payment_date as date, created_at
      FROM payment_vouchers
      WHERE payment_date BETWEEN ? AND ?
      ORDER BY created_at
    `).all(from, to);

    // AP payments (AP) — money out to suppliers
    const apPays = db.prepare(`
      SELECT 'AP' as type, 'AP-'||aap.id as ref,
             'Payment to '||s.name as description,
             0.0 as receipt_amount, aap.amount as payment_amount,
             aap.payment_date as date, aap.created_at
      FROM ap_payments aap
      JOIN account_payables ap ON ap.id = aap.ap_id
      JOIN suppliers s ON s.id = ap.supplier_id
      WHERE aap.payment_date BETWEEN ? AND ?
      ORDER BY aap.created_at
    `).all(from, to);

    // Merge and sort all entries
    const all = [...receipts, ...pvs, ...apPays].sort((a, b) => {
      const d = a.date.localeCompare(b.date);
      return d !== 0 ? d : (a.created_at || '').localeCompare(b.created_at || '');
    });

    // Compute running balance starting from opening balance
    let balance = openingBalance;
    const entries = all.map(e => {
      balance += parseFloat(e.receipt_amount || 0) - parseFloat(e.payment_amount || 0);
      return { ...e, balance: parseFloat(balance.toFixed(2)) };
    });

    const totalIn  = receipts.reduce((s, r) => s + parseFloat(r.receipt_amount || 0), 0);
    const totalOut = [...pvs, ...apPays].reduce((s, r) => s + parseFloat(r.payment_amount || 0), 0);

    res.json({
      opening_balance:  openingBalance,
      entries,
      total_in:         parseFloat(totalIn.toFixed(2)),
      total_out:        parseFloat(totalOut.toFixed(2)),
      current_balance:  parseFloat((openingBalance + totalIn - totalOut).toFixed(2)),
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Set opening balance (manager/admin only)
router.put('/opening-balance', auth, (req, res) => {
  try {
    const val = parseFloat(req.body.value) || 0;
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('cash_book_opening_balance', ?)").run(String(val));
    res.json({ message: 'Opening balance updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
