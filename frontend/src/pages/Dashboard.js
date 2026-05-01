import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { MdTableRestaurant, MdShoppingCart, MdHotel, MdWarning, MdArrowForward, MdTrendingUp } from 'react-icons/md';
import { FiAlertTriangle } from 'react-icons/fi';
import { useLanguage } from '../context/LanguageContext';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts';

const API  = process.env.REACT_APP_API_URL || '/api';
const NAVY = '#0d1b4b';
const GOLD = '#c9a227';
const PIE_COLORS = ['#0d1b4b', '#c9a227', '#10b981', '#7c3aed', '#0891b2', '#f97316', '#ef4444'];

const DAY_LABELS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const fmtDay = dateStr => {
  const d = new Date(dateStr + 'T00:00:00');
  return DAY_LABELS[d.getDay()];
};

function StatCard({ icon, label, value, color, sub, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background: '#fff', borderRadius: 14, padding: '22px 24px',
        display: 'flex', alignItems: 'center', gap: 16,
        boxShadow: hov && onClick ? '0 8px 24px rgba(0,0,0,0.12)' : '0 2px 8px rgba(0,0,0,0.07)',
        cursor: onClick ? 'pointer' : 'default',
        flex: 1, minWidth: 180,
        transform: hov && onClick ? 'translateY(-2px)' : 'none',
        transition: 'all 0.18s',
        borderBottom: `3px solid ${color}`,
      }}
    >
      <div style={{ width: 52, height: 52, borderRadius: 14, background: color + '18', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, color, flexShrink: 0 }}>
        {icon}
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 26, fontWeight: 800, color: NAVY, lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 12, color: '#64748b', marginTop: 4, fontWeight: 500 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color, marginTop: 2, fontWeight: 600 }}>{sub}</div>}
      </div>
      {onClick && <MdArrowForward style={{ color: '#cbd5e1', fontSize: 18, flexShrink: 0, opacity: hov ? 1 : 0, transition: 'opacity 0.15s' }} />}
    </div>
  );
}

const quickActionDefs = [
  { key: 'New Order',      path: '/pos',            bg: NAVY,      color: '#fff' },
  { key: 'Check In Guest', path: '/lodge/check-in', bg: GOLD,      color: NAVY  },
  { key: 'Kitchen Screen', path: '/kitchen',         bg: '#10b981', color: '#fff' },
  { key: 'Bar Screen',     path: '/bar',             bg: '#7c3aed', color: '#fff' },
  { key: 'New GRN',        path: '/stock/grn',       bg: '#0891b2', color: '#fff' },
];

