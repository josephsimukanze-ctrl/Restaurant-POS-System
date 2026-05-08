const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

// Get BOM for a menu item
router.get('/:menuItemId', auth, (req, res) => {
  try {
    const bom = db.prepare(`
      SELECT b.*, i.name as ingredient_name, i.unit, i.location
      FROM bom b JOIN ingredients i ON i.id = b.ingredient_id
      WHERE b.menu_item_id = ?
    `).all(req.params.menuItemId);
    res.json(bom);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Save BOM for a menu item (replaces all existing)
router.post('/:menuItemId', auth, (req, res) => {
  try {
    const { menuItemId } = req.params;
    const { bom } = req.body; // array of { ingredient_id, quantity }

    const menuItemSyncId = db.prepare('SELECT sync_id FROM menu_items WHERE id = ?').get(menuItemId)?.sync_id || null;

    db.transaction(() => {
      // Deduplicate — if same ingredient appears twice, sum the quantities
      const deduped = Object.values((bom || []).reduce((acc, row) => {
        const id = row.ingredient_id;
        if (!id) return acc;
        acc[id] = { ingredient_id: id, quantity: (acc[id]?.quantity || 0) + parseFloat(row.quantity || 0) };
        return acc;
      }, {}));

      db.prepare('DELETE FROM bom WHERE menu_item_id = ?').run(menuItemId);
      for (const row of deduped) {
        const ingSyncId = db.prepare('SELECT sync_id FROM ingredients WHERE id = ?').get(row.ingredient_id)?.sync_id || null;
        db.prepare(`
          INSERT INTO bom (menu_item_id, menu_item_sync_id, ingredient_id, ingredient_sync_id, quantity, sync_id, synced, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 0, datetime('now'))
        `).run(menuItemId, menuItemSyncId, row.ingredient_id, ingSyncId, row.quantity, randomUUID());
      }
    })();

    res.json({ message: 'BOM saved' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
