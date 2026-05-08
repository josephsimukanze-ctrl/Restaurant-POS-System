const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

// Save modifiers + options for a menu item (replaces all existing)
router.post('/menu-item/:menuItemId', auth, (req, res) => {
  try {
    const { menuItemId } = req.params;
    const { modifiers } = req.body; // [{ name, type, required, options: [{name, extra_price}] }]

    const menuItemSyncId = db.prepare('SELECT sync_id FROM menu_items WHERE id = ?').get(menuItemId)?.sync_id || null;

    db.transaction(() => {
      db.prepare('DELETE FROM modifiers WHERE menu_item_id = ?').run(menuItemId);
      for (const mod of (modifiers || [])) {
        const modSyncId = randomUUID();
        const info = db.prepare(`
          INSERT INTO modifiers (menu_item_id, menu_item_sync_id, name, type, required, sync_id, synced, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 0, datetime('now'))
        `).run(menuItemId, menuItemSyncId, mod.name, mod.type || 'single', mod.required ? 1 : 0, modSyncId);

        for (const opt of (mod.options || [])) {
          db.prepare(`
            INSERT INTO modifier_options (modifier_id, modifier_sync_id, name, extra_price, sync_id, synced, updated_at)
            VALUES (?, ?, ?, ?, ?, 0, datetime('now'))
          `).run(info.lastInsertRowid, modSyncId, opt.name, parseFloat(opt.extra_price || 0), randomUUID());
        }
      }
    })();

    res.json({ message: 'Modifiers saved' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
