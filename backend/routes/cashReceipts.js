const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    const { from, to } = req.query;
    let sql = 'SELECT * FROM cash_receipts WHERE 1=1';
    const params = [];
    if (from) { sql += ' AND receipt_date >= ?'; params.push(from); }
    if (to)   { sql += ' AND receipt_date <= ?'; params.push(to); }
    sql += ' ORDER BY created_at DESC';
    res.json(db.prepare(sql).all(...params));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const { source, amount, notes, receipt_date } = req.body;
    const crNumber = require('../config/numberGen').generateNumber('CR', 'cr');
    db.prepare('INSERT INTO cash_receipts (cr_number, source, amount, notes, receipt_date, created_by, sync_id) VALUES (?,?,?,?,?,?,?)').run(crNumber, source, parseFloat(amount), notes || '', receipt_date, req.user.id, randomUUID());
    res.status(201).json({ message: 'CR created', cr_number: crNumber });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', auth, (req, res) => {
  try {
    const { source, amount, notes, receipt_date } = req.body;
    db.prepare(`UPDATE cash_receipts SET source=?, amount=?, notes=?, receipt_date=?, updated_at=datetime('now') WHERE id=?`)
      .run(source, parseFloat(amount), notes || '', receipt_date, req.params.id);
    res.json({ message: 'Updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', auth, (req, res) => {
  try {
    db.prepare('DELETE FROM cash_receipts WHERE id=?').run(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
