import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  MdDashboard, MdTableRestaurant, MdKitchen, MdLocalBar,
  MdWarehouse, MdHotel, MdSettings, MdBarChart, MdAccountBalance,
  MdLogout, MdMenu, MdClose, MdWifi, MdWifiOff, MdExpandMore, MdExpandLess
} from 'react-icons/md';
import ToastContainer from './ToastContainer';

const navItems = [
  { label: 'Dashboard',  path: '/dashboard',           icon: <MdDashboard /> },
  { label: 'POS',        path: '/pos',                 icon: <MdTableRestaurant /> },
  { label: 'Kitchen',    path: '/kitchen',             icon: <MdKitchen />,
    children: [
      { label: 'Kitchen Screen', path: '/kitchen' },
      { label: 'Consumption',    path: '/kitchen/consumption' },
      { label: 'Stock Count',    path: '/kitchen/stock-count' },
    ]
  },
  { label: 'Bar',        path: '/bar',                 icon: <MdLocalBar />,
    children: [
      { label: 'Bar Screen',  path: '/bar' },
      { label: 'Consumption', path: '/bar/consumption' },
      { label: 'Stock Count', path: '/bar/stock-count' },
    ]
  },
  { label: 'Lodge',      path: '/lodge',               icon: <MdHotel />,
    children: [
      { label: 'Front Desk', path: '/lodge' },
      { label: 'Check In',   path: '/lodge/check-in' },
    ]
  },
  { label: 'Stock',      path: '/stock/store',         icon: <MdWarehouse />,
    children: [
      { label: 'Store Inventory',   path: '/stock/store' },
      { label: 'Kitchen Inventory', path: '/stock/kitchen' },
      { label: 'Bar Inventory',     path: '/stock/bar' },
      { label: 'GRN',               path: '/stock/grn' },
      { label: 'SIV',               path: '/stock/siv' },
    ]
  },
  { label: 'Accounting', path: '/accounting/payables', icon: <MdAccountBalance />,
    children: [
      { label: 'Account Payables', path: '/accounting/payables' },
      { label: 'Payment Vouchers', path: '/accounting/vouchers' },
      { label: 'Cash Receipts',    path: '/accounting/receipts' },
      { label: 'Cash Book',        path: '/accounting/cash-book' },
    ]
  },
  { label: 'Reports',    path: '/reports/sales',       icon: <MdBarChart />,
    children: [
      { label: 'Sales Report',  path: '/reports/sales' },
      { label: 'Profit Report', path: '/reports/profit' },
      { label: 'Room Revenue',  path: '/reports/rooms' },
      { label: 'Stock Report',  path: '/reports/stock' },
    ]
  },
  { label: 'Setup',      path: '/setup/ingredients',   icon: <MdSettings />,
    children: [
      { label: 'Ingredients', path: '/setup/ingredients' },
      { label: 'Menu Items',  path: '/setup/menu-items' },
      { label: 'Room Types',  path: '/setup/room-types' },
      { label: 'Tables',      path: '/setup/tables' },
      { label: 'Suppliers',   path: '/setup/suppliers' },
      { label: 'Categories',  path: '/setup/categories' },
      { label: 'Users',       path: '/setup/users' },
      { label: 'Cloud Sync',  path: '/setup/cloud-sync' },
    ]
  },
];

