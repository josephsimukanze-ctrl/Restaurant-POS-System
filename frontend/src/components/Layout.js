import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  MdDashboard, MdTableRestaurant, MdKitchen, MdLocalBar,
  MdWarehouse, MdHotel, MdSettings, MdBarChart, MdAccountBalance,
  MdLogout, MdMenu, MdClose
} from 'react-icons/md';
import ToastContainer from './ToastContainer';

const navItems = [
  { label: 'Dashboard',   path: '/dashboard',          icon: <MdDashboard /> },
  { label: 'POS',         path: '/pos',                icon: <MdTableRestaurant /> },
  { label: 'Kitchen',     path: '/kitchen',            icon: <MdKitchen />,
    children: [
      { label: 'Kitchen Screen',     path: '/kitchen' },
      { label: 'Consumption',        path: '/kitchen/consumption' },
      { label: 'Stock Count',        path: '/kitchen/stock-count' },
    ]
  },
  { label: 'Bar',         path: '/bar',                icon: <MdLocalBar />,
    children: [
      { label: 'Bar Screen',         path: '/bar' },
      { label: 'Consumption',        path: '/bar/consumption' },
      { label: 'Stock Count',        path: '/bar/stock-count' },
    ]
  },
  { label: 'Lodge',       path: '/lodge',              icon: <MdHotel />,
    children: [
      { label: 'Front Desk',         path: '/lodge' },
      { label: 'Check In',           path: '/lodge/check-in' },
    ]
  },
  { label: 'Stock',       path: '/stock/store',        icon: <MdWarehouse />,
    children: [
      { label: 'Store Inventory',   path: '/stock/store' },
      { label: 'Kitchen Inventory', path: '/stock/kitchen' },
      { label: 'Bar Inventory',     path: '/stock/bar' },
      { label: 'GRN',               path: '/stock/grn' },
      { label: 'SIV',               path: '/stock/siv' },
    ]
  },
  { label: 'Accounting',  path: '/accounting/payables', icon: <MdAccountBalance />,
    children: [
      { label: 'Account Payables',  path: '/accounting/payables' },
      { label: 'Payment Vouchers',  path: '/accounting/vouchers' },
      { label: 'Cash Receipts',     path: '/accounting/receipts' },
      { label: 'Cash Book',         path: '/accounting/cash-book' },
    ]
  },
  { label: 'Reports',     path: '/reports/sales',      icon: <MdBarChart />,
    children: [
      { label: 'Sales Report',  path: '/reports/sales' },
      { label: 'Profit Report', path: '/reports/profit' },
      { label: 'Room Revenue',  path: '/reports/rooms' },
      { label: 'Stock Report',  path: '/reports/stock' },
    ]
  },
  { label: 'Setup',       path: '/setup/ingredients',  icon: <MdSettings />,
    children: [
      { label: 'Ingredients',  path: '/setup/ingredients' },
      { label: 'Menu Items',   path: '/setup/menu-items' },
      { label: 'Room Types',   path: '/setup/room-types' },
      { label: 'Tables',       path: '/setup/tables' },
      { label: 'Suppliers',    path: '/setup/suppliers' },
      { label: 'Categories',   path: '/setup/categories' },
      { label: 'Users',        path: '/setup/users' },
      { label: 'Cloud Sync',   path: '/setup/cloud-sync' },
    ]
  },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate  = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [expanded, setExpanded]   = useState('');

  const toggle = (label) => setExpanded(p => p === label ? '' : label);

  return (
    <div style={{ display: 'flex', height: '100vh', fontFamily: 'sans-serif' }}>
      {/* Sidebar */}
      <aside style={{ width: collapsed ? 56 : 220, background: '#1e293b', color: '#fff', display: 'flex', flexDirection: 'column', transition: 'width 0.2s', overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #334155' }}>
          {!collapsed && <span style={{ fontWeight: 700, fontSize: 13 }}>SIDAN Lodge & Restaurant</span>}
          <button onClick={() => setCollapsed(p => !p)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: 20 }}>
            {collapsed ? <MdMenu /> : <MdClose />}
          </button>
        </div>

        <nav style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
          {navItems.map(item => (
            <div key={item.label}>
              <div
                onClick={() => item.children ? toggle(item.label) : navigate(item.path)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px',
                  cursor: 'pointer', fontSize: 14,
                  background: location.pathname.startsWith(item.path) && !item.children ? '#3b82f6' : 'transparent',
                  borderRadius: 6, margin: '1px 8px'
                }}
              >
                <span style={{ fontSize: 20, flexShrink: 0 }}>{item.icon}</span>
                {!collapsed && <span style={{ flex: 1 }}>{item.label}</span>}
              </div>
              {!collapsed && item.children && expanded === item.label && (
                <div style={{ paddingLeft: 20 }}>
                  {item.children.map(child => (
                    <Link key={child.path} to={child.path} style={{
                      display: 'block', padding: '7px 16px', fontSize: 13, color: '#cbd5e1',
                      textDecoration: 'none',
                      background: location.pathname === child.path ? '#2563eb' : 'transparent',
                      borderRadius: 4, margin: '1px 4px'
                    }}>
                      {child.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>

        <div style={{ padding: '12px 16px', borderTop: '1px solid #334155' }}>
          {!collapsed && <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 8 }}>{user?.firstName} {user?.lastName}</div>}
          <button onClick={logout} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', fontSize: 14 }}>
            <MdLogout /> {!collapsed && 'Logout'}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main style={{ flex: 1, overflow: 'auto', background: '#f1f5f9' }}>
        {children}
      </main>

      <ToastContainer />
    </div>
  );
}
