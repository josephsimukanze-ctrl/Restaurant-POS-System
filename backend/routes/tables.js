
const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const cleanNumber = (value) => String(value ?? '').trim();

const parsePositiveInteger = (value, fallback = 4) => {
  const number = parseInt(value, 10);
  return Number.isInteger(number) && number > 0 ? number : fallback;
};

const parseDimension = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const isUniqueError = (error) =>
  error.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
  error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY' ||
  /UNIQUE constraint failed/i.test(error.message || '');

// Check every record, including soft-deleted tables.
// The database UNIQUE constraint also includes soft-deleted records.
const numberExists = (number, excludeId = null) => {
  if (excludeId !== null) {
    return Boolean(
      db.prepare(`
        SELECT id
        FROM restaurant_tables
        WHERE number = ?
          AND id != ?
        LIMIT 1
      `).get(number, excludeId)
    );
  }

  return Boolean(
    db.prepare(`
      SELECT id
      FROM restaurant_tables
      WHERE number = ?
      LIMIT 1
    `).get(number)
  );
};

// Find the next available numeric table number.
// This checks all rows, including deleted ones.
const getNextAvailableNumber = () => {
  const rows = db.prepare(`
    SELECT number
    FROM restaurant_tables
  `).all();

  const used = new Set();

  rows.forEach((row) => {
    const value = cleanNumber(row.number);

    if (/^\d+$/.test(value)) {
      used.add(Number(value));
    }
  });

  let next = 1;

  while (used.has(next)) {
    next += 1;
  }

  return String(next);
};

const validateTable = (req, res) => {
  const number = cleanNumber(req.body.number);

  if (!number) {
    res.status(400).json({
      error: 'Table number is required.',
    });
    return null;
  }

  if (number.length > 50) {
    res.status(400).json({
      error: 'Table number cannot exceed 50 characters.',
    });
    return null;
  }

  const capacity = parsePositiveInteger(req.body.capacity, 4);

  return {
    number,
    name: String(req.body.name || '').trim() || null,
    capacity,
    x_pos: parseDimension(req.body.x_pos, 0),
    y_pos: parseDimension(req.body.y_pos, 0),
    width: parseDimension(req.body.width, 80),
    height: parseDimension(req.body.height, 80),
    shape: req.body.shape === 'circle' ? 'circle' : 'square',
    status: ['available', 'occupied', 'reserved'].includes(req.body.status)
      ? req.body.status
      : 'available',
  };
};

// --------------------------------------------------
// GET ALL ACTIVE TABLES
// --------------------------------------------------

router.get('/', auth, (req, res) => {
  try {
    const tables = db.prepare(`
      SELECT *
      FROM restaurant_tables
      WHERE deleted_at IS NULL
      ORDER BY
        CASE
          WHEN number GLOB '[0-9]*' THEN CAST(number AS INTEGER)
          ELSE 999999999
        END,
        number
    `).all();

    res.json(tables);
  } catch (err) {
    console.error('Get tables error:', err);

    res.status(500).json({
      error: 'Failed to load tables.',
    });
  }
});

// --------------------------------------------------
// GET NEXT AVAILABLE TABLE NUMBER
// --------------------------------------------------

router.get('/next-number', auth, (req, res) => {
  try {
    res.json({
      number: getNextAvailableNumber(),
    });
  } catch (err) {
    console.error('Get next table number error:', err);

    res.status(500).json({
      error: 'Could not generate the next table number.',
    });
  }
});

// --------------------------------------------------
// CREATE TABLE
// --------------------------------------------------