function LiveClock() {
  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div style={{ textAlign: 'right' }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
        {time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </div>
      <div style={{ fontSize: 11, color: '#64748b' }}>
        {time.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
      </div>
    </div>
  );
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const location  = useLocation();
  const navigate  = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [expanded, setExpanded]   = useState('');
  const [syncState, setSyncState] = useState('idle');

  const toggle = (label) => setExpanded(p => p === label ? '' : label);

  // Poll sync status every 15s (Electron only)
  useEffect(() => {
    const isElectron = (process.env.REACT_APP_API_URL || '').includes('localhost');
    if (!isElectron) { setSyncState('online'); return; }
    const check = () => {
      fetch('/api/sync/current-status')
        .then(r => r.json())
        .then(d => setSyncState(d.state || 'idle'))
        .catch(() => setSyncState('offline'));
    };
    check();
    const t = setInterval(check, 15000);
    return () => clearInterval(t);
  }, []);

  const initials = user ? `${(user.firstName || '')[0] || ''}${(user.lastName || '')[0] || ''}`.toUpperCase() : '?';

  const syncBadge = {
    syncing: { bg: '#dbeafe', color: '#1d4ed8', label: 'Syncing…' },
    error:   { bg: '#fee2e2', color: '#dc2626', label: 'Sync Error' },
    offline: { bg: '#f1f5f9', color: '#64748b', label: 'Offline' },
    online:  { bg: '#dcfce7', color: '#15803d', label: 'Online' },
    idle:    { bg: '#dcfce7', color: '#15803d', label: 'Synced' },
  }[syncState] || { bg: '#f1f5f9', color: '#64748b', label: '—' };

  return (
    <div style={{ display: 'flex', height: '100vh', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' }}>

      {/* ── Sidebar ────────────────────────────────────────────────────────── */}
      <aside style={{ width: collapsed ? 60 : 230, background: '#1e293b', color: '#fff', display: 'flex', flexDirection: 'column', transition: 'width 0.2s', overflow: 'hidden', flexShrink: 0 }}>

        {/* Logo area */}
        <div style={{ padding: collapsed ? '16px 10px' : '16px 18px', borderBottom: '1px solid #334155', display: 'flex', alignItems: 'center', gap: 10, minHeight: 64 }}>
          <img
            src="/logo.png" alt="SIDAN Hub"
            style={{ width: 34, height: 34, borderRadius: 10, objectFit: 'contain', flexShrink: 0 }}
            onError={e => { e.target.style.display='none'; e.target.nextSibling.style.display='flex'; }}
          />
          <div style={{ width: 34, height: 34, borderRadius: 10, background: 'linear-gradient(135deg,#f59e0b,#d97706)', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0, display: 'none' }}>🏨</div>
          {!collapsed && (
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontWeight: 800, fontSize: 13, color: '#f8fafc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>SIDAN Hub</div>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>Lodge, Bar & Restaurant</div>
            </div>
          )}
          <button onClick={() => setCollapsed(p => !p)} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 18, marginLeft: 'auto', flexShrink: 0, display: 'flex', alignItems: 'center' }}>
            {collapsed ? <MdMenu /> : <MdClose />}
          </button>
        </div>

        {/* Nav items */}
        <nav style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
          {navItems.map(item => {
            const isActive    = location.pathname.startsWith(item.path);
            const isExpanded  = expanded === item.label;
            return (
              <div key={item.label}>
                <div
                  onClick={() => item.children ? toggle(item.label) : navigate(item.path)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: collapsed ? '10px 18px' : '9px 14px',
                    margin: '1px 8px', borderRadius: 8, cursor: 'pointer', fontSize: 14,
                    background: isActive && !item.children ? 'rgba(245,158,11,0.15)' : 'transparent',
                    color: isActive && !item.children ? '#f59e0b' : '#94a3b8',
                    transition: 'background 0.15s, color 0.15s',
                  }}
                  onMouseEnter={e => { if (!isActive || item.children) e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.color = '#f8fafc'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = isActive && !item.children ? 'rgba(245,158,11,0.15)' : 'transparent'; e.currentTarget.style.color = isActive && !item.children ? '#f59e0b' : '#94a3b8'; }}
                >
                  <span style={{ fontSize: 19, flexShrink: 0 }}>{item.icon}</span>
                  {!collapsed && <span style={{ flex: 1, fontWeight: isActive ? 600 : 400 }}>{item.label}</span>}
                  {!collapsed && item.children && (
                    <span style={{ fontSize: 16 }}>{isExpanded ? <MdExpandLess /> : <MdExpandMore />}</span>
                  )}
                </div>

                {!collapsed && item.children && isExpanded && (
                  <div style={{ paddingLeft: 12, marginBottom: 4 }}>
                    {item.children.map(child => {
                      const childActive = location.pathname === child.path;
                      return (
                        <Link key={child.path} to={child.path} style={{
                          display: 'block', padding: '6px 14px 6px 28px', fontSize: 13,
                          color: childActive ? '#f59e0b' : '#64748b',
                          textDecoration: 'none', borderRadius: 6, margin: '1px 8px',
                          background: childActive ? 'rgba(245,158,11,0.1)' : 'transparent',
                          fontWeight: childActive ? 600 : 400,
                        }}>
                          {child.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* User section */}
        <div style={{ padding: collapsed ? '12px 10px' : '12px 14px', borderTop: '1px solid #334155' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'linear-gradient(135deg,#f59e0b,#d97706)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, color: '#1e293b', flexShrink: 0 }}>
              {initials}
            </div>
            {!collapsed && (
              <div style={{ overflow: 'hidden' }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#f8fafc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user?.firstName} {user?.lastName}</div>
                <div style={{ fontSize: 11, color: '#64748b' }}>{user?.role}</div>
              </div>
            )}
          </div>
          <button onClick={logout} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(248,113,113,0.1)', border: 'none', color: '#f87171', cursor: 'pointer', fontSize: 13, borderRadius: 6, padding: collapsed ? '7px 10px' : '7px 12px', width: '100%' }}>
            <MdLogout style={{ flexShrink: 0 }} /> {!collapsed && 'Logout'}
          </button>
        </div>
      </aside>

      {/* ── Right side ─────────────────────────────────────────────────────── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* Header bar */}
        <header style={{ height: 56, background: '#fff', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 24px', flexShrink: 0, gap: 16 }}>
          {/* Left — page breadcrumb */}
          <div style={{ fontSize: 15, fontWeight: 700, color: '#1e293b' }}>
            {navItems.flatMap(i => [i, ...(i.children || [])]).find(i => i.path === location.pathname)?.label || 'Dashboard'}
          </div>

          {/* Right — sync badge + clock */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: syncBadge.bg, color: syncBadge.color, padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700 }}>
              {syncState === 'offline' ? <MdWifiOff size={13} /> : <MdWifi size={13} />}
              {syncBadge.label}
            </div>
            <LiveClock />
          </div>
        </header>

        {/* Main content */}
        <main style={{ flex: 1, overflow: 'auto', background: '#f1f5f9' }}>
          {children}
        </main>
      </div>

      <ToastContainer />
    </div>
  );
}
