const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

// Save modifiers + options for a menu item (replaces all existing)
router.post('/menu-item/:menuItemId', auth, (req, res) => {
  try {
    const { menuItemId } = req.params;
    const { modifiers } = req.body; // array of { name, type, required, options: [{name, extra_price}] }

    db.transaction(() => {
      db.prepare('DELETE FROM modifiers WHERE menu_item_id = ?').run(menuItemId);
      for (const mod of (modifiers || [])) {
        const info = db.prepare(
          'INSERT INTO modifiers (menu_item_id, name, type, required) VALUES (?,?,?,?)'
        ).run(menuItemId, mod.name, mod.type || 'single', mod.required ? 1 : 0);
        for (const opt of (mod.options || [])) {
          db.prepare('INSERT INTO modifier_options (modifier_id, name, extra_price) VALUES (?,?,?)').run(info.lastInsertRowid, opt.name, parseFloat(opt.extra_price || 0));
        }
      }
    })();

    res.json({ message: 'Modifiers saved' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
