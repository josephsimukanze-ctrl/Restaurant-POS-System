const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    res.json(db.prepare(`
      SELECT * FROM restaurant_tables
      WHERE deleted_at IS NULL
      ORDER BY number
    `).all());
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const { number, name, capacity, x_pos, y_pos, width, height, shape } = req.body;
    const info = db.prepare(`
      INSERT INTO restaurant_tables (number, name, capacity, x_pos, y_pos, width, height, shape, sync_id, synced, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,0,datetime('now'))
    `).run(number, name || null, parseInt(capacity || 4),
           parseFloat(x_pos || 0), parseFloat(y_pos || 0),
           parseFloat(width || 80), parseFloat(height || 80),
           shape || 'square', randomUUID());
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', auth, (req, res) => {
  try {
    const { number, name, capacity, x_pos, y_pos, width, height, shape, status } = req.body;
    db.prepare(`
      UPDATE restaurant_tables
      SET number=?, name=?, capacity=?, x_pos=?, y_pos=?, width=?, height=?, shape=?, status=?,
          synced=0, updated_at=datetime('now')
      WHERE id=?
    `).run(number, name || null, parseInt(capacity || 4),
           parseFloat(x_pos || 0), parseFloat(y_pos || 0),
           parseFloat(width || 80), parseFloat(height || 80),
           shape || 'square', status || 'available', req.params.id);
    res.json({ message: 'Updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', auth, (req, res) => {
  try {
    db.prepare(`
      UPDATE restaurant_tables
      SET deleted_at=datetime('now'), synced=0, updated_at=datetime('now')
      WHERE id=?
    `).run(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
