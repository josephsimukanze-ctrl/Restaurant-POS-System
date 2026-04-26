const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');

router.get('/', auth, (req, res) => {
  try {
    const rooms = db.prepare(`
      SELECT r.*, rt.name as type_name, rt.rate_per_night
      FROM rooms r
      LEFT JOIN room_types rt ON rt.id = r.room_type_id
      ORDER BY r.number
    `).all();
    res.json(rooms);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', auth, (req, res) => {
  try {
    const { number, room_type_id, floor } = req.body;
    const info = db.prepare('INSERT INTO rooms (number, room_type_id, floor) VALUES (?,?,?)').run(number, room_type_id || null, parseInt(floor || 1));
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', auth, (req, res) => {
  try {
    const { number, room_type_id, floor, status } = req.body;
    db.prepare('UPDATE rooms SET number=?, room_type_id=?, floor=?, status=? WHERE id=?').run(number, room_type_id || null, parseInt(floor || 1), status || 'available', req.params.id);
    res.json({ message: 'Updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', auth, (req, res) => {
  try {
    db.prepare('DELETE FROM rooms WHERE id=?').run(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
