import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MdCloud, MdCloudOff, MdRefresh, MdSync } from 'react-icons/md';
import toast from '../../utils/toast';

const API = process.env.REACT_APP_API_URL || '/api';

function toBranchCode(branchId) {
  if (!branchId) return null;
  return branchId.replace(/-/g, '').substring(0, 8).toUpperCase();
}

export default function CloudSync() {
  const navigate = useNavigate();
  const [sync, setSync]         = useState(null);
  const [identity, setIdentity] = useState(null);
  const [loading, setLoading]   = useState(true);
  const [forcing, setForcing]   = useState(false);

  const load = () => {
    setLoading(true);
    fetch(`${API}/sync/status`)
      .then(r => r.json())
      .then(data => {
        setSync(data);
        if (data.isConfigured && data.tenantId && data.vpsUrl && data.branchId) {
          fetch(`${data.vpsUrl}/api/sync/identity?tenantId=${data.tenantId}&branchId=${data.branchId}`)
            .then(r => r.json()).then(setIdentity).catch(() => {});
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const forceResync = async () => {
    if (!window.confirm('This will re-push ALL local records to the cloud. Continue?')) return;
    setForcing(true);
    try {
      const r = await fetch(`${API}/sync/force-resync`, { method: 'POST' });
      const d = await r.json();
      toast.success(`Force resync triggered — ${d.total || 0} records queued`);
    } catch {
      toast.error('Force resync failed');
    } finally { setForcing(false); }
  };

  const branchCode  = toBranchCode(sync?.branchId);
  const subdomain   = sync?.vpsUrl ? sync.vpsUrl.replace('https://', '').split('.')[0] : null;
  const isConfigured = sync?.isConfigured;

  if (loading) return <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>Loading sync status...</div>;

  return (
    <div style={{ padding: 32, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
    <div style={{ width: '100%', maxWidth: 600 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>Cloud Sync</h2>
        <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 14px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>
          <MdRefresh /> Refresh
        </button>
      </div>

      {!isConfigured ? (
        <div style={{ background: '#fff', borderRadius: 12, padding: 32, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', textAlign: 'center' }}>
          <MdCloudOff style={{ fontSize: 52, color: '#94a3b8', marginBottom: 12 }} />
          <h3 style={{ margin: '0 0 8px', color: '#1e293b' }}>Not Connected to Cloud</h3>
          <p style={{ color: '#64748b', fontSize: 14, margin: '0 0 24px' }}>
            This device is running in local-only mode.<br />
            Data is stored on this PC only and not synced.
          </p>
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '14px 20px', fontSize: 13, color: '#64748b' }}>
            To connect to cloud, reinstall the app and go through the setup process with your subdomain and license key.
          </div>
        </div>
      ) : (
        <div style={{ background: '#fff', borderRadius: 12, padding: 32, boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          {/* Status header */}
          <div style={{ textAlign: 'center', marginBottom: 28 }}>
            <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <MdCloud style={{ fontSize: 28, color: '#16a34a' }} />
            </div>
            <h3 style={{ margin: '0 0 4px', fontSize: 18, color: '#1e293b' }}>Cloud Sync Active</h3>
            <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>This device is registered and syncing with the cloud.</p>
          </div>

          {/* Info rows */}
          <div style={{ background: '#f8fafc', borderRadius: 10, padding: '4px 20px', marginBottom: 24 }}>
            {[
              { label: 'Business Email',   value: identity?.email       ?? '—' },
              { label: 'Subdomain',        value: subdomain ? `${subdomain}.lodge.sidanitsolutions.com` : '—' },
              { label: 'Branch',           value: identity?.branchName  ?? '—' },
              { label: 'License Expires',  value: identity?.expiresAt
                ? `${identity.expiresAt.substring(0,10)} (${identity.daysRemaining}d remaining)`
                : '—',
                color: identity?.isExpired ? '#dc2626' : identity?.daysRemaining <= 14 ? '#d97706' : '#1e293b'
              },
              { label: 'Max Branches',     value: identity?.maxBranches ?? '—' },
            ].map((row, i, arr) => (
              <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderBottom: i < arr.length - 1 ? '1px solid #e2e8f0' : 'none' }}>
                <span style={{ fontSize: 13, color: '#64748b' }}>{row.label}</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: row.color || '#1e293b' }}>{row.value}</span>
              </div>
            ))}
          </div>

          {/* Branch code */}
          {branchCode && (
            <div style={{ background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 10, padding: '16px 20px', textAlign: 'center', marginBottom: 24 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>
                Branch Code — share when adding a new PC to this branch
              </div>
              <div style={{ fontSize: 34, fontFamily: 'monospace', fontWeight: 800, letterSpacing: '6px', color: '#b45309' }}>
                {branchCode}
              </div>
            </div>
          )}

          <button
            onClick={forceResync}
            disabled={forcing}
            style={{ width: '100%', padding: '11px', background: forcing ? '#94a3b8' : '#0d1b4b', color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: forcing ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, marginBottom: 10 }}>
            <MdSync style={{ animation: forcing ? 'spin 0.8s linear infinite' : 'none' }} />
            {forcing ? 'Re-syncing...' : 'Force Resync'}
          </button>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

          <button onClick={() => navigate('/dashboard')} style={{ width: '100%', padding: '12px', background: '#f59e0b', color: '#1e293b', border: 'none', borderRadius: 8, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
            Go to Dashboard
          </button>
        </div>
      )}
    </div>
    </div>
  );
}
