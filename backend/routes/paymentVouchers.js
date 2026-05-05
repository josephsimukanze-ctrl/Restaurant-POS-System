const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    const { date } = req.query;
    let sql = 'SELECT * FROM payment_vouchers WHERE 1=1';
    const params = [];
    if (date) { sql += ' AND payment_date=?'; params.push(date); }
    sql += ' ORDER BY created_at DESC';
    res.json(db.prepare(sql).all(...params));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const { payee, amount, reason, payment_date } = req.body;
    const pvNumber = require('../config/numberGen').generateNumber('PV', 'pv');
    db.prepare('INSERT INTO payment_vouchers (pv_number, payee, amount, reason, payment_date, created_by, sync_id) VALUES (?,?,?,?,?,?,?)').run(pvNumber, payee, parseFloat(amount), reason || '', payment_date, req.user.id, randomUUID());
    res.status(201).json({ message: 'PV created', pv_number: pvNumber });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
