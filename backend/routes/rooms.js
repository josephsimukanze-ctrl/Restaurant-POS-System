
const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

// Get all active rooms
router.get('/', auth, (req, res) => {
  try {
    const rooms = db.prepare(`
      SELECT
        r.*,
        COALESCE(rt.name, 'Unassigned') AS type_name,
        COALESCE(rt.rate_per_night, 0) AS rate_per_night
      FROM rooms r
      LEFT JOIN room_types rt
        ON rt.id = COALESCE(
          (
            SELECT rt2.id
            FROM room_types rt2
            WHERE rt2.sync_id = r.room_type_sync_id
            LIMIT 1
          ),
          r.room_type_id
        )
      WHERE r.deleted_at IS NULL
      ORDER BY
        CAST(r.number AS INTEGER),
        r.number
    `).all();

    res.json(rooms);
  } catch (err) {
    console.error('GET ROOMS ERROR:', err);
    res.status(500).json({ error: err.message });
  }
});

// Add a room
router.post('/', auth, (req, res) => {
  try {
    const { number, room_type_id, floor } = req.body;

    if (!number || !String(number).trim()) {
      return res.status(400).json({ error: 'Room number is required' });
    }

    const roomType = room_type_id
      ? db.prepare(`
          SELECT id, sync_id
          FROM room_types
          WHERE id = ?
        `).get(room_type_id)
      : null;

    if (room_type_id && !roomType) {
      return res.status(400).json({ error: 'Invalid room type' });
    }

    const info = db.prepare(`
      INSERT INTO rooms (
        number,
        room_type_id,
        room_type_sync_id,
        floor,
        sync_id,
        synced,
        updated_at
      )
      VALUES (?, ?, ?, ?, ?, 0, datetime('now'))
    `).run(
      String(number).trim(),
      roomType?.id || null,
      roomType?.sync_id || null,
      parseInt(floor || 1, 10),
      randomUUID()
    );

    const room = db.prepare(`
      SELECT
        r.*,
        COALESCE(rt.name, 'Unassigned') AS type_name,
        COALESCE(rt.rate_per_night, 0) AS rate_per_night
      FROM rooms r
      LEFT JOIN room_types rt
        ON rt.id = r.room_type_id
      WHERE r.id = ?
    `).get(info.lastInsertRowid);

    res.status(201).json(room);
  } catch (err) {
    console.error('CREATE ROOM ERROR:', err);
    res.status(500).json({ error: err.message });
  }
});

// Update a room
router.put('/:id', auth, (req, res) => {
  try {
    const { number, room_type_id, floor, status } = req.body;

    const roomType = room_type_id
      ? db.prepare(`
          SELECT id, sync_id
          FROM room_types
          WHERE id = ?
        `).get(room_type_id)
      : null;

    if (room_type_id && !roomType) {
      return res.status(400).json({ error: 'Invalid room type' });
    }

    const result = db.prepare(`
      UPDATE rooms
      SET
        number = ?,
        room_type_id = ?,
        room_type_sync_id = ?,
        floor = ?,
        status = ?,
        synced = 0,
        updated_at = datetime('now')
      WHERE id = ?
        AND deleted_at IS NULL
    `).run(
      String(number).trim(),
      roomType?.id || null,
      roomType?.sync_id || null,
      parseInt(floor || 1, 10),
      status || 'available',
      req.params.id
    );

    if (!result.changes) {
      return res.status(404).json({ error: 'Room not found' });
    }

    res.json({ message: 'Room updated successfully' });
  } catch (err) {
    console.error('UPDATE ROOM ERROR:', err);
    res.status(500).json({ error: err.message });
  }
});

// Soft-delete a room
router.delete('/:id', auth, (req, res) => {
  try {
    const result = db.prepare(`
      UPDATE rooms
      SET
        deleted_at = datetime('now'),
        synced = 0,
        updated_at = datetime('now')
      WHERE id = ?
        AND deleted_at IS NULL
    `).run(req.params.id);

    if (!result.changes) {
      return res.status(404).json({ error: 'Room not found' });
    }

    res.json({ message: 'Room deleted successfully' });
  } catch (err) {
    console.error('DELETE ROOM ERROR:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
