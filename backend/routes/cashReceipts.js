const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    const { date } = req.query;
    let sql = 'SELECT * FROM cash_receipts WHERE 1=1';
    const params = [];
    if (date) { sql += ' AND receipt_date=?'; params.push(date); }
    sql += ' ORDER BY created_at DESC';
    res.json(db.prepare(sql).all(...params));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const { source, amount, notes, receipt_date } = req.body;
    const crNumber = 'CR-' + Date.now();
    db.prepare('INSERT INTO cash_receipts (cr_number, source, amount, notes, receipt_date, created_by, sync_id) VALUES (?,?,?,?,?,?,?)').run(crNumber, source, parseFloat(amount), notes || '', receipt_date, req.user.id, randomUUID());
    res.status(201).json({ message: 'CR created', cr_number: crNumber });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
