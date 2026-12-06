require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express = require('express');
const cors    = require('cors');
const http    = require('http');
const { Server } = require('socket.io');
const path    = require('path');
const fs      = require('fs');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

app.set('io', io);

// Initialise number generator (sequence counters stored in settings table)
require('./config/numberGen').init(require('./config/database'));

// Tenant middleware (multi-tenant web mode)
app.use(require('./middleware/tenant'));

// ── Health endpoint — Electron polls this to know backend is ready ────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'online', mode: 'electron', timestamp: new Date().toISOString() });
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/auth',                  require('./routes/auth'));
app.use('/api/users',                 require('./routes/users'));
app.use('/api/settings',              require('./routes/settings'));

// Setup
app.use('/api/ingredient-categories', require('./routes/ingredientCategories'));
app.use('/api/menu-categories',       require('./routes/menuCategories'));
app.use('/api/ingredients',           require('./routes/ingredients'));
app.use('/api/menu-items',            require('./routes/menuItems'));
app.use('/api/modifiers',             require('./routes/modifiers'));
app.use('/api/bom',                   require('./routes/bom'));
app.use('/api/tables',                require('./routes/tables'));
app.use('/api/room-types',            require('./routes/roomTypes'));
app.use('/api/rooms',                 require('./routes/rooms'));
app.use('/api/suppliers',             require('./routes/suppliers'));

// Stock
app.use('/api/grn',                   require('./routes/grn'));
app.use('/api/siv',                   require('./routes/siv'));
app.use('/api/inventory',             require('./routes/inventory'));
app.use('/api/stock-counts',          require('./routes/stockCounts'));

// Operations
app.use('/api/orders',                require('./routes/orders'));
app.use('/api/kitchen',               require('./routes/kitchen'));
app.use('/api/bar',                   require('./routes/bar'));
app.use('/api/bar-management', require('./routes/bar-management'));
app.use('/api/payments',              require('./routes/payments'));

// Lodge
app.use('/api/bookings',              require('./routes/bookings'));
app.use('/api/room-bill',             require('./routes/roomBill'));

// Accounting
app.use('/api/account-payables',      require('./routes/accountPayables'));
app.use('/api/ap-payments',           require('./routes/apPayments'));
app.use('/api/payment-vouchers',      require('./routes/paymentVouchers'));
app.use('/api/cash-receipts',         require('./routes/cashReceipts'));
app.use('/api/cash-book',             require('./routes/cashBook'));
app.use('/api/cash-reports',          require('./routes/cashReport'));

// Reports
app.use('/api/reports',               require('./routes/reports'));

// Admin & Sync
app.use('/api/admin',                 require('./routes/admin'));
app.use('/api/sync',                  require('./routes/sync'));

// Global error handler
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Payload too large' });
  console.error('Unhandled error:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

// ── Socket.IO ─────────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log('[socket] Client connected:', socket.id);
  socket.on('join-kitchen', () => socket.join('kitchen'));
  socket.on('join-bar',     () => socket.join('bar'));
  socket.on('disconnect',   () => console.log('[socket] Client disconnected:', socket.id));
});

// ── Serve uploaded files ───────────────────────────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ── Serve React frontend ───────────────────────────────────────────────────────
// In Electron: ELECTRON_FRONTEND_BUILD env var points to the packaged build
// In web (VPS): frontend/build relative to backend
const frontendBuild = process.env.ELECTRON_FRONTEND_BUILD
  || path.join(__dirname, '..', 'frontend', 'build');

if (fs.existsSync(frontendBuild)) {
  app.use(express.static(frontendBuild));
  app.get('*', (_req, res) => res.sendFile(path.join(frontendBuild, 'index.html')));
}

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Restaurant POS running on port ${PORT}`);

  // Start background sync in Electron / desktop mode
  if (process.env.ELECTRON_USER_DATA || process.env.ELECTRON_PACKAGED === '1') {
    try {
      const syncService = require('./services/syncService');
      const syncCfg     = require('./config/syncConfig');
      syncService.start(require('./config/database'), syncCfg);
    } catch (e) {
      console.warn('[sync] Could not start sync service:', e.message);
    }
  }
});
