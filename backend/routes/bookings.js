const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

router.get('/', auth, (req, res) => {
  try {
    const { status } = req.query;
    let sql = `SELECT b.*, r.number as room_number, rt.name as room_type_name
               FROM bookings b
               JOIN rooms r ON r.id = b.room_id
               LEFT JOIN room_types rt ON rt.id = r.room_type_id
               WHERE 1=1`;
    const params = [];
    if (status) { sql += ' AND b.status=?'; params.push(status); }
    sql += ' ORDER BY b.created_at DESC';
    res.json(db.prepare(sql).all(...params));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', auth, (req, res) => {
  try {
    const booking = db.prepare(`
      SELECT b.*, r.number as room_number, rt.name as room_type_name, rt.rate_per_night as type_rate
      FROM bookings b
      JOIN rooms r ON r.id = b.room_id
      LEFT JOIN room_types rt ON rt.id = r.room_type_id
      WHERE b.id=?
    `).get(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Not found' });
    res.json(booking);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Check-in
router.post('/', auth, (req, res) => {
  try {
    const { room_id, guest_name, guest_phone, guest_id_number, check_in_date, check_out_date, rate_per_night, notes } = req.body;

    const room = db.prepare('SELECT * FROM rooms WHERE id=?').get(room_id);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (room.status !== 'available') return res.status(400).json({ error: 'Room is not available' });

    const checkIn  = new Date(check_in_date);
    const checkOut = new Date(check_out_date);
    const numNights = Math.max(1, Math.round((checkOut - checkIn) / (1000 * 60 * 60 * 24)));
    const rate      = parseFloat(rate_per_night || 0);
    const roomCharge = numNights * rate;

    const bookingNumber = 'BKG-' + Date.now();
    const info = db.prepare(`
      INSERT INTO bookings (booking_number, room_id, guest_name, guest_phone, guest_id_number, check_in_date, check_out_date, num_nights, rate_per_night, room_charge, notes, created_by, sync_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(bookingNumber, room_id, guest_name, guest_phone || '', guest_id_number || '', check_in_date, check_out_date, numNights, rate, roomCharge, notes || '', req.user.id, randomUUID());

    db.prepare("UPDATE rooms SET status='occupied' WHERE id=?").run(room_id);

    res.status(201).json({ id: info.lastInsertRowid, booking_number: bookingNumber });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Extend stay
router.patch('/:id/extend', auth, (req, res) => {
  try {
    const { extra_nights } = req.body;
    const n = parseInt(extra_nights);
    if (!n || n < 1) return res.status(400).json({ error: 'extra_nights must be at least 1' });
    const booking = db.prepare('SELECT * FROM bookings WHERE id=?').get(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Not found' });
    const newNights = (booking.num_nights || 0) + n;
    const checkOut  = new Date(booking.check_out_date);
    checkOut.setDate(checkOut.getDate() + n);
    const newCheckOut   = checkOut.toISOString().slice(0, 10);
    const newRoomCharge = newNights * parseFloat(booking.rate_per_night || 0);
    db.prepare("UPDATE bookings SET num_nights=?, check_out_date=?, room_charge=?, updated_at=datetime('now') WHERE id=?")
      .run(newNights, newCheckOut, newRoomCharge, req.params.id);
    res.json({ message: 'Stay extended', num_nights: newNights, check_out_date: newCheckOut, room_charge: newRoomCharge });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Check-out
router.patch('/:id/checkout', auth, (req, res) => {
  try {
    const booking = db.prepare('SELECT * FROM bookings WHERE id=?').get(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Not found' });
    db.prepare("UPDATE bookings SET status='checked_out', updated_at=datetime('now') WHERE id=?").run(req.params.id);
    db.prepare("UPDATE rooms SET status='available' WHERE id=?").run(booking.room_id);
    res.json({ message: 'Checked out' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
