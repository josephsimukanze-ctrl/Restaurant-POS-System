const path = require('path');
const fs   = require('fs');

const configPath = process.env.SYNC_CONFIG_PATH
  || (process.env.ELECTRON_USER_DATA
    ? path.join(process.env.ELECTRON_USER_DATA, 'sync-config.json')
    : path.join(__dirname, '..', 'sync-config.json'));

function _read() {
  try {
    if (fs.existsSync(configPath)) return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (_) {}
  return {};
}

function _write(data) {
  fs.writeFileSync(configPath, JSON.stringify(data, null, 2), 'utf8');
}

function getConfig() {
  return _read();
}

function get(key) {
  return _read()[key] ?? null;
}

function set(key, value) {
  const data = _read();
  data[key] = value;
  _write(data);
}

function setConfig(updates) {
  const data = _read();
  Object.assign(data, updates);
  _write(data);
  return data;
}

function setRegistration(tenantId, branchId) {
  const data = _read();
  data.tenantId     = tenantId;
  data.branchId     = branchId;
  data.isConfigured = true;
  if (!data.deviceId) data.deviceId = require('crypto').randomUUID();
  if (!data.install_date) data.install_date = new Date().toISOString();
  _write(data);
}

module.exports = { getConfig, get, set, setConfig, setRegistration };
