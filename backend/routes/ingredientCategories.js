const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

router.get('/', auth, (req, res) => {
  try { res.json(db.prepare('SELECT * FROM ingredient_categories ORDER BY name').all()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const keys = Object.keys(req.body);
    const vals = Object.values(req.body);
    const info = db.prepare(`INSERT INTO ingredient_categories (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...vals);
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', auth, (req, res) => {
  try {
    const keys = Object.keys(req.body);
    const vals = Object.values(req.body);
    db.prepare(`UPDATE ingredient_categories SET ${keys.map(k => k+'=?').join(',')} WHERE id=?`).run(...vals, req.params.id);
    res.json({ message: 'Updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', auth, (req, res) => {
  try {
    db.prepare('DELETE FROM ingredient_categories WHERE id=?').run(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
