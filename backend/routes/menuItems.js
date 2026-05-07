const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    const items = db.prepare(`
      SELECT mi.*, mc.name as category_name
      FROM menu_items mi
      LEFT JOIN menu_categories mc
        ON (mi.category_sync_id IS NOT NULL AND mc.sync_id = mi.category_sync_id)
        OR (mi.category_sync_id IS NULL AND mc.id = mi.category_id)
      WHERE mi.deleted_at IS NULL
      ORDER BY mi.name
    `).all();

    // Attach modifiers + BOM for each item
    const result = items.map(item => {
      const modifiers = db.prepare('SELECT * FROM modifiers WHERE menu_item_id = ?').all(item.id);
      const modifiersWithOptions = modifiers.map(mod => ({
        ...mod,
        options: db.prepare('SELECT * FROM modifier_options WHERE modifier_id = ?').all(mod.id)
      }));
      const bom = db.prepare(`
        SELECT b.*, i.name as ingredient_name, i.unit
        FROM bom b JOIN ingredients i ON i.id = b.ingredient_id
        WHERE b.menu_item_id = ?
      `).all(item.id);
      return { ...item, modifiers: modifiersWithOptions, bom };
    });

    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const { name, category_id, price, routes_to, description, status } = req.body;
    const categorySyncId = category_id
      ? (db.prepare('SELECT sync_id FROM menu_categories WHERE id = ?').get(category_id)?.sync_id || null)
      : null;
    const info = db.prepare(`
      INSERT INTO menu_items (name, category_id, category_sync_id, price, routes_to, description, status, sync_id)
      VALUES (?,?,?,?,?,?,?,?)
    `).run(name, category_id || null, categorySyncId, parseFloat(price || 0), routes_to || 'kitchen', description || '', status || 'Active', randomUUID());
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', auth, (req, res) => {
  try {
    const { name, category_id, price, routes_to, description, status } = req.body;
    const categorySyncId = category_id
      ? (db.prepare('SELECT sync_id FROM menu_categories WHERE id = ?').get(category_id)?.sync_id || null)
      : null;
    db.prepare(`
      UPDATE menu_items SET name=?, category_id=?, category_sync_id=?, price=?, routes_to=?, description=?, status=?, synced=0, updated_at=datetime('now')
      WHERE id=?
    `).run(name, category_id || null, categorySyncId, parseFloat(price || 0), routes_to, description || '', status || 'Active', req.params.id);
    res.json({ message: 'Updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', auth, (req, res) => {
  try {
    db.prepare("UPDATE menu_items SET deleted_at=datetime('now') WHERE id=?").run(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
