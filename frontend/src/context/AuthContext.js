import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';

const API = process.env.REACT_APP_API_URL || '/api';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const saved = localStorage.getItem('user');
    if (token && saved) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      setUser(JSON.parse(saved));
    }
    setLoading(false);
  }, []);

  const login = async (email, password) => {
    const { data } = await axios.post(`${API}/auth/login`, { email, password });
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    axios.defaults.headers.common['Authorization'] = `Bearer ${data.token}`;
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    delete axios.defaults.headers.common['Authorization'];
    setUser(null);
  };

  // Administrators always have full access
  const isAllAccess = () => {
    if (!user) return false;
    if (user.role === 'Administrator') return true;
    const perms = Array.isArray(user.permissions) ? user.permissions : [];
    return perms.includes('All');
  };

  // Supports both 'Page:Action' format and legacy flat format
  const hasPermission = (key) => {
    if (!user) return false;
    if (isAllAccess()) return true;
    const perms = Array.isArray(user.permissions) ? user.permissions : [];
    return perms.includes(key);
  };

  // True if user has ANY action (View/Add/Edit/Delete) on any of the given page keys
  // Used for sidebar nav visibility
  const hasPageAccess = (...pages) => {
    if (!user) return false;
    if (isAllAccess()) return true;
    return pages.some(page =>
      ['View', 'Add', 'Edit', 'Delete'].some(action => hasPermission(`${page}:${action}`))
    );
  };

  // Where this user should land after login. Admins / users with Dashboard access
  // go to /dashboard. Other roles go to the page that matches their job, falling
  // back to the first nav item they actually have access to.
  const defaultLanding = () => {
    if (!user) return '/login';
    if (isAllAccess() || hasPageAccess('Dashboard')) return '/dashboard';

    const ROLE_HOMES = {
      Cashier:     { perm: 'POS',            path: '/pos' },
      Waiter:      { perm: 'POS',            path: '/pos' },
      Kitchen:     { perm: 'Kitchen',        path: '/kitchen' },
      Bar:         { perm: 'Bar',            path: '/bar' },
      FrontDesk:   { perm: 'FrontDesk',      path: '/lodge' },
      StoreKeeper: { perm: 'StoreInventory', path: '/stock/store' },
    };
    const role = ROLE_HOMES[user.role];
    if (role && hasPageAccess(role.perm)) return role.path;

    // Fallback — first nav item they have access to
    const candidates = [
      { perm: 'POS',            path: '/pos' },
      { perm: 'FrontDesk',      path: '/lodge' },
      { perm: 'Kitchen',        path: '/kitchen' },
      { perm: 'Bar',            path: '/bar' },
      { perm: 'StoreInventory', path: '/stock/store' },
      { perm: 'AccountPayables',path: '/accounting/payables' },
      { perm: 'SalesReport',    path: '/reports/sales' },
      { perm: 'Ingredients',    path: '/setup/ingredients' },
    ];
    for (const c of candidates) if (hasPageAccess(c.perm)) return c.path;

    // No access to anything — leave them on dashboard, the page itself will warn
    return '/dashboard';
  };

  return (
    <AuthContext.Provider value={{
      user, loading, isAuthenticated: !!user,
      login, logout,
      hasPermission, hasPageAccess, isAllAccess, defaultLanding,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
