const router = require('express').Router();
const db = require('../config/database');
const bcrypt = require('bcrypt');
const { auth, adminOnly } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    const users = db.prepare('SELECT id, first_name, last_name, email, phone, role, permissions, status, last_login, created_at FROM users WHERE deleted_at IS NULL ORDER BY first_name').all();
    res.json(users.map(u => ({ ...u, permissions: JSON.parse(u.permissions || '[]') })));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, adminOnly, async (req, res) => {
  try {
    const { firstName, lastName, email, password, phone, role, permissions } = req.body;
    const hash = await bcrypt.hash(password, 10);
    const info = db.prepare(
      'INSERT INTO users (first_name, last_name, email, password, phone, role, permissions, sync_id) VALUES (?,?,?,?,?,?,?,?)'
    ).run(firstName, lastName, email, hash, phone || '', role || 'Cashier', JSON.stringify(permissions || []), randomUUID());
    res.status(201).json({ id: info.lastInsertRowid, message: 'User created' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', auth, adminOnly, async (req, res) => {
  try {
    const { firstName, lastName, email, phone, role, permissions, status, password } = req.body;
    if (password && password.trim()) {
      const hash = await bcrypt.hash(password.trim(), 10);
      db.prepare(
        `UPDATE users SET first_name=?, last_name=?, email=?, phone=?, role=?, permissions=?, status=?, password=?, updated_at=datetime('now') WHERE id=?`
      ).run(firstName, lastName, email, phone || '', role, JSON.stringify(permissions || []), status, hash, req.params.id);
    } else {
      db.prepare(
        `UPDATE users SET first_name=?, last_name=?, email=?, phone=?, role=?, permissions=?, status=?, updated_at=datetime('now') WHERE id=?`
      ).run(firstName, lastName, email, phone || '', role, JSON.stringify(permissions || []), status, req.params.id);
    }
    res.json({ message: 'User updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', auth, adminOnly, (req, res) => {
  try {
    db.prepare("UPDATE users SET deleted_at=datetime('now') WHERE id=?").run(req.params.id);
    res.json({ message: 'User deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
