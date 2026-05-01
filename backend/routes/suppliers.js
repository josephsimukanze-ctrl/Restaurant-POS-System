const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

router.get('/', auth, (req, res) => {
  try { res.json(db.prepare('SELECT * FROM suppliers ORDER BY name').all()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const keys = Object.keys(req.body);
    const vals = Object.values(req.body);
    const info = db.prepare(`INSERT INTO suppliers (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...vals);
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', auth, (req, res) => {
  try {
    const keys = Object.keys(req.body);
    const vals = Object.values(req.body);
    db.prepare(`UPDATE suppliers SET ${keys.map(k => k+'=?').join(',')} WHERE id=?`).run(...vals, req.params.id);
    res.json({ message: 'Updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', auth, (req, res) => {
  try {
    const grnCount = db.prepare('SELECT COUNT(*) as n FROM grn WHERE supplier_id=?').get(req.params.id).n;
    const apCount  = db.prepare('SELECT COUNT(*) as n FROM ap_supplier_payments WHERE supplier_id=?').get(req.params.id).n;
    if (grnCount > 0 || apCount > 0) {
      return res.status(400).json({ error: `Cannot delete — this supplier has ${grnCount} GRN(s) and ${apCount} payment(s) on record.` });
    }
    db.prepare('DELETE FROM suppliers WHERE id=?').run(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
