import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const BASE_DOMAIN = 'lodge.sidanitsolutions.com';
const SUBDOMAIN_SUFFIX = `.${BASE_DOMAIN}`;

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  successLight: '#ECFDF5',
  warning:      '#F59E0B',
  warningLight: '#FFFBEB',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
};

function buildVpsUrl(slug) {
  return `https://${slug.trim().toLowerCase()}.${BASE_DOMAIN}`;
}

function toBranchCode(branchId) {
  if (!branchId) return null;
  return branchId.replace(/-/g, '').substring(0, 8).toUpperCase();
}

export default function Setup({ onComplete, startAtCreateAdmin = false }) {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [mode, setMode] = useState(startAtCreateAdmin ? 'createAdmin' : 'choose');

  const [slug, setSlug] = useState('');
  const [branchName, setBranchName] = useState('');
  const [licenseKey, setLicenseKey] = useState('');

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const [joinSlug, setJoinSlug] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [joinLicenseKey, setJoinLicenseKey] = useState('');

  const [alreadyConfigured, setAlreadyConfigured] = useState(false);
  const [existingBranchCode, setExistingBranchCode] = useState(null);
  const [identity, setIdentity] = useState(null);
  const [subdomain, setSubdomain] = useState(null);
  const [hasUsers, setHasUsers] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (startAtCreateAdmin) return;

    fetch('/api/auth/account-status')
      .then((r) => (r.ok ? r.json() : { hasUsers: true }))
      .then((d) => setHasUsers(!!d.hasUsers))
      .catch(() => setHasUsers(true));

    fetch('/api/sync/status')
      .then((r) => r.json())
      .then((data) => {
        if (data.isConfigured && data.tenantId && data.tenantId !== 'local-only') {
          setAlreadyConfigured(true);
          setExistingBranchCode(toBranchCode(data.branchId));
          const vpsUrl = data.vpsUrl || '';
          const slug = vpsUrl.replace('https://', '').split('.')[0];
          setSubdomain(slug);
          if (vpsUrl && data.tenantId && data.branchId) {
            fetch(`${vpsUrl}/api/sync/identity?tenantId=${data.tenantId}&branchId=${data.branchId}`)
              .then((r) => r.json())
              .then(setIdentity)
              .catch(() => {});
          }
        }
      })
      .catch(() => {});
  }, [startAtCreateAdmin]);

  const handleSkip = () => {
    localStorage.setItem('offlineMode', 'true');
    if (onComplete) onComplete();
    navigate('/login');
  };

  const handleNewBranch = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const vpsUrl = buildVpsUrl(slug);
      const r = await fetch(`${vpsUrl}/api/sync/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branchName: branchName.trim(), licenseKey: licenseKey.trim() }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Registration failed');
      await fetch('/api/sync/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId: data.tenantId, branchId: data.branchId, vpsUrl }),
      });
      setMode('createAdmin');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    if (password !== confirm) {
      setError('Passwords do not match');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const r = await fetch('/api/auth/register-first', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName, lastName, email, password, phone }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Failed to create account');
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      if (onComplete) onComplete();
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinBranch = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const vpsUrl = buildVpsUrl(joinSlug);
      const r = await fetch(`${vpsUrl}/api/sync/join-branch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branchCode: branchCode.trim(), licenseKey: joinLicenseKey.trim() }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Failed to join branch');
      await fetch('/api/sync/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId: data.tenantId, branchId: data.branchId, vpsUrl }),
      });
      fetch('/api/sync/force-resync', { method: 'POST' }).catch(() => {});
      setMode('joinSyncing');
      const poll = setInterval(async () => {
        try {
          const s = await fetch('/api/auth/account-status');
          const d = await s.json();
          if (d.hasUsers) {
            clearInterval(poll);
            if (onComplete) onComplete();
            navigate('/login');
          }
        } catch (_) {}
      }, 2000);
      setTimeout(() => {
        clearInterval(poll);
        if (onComplete) onComplete();
        navigate('/login');
      }, 60000);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  const page = {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(150deg, #0F172A 0%, #1E293B 60%, #0F172A 100%)',
    fontFamily: 'Inter, system-ui, sans-serif',
    padding: 20,
  };
  const card = {
    background: '#fff',
    borderRadius: 20,
    padding: '48px 40px',
    width: '100%',
    maxWidth: 460,
    boxShadow: '0 32px 80px rgba(0,0,0,0.4)',
  };
  const input = {
    width: '100%',
    padding: '12px 14px',
    border: `1.5px solid ${THEME.border}`,
    borderRadius: 10,
    fontSize: 14,
    outline: 'none',
    boxSizing: 'border-box',
  };
  const label = {
    display: 'block',
    fontSize: 13,
    fontWeight: 600,
    color: '#374151',
    marginBottom: 6,
  };
  const btn = (disabled) => ({
    width: '100%',
    padding: '14px',
    background: disabled ? '#94A3B8' : THEME.primary,
    color: '#fff',
    border: 'none',
    borderRadius: 10,
    fontSize: 15,
    fontWeight: 700,
    cursor: disabled ? 'not-allowed' : 'pointer',
    marginBottom: 12,
    boxShadow: disabled ? 'none' : '0 4px 14px rgba(15,118,110,0.3)',
  });
  const btnSec = {
    width: '100%',
    padding: '12px',
    background: 'transparent',
    color: THEME.textMuted,
    border: `1px solid ${THEME.border}`,
    borderRadius: 10,
    fontSize: 14,
    cursor: 'pointer',
  };
  const btnSkip = {
    width: '100%',
    padding: '12px',
    background: 'transparent',
    color: THEME.textMuted,
    border: '1.5px dashed #CBD5E1',
    borderRadius: 10,
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    marginTop: 4,
  };

  const logo = (
    <div style={{ textAlign: 'center', marginBottom: 28 }}>
      <img
        src="/logo.png"
        alt="SIDAN Hub"
        style={{ width: 180, objectFit: 'contain', display: 'block', margin: '0 auto' }}
        onError={(e) => {
          e.target.style.display = 'none';
          e.target.nextSibling.style.display = 'block';
        }}
      />
      <div style={{ display: 'none' }}>
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: 18,
            background: 'linear-gradient(135deg, #0F766E, #115E59)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 32,
            margin: '0 auto 12px',
            color: '#fff',
          }}
        >
          🏨
        </div>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: THEME.textMain }}>SIDAN Hub</h1>
        <p style={{ margin: '4px 0 0', color: THEME.textMuted, fontSize: 13 }}>Cloud Sync Setup</p>
      </div>
      <p style={{ margin: '10px 0 0', color: THEME.textMuted, fontSize: 13, fontWeight: 500 }}>
        Cloud Sync Setup
      </p>
    </div>
  );

  if (alreadyConfigured) {
    const row = {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '10px 0',
      borderBottom: '1px solid #F3F4F6',
    };
    return (
      <div style={page}>
        <div style={{ ...card, maxWidth: 480 }}>
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <div style={{ fontSize: 40, marginBottom: 8 }}>✅</div>
            <h2 style={{ margin: '0 0 4px', color: THEME.textMain }}>Cloud Sync Active</h2>
            <p style={{ color: THEME.textMuted, fontSize: 13, margin: 0 }}>
              This device is registered and syncing with the cloud.
            </p>
          </div>
          <div style={{ background: '#F9FAFB', borderRadius: 12, padding: '4px 16px', marginBottom: 20 }}>
            <div style={row}>
              <span style={{ fontSize: 13, color: THEME.textMuted }}>Email</span>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{identity?.email ?? '—'}</span>
            </div>
            <div style={row}>
              <span style={{ fontSize: 13, color: THEME.textMuted }}>Subdomain</span>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {subdomain ? `${subdomain}${SUBDOMAIN_SUFFIX}` : '—'}
              </span>
            </div>
            <div style={row}>
              <span style={{ fontSize: 13, color: THEME.textMuted }}>Branch</span>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{identity?.branchName ?? '—'}</span>
            </div>
            <div style={{ ...row, borderBottom: 'none' }}>
              <span style={{ fontSize: 13, color: THEME.textMuted }}>License Expires</span>
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: identity?.isExpired
                    ? THEME.danger
                    : identity?.daysRemaining <= 14
                    ? THEME.warning
                    : THEME.textMain,
                }}
              >
                {identity?.expiresAt
                  ? `${identity.expiresAt.substring(0, 10)} (${identity.daysRemaining}d)`
                  : '—'}
              </span>
            </div>
          </div>
          {existingBranchCode && (
            <div
              style={{
                background: THEME.warningLight,
                border: '1px solid #FDE68A',
                borderRadius: 12,
                padding: '14px 20px',
                marginBottom: 24,
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: 12, color: '#B45309', fontWeight: 700, marginBottom: 4 }}>
                BRANCH CODE — share when adding a new PC to this branch
              </div>
              <div
                style={{
                  fontSize: 32,
                  fontFamily: 'ui-monospace, monospace',
                  fontWeight: 700,
                  letterSpacing: '6px',
                  color: '#92400E',
                }}
              >
                {existingBranchCode}
              </div>
            </div>
          )}
          <button onClick={() => navigate('/dashboard')} style={{ ...btn(false), marginBottom: 0 }}>
            Go to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'choose') {
    return (
      <div style={page}>
        <div style={{ ...card, maxWidth: 520 }}>
          {logo}
          <p style={{ textAlign: 'center', color: THEME.textMuted, fontSize: 14, marginBottom: 28 }}>
            How do you want to set up this PC?
          </p>
          <div style={{ display: 'flex', gap: 16, marginBottom: 16 }}>
            <button
              onClick={() => setMode('newBranch')}
              style={{
                flex: 1,
                padding: '20px 16px',
                border: '2px solid #A7F3D0',
                borderRadius: 14,
                background: THEME.successLight,
                cursor: 'pointer',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: 28, marginBottom: 8 }}>🏪</div>
              <div style={{ fontWeight: 700, color: THEME.primary, fontSize: 15 }}>New Branch</div>
              <div style={{ fontSize: 12, color: '#115E59', marginTop: 4 }}>First PC for a new branch</div>
            </button>
            <button
              onClick={() => setMode('joinBranch')}
              style={{
                flex: 1,
                padding: '20px 16px',
                border: '2px solid #DBEAFE',
                borderRadius: 14,
                background: '#EFF6FF',
                cursor: 'pointer',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: 28, marginBottom: 8 }}>🔗</div>
              <div style={{ fontWeight: 700, color: '#1D4ED8', fontSize: 15 }}>Join Branch</div>
              <div style={{ fontSize: 12, color: '#1E40AF', marginTop: 4 }}>Add this PC to an existing branch</div>
            </button>
          </div>

          <div style={{ marginTop: 24, paddingTop: 24, borderTop: `1px solid ${THEME.border}`, textAlign: 'center' }}>
            <p style={{ fontSize: 12, color: THEME.textMuted, margin: '0 0 12px' }}>
              Don't want cloud sync? You can enable it later from Setup → Cloud Sync.
            </p>
            <button onClick={handleSkip} style={btnSkip}>
              Skip for now — Use this PC offline
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'newBranch') {
    return (
      <div style={page}>
        <div style={card}>
          {logo}
          <div
            style={{
              background: THEME.warningLight,
              border: '1px solid #FDE68A',
              borderRadius: 10,
              padding: '10px 16px',
              marginBottom: 24,
              fontSize: 13,
              color: '#B45309',
            }}
          >
            Step 1 of 2 — Register this device as a new branch
          </div>
          <form onSubmit={handleNewBranch}>
            <div style={{ marginBottom: 16 }}>
              <label style={label}>Your Subdomain</label>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <input
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  placeholder="mybusiness"
                  style={{ ...input, borderRadius: '10px 0 0 10px', flex: 1 }}
                />
                <span
                  style={{
                    padding: '12px 10px',
                    background: THEME.bgApp,
                    border: `1px solid ${THEME.border}`,
                    borderLeft: 'none',
                    borderRadius: '0 10px 10px 0',
                    fontSize: 12,
                    color: THEME.textMuted,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {SUBDOMAIN_SUFFIX}
                </span>
              </div>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={label}>Branch Name</label>
              <input
                type="text"
                required
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="e.g. Main Branch"
                style={input}
              />
            </div>
            <div style={{ marginBottom: 24 }}>
              <label style={label}>License Key</label>
              <input
                type="text"
                required
                value={licenseKey}
                onChange={(e) => setLicenseKey(e.target.value.toUpperCase())}
                placeholder="LODGE-XXXX-XXXX-XXXX"
                style={{ ...input, fontFamily: 'ui-monospace, monospace', letterSpacing: '1px' }}
              />
            </div>
            {error && (
              <div
                style={{
                  background: THEME.dangerLight,
                  border: `1px solid ${THEME.dangerBdr}`,
                  borderRadius: 10,
                  padding: '10px 14px',
                  marginBottom: 16,
                  fontSize: 13,
                  color: THEME.danger,
                }}
              >
                {error}
              </div>
            )}
            <button type="submit" disabled={loading} style={btn(loading)}>
              {loading ? 'Registering...' : 'Register & Enable Sync'}
            </button>
            <button type="button" onClick={() => { setMode('choose'); setError(''); }} style={btnSec}>
              Back
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (mode === 'createAdmin') {
    return (
      <div style={page}>
        <div style={{ ...card, maxWidth: 480 }}>
          {logo}
          <div
            style={{
              background: THEME.warningLight,
              border: '1px solid #FDE68A',
              borderRadius: 10,
              padding: '10px 16px',
              marginBottom: 24,
              fontSize: 13,
              color: '#B45309',
            }}
          >
            {startAtCreateAdmin
              ? 'Create your Administrator account to continue'
              : 'Step 2 of 2 — Create your Administrator account'}
          </div>
          <form onSubmit={handleCreateAdmin}>
            <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
              <div style={{ flex: 1 }}>
                <label style={label}>First Name *</label>
                <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="John" style={input} />
              </div>
              <div style={{ flex: 1 }}>
                <label style={label}>Last Name *</label>
                <input required value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Doe" style={input} />
              </div>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={label}>Email *</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@business.com" style={input} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={label}>Phone</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+251 912 345 678" style={input} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={label}>Password *</label>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Min. 6 characters" style={input} />
            </div>
            <div style={{ marginBottom: 24 }}>
              <label style={label}>Confirm Password *</label>
              <input type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repeat password" style={input} />
            </div>
            {error && (
              <div
                style={{
                  background: THEME.dangerLight,
                  border: `1px solid ${THEME.dangerBdr}`,
                  borderRadius: 10,
                  padding: '10px 14px',
                  marginBottom: 16,
                  fontSize: 13,
                  color: THEME.danger,
                }}
              >
                {error}
              </div>
            )}
            <button type="submit" disabled={loading} style={btn(loading)}>
              {loading ? 'Creating Account...' : 'Create Account & Continue'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (mode === 'joinBranch') {
    return (
      <div style={page}>
        <div style={card}>
          {logo}
          <div
            style={{
              background: THEME.successLight,
              border: '1px solid #A7F3D0',
              borderRadius: 10,
              padding: '10px 16px',
              marginBottom: 24,
              fontSize: 13,
              color: THEME.primary,
            }}
          >
            Enter the Branch Code shown on a PC already registered to this branch.
          </div>
          <form onSubmit={handleJoinBranch}>
            <div style={{ marginBottom: 16 }}>
              <label style={label}>Your Subdomain</label>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <input
                  type="text"
                  required
                  value={joinSlug}
                  onChange={(e) => setJoinSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  placeholder="mybusiness"
                  style={{ ...input, borderRadius: '10px 0 0 10px', flex: 1 }}
                />
                <span
                  style={{
                    padding: '12px 10px',
                    background: THEME.bgApp,
                    border: `1px solid ${THEME.border}`,
                    borderLeft: 'none',
                    borderRadius: '0 10px 10px 0',
                    fontSize: 12,
                    color: THEME.textMuted,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {SUBDOMAIN_SUFFIX}
                </span>
              </div>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={label}>Branch Code</label>
              <input
                type="text"
                required
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
                placeholder="e.g. A1B2C3D4"
                maxLength={8}
                style={{
                  ...input,
                  fontFamily: 'ui-monospace, monospace',
                  letterSpacing: '4px',
                  fontSize: 18,
                  textAlign: 'center',
                }}
              />
              <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 4 }}>
                8-character code from the other PC
              </div>
            </div>
            <div style={{ marginBottom: 24 }}>
              <label style={label}>License Key</label>
              <input
                type="text"
                required
                value={joinLicenseKey}
                onChange={(e) => setJoinLicenseKey(e.target.value.toUpperCase())}
                placeholder="LODGE-XXXX-XXXX-XXXX"
                style={{ ...input, fontFamily: 'ui-monospace, monospace', letterSpacing: '1px' }}
              />
            </div>
            {error && (
              <div
                style={{
                  background: THEME.dangerLight,
                  border: `1px solid ${THEME.dangerBdr}`,
                  borderRadius: 10,
                  padding: '10px 14px',
                  marginBottom: 16,
                  fontSize: 13,
                  color: THEME.danger,
                }}
              >
                {error}
              </div>
            )}
            <button type="submit" disabled={loading} style={btn(loading)}>
              {loading ? 'Joining...' : 'Join Branch'}
            </button>
            <button type="button" onClick={() => { setMode('choose'); setError(''); }} style={btnSec}>
              Back
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (mode === 'joinSyncing') {
    return (
      <div style={page}>
        <div style={{ ...card, textAlign: 'center' }}>
          {logo}
          <div style={{ fontSize: 40, marginBottom: 20 }}>⏳</div>
          <h2 style={{ fontSize: 20, fontWeight: 700, color: THEME.textMain, marginBottom: 10 }}>
            Syncing Branch Data
          </h2>
          <p style={{ fontSize: 14, color: THEME.textMuted, marginBottom: 24, lineHeight: 1.6 }}>
            Please wait while your branch data is being downloaded.
            <br />
            You will be taken to the login screen automatically.
          </p>
          <div style={{ width: '100%', height: 6, background: '#F3F4F6', borderRadius: 99, overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                background: THEME.primary,
                borderRadius: 99,
                animation: 'progress 6s linear forwards',
              }}
            />
          </div>
          <style>{`@keyframes progress { from { width: 0% } to { width: 100% } }`}</style>
        </div>
      </div>
    );
  }

  return null;
}