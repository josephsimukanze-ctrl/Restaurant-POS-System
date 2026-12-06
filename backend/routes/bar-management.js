
const router = require('express').Router();
const db = require('../config/database');
const { auth } = require('../middleware/auth');
const { randomUUID } = require('crypto');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const uploadDir = path.join(__dirname, '..', 'uploads', 'bar-products');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const extensions = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
    };
    cb(null, `${randomUUID()}${extensions[file.mimetype]}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];

    if (!allowed.includes(file.mimetype)) {
      return cb(new Error('Only JPG, PNG and WEBP images are allowed'));
    }

    cb(null, true);
  },
});

// ── BAR CATEGORIES ─────────────────────────────────────────────────────

// GET all bar categories
router.get('/categories', auth, (req, res) => {
  try {
    const categories = db.prepare(`
      SELECT *
      FROM bar_categories
      WHERE deleted_at IS NULL
      ORDER BY name ASC
    `).all();

    res.json(categories);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CREATE bar category
router.post('/categories', auth, (req, res) => {
  try {
    const { name, description = '', color = '#6B7280' } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Category name is required' });
    }

    const cleanName = name.trim();

    const existing = db.prepare(`
      SELECT id FROM bar_categories
      WHERE LOWER(name) = LOWER(?)
      AND deleted_at IS NULL
    `).get(cleanName);

    if (existing) {
      return res.status(409).json({ error: 'This category already exists' });
    }

    const result = db.prepare(`
      INSERT INTO bar_categories
      (name, description, color, status, sync_id, synced)
      VALUES (?, ?, ?, 'Active', ?, 0)
    `).run(cleanName, String(description).trim(), color, randomUUID());

    const category = db.prepare(`
      SELECT * FROM bar_categories WHERE id = ?
    `).get(result.lastInsertRowid);

    res.status(201).json(category);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// UPDATE bar category
router.put('/categories/:id', auth, (req, res) => {
  try {
    const id = Number(req.params.id);
    const {
      name,
      description = '',
      color = '#6B7280',
      status = 'Active',
    } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid category ID' });
    }

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Category name is required' });
    }

    if (!['Active', 'Inactive'].includes(status)) {
      return res.status(400).json({ error: 'Invalid category status' });
    }

    const category = db.prepare(`
      SELECT id FROM bar_categories
      WHERE id = ? AND deleted_at IS NULL
    `).get(id);

    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }

    const duplicate = db.prepare(`
      SELECT id FROM bar_categories
      WHERE LOWER(name) = LOWER(?)
      AND id != ?
      AND deleted_at IS NULL
    `).get(name.trim(), id);

    if (duplicate) {
      return res.status(409).json({
        error: 'Another category already uses this name',
      });
    }

    db.prepare(`
      UPDATE bar_categories
      SET name = ?,
          description = ?,
          color = ?,
          status = ?,
          synced = 0,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      name.trim(),
      String(description).trim(),
      color,
      status,
      id
    );

    res.json(
      db.prepare('SELECT * FROM bar_categories WHERE id = ?').get(id)
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SOFT DELETE bar category
router.delete('/categories/:id', auth, (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid category ID' });
    }

    const category = db.prepare(`
      SELECT id FROM bar_categories
      WHERE id = ? AND deleted_at IS NULL
    `).get(id);

    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }

    db.prepare(`
      UPDATE bar_categories
      SET status = 'Inactive',
          deleted_at = datetime('now'),
          synced = 0,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(id);

    res.json({ message: 'Category deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── BAR PRODUCTS ───────────────────────────────────────────────────────

// GET all bar products
router.get('/products', auth, (req, res) => {
  try {
    const products = db.prepare(`
      SELECT
        p.*,
        c.name AS category_name,
        c.color AS category_color
      FROM bar_products p
      LEFT JOIN bar_categories c ON c.id = p.category_id
      WHERE p.deleted_at IS NULL
      ORDER BY p.name ASC
    `).all();

    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CREATE bar product
router.post('/products', auth, upload.single('image'), (req, res) => {
  try {
    const {
      name,
      description = '',
      category_id,
      buying_price = 0,
      selling_price = 0,
      stock_quantity = 0,
      base_unit = 'bottle',
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Product name is required' });
    }

    const categoryId = category_id ? Number(category_id) : null;
    const buyingPrice = Number(buying_price);
    const sellingPrice = Number(selling_price);
    const stock = Number(stock_quantity);

    if (
      categoryId !== null &&
      (!Number.isInteger(categoryId) || categoryId <= 0)
    ) {
      return res.status(400).json({ error: 'Invalid category' });
    }

    if (
      ![buyingPrice, sellingPrice, stock].every(Number.isFinite) ||
      buyingPrice < 0 ||
      sellingPrice < 0 ||
      stock < 0
    ) {
      return res.status(400).json({
        error: 'Prices and stock must be valid non-negative numbers',
      });
    }

    if (!base_unit || !String(base_unit).trim()) {
      return res.status(400).json({ error: 'Base unit is required' });
    }

    if (categoryId !== null) {
      const category = db.prepare(`
        SELECT id FROM bar_categories
        WHERE id = ?
          AND deleted_at IS NULL
          AND status = 'Active'
      `).get(categoryId);

      if (!category) {
        return res.status(400).json({
          error: 'Selected category is not available',
        });
      }
    }

    const image = req.file
      ? `/uploads/bar-products/${req.file.filename}`
      : null;

    const createProduct = db.transaction(() => {
      const result = db.prepare(`
        INSERT INTO bar_products (
          name,
          description,
          category_id,
          image,
          buying_price,
          selling_price,
          stock_quantity,
          base_unit,
          status,
          sync_id,
          synced
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, 0)
      `).run(
        name.trim(),
        String(description).trim(),
        categoryId,
        image,
        buyingPrice,
        sellingPrice,
        stock,
        String(base_unit).trim(),
        randomUUID()
      );

      const productId = Number(result.lastInsertRowid);

      if (stock > 0) {
        db.prepare(`
          INSERT INTO bar_stock_movements (
            product_id,
            movement_type,
            quantity,
            quantity_before,
            quantity_after,
            reference_type,
            note,
            user_id,
            sync_id,
            synced
          ) VALUES (?, 'OPENING', ?, 0, ?, 'PRODUCT', ?, ?, ?, 0)
        `).run(
          productId,
          stock,
          stock,
          'Opening stock',
          req.user?.id || null,
          randomUUID()
        );
      }

      return db.prepare(`
        SELECT p.*, c.name AS category_name
        FROM bar_products p
        LEFT JOIN bar_categories c ON c.id = p.category_id
        WHERE p.id = ?
      `).get(productId);
    });

    res.status(201).json(createProduct());
  } catch (err) {
    if (req.file) {
      fs.unlink(req.file.path, () => {});
    }

    res.status(500).json({ error: err.message });
  }
});

// UPDATE bar product
router.put('/products/:id', auth, upload.single('image'), (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid product ID' });
    }

    const existing = db.prepare(`
      SELECT * FROM bar_products
      WHERE id = ? AND deleted_at IS NULL
    `).get(id);

    if (!existing) {
      return res.status(404).json({ error: 'Bar product not found' });
    }

    const {
      name,
      description = '',
      category_id,
      buying_price = 0,
      selling_price = 0,
      stock_quantity,
      base_unit = 'bottle',
      status = 'Active',
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Product name is required' });
    }

    const categoryId = category_id ? Number(category_id) : null;
    const buyingPrice = Number(buying_price);
    const sellingPrice = Number(selling_price);
    const stock = stock_quantity === undefined
      ? Number(existing.stock_quantity)
      : Number(stock_quantity);

    if (
      categoryId !== null &&
      (!Number.isInteger(categoryId) || categoryId <= 0)
    ) {
      return res.status(400).json({ error: 'Invalid category' });
    }

    if (
      ![buyingPrice, sellingPrice, stock].every(Number.isFinite) ||
      buyingPrice < 0 ||
      sellingPrice < 0 ||
      stock < 0
    ) {
      return res.status(400).json({
        error: 'Prices and stock must be valid non-negative numbers',
      });
    }

    if (!['Active', 'Inactive'].includes(status)) {
      return res.status(400).json({ error: 'Invalid product status' });
    }

    if (categoryId !== null) {
      const category = db.prepare(`
        SELECT id FROM bar_categories
        WHERE id = ?
          AND deleted_at IS NULL
          AND status = 'Active'
      `).get(categoryId);

      if (!category) {
        return res.status(400).json({
          error: 'Selected category is not available',
        });
      }
    }

    const image = req.file
      ? `/uploads/bar-products/${req.file.filename}`
      : existing.image;

    db.prepare(`
      UPDATE bar_products
      SET name = ?,
          description = ?,
          category_id = ?,
          image = ?,
          buying_price = ?,
          selling_price = ?,
          stock_quantity = ?,
          base_unit = ?,
          status = ?,
          synced = 0,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      name.trim(),
      String(description).trim(),
      categoryId,
      image,
      buyingPrice,
      sellingPrice,
      stock,
      String(base_unit).trim(),
      status,
      id
    );

    res.json(
      db.prepare(`
        SELECT p.*, c.name AS category_name
        FROM bar_products p
        LEFT JOIN bar_categories c ON c.id = p.category_id
        WHERE p.id = ?
      `).get(id)
    );
  } catch (err) {
    if (req.file) {
      fs.unlink(req.file.path, () => {});
    }

    res.status(500).json({ error: err.message });
  }
});

