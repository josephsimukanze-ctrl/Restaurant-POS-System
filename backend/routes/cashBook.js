const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

router.get('/', auth, (req, res) => {
  try {
    const { date } = req.query;
    const d = date || new Date().toISOString().slice(0, 10);

    const receipts = db.prepare("SELECT 'CR' as type, cr_number as ref, source as description, amount, receipt_date as date FROM cash_receipts WHERE receipt_date=? ORDER BY created_at").all(d);
    const payments = db.prepare("SELECT 'PV' as type, pv_number as ref, payee as description, amount, payment_date as date FROM payment_vouchers WHERE payment_date=? ORDER BY created_at").all(d);
    const apPays   = db.prepare(`
      SELECT 'AP' as type, aap.id as ref, CONCAT('Payment to ', s.name) as description, aap.amount, aap.payment_date as date
      FROM ap_payments aap JOIN account_payables ap ON ap.id=aap.ap_id JOIN suppliers s ON s.id=ap.supplier_id
      WHERE aap.payment_date=?
    `).all(d);

    const totalIn  = receipts.reduce((s, r) => s + r.amount, 0);
    const totalOut = [...payments, ...apPays].reduce((s, r) => s + r.amount, 0);

    res.json({
      date: d,
      receipts,
      payments: [...payments, ...apPays].sort((a, b) => a.ref > b.ref ? 1 : -1),
      total_in:  totalIn,
      total_out: totalOut,
      net:       totalIn - totalOut
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
