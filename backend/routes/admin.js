const router = require('express').Router();
const { auth, adminOnly } = require('../middleware/auth');
const { listTenants, registerTenant, deactivateTenant, listLicenses, createLicense } = require('../config/masterDb');

router.get('/tenants', auth, adminOnly, (req, res) => {
  res.json(listTenants());
});

router.post('/tenants', auth, adminOnly, (req, res) => {
  const { slug, business_name, email } = req.body;
  try {
    registerTenant(slug, business_name, email);
    res.status(201).json({ message: 'Tenant registered' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/tenants/:slug', auth, adminOnly, (req, res) => {
  deactivateTenant(req.params.slug);
  res.json({ message: 'Tenant deactivated' });
});

router.get('/licenses', auth, adminOnly, (req, res) => res.json(listLicenses()));

router.post('/licenses', auth, adminOnly, (req, res) => {
  const { key, max_branches, expires_at, notes } = req.body;
  try {
    createLicense(key, max_branches || 1, expires_at, notes);
    res.status(201).json({ message: 'License created' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
