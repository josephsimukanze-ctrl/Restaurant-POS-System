const { getTenantDb } = require('../config/tenantDb');
const { runWithDb } = require('../config/database');
const { isRegistered } = require('../config/masterDb');

const SKIP_SLUGS = new Set(['www', 'restaurant', 'localhost', 'api', '127', 'sidanitsolutions']);

module.exports = function tenantMiddleware(req, res, next) {
  const host = (req.headers['x-tenant'] || req.hostname || '').toLowerCase();
  const slug = host.split('.')[0];

  if (!slug || SKIP_SLUGS.has(slug)) {
    return next();
  }

  if (!isRegistered(slug)) {
    return res.status(404).json({ error: 'Tenant not found' });
  }

  try {
    const tenantDb = getTenantDb(slug);
    runWithDb(tenantDb, () => next());
  } catch (err) {
    console.error(`[tenant] Failed to open DB for "${slug}":`, err.message);
    res.status(503).json({ error: 'Tenant database unavailable' });
  }
};
