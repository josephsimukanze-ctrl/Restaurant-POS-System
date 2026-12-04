import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MdCloud, MdCloudOff, MdRefresh, MdSync } from 'react-icons/md';
import toast from '../../utils/toast';

const API = process.env.REACT_APP_API_URL || '/api';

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
};

function toBranchCode(branchId) {
  if (!branchId) return null;
  return branchId.replace(/-/g, '').substring(0, 8).toUpperCase();
}

export default function CloudSync() {
  const navigate = useNavigate();
  const [sync, setSync] = useState(null);
  const [identity, setIdentity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [forcing, setForcing] = useState(false);

  const load = () => {
    setLoading(true);
    fetch(`${API}/sync/status`)
      .then((r) => r.json())
      .then((data) => {
        setSync(data);
        if (data.isConfigured && data.tenantId && data.vpsUrl && data.branchId) {
          fetch(`${data.vpsUrl}/api/sync/identity?tenantId=${data.tenantId}&branchId=${data.branchId}`)
            .then((r) => r.json())
            .then(setIdentity)
            .catch(() => {});
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const forceResync = async () => {
    if (!window.confirm('This will re-push ALL local records to the cloud. Continue?')) return;
    setForcing(true);
    try {
      const r = await fetch(`${API}/sync/force-resync`, { method: 'POST' });
      const d = await r.json();
      toast.success(`Force resync triggered — ${d.total || 0} records queued`);
    } catch {
      toast.error('Force resync failed');
    } finally {
      setForcing(false);
    }
  };

  const branchCode = toBranchCode(sync?.branchId);
  const subdomain = sync?.vpsUrl ? sync.vpsUrl.replace('https://', '').split('.')[0] : null;
  const isConfigured = sync?.isConfigured;

  if (loading)
    return (
      <div style={{ padding: 60, textAlign: 'center', color: THEME.textMuted }}>
        Loading sync status...
      </div>
    );

  return (
    <div
      style={{
        padding: '28px 32px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        background: THEME.bgApp,
        minHeight: '100%',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      <div style={{ width: '100%', maxWidth: 600 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain }}>Cloud Sync</h2>
          <button
            onClick={load}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: '#fff',
              border: `1px solid ${THEME.border}`,
              borderRadius: 10,
              padding: '8px 14px',
              fontSize: 13,
              cursor: 'pointer',
              color: THEME.textMain,
              fontWeight: 600,
            }}
          >
            <MdRefresh /> Refresh
          </button>
        </div>

        {!isConfigured ? (
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              padding: 32,
              boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
              border: `1px solid ${THEME.border}`,
              textAlign: 'center',
            }}
          >
            <MdCloudOff style={{ fontSize: 52, color: THEME.textMuted, marginBottom: 12 }} />
            <h3 style={{ margin: '0 0 8px', color: THEME.textMain }}>Not Connected to Cloud</h3>
            <p style={{ color: THEME.textMuted, fontSize: 14, margin: '0 0 24px' }}>
              This device is running in local-only mode.
              <br />
              Data is stored on this PC only and not synced.
            </p>
            <div
              style={{
                background: THEME.bgApp,
                border: `1px solid ${THEME.border}`,
                borderRadius: 12,
                padding: '14px 20px',
                fontSize: 13,
                color: THEME.textMuted,
              }}
            >
              To connect to cloud, reinstall the app and go through the setup process with your subdomain and license key.
            </div>
          </div>
        ) : (
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              padding: 32,
              boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
              border: `1px solid ${THEME.border}`,
            }}
          >
            {/* Status header */}
            <div style={{ textAlign: 'center', marginBottom: 28 }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: '50%',
                  background: THEME.successLight,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px',
                }}
              >
                <MdCloud style={{ fontSize: 28, color: THEME.success }} />
              </div>
              <h3 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 700, color: THEME.textMain }}>
                Cloud Sync Active
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: THEME.textMuted }}>
                This device is registered and syncing with the cloud.
              </p>
            </div>

            {/* Info rows */}
            <div
              style={{
                background: THEME.bgApp,
                borderRadius: 12,
                padding: '4px 20px',
                marginBottom: 24,
                border: `1px solid ${THEME.border}`,
              }}
            >
              {[
                { label: 'Business Email', value: identity?.email ?? '—' },
                {
                  label: 'Subdomain',
                  value: subdomain ? `${subdomain}.lodge.sidanitsolutions.com` : '—',
                },
                { label: 'Branch', value: identity?.branchName ?? '—' },
                {
                  label: 'License Expires',
                  value: identity?.expiresAt
                    ? `${identity.expiresAt.substring(0, 10)} (${identity.daysRemaining}d remaining)`
                    : '—',
                  color: identity?.isExpired
                    ? THEME.danger
                    : identity?.daysRemaining <= 14
                    ? THEME.warning
                    : THEME.textMain,
                },
                { label: 'Max Branches', value: identity?.maxBranches ?? '—' },
              ].map((row, i, arr) => (
                <div
                  key={row.label}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '12px 0',
                    borderBottom: i < arr.length - 1 ? `1px solid ${THEME.border}` : 'none',
                  }}
                >
                  <span style={{ fontSize: 13, color: THEME.textMuted }}>{row.label}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: row.color || THEME.textMain }}>
                    {row.value}
                  </span>
                </div>
              ))}
            </div>

            {/* Branch code */}
            {branchCode && (
              <div
                style={{
                  background: THEME.warningLight,
                  border: '1px solid #FDE68A',
                  borderRadius: 12,
                  padding: '16px 20px',
                  textAlign: 'center',
                  marginBottom: 24,
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: THEME.warning,
                    textTransform: 'uppercase',
                    letterSpacing: 0.5,
                    marginBottom: 8,
                  }}
                >
                  Branch Code — share when adding a new PC to this branch
                </div>
                <div
                  style={{
                    fontSize: 34,
                    fontFamily: 'ui-monospace, monospace',
                    fontWeight: 800,
                    letterSpacing: '6px',
                    color: '#B45309',
                  }}
                >
                  {branchCode}
                </div>
              </div>
            )}

            <button
              onClick={forceResync}
              disabled={forcing}
              style={{
                width: '100%',
                padding: '12px',
                background: forcing ? '#94A3B8' : THEME.primary,
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                fontSize: 14,
                fontWeight: 700,
                cursor: forcing ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 7,
                marginBottom: 10,
              }}
            >
              <MdSync style={{ animation: forcing ? 'spin 0.8s linear infinite' : 'none' }} />
              {forcing ? 'Re-syncing...' : 'Force Resync'}
            </button>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

            <button
              onClick={() => navigate('/dashboard')}
              style={{
                width: '100%',
                padding: '12px',
                background: THEME.bgApp,
                color: THEME.textMain,
                border: `1px solid ${THEME.border}`,
                borderRadius: 10,
                fontSize: 15,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Go to Dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
}