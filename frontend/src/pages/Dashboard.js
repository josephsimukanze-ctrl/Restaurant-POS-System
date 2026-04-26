import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { MdTableRestaurant, MdShoppingCart, MdHotel, MdWarning } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

function StatCard({ icon, label, value, color, onClick }) {
  return (
    <div onClick={onClick} style={{ background: '#fff', borderRadius: 12, padding: '20px 24px', display: 'flex', alignItems: 'center', gap: 16, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', cursor: onClick ? 'pointer' : 'default', flex: 1, minWidth: 180 }}>
      <div style={{ width: 48, height: 48, borderRadius: 12, background: color + '18', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, color }}>
        {icon}
      </div>
      <div>
        <div style={{ fontSize: 26, fontWeight: 700, color: '#1e293b' }}>{value}</div>
        <div style={{ fontSize: 13, color: '#64748b' }}>{label}</div>
      </div>
    </div>
  );
}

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

  if (loading) return <div style={{ padding: 32, color: '#64748b' }}>Loading dashboard...</div>;

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  return (
    <div style={{ padding: 32 }}>
      <div style={{ marginBottom: 28 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#1e293b' }}>Dashboard</h2>
        <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: 14 }}>{today}</p>
      </div>

      {/* Stat Cards */}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 32 }}>
        <StatCard icon="$" label="Today's Sales" value={`$${(stats?.today_sales || 0).toFixed(2)}`} color="#10b981" />
        <StatCard icon={<MdShoppingCart />} label="Open Orders" value={stats?.open_orders || 0} color="#3b82f6" onClick={() => navigate('/pos')} />
        <StatCard icon={<MdTableRestaurant />} label="Occupied Tables" value={stats?.occupied_tables || 0} color="#f59e0b" onClick={() => navigate('/pos')} />
        <StatCard icon={<MdHotel />} label="Occupied Rooms" value={stats?.occupied_rooms || 0} color="#8b5cf6" onClick={() => navigate('/lodge')} />
        {stats?.low_stock_alerts > 0 && (
          <StatCard icon={<MdWarning />} label="Low Stock Alerts" value={stats.low_stock_alerts} color="#ef4444" onClick={() => navigate('/stock/store')} />
        )}
      </div>

      {/* Quick Actions */}
      <div>
        <h3 style={{ fontSize: 15, color: '#374151', marginBottom: 14 }}>Quick Actions</h3>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {[
            { label: 'New Order', path: '/pos', color: '#3b82f6' },
            { label: 'Check In Guest', path: '/lodge/check-in', color: '#8b5cf6' },
            { label: 'Kitchen Screen', path: '/kitchen', color: '#10b981' },
            { label: 'Bar Screen', path: '/bar', color: '#f59e0b' },
            { label: 'New GRN', path: '/stock/grn', color: '#6366f1' },
          ].map(a => (
            <button key={a.path} onClick={() => navigate(a.path)}
              style={{ padding: '10px 20px', background: a.color, color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
