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

// Bulk delete must come before /:id to avoid being matched as id='bulk-imported'
router.delete('/bulk-imported', auth, (req, res) => {
  try {
    const targets = db.prepare(`
      SELECT id FROM menu_items
      WHERE imported_at IS NOT NULL AND deleted_at IS NULL
    `).all();

    let deleted = 0;
    db.transaction(() => {
      for (const mi of targets) {
        db.prepare(`
          UPDATE menu_items
          SET deleted_at = datetime('now'), synced = 0, updated_at = datetime('now')
          WHERE id = ?
        `).run(mi.id);
        deleted++;
      }
    })();

    res.json({ deleted });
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

const VALID_ROUTES = ['kitchen','bar','both'];

router.post('/import', auth, (req, res) => {
  try {
    const { rows } = req.body;
    if (!Array.isArray(rows)) return res.status(400).json({ error: 'rows array required' });

    const skipped = [];
    let inserted = 0;
    const seen = new Set();

    db.transaction(() => {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowNum = i + 2;
        const name = (row.name || '').trim();

        if (!name) { skipped.push({ row: rowNum, name: '', reason: 'Name is required', original: row }); continue; }

        const key = name.toLowerCase();
        if (seen.has(key)) { skipped.push({ row: rowNum, name, reason: 'Duplicate in CSV', original: row }); continue; }
        seen.add(key);

        const exists = db.prepare('SELECT id FROM menu_items WHERE LOWER(name) = LOWER(?) AND deleted_at IS NULL').get(name);
        if (exists) { skipped.push({ row: rowNum, name, reason: 'Already exists', original: row }); continue; }

        const price = parseFloat(row.price || 0) || 0;
        if (price <= 0) { skipped.push({ row: rowNum, name, reason: 'Price must be greater than 0', original: row }); continue; }

        let categoryId = null, categorySyncId = null;
        const categoryName = (row.category || '').trim();
        if (categoryName) {
          const cat = db.prepare('SELECT id, sync_id FROM menu_categories WHERE LOWER(name) = LOWER(?) AND deleted_at IS NULL').get(categoryName);
          if (!cat) { skipped.push({ row: rowNum, name, reason: `Category "${categoryName}" not found`, original: row }); continue; }
          categoryId = cat.id;
          categorySyncId = cat.sync_id;
        }

        const routesTo = (row.routes_to || 'kitchen').trim().toLowerCase();
        if (!VALID_ROUTES.includes(routesTo)) {
          skipped.push({ row: rowNum, name, reason: `Routes_to "${routesTo}" must be kitchen, bar, or both`, original: row });
          continue;
        }

        const description = (row.description || '').trim();
        const status = (row.status || 'Active').trim();

        db.prepare(`
          INSERT INTO menu_items (name, category_id, category_sync_id, price, routes_to, description, status, sync_id, imported_at)
          VALUES (?,?,?,?,?,?,?,?,datetime('now'))
        `).run(name, categoryId, categorySyncId, price, routesTo, description, status, randomUUID());

        inserted++;
      }
    })();

    res.json({ inserted, skipped });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