const card = { background: '#fff', borderRadius: 14, padding: '20px 24px', boxShadow: '0 2px 8px rgba(0,0,0,0.07)' };
const sectionTitle = { margin: '0 0 16px', fontSize: 13, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' };

export default function Dashboard() {
  const navigate = useNavigate();
  const { t } = useLanguage();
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

  const trendData = (stats?.sales_trend || []).map(r => ({ ...r, day: fmtDay(r.date) }));
  const catTotal  = (stats?.sales_by_category || []).reduce((s, c) => s + parseFloat(c.total || 0), 0);
  const catData   = (stats?.sales_by_category || []).map(c => ({ ...c, pct: catTotal > 0 ? Math.round((parseFloat(c.total) / catTotal) * 100) : 0 }));

  return (
    <div style={{ padding: 32, background: '#f8fafc', minHeight: '100vh' }}>

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: NAVY }}>{t('Good day 👋')}</h2>
        <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: 14 }}>{today}</p>
      </div>

      {/* Stat Cards */}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
        <StatCard icon="$"                   label={t("Today's Sales")}   value={`$${parseFloat(stats?.today_sales  || 0).toFixed(2)}`} color="#10b981" />
        <StatCard icon={<MdTrendingUp />}    label={t('Weekly Revenue')}  value={`$${parseFloat(stats?.weekly_revenue || 0).toFixed(2)}`} color="#7c3aed" />
        <StatCard icon={<MdShoppingCart />}  label={t('Open Orders')}     value={stats?.open_orders      || 0} color={NAVY} onClick={() => navigate('/pos')} />
        <StatCard icon={<MdTableRestaurant />} label={t('Occupied Tables')} value={stats?.occupied_tables  || 0} color={GOLD} onClick={() => navigate('/pos')} />
        <StatCard icon={<MdHotel />}         label={t('Occupied Rooms')}  value={stats?.occupied_rooms   || 0} color="#0891b2" onClick={() => navigate('/lodge')} />
        {(stats?.low_stock_alerts || 0) > 0 && (
          <StatCard icon={<MdWarning />} label={t('Low Stock Alerts')} value={stats.low_stock_alerts} color="#ef4444" sub={t('Tap to view')} onClick={() => navigate('/stock/store')} />
        )}
      </div>

      {/* Charts Row */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20, marginBottom: 24 }}>

        {/* Sales Trend */}
        <div style={card}>
          <h3 style={sectionTitle}>{t('Sales Trend — Last 7 Days')}</h3>
          {trendData.length === 0 ? (
            <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 13 }}>{t('No sales data yet')}</div>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="day" fontSize={12} stroke="#94a3b8" tick={{ fill: '#64748b' }} />
                <YAxis fontSize={11} stroke="#94a3b8" tick={{ fill: '#64748b' }} tickFormatter={v => `$${v}`} />
                <Tooltip formatter={v => [`$${parseFloat(v).toFixed(2)}`, 'Revenue']} labelStyle={{ color: NAVY, fontWeight: 700 }} />
                <Line type="monotone" dataKey="total" stroke={NAVY} strokeWidth={2.5} dot={{ fill: GOLD, r: 4, strokeWidth: 0 }} activeDot={{ r: 6, fill: GOLD }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Sales by Category */}
        <div style={card}>
          <h3 style={sectionTitle}>{t('Sales by Category')}</h3>
          {catData.length === 0 ? (
            <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 13 }}>No category data yet</div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie data={catData} cx="50%" cy="50%" innerRadius={46} outerRadius={72} dataKey="total" paddingAngle={2}>
                    {catData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={v => [`$${parseFloat(v).toFixed(2)}`, 'Revenue']} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ marginTop: 8 }}>
                {catData.map((c, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: PIE_COLORS[i % PIE_COLORS.length], flexShrink: 0 }} />
                      <span style={{ color: '#374151' }}>{c.category}</span>
                    </div>
                    <span style={{ fontWeight: 700, color: NAVY }}>{c.pct}%</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom Row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 24 }}>

        {/* Top Selling Items */}
        <div style={card}>
          <h3 style={sectionTitle}>{t('Top Selling Items — This Week')}</h3>
          {(stats?.top_items || []).length === 0 ? (
            <div style={{ padding: '24px 0', textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>No sales recorded yet</div>
          ) : (
            (stats.top_items).map((item, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: i < stats.top_items.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                <div style={{ width: 28, height: 28, borderRadius: 8, background: i === 0 ? GOLD : i === 1 ? '#e2e8f0' : '#f1f5f9', color: i === 0 ? NAVY : '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, flexShrink: 0 }}>
                  {i + 1}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, color: '#1e293b', fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.item_name}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 1 }}>{parseFloat(item.units_sold).toFixed(0)} {t('sold')}</div>
                </div>
                <div style={{ fontWeight: 800, color: '#10b981', fontSize: 14, flexShrink: 0 }}>${parseFloat(item.revenue).toFixed(2)}</div>
              </div>
            ))
          )}
        </div>

        {/* Low Stock Alerts */}
        <div style={card}>
          <h3 style={{ ...sectionTitle, display: 'flex', alignItems: 'center', gap: 6 }}>
            <FiAlertTriangle style={{ color: '#f59e0b' }} /> Low Stock Alerts
          </h3>
          {(stats?.low_stock_items || []).length === 0 ? (
            <div style={{ padding: '24px 0', textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>{t('All stock levels are healthy')}</div>
          ) : (
            <>
              {(stats.low_stock_items).map((item, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 0', borderBottom: i < stats.low_stock_items.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                  <div>
                    <div style={{ fontWeight: 600, color: '#1e293b', fontSize: 13 }}>{item.name}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 1 }}>{t('Reorder at')} {item.reorder_level} {item.unit}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 800, fontSize: 15, color: parseFloat(item.store_stock) <= 0 ? '#ef4444' : '#f59e0b' }}>{parseFloat(item.store_stock).toFixed(2)}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>{item.unit}</div>
                  </div>
                </div>
              ))}
              <button
                onClick={() => navigate('/stock/store')}
                style={{ marginTop: 14, width: '100%', padding: '9px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#374151', cursor: 'pointer' }}
                onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                onMouseLeave={e => e.currentTarget.style.background = '#f8fafc'}
              >
                {t('View All Inventory')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Quick Actions */}
      <div style={card}>
        <h3 style={sectionTitle}>{t('Quick Actions')}</h3>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {quickActionDefs.map(a => (
            <button
              key={a.path}
              onClick={() => navigate(a.path)}
              style={{ padding: '10px 20px', background: a.bg, color: a.color, border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.15)', transition: 'opacity 0.15s' }}
              onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
              onMouseLeave={e => e.currentTarget.style.opacity = '1'}
            >
              {t(a.key)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
