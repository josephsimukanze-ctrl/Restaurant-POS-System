/**
 * server-tenant.js — Multi-tenant web server (VPS only)
 *
 * Handles requests for *.yourdomain.com subdomains.
 * Nginx sets X-Tenant header from the subdomain.
 * Opens the correct tenant SQLite DB and routes all API calls into it.
 */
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

// ── Updates + Tenant Admin — BEFORE tenant middleware ────────────────────────
app.use('/api/updates',      require('./routes/updates'));
app.use('/api/tenant-admin', require('./routes/tenantAdmin'));

// Tenant middleware — MUST come before all routes
app.use(require('./middleware/tenant'));

// ── Health ────────────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'online', mode: 'tenant', timestamp: new Date().toISOString() });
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
  socket.on('join-kitchen', () => socket.join('kitchen'));
  socket.on('join-bar',     () => socket.join('bar'));
});

// ── Serve uploaded files ───────────────────────────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ── Serve React frontend (web version) ────────────────────────────────────────
const frontendBuild = path.join(__dirname, '..', 'frontend', 'build');
if (fs.existsSync(frontendBuild)) {
  app.use(express.static(frontendBuild));
  app.get('*', (_req, res) => res.sendFile(path.join(frontendBuild, 'index.html')));
}

const PORT = process.env.TENANT_PORT || 5001;
server.listen(PORT, () => console.log(`Restaurant POS tenant server running on port ${PORT}`));
