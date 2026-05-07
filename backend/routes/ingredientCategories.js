const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    res.json(db.prepare(`
      SELECT * FROM ingredient_categories
      WHERE deleted_at IS NULL
      ORDER BY name
    `).all());
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const { name, description, color, status } = req.body;
    const info = db.prepare(`
      INSERT INTO ingredient_categories (name, description, color, status, sync_id, synced, updated_at)
      VALUES (?, ?, ?, ?, ?, 0, datetime('now'))
    `).run(name, description || null, color || '#6B7280', status || 'Active', randomUUID());
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', auth, (req, res) => {
  try {
    const { name, description, color, status } = req.body;
    db.prepare(`
      UPDATE ingredient_categories
      SET name=?, description=?, color=?, status=?, synced=0, updated_at=datetime('now')
      WHERE id=?
    `).run(name, description || null, color || '#6B7280', status || 'Active', req.params.id);
    res.json({ message: 'Updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', auth, (req, res) => {
  try {
    db.prepare(`
      UPDATE ingredient_categories
      SET deleted_at=datetime('now'), synced=0, updated_at=datetime('now')
      WHERE id=?
    `).run(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