// ── BAR STOCK IN ───────────────────────────────────────────────────────

// RECEIVE BAR STOCK
router.post('/stock-in', auth, (req, res) => {
  try {
    const {
      product_id,
      quantity,
      supplier = '',
      reference = '',
      unit_cost = 0,
      note = '',
    } = req.body;

    const productId = Number(product_id);
    const receivedQuantity = Number(quantity);
    const unitCost = Number(unit_cost);

    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({
        error: 'Select a valid bar product',
      });
    }

    if (!Number.isFinite(receivedQuantity) || receivedQuantity <= 0) {
      return res.status(400).json({
        error: 'Enter a valid quantity received',
      });
    }

    if (!Number.isFinite(unitCost) || unitCost < 0) {
      return res.status(400).json({
        error: 'Enter a valid buying cost',
      });
    }

    const cleanSupplier = String(supplier || '').trim();
    const cleanReference = String(reference || '').trim();
    const cleanNote = String(note || '').trim();

    const product = db.prepare(`
      SELECT id, name, stock_quantity, buying_price, base_unit
      FROM bar_products
      WHERE id = ?
        AND deleted_at IS NULL
        AND status = 'Active'
    `).get(productId);

    if (!product) {
      return res.status(404).json({
        error: 'Active bar product not found',
      });
    }

    const stockBefore = Number(product.stock_quantity || 0);
    const stockAfter = stockBefore + receivedQuantity;
    const totalCost = receivedQuantity * unitCost;

    const recordStockIn = db.transaction(() => {
      db.prepare(`
        UPDATE bar_products
        SET stock_quantity = ?,
            buying_price = CASE
              WHEN ? > 0 THEN ?
              ELSE buying_price
            END,
            synced = 0,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(
        stockAfter,
        unitCost,
        unitCost,
        productId
      );

      const movement = db.prepare(`
        INSERT INTO bar_stock_movements (
          product_id,
          movement_type,
          quantity,
          quantity_before,
          quantity_after,
          reference_type,
          note,
          user_id,
          supplier,
          reference,
          unit_cost,
          total_cost,
          sync_id,
          synced
        ) VALUES (
          ?, 'STOCK_IN', ?, ?, ?,
          'PURCHASE', ?, ?, ?, ?, ?, ?, ?, 0
        )
      `).run(
        productId,
        receivedQuantity,
        stockBefore,
        stockAfter,
        cleanNote,
        req.user?.id || null,
        cleanSupplier,
        cleanReference,
        unitCost,
        totalCost,
        randomUUID()
      );

      return Number(movement.lastInsertRowid);
    });

    const movementId = recordStockIn();

    const updatedProduct = db.prepare(`
      SELECT
        p.*,
        c.name AS category_name
      FROM bar_products p
      LEFT JOIN bar_categories c ON c.id = p.category_id
      WHERE p.id = ?
    `).get(productId);

    res.status(201).json({
      message: 'Bar stock received successfully',
      movement_id: movementId,
      quantity_received: receivedQuantity,
      stock_before: stockBefore,
      stock_after: stockAfter,
      total_cost: totalCost,
      product: updatedProduct,
    });
  } catch (err) {
    console.error('BAR STOCK IN ERROR:', err);

    res.status(500).json({
      error: 'Failed to record bar stock received',
      details: err.message,
    });
  }
});

// ── SOFT DELETE BAR PRODUCT ────────────────────────────────────────────

router.delete('/products/:id', auth, (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid product ID' });
    }

    const product = db.prepare(`
      SELECT id FROM bar_products
      WHERE id = ? AND deleted_at IS NULL
    `).get(id);

    if (!product) {
      return res.status(404).json({
        error: 'Bar product not found',
      });
    }

    db.prepare(`
      UPDATE bar_products
      SET status = 'Inactive',
          deleted_at = datetime('now'),
          synced = 0,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(id);

    res.json({
      message: 'Bar product deleted successfully',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
