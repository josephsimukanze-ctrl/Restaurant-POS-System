
import React, { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  MdDashboard,
  MdTableRestaurant,
  MdKitchen,
  MdLocalBar,
  MdWarehouse,
  MdHotel,
  MdSettings,
  MdBarChart,
  MdAccountBalance,
  MdLogout,
  MdMenu,
  MdExpandMore,
  MdExpandLess,
} from 'react-icons/md';
import ToastContainer from './ToastContainer';
import pkg from '../../package.json';

const SIDEBAR = '#0F172A';
const SIDEBAR_HOVER = 'rgba(255,255,255,0.06)';
const SIDEBAR_BDR = '#1E293B';
const SIDEBAR_TEXT = '#94A3B8';
const SIDEBAR_TEXT_ACTIVE = '#F8FAFC';
const EMERALD = '#0F766E';
const EMERALD_BG = 'rgba(15,118,110,0.15)';
const EMERALD_SOFT = '#5EEAD4';
const LOGO_GRADIENT = `linear-gradient(135deg, ${EMERALD}, #115E59)`;

const navItems = [
  { label: 'Dashboard', path: '/dashboard', icon: <MdDashboard />, perm: 'Dashboard' },
  {
    label: 'POS',
    path: '/pos',
    icon: <MdTableRestaurant />,
    perm: 'POS',
    children: [
      { label: 'Floor Plan', path: '/pos' },
      { label: 'Z-Report', path: '/pos/z-report', perm: 'ZReport' },
    ],
  },
  {
    label: 'Kitchen',
    path: '/kitchen',
    icon: <MdKitchen />,
    perm: 'Kitchen',
    children: [
      { label: 'Kitchen Screen', path: '/kitchen' },
      { label: 'Consumption', path: '/kitchen/consumption' },
      { label: 'Stock Count', path: '/kitchen/stock-count' },
    ],
  },
  {
    label: 'Bar',
    path: '/bar',
    icon: <MdLocalBar />,
    perm: 'Bar',
    children: [
      { label: 'Bar Screen', path: '/bar' },
      { label: 'Consumption', path: '/bar/consumption' },
      { label: 'Stock Count', path: '/bar/stock-count' },
      { label: 'Bar Categories', path: '/bar/management/categories' },
      { label: 'Bar Products', path: '/bar/management/products' },
      { label: 'Stock In', path: '/bar/management/stock-in' },
      { label: 'Stock Out', path: '/bar/management/stock-out' },
    ],
  },
  {
    label: 'Lodge',
    path: '/lodge',
    icon: <MdHotel />,
    perm: 'FrontDesk',
    children: [
      { label: 'Front Desk', path: '/lodge' },
      { label: 'Check In', path: '/lodge/check-in' },
      { label: 'Guest History', path: '/lodge/guest-history' },
    ],
  },
  {
    label: 'Stock',
    path: '/stock/store',
    icon: <MdWarehouse />,
    perm: 'StoreInventory',
    children: [
      { label: 'Store Inventory', path: '/stock/store' },
      { label: 'GRN', path: '/stock/grn' },
      { label: 'SIV', path: '/stock/siv' },
    ],
  },
  {
    label: 'Accounting',
    path: '/accounting/payables',
    icon: <MdAccountBalance />,
    perm: 'AccountPayables',
    children: [
      { label: 'Account Payables', path: '/accounting/payables' },
      { label: 'Payment Vouchers', path: '/accounting/vouchers' },
      { label: 'Cash Receipts', path: '/accounting/receipts' },
      { label: 'Cash Reports', path: '/accounting/cash-report' },
      { label: 'Cash Book', path: '/accounting/cash-book' },
    ],
  },
  {
    label: 'Reports',
    path: '/reports/sales',
    icon: <MdBarChart />,
    perm: 'SalesReport',
    children: [
      { label: 'Sales Report', path: '/reports/sales' },
      { label: 'Room Revenue', path: '/reports/rooms' },
      { label: 'Profit Report', path: '/reports/profit' },
      { label: 'Stock Report', path: '/reports/stock' },
    ],
  },
  {
    label: 'Setup',
    path: '/setup/ingredients',
    icon: <MdSettings />,
    perm: 'Ingredients',
    children: [
      { label: 'Ingredients', path: '/setup/ingredients' },
      { label: 'Menu Items', path: '/setup/menu-items' },
      { label: 'Room Types', path: '/setup/room-types' },
      { label: 'Tables', path: '/setup/tables' },
      { label: 'Suppliers', path: '/setup/suppliers' },
      { label: 'Categories', path: '/setup/categories' },
      { label: 'Users', path: '/setup/users' },
      { label: 'Cloud Sync', path: '/setup/cloud-sync' },
      { label: 'Settings', path: '/setup/settings' },
    ],
  },
];