router.post('/', auth, (req, res) => {
  try {
    const table = validateTable(req, res);

    if (!table) return;

    let savedNumber = table.number;

    // If the requested number already exists, including in a
    // soft-deleted row, automatically allocate a free number.
    if (numberExists(savedNumber)) {
      if (/^\d+$/.test(savedNumber)) {
        savedNumber = getNextAvailableNumber();
      } else {
        return res.status(409).json({
          error: `Table number "${savedNumber}" already exists.`,
          duplicate_number: savedNumber,
        });
      }
    }

    // Run the number check and insert in one synchronous transaction.
    const createTable = db.transaction(() => {
      // Recheck immediately before inserting.
      if (numberExists(savedNumber)) {
        if (/^\d+$/.test(savedNumber)) {
          savedNumber = getNextAvailableNumber();
        } else {
          throw new Error(`Table number "${savedNumber}" already exists.`);
        }
      }

      const info = db.prepare(`
        INSERT INTO restaurant_tables (
          number,
          name,
          capacity,
          x_pos,
          y_pos,
          width,
          height,
          shape,
          status,
          sync_id,
          synced,
          updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, datetime('now'))
      `).run(
        savedNumber,
        table.name,
        table.capacity,
        table.x_pos,
        table.y_pos,
        table.width,
        table.height,
        table.shape,
        table.status,
        randomUUID()
      );

      return {
        id: info.lastInsertRowid,
        number: savedNumber,
      };
    });

    const result = createTable();

    res.status(201).json({
      message: 'Table created successfully.',
      id: result.id,
      number: result.number,
    });
  } catch (err) {
    console.error('Create table error:', err);

    if (isUniqueError(err)) {
      return res.status(409).json({
        error: 'This table number already exists. Please try again.',
      });
    }

    res.status(500).json({
      error: err.message || 'Failed to create table.',
    });
  }
});

// --------------------------------------------------
// UPDATE TABLE
// --------------------------------------------------

router.put('/:id', auth, (req, res) => {
  try {
    const table = validateTable(req, res);

    if (!table) return;

    const existing = db.prepare(`
      SELECT id
      FROM restaurant_tables
      WHERE id = ?
        AND deleted_at IS NULL
    `).get(req.params.id);

    if (!existing) {
      return res.status(404).json({
        error: 'Table not found.',
      });
    }

    if (numberExists(table.number, req.params.id)) {
      return res.status(409).json({
        error: `Table number "${table.number}" is already assigned to another table.`,
        duplicate_number: table.number,
      });
    }

    const updateTable = db.transaction(() => {
      db.prepare(`
        UPDATE restaurant_tables
        SET
          number = ?,
          name = ?,
          capacity = ?,
          x_pos = ?,
          y_pos = ?,
          width = ?,
          height = ?,
          shape = ?,
          status = ?,
          synced = 0,
          updated_at = datetime('now')
        WHERE id = ?
          AND deleted_at IS NULL
      `).run(
        table.number,
        table.name,
        table.capacity,
        table.x_pos,
        table.y_pos,
        table.width,
        table.height,
        table.shape,
        table.status,
        req.params.id
      );
    });

    updateTable();

    res.json({
      message: 'Table updated successfully.',
      id: req.params.id,
      number: table.number,
    });
  } catch (err) {
    console.error('Update table error:', err);

    if (isUniqueError(err)) {
      return res.status(409).json({
        error: 'This table number is already assigned to another table.',
      });
    }

    res.status(500).json({
      error: err.message || 'Failed to update table.',
    });
  }
});

// --------------------------------------------------
// DELETE TABLE (SOFT DELETE)
// --------------------------------------------------

router.delete('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare(`
      SELECT id
      FROM restaurant_tables
      WHERE id = ?
        AND deleted_at IS NULL
    `).get(req.params.id);

    if (!existing) {
      return res.status(404).json({
        error: 'Table not found.',
      });
    }

    db.prepare(`
      UPDATE restaurant_tables
      SET
        deleted_at = datetime('now'),
        synced = 0,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(req.params.id);

    res.json({
      message: 'Table deleted successfully.',
    });
  } catch (err) {
    console.error('Delete table error:', err);

    res.status(500).json({
      error: err.message || 'Failed to delete table.',
    });
  }
});

module.exports = router;
