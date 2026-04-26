const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

router.get('/', auth, (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT ap.*, s.name as supplier_name, g.grn_number
      FROM account_payables ap
      JOIN suppliers s ON s.id = ap.supplier_id
      JOIN grn g ON g.id = ap.grn_id
      ORDER BY ap.created_at DESC
    `).all();
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