function LiveClock() {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div style={{ textAlign: 'right', minWidth: 80 }}>
      <div style={{
        fontSize: 13,
        fontWeight: 700,
        color: SIDEBAR,
        lineHeight: 1.2,
        fontVariantNumeric: 'tabular-nums',
      }}>
        {time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </div>
      <div style={{ fontSize: 11, color: '#64748B', lineHeight: 1.2 }}>
        {time.toLocaleDateString('en-GB', {
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })}
      </div>
    </div>
  );
}

export default function Layout({ children }) {
  const { user, logout, hasPageAccess, isAllAccess } = useAuth();
  const { lang, toggle: toggleLang, t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [expanded, setExpanded] = useState('');
  const [syncState, setSyncState] = useState('idle');

  const toggle = (label) => {
    setExpanded((prev) => (prev === label ? '' : label));
  };

  const hasRoute = (path) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  useEffect(() => {
    const activeParent = navItems.find(
      (item) =>
        item.children &&
        (location.pathname === item.path ||
          location.pathname.startsWith(`${item.path}/`))
    );

    if (activeParent) setExpanded(activeParent.label);
  }, [location.pathname]);

  const currentLabel = (() => {
    const childRoutes = navItems.flatMap((item) =>
      (item.children || []).map((child) => ({
        ...child,
        parent: item.label,
      }))
    );

    const exactChild = childRoutes.find(
      (child) => child.path === location.pathname
    );

    if (exactChild) {
      return `${exactChild.parent} › ${exactChild.label}`;
    }

    const nestedChild = childRoutes
      .filter((child) => location.pathname.startsWith(`${child.path}/`))
      .sort((a, b) => b.path.length - a.path.length)[0];

    if (nestedChild) {
      return `${nestedChild.parent} › ${nestedChild.label}`;
    }

    const parent = navItems
      .filter((item) => hasRoute(item.path))
      .sort((a, b) => b.path.length - a.path.length)[0];

    return parent?.label || 'Dashboard';
  })();

  const initials = user
    ? `${(user.firstName || '')[0] || ''}${(user.lastName || '')[0] || ''}`.toUpperCase()
    : '?';

  useEffect(() => {
    const isElectron = (process.env.REACT_APP_API_URL || '').includes('localhost');

    if (!isElectron) {
      setSyncState('online');
      return;
    }

    let active = true;

    const check = () => {
      fetch('/api/sync/current-status')
        .then((response) => {
          if (!response.ok) throw new Error('Sync status unavailable');
          return response.json();
        })
        .then((data) => {
          if (active) setSyncState(data.state || 'idle');
        })
        .catch(() => {
          if (active) setSyncState('offline');
        });
    };

    check();
    const timer = setInterval(check, 15000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const syncBadge = {
    syncing: { bg: '#DBEAFE', color: '#1E40AF', label: 'Syncing…', dot: '#3B82F6' },
    error: { bg: '#FEE2E2', color: '#B91C1C', label: 'Sync Error', dot: '#EF4444' },
    offline: { bg: '#F1F5F9', color: '#64748B', label: 'Offline', dot: '#94A3B8' },
    online: { bg: '#D1FAE5', color: '#047857', label: 'Online', dot: '#10B981' },
    idle: { bg: '#D1FAE5', color: '#047857', label: 'Synced', dot: '#10B981' },
  }[syncState] || {
    bg: '#F1F5F9',
    color: '#64748B',
    label: '—',
    dot: '#94A3B8',
  };

  const visibleNavItems = navItems.filter(
    (item) => !item.perm || isAllAccess() || hasPageAccess(item.perm)
  );

  return (
    <div style={{
      display: 'flex',
      height: '100vh',
      fontFamily: 'Inter, system-ui, sans-serif',
    }}>
      <aside style={{
        width: collapsed ? 60 : 230,
        background: SIDEBAR,
        color: '#fff',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width 0.2s',
        overflow: 'hidden',
        flexShrink: 0,
      }}>
        <div style={{
          padding: '14px 12px',
          borderBottom: `1px solid ${SIDEBAR_BDR}`,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          minHeight: 60,
        }}>
          <img
            src="/hub-icon.png"
            alt="SIDAN Hub"
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              objectFit: 'contain',
              flexShrink: 0,
            }}
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              if (e.currentTarget.nextSibling) {
                e.currentTarget.nextSibling.style.display = 'flex';
              }
            }}
          />
          <div style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            background: LOGO_GRADIENT,
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 18,
            flexShrink: 0,
            display: 'none',
          }}>
            🏨
          </div>
          {!collapsed && (
            <div style={{ overflow: 'hidden' }}>
              <div style={{
                fontWeight: 800,
                fontSize: 13,
                color: '#F8FAFC',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}>
                SIDAN Hub
              </div>
              <div style={{ fontSize: 10, color: SIDEBAR_TEXT }}>
                Lodge, Bar & Restaurant
              </div>
            </div>
          )}
        </div>

        <style>{`
          .sidan-nav::-webkit-scrollbar { width: 4px; }
          .sidan-nav::-webkit-scrollbar-track { background: transparent; }
          .sidan-nav::-webkit-scrollbar-thumb { background: rgba(94,234,212,0.25); border-radius: 2px; }
          .sidan-nav::-webkit-scrollbar-thumb:hover { background: rgba(94,234,212,0.5); }
          .sidan-nav { scrollbar-width: thin; scrollbar-color: rgba(94,234,212,0.25) transparent; }
        `}</style>

        <nav className="sidan-nav" style={{
          flex: 1,
          overflowY: 'auto',
          padding: '4px 0',
        }}>
          {visibleNavItems.map((item) => {
            const isActive = hasRoute(item.path);
            const isExpanded = expanded === item.label;

            return (
              <div key={item.label}>
                <div
                  onClick={() =>
                    item.children ? toggle(item.label) : navigate(item.path)
                  }
                  title={collapsed ? item.label : ''}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: collapsed ? '10px 18px' : '8px 10px',
                    margin: '1px 6px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    fontSize: 13,
                    background: isActive && !item.children
                      ? EMERALD_BG
                      : 'transparent',
                    color: isActive && !item.children
                      ? EMERALD_SOFT
                      : SIDEBAR_TEXT,
                    borderLeft: isActive && !item.children
                      ? `3px solid ${EMERALD_SOFT}`
                      : '3px solid transparent',
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive || item.children) {
                      e.currentTarget.style.background = SIDEBAR_HOVER;
                    }
                    e.currentTarget.style.color = SIDEBAR_TEXT_ACTIVE;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background =
                      isActive && !item.children ? EMERALD_BG : 'transparent';
                    e.currentTarget.style.color =
                      isActive && !item.children ? EMERALD_SOFT : SIDEBAR_TEXT;
                  }}
                >
                  <span style={{ fontSize: 19, flexShrink: 0 }}>
                    {item.icon}
                  </span>
                  {!collapsed && (
                    <span style={{ flex: 1, fontWeight: isActive ? 600 : 400 }}>
                      {t(item.label)}
                    </span>
                  )}
                  {!collapsed && item.children && (
                    <span style={{ fontSize: 16 }}>
                      {isExpanded ? <MdExpandLess /> : <MdExpandMore />}
                    </span>
                  )}
                </div>

                {!collapsed && item.children && isExpanded && (
                  <div style={{ paddingLeft: 12, marginBottom: 4 }}>
                    {item.children
                      .filter(
                        (child) =>
                          !child.perm ||
                          isAllAccess() ||
                          hasPageAccess(child.perm)
                      )
                      .map((child) => (
                        <NavLink
                          key={child.path}
                          to={child.path}
                          end
                          style={({ isActive: childIsActive }) => ({
                            display: 'block',
                            padding: '6px 14px 6px 28px',
                            fontSize: 13,
                            color: childIsActive
                              ? EMERALD_SOFT
                              : SIDEBAR_TEXT,
                            textDecoration: 'none',
                            borderRadius: 6,
                            margin: '1px 8px',
                            background: childIsActive
                              ? EMERALD_BG
                              : 'transparent',
                            fontWeight: childIsActive ? 600 : 400,
                            borderLeft: childIsActive
                              ? `2px solid ${EMERALD_SOFT}`
                              : '2px solid transparent',
                          })}
                        >
                          {t(child.label)}
                        </NavLink>
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div style={{
          padding: collapsed ? '12px 10px' : '12px 14px',
          borderTop: `1px solid ${SIDEBAR_BDR}`,
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            marginBottom: 10,
          }}>
            <div style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              background: LOGO_GRADIENT,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 13,
              fontWeight: 800,
              color: '#F8FAFC',
              flexShrink: 0,
            }}>
              {initials}
            </div>
            {!collapsed && (
              <div style={{ overflow: 'hidden' }}>
                <div style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: '#F8FAFC',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}>
                  {user?.firstName} {user?.lastName}
                </div>
                <div style={{ fontSize: 11, color: SIDEBAR_TEXT }}>
                  {user?.role}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={logout}
            title={collapsed ? 'Logout' : ''}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'flex-start',
              gap: 8,
              background: 'rgba(248,113,113,0.08)',
              border: 'none',
              color: '#F87171',
              cursor: 'pointer',
              fontSize: 13,
              borderRadius: 6,
              padding: collapsed ? '7px 10px' : '7px 12px',
              width: '100%',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(248,113,113,0.15)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(248,113,113,0.08)';
            }}
          >
            <MdLogout style={{ flexShrink: 0 }} />
            {!collapsed && t('Logout')}
          </button>

          {!collapsed && (
            <div style={{
              marginTop: 10,
              textAlign: 'center',
              fontSize: 10,
              color: SIDEBAR_TEXT,
              opacity: 0.55,
              letterSpacing: 0.5,
            }}>
              v{pkg.version}
            </div>
          )}
        </div>
      </aside>

      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}>
        <header style={{
          height: 56,
          background: '#fff',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 24px',
          flexShrink: 0,
          gap: 16,
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            minWidth: 0,
          }}>
            <button
              type="button"
              onClick={() => {
                const next = !collapsed;
                setCollapsed(next);

                if (next) {
                  setExpanded('');
                } else {
                  const activeParent = navItems.find(
                    (item) => item.children && hasRoute(item.path)
                  );
                  if (activeParent) setExpanded(activeParent.label);
                }
              }}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              style={{
                background: 'none',
                border: 'none',
                color: SIDEBAR,
                cursor: 'pointer',
                fontSize: 20,
                display: 'flex',
                alignItems: 'center',
                padding: 4,
                borderRadius: 6,
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = '#F1F5F9';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'none';
              }}
            >
              <MdMenu />
            </button>
            <div style={{
              fontSize: 15,
              fontWeight: 700,
              color: SIDEBAR,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}>
              {currentLabel}
            </div>
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            flexShrink: 0,
          }}>
            <button
              type="button"
              onClick={toggleLang}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                background: '#F1F5F9',
                color: '#334155',
                border: '1px solid #E2E8F0',
                borderRadius: 20,
                padding: '4px 12px',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {lang === 'en' ? '🇪🇹 አማ' : lang === 'am' ? '🇪🇹 ትግ' : '🇬🇧 EN'}
            </button>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: syncBadge.bg,
              color: syncBadge.color,
              padding: '4px 12px',
              borderRadius: 20,
              fontSize: 12,
              fontWeight: 700,
            }}>
              <span style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: syncBadge.dot,
              }} />
              {syncBadge.label}
            </div>

            <LiveClock />
          </div>
        </header>

        <main style={{
          flex: 1,
          overflow: 'auto',
          background: '#F1F5F9',
        }}>
          {children}
        </main>
      </div>

      <ToastContainer />
    </div>
  );
}
