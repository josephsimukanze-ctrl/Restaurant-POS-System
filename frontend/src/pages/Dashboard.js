import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { MdTableRestaurant, MdShoppingCart, MdHotel, MdWarning, MdArrowForward } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

const NAVY = '#0d1b4b';
const GOLD = '#c9a227';

function StatCard({ icon, label, value, color, sub, onClick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: '#fff', borderRadius: 14, padding: '22px 24px',
        display: 'flex', alignItems: 'center', gap: 16,
        boxShadow: hovered && onClick ? '0 8px 24px rgba(0,0,0,0.12)' : '0 2px 8px rgba(0,0,0,0.07)',
        cursor: onClick ? 'pointer' : 'default',
        flex: 1, minWidth: 180,
        transform: hovered && onClick ? 'translateY(-2px)' : 'none',
        transition: 'all 0.18s',
        borderBottom: `3px solid ${color}`,
      }}
    >
      <div style={{ width: 52, height: 52, borderRadius: 14, background: color + '15', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, color, flexShrink: 0 }}>
        {icon}
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 28, fontWeight: 800, color: NAVY, lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 12, color: '#64748b', marginTop: 4, fontWeight: 500 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color, marginTop: 2, fontWeight: 600 }}>{sub}</div>}
      </div>
      {onClick && (
        <MdArrowForward style={{ color: '#cbd5e1', fontSize: 18, flexShrink: 0, opacity: hovered ? 1 : 0, transition: 'opacity 0.15s' }} />
      )}
    </div>
  );
}

const quickActions = [
  { label: 'New Order',      path: '/pos',              bg: NAVY,      color: '#fff' },
  { label: 'Check In Guest', path: '/lodge/check-in',   bg: GOLD,      color: NAVY  },
  { label: 'Kitchen Screen', path: '/kitchen',           bg: '#10b981', color: '#fff' },
  { label: 'Bar Screen',     path: '/bar',               bg: '#7c3aed', color: '#fff' },
  { label: 'New GRN',        path: '/stock/grn',         bg: '#0891b2', color: '#fff' },
];

export default function Dashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get(`${API}/reports/dashboard`)
      .then(r => setStats(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div style={{ padding: 32, display: 'flex', alignItems: 'center', gap: 12, color: '#64748b' }}>
      <div style={{ width: 20, height: 20, border: '2px solid #e2e8f0', borderTopColor: GOLD, borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
      Loading dashboard…
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  return (
    <div style={{ padding: 32 }}>

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: NAVY }}>Good day 👋</h2>
        <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: 14 }}>{today}</p>
      </div>

      {/* Stat Cards */}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 32 }}>
        <StatCard
          icon="$" label="Today's Sales" value={`$${(stats?.today_sales || 0).toFixed(2)}`}
          color="#10b981"
        />
        <StatCard
          icon={<MdShoppingCart />} label="Open Orders" value={stats?.open_orders || 0}
          color={NAVY} onClick={() => navigate('/pos')}
        />
        <StatCard
          icon={<MdTableRestaurant />} label="Occupied Tables" value={stats?.occupied_tables || 0}
          color={GOLD} onClick={() => navigate('/pos')}
        />
        <StatCard
          icon={<MdHotel />} label="Occupied Rooms" value={stats?.occupied_rooms || 0}
          color="#7c3aed" onClick={() => navigate('/lodge')}
        />
        {stats?.low_stock_alerts > 0 && (
          <StatCard
            icon={<MdWarning />} label="Low Stock Alerts" value={stats.low_stock_alerts}
            color="#ef4444" sub="Tap to view" onClick={() => navigate('/stock/store')}
          />
        )}
      </div>

      {/* Quick Actions */}
      <div style={{ background: '#fff', borderRadius: 14, padding: '20px 24px', boxShadow: '0 2px 8px rgba(0,0,0,0.07)' }}>
        <h3 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Quick Actions</h3>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {quickActions.map(a => (
            <button
              key={a.path}
              onClick={() => navigate(a.path)}
              style={{
                padding: '10px 20px', background: a.bg, color: a.color,
                border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 600,
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                boxShadow: '0 2px 8px rgba(0,0,0,0.15)', transition: 'opacity 0.15s',
              }}
              onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
              onMouseLeave={e => e.currentTarget.style.opacity = '1'}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
