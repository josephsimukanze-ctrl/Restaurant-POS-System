
const router = require('express').Router();
const db = require('../config/database');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('crypto');

const SECRET = process.env.JWT_SECRET || 'restaurant-pos-secret-2026';

const generateToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      name: `${user.first_name} ${user.last_name}`.trim()
    },
    SECRET,
    { expiresIn: '24h' }
  );
};

const formatUser = (user) => ({
  id: user.id,
  firstName: user.first_name,
  lastName: user.last_name,
  email: user.email,
  role: user.role,
  phone: user.phone,
  permissions: JSON.parse(user.permissions || '[]')
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        error: 'Email and password are required.'
      });
    }

    const user = db.prepare(
      'SELECT * FROM users WHERE email = ? AND deleted_at IS NULL'
    ).get(email.trim());

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const valid = await bcrypt.compare(password, user.password);

    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    if (user.status !== 'Active') {
      return res.status(403).json({ error: 'Account is inactive.' });
    }

    db.prepare(
      "UPDATE users SET last_login = datetime('now') WHERE id = ?"
    ).run(user.id);

    const token = generateToken(user);

    return res.json({
      token,
      user: formatUser(user)
    });

  } catch (err) {
    console.error('[LOGIN ERROR]:', err.message);

    return res.status(500).json({
      error: 'Login failed. Please try again.'
    });
  }
});

router.get('/account-status', (req, res) => {
  try {
    const { n } = db.prepare(
      'SELECT COUNT(*) as n FROM users WHERE deleted_at IS NULL'
    ).get();

    res.json({ hasUsers: n > 0 });

  } catch (err) {
    console.error('[ACCOUNT STATUS ERROR]:', err.message);
    res.status(500).json({ error: 'Unable to check account status.' });
  }
});

// Public list of active users for the login dropdown.
router.get('/login-users', (req, res) => {
  try {
    const users = db.prepare(`
      SELECT email, first_name, last_name, role
      FROM users
      WHERE status = 'Active' AND deleted_at IS NULL
      ORDER BY first_name, last_name
    `).all();

    res.json(users.map(user => ({
      email: user.email,
      name: `${user.first_name} ${user.last_name}`.trim(),
      role: user.role
    })));

  } catch (err) {
    console.error('[LOGIN USERS ERROR]:', err.message);
    res.status(500).json({ error: 'Unable to load users.' });
  }
});

router.post('/register-first', async (req, res) => {
  try {
    const { n } = db.prepare(
      'SELECT COUNT(*) as n FROM users WHERE deleted_at IS NULL'
    ).get();

    if (n > 0) {
      return res.status(403).json({
        error: 'Account already exists. Please log in.'
      });
    }

    const { firstName, lastName, email, password, phone } = req.body;

    if (!firstName || !lastName || !email || !password) {
      return res.status(400).json({
        error: 'All fields are required.'
      });
    }

    const hash = await bcrypt.hash(password, 10);

    const info = db.prepare(`
      INSERT INTO users
      (first_name, last_name, email, password, phone, role, permissions, sync_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      firstName,
      lastName,
      email.trim(),
      hash,
      phone || '',
      'Administrator',
      '[]',
      randomUUID()
    );

    const newUser = db.prepare(
      'SELECT * FROM users WHERE id = ?'
    ).get(info.lastInsertRowid);

    const token = generateToken(newUser);

    return res.status(201).json({
      token,
      user: formatUser(newUser)
    });

  } catch (err) {
    console.error('[REGISTRATION ERROR]:', err.message);

    return res.status(500).json({
      error: 'Registration failed. Please try again.'
    });
  }
});

module.exports = router;
