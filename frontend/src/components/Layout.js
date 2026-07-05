import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  MdDashboard, MdTableRestaurant, MdKitchen, MdLocalBar,
  MdWarehouse, MdHotel, MdSettings, MdBarChart, MdAccountBalance,
  MdLogout, MdMenu, MdClose, MdWifi, MdWifiOff, MdExpandMore, MdExpandLess
} from 'react-icons/md';
import ToastContainer from './ToastContainer';
import pkg from '../../package.json';

const SIDEBAR    = '#0d1b4b';
const SIDEBAR_BDR = '#1a2d6e';
const GOLD       = '#c9a227';
const GOLD_BG    = 'rgba(201,162,39,0.12)';
const GOLD_DARK  = '#a07d1c';
const NAV_TEXT   = '#8fa3d4';
const HOVER_BG   = 'rgba(255,255,255,0.07)';

const navItems = [
  { label: 'Dashboard',  path: '/dashboard',           icon: <MdDashboard />, perm: 'Dashboard' },
  { label: 'POS',        path: '/pos',                 icon: <MdTableRestaurant />, perm: 'POS',
    children: [
      { label: 'Floor Plan', path: '/pos' },
      { label: 'Z-Report',   path: '/pos/z-report', perm: 'ZReport' },
    ]
  },
  { label: 'Kitchen',    path: '/kitchen',             icon: <MdKitchen />, perm: 'Kitchen',
    children: [
      { label: 'Kitchen Screen', path: '/kitchen' },
      { label: 'Consumption',    path: '/kitchen/consumption' },
      { label: 'Stock Count',    path: '/kitchen/stock-count' },
    ]
  },
  { label: 'Bar',        path: '/bar',                 icon: <MdLocalBar />, perm: 'Bar',
    children: [
      { label: 'Bar Screen',  path: '/bar' },
      { label: 'Consumption', path: '/bar/consumption' },
      { label: 'Stock Count', path: '/bar/stock-count' },
    ]
  },
  { label: 'Lodge',      path: '/lodge',               icon: <MdHotel />, perm: 'FrontDesk',
    children: [
      { label: 'Front Desk',    path: '/lodge' },
      { label: 'Check In',      path: '/lodge/check-in' },
      { label: 'Guest History', path: '/lodge/guest-history' },
    ]
  },
  { label: 'Stock',      path: '/stock/store',         icon: <MdWarehouse />, perm: 'StoreInventory',
    children: [
      { label: 'Store Inventory', path: '/stock/store' },
      { label: 'GRN',             path: '/stock/grn' },
      { label: 'SIV',             path: '/stock/siv' },
    ]
  },
  { label: 'Accounting', path: '/accounting/payables', icon: <MdAccountBalance />, perm: 'AccountPayables',
    children: [
      { label: 'Account Payables', path: '/accounting/payables' },
      { label: 'Payment Vouchers', path: '/accounting/vouchers' },
      { label: 'Cash Receipts',    path: '/accounting/receipts' },
      { label: 'Cash Reports',     path: '/accounting/cash-report' },
      { label: 'Cash Book',        path: '/accounting/cash-book' },
    ]
  },
  { label: 'Reports',    path: '/reports/sales',       icon: <MdBarChart />, perm: 'SalesReport',
    children: [
      { label: 'Sales Report',  path: '/reports/sales' },
      { label: 'Room Revenue',  path: '/reports/rooms' },
      { label: 'Profit Report', path: '/reports/profit' },
      { label: 'Stock Report',  path: '/reports/stock' },
    ]
  },
  { label: 'Setup',      path: '/setup/ingredients',   icon: <MdSettings />, perm: 'Ingredients',
    children: [
      { label: 'Ingredients', path: '/setup/ingredients' },
      { label: 'Menu Items',  path: '/setup/menu-items' },
      { label: 'Room Types',  path: '/setup/room-types' },
      { label: 'Tables',      path: '/setup/tables' },
      { label: 'Suppliers',   path: '/setup/suppliers' },
      { label: 'Categories',  path: '/setup/categories' },
      { label: 'Users',       path: '/setup/users' },
      { label: 'Cloud Sync',  path: '/setup/cloud-sync' },
      { label: 'Settings',    path: '/setup/settings' },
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
      <div style={{ fontSize: 13, fontWeight: 700, color: '#0d1b4b' }}>
        {time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </div>
      <div style={{ fontSize: 11, color: '#64748b' }}>
        {time.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
      </div>
    </div>
  );
}

export default function Layout({ children }) {
  const { user, logout, hasPageAccess, isAllAccess } = useAuth();
  const { lang, toggle: toggleLang, t } = useLanguage();
  const location  = useLocation();
  const navigate  = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [expanded, setExpanded]   = useState('');
  const [syncState, setSyncState] = useState('idle');

  const toggle = (label) => setExpanded(p => p === label ? '' : label);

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

      {/* ── Sidebar ─────────────────────────────────────────────────────── */}
      <aside style={{
        width: collapsed ? 60 : 230,
        background: SIDEBAR,
        color: '#fff',
        display: 'flex', flexDirection: 'column',
        transition: 'width 0.2s', overflow: 'hidden', flexShrink: 0,
        boxShadow: '2px 0 16px rgba(0,0,0,0.25)',
      }}>

        {/* Logo */}
        <div style={{ padding: '14px 12px', borderBottom: `1px solid ${SIDEBAR_BDR}`, display: 'flex', alignItems: 'center', gap: 10, minHeight: 60 }}>
          <img
            src="/hub-icon.png" alt="SIDAN Hub"
            style={{ width: 34, height: 34, borderRadius: 10, objectFit: 'contain', flexShrink: 0 }}
            onError={e => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }}
          />
          <div style={{ width: 34, height: 34, borderRadius: 10, background: `linear-gradient(135deg,${GOLD},${GOLD_DARK})`, alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0, display: 'none' }}>🏨</div>
          {!collapsed && (
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontWeight: 800, fontSize: 13, color: '#f8fafc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>SIDAN Hub</div>
              <div style={{ fontSize: 10, color: NAV_TEXT }}>Lodge, Bar & Restaurant Management System</div>
            </div>
          )}
        </div>

        {/* Nav */}
        <style>{`
          .sidan-nav::-webkit-scrollbar { width: 4px; }
          .sidan-nav::-webkit-scrollbar-track { background: transparent; }
          .sidan-nav::-webkit-scrollbar-thumb { background: rgba(201,162,39,0.3); border-radius: 2px; }
          .sidan-nav::-webkit-scrollbar-thumb:hover { background: rgba(201,162,39,0.6); }
        `}</style>
        <nav className="sidan-nav" style={{ flex: 1, overflowY: 'auto', padding: '4px 0' }}>
          {navItems.filter(item => !item.perm || isAllAccess() || hasPageAccess(item.perm)).map(item => {
            const isActive   = location.pathname.startsWith(item.path);
            const isExpanded = expanded === item.label;
            return (
              <div key={item.label}>
                <div
                  onClick={() => item.children ? toggle(item.label) : navigate(item.path)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: collapsed ? '8px 18px' : '7px 10px',
                    margin: '1px 6px', borderRadius: 8, cursor: 'pointer', fontSize: 13,
                    background: isActive && !item.children ? GOLD_BG : 'transparent',
                    color: isActive && !item.children ? GOLD : NAV_TEXT,
                    borderLeft: isActive && !item.children ? `3px solid ${GOLD}` : '3px solid transparent',
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={e => {
                    if (!isActive || item.children) e.currentTarget.style.background = HOVER_BG;
                    e.currentTarget.style.color = '#f8fafc';
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = isActive && !item.children ? GOLD_BG : 'transparent';
                    e.currentTarget.style.color = isActive && !item.children ? GOLD : NAV_TEXT;
                  }}
                >
                  <span style={{ fontSize: 19, flexShrink: 0 }}>{item.icon}</span>
                  {!collapsed && <span style={{ flex: 1, fontWeight: isActive ? 600 : 400 }}>{t(item.label)}</span>}
                  {!collapsed && item.children && (
                    <span style={{ fontSize: 16 }}>{isExpanded ? <MdExpandLess /> : <MdExpandMore />}</span>
                  )}
                </div>

                {!collapsed && item.children && isExpanded && (
                  <div style={{ paddingLeft: 12, marginBottom: 4 }}>
                    {item.children.filter(child => !child.perm || isAllAccess() || hasPageAccess(child.perm)).map(child => {
                      const childActive = location.pathname === child.path;
                      return (
                        <Link key={child.path} to={child.path} style={{
                          display: 'block', padding: '6px 14px 6px 28px', fontSize: 13,
                          color: childActive ? GOLD : NAV_TEXT,
                          textDecoration: 'none', borderRadius: 6, margin: '1px 8px',
                          background: childActive ? GOLD_BG : 'transparent',
                          fontWeight: childActive ? 600 : 400,
                          borderLeft: childActive ? `2px solid ${GOLD}` : '2px solid transparent',
                        }}>
                          {t(child.label)}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* User */}
        <div style={{ padding: collapsed ? '12px 10px' : '12px 14px', borderTop: `1px solid ${SIDEBAR_BDR}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: '50%', background: `linear-gradient(135deg,${GOLD},${GOLD_DARK})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, color: '#1e293b', flexShrink: 0 }}>
              {initials}
            </div>
            {!collapsed && (
              <div style={{ overflow: 'hidden' }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#f8fafc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user?.firstName} {user?.lastName}</div>
                <div style={{ fontSize: 11, color: NAV_TEXT }}>{user?.role}</div>
              </div>
            )}
          </div>
          <button onClick={logout} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(248,113,113,0.1)', border: 'none', color: '#f87171', cursor: 'pointer', fontSize: 13, borderRadius: 6, padding: collapsed ? '7px 10px' : '7px 12px', width: '100%' }}>
            <MdLogout style={{ flexShrink: 0 }} /> {!collapsed && t('Logout')}
          </button>
          {/* v1.4.21 — Build number in the sidebar footer so users can quote it
              when reporting issues. Matches the pattern used in the other POS
              tenants. Hidden in collapsed mode to avoid crowding the icon rail. */}
          {!collapsed && (
            <div style={{ marginTop: 10, textAlign: 'center', fontSize: 10, color: NAV_TEXT, opacity: 0.65, letterSpacing: 0.5 }}>
              v{pkg.version}
            </div>
          )}
        </div>
      </aside>

      {/* ── Right side ──────────────────────────────────────────────────── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* Header */}
        <header style={{ height: 56, background: '#fff', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 24px', flexShrink: 0, gap: 16, boxShadow: '0 1px 6px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              onClick={() => { const next = !collapsed; setCollapsed(next); if (next) setExpanded(''); }}
              style={{ background: 'none', border: 'none', color: SIDEBAR, cursor: 'pointer', fontSize: 20, display: 'flex', alignItems: 'center', padding: 4, borderRadius: 6 }}
              onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
              onMouseLeave={e => e.currentTarget.style.background = 'none'}
            >
              <MdMenu />
            </button>
          <div style={{ fontSize: 15, fontWeight: 700, color: SIDEBAR }}>
            {navItems.flatMap(i => [i, ...(i.children || [])]).find(i => i.path === location.pathname)?.label || 'Dashboard'}
          </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button onClick={toggleLang} style={{ display: 'flex', alignItems: 'center', gap: 5, background: lang !== 'en' ? '#0d1b4b' : '#f1f5f9', color: lang !== 'en' ? '#c9a227' : '#374151', border: lang !== 'en' ? '1px solid #1a2d6e' : '1px solid #e2e8f0', borderRadius: 20, padding: '4px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer', letterSpacing: 0.5 }}>
              {lang === 'en' ? '🇪🇹 አማ' : lang === 'am' ? '🇪🇹 ትግ' : '🇬🇧 EN'}
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: syncBadge.bg, color: syncBadge.color, padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700 }}>
              {syncState === 'offline' ? <MdWifiOff size={13} /> : <MdWifi size={13} />}
              {syncBadge.label}
            </div>
            <LiveClock />
          </div>
        </header>

        {/* Main */}
        <main style={{ flex: 1, overflow: 'auto', background: '#f1f5f9' }}>
          {children}
        </main>
      </div>

      <ToastContainer />
    </div>
  );
}
