const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    const rooms = db.prepare(`
      SELECT r.*, rt.name as type_name, rt.rate_per_night
      FROM rooms r
      LEFT JOIN room_types rt
        ON (r.room_type_sync_id IS NOT NULL AND rt.sync_id = r.room_type_sync_id)
        OR (r.room_type_sync_id IS NULL AND rt.id = r.room_type_id)
      WHERE r.deleted_at IS NULL
      ORDER BY r.number
    `).all();
    res.json(rooms);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const { number, room_type_id, floor } = req.body;
    const roomTypeSyncId = room_type_id
      ? (db.prepare('SELECT sync_id FROM room_types WHERE id = ?').get(room_type_id)?.sync_id || null)
      : null;
    const info = db.prepare(`
      INSERT INTO rooms (number, room_type_id, room_type_sync_id, floor, sync_id, synced, updated_at)
      VALUES (?, ?, ?, ?, ?, 0, datetime('now'))
    `).run(number, room_type_id || null, roomTypeSyncId, parseInt(floor || 1), randomUUID());
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', auth, (req, res) => {
  try {
    const { number, room_type_id, floor, status } = req.body;
    const roomTypeSyncId = room_type_id
      ? (db.prepare('SELECT sync_id FROM room_types WHERE id = ?').get(room_type_id)?.sync_id || null)
      : null;
    db.prepare(`
      UPDATE rooms
      SET number=?, room_type_id=?, room_type_sync_id=?, floor=?, status=?,
          synced=0, updated_at=datetime('now')
      WHERE id=?
    `).run(number, room_type_id || null, roomTypeSyncId, parseInt(floor || 1), status || 'available', req.params.id);
    res.json({ message: 'Updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', auth, (req, res) => {
  try {
    db.prepare(`
      UPDATE rooms
      SET deleted_at=datetime('now'), synced=0, updated_at=datetime('now')
      WHERE id=?
    `).run(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
