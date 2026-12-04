import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdAdd, MdEdit, MdDelete, MdClose, MdSearch, MdShield, MdVisibility, MdVisibilityOff } from 'react-icons/md';
import toast from '../../utils/toast';
import useConfirm from '../../hooks/useConfirm';
import { useLanguage } from '../../context/LanguageContext';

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
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
};

const ROLES = ['Administrator', 'Manager', 'Cashier', 'Waiter', 'Kitchen', 'Bar', 'FrontDesk', 'StoreKeeper'];
const ACTIONS = ['View', 'Add', 'Edit', 'Delete'];

const ROLE_COLORS = {
  Administrator: '#0F766E',
  Manager: '#2563EB',
  Cashier: '#0891B2',
  Waiter: '#059669',
  Kitchen: '#D97706',
  Bar: '#DB2777',
  FrontDesk: '#6366F1',
  StoreKeeper: '#64748B',
};

const PAGE_GROUPS = [
  { group: 'Dashboard', pages: [{ key: 'Dashboard', label: 'Dashboard' }] },
  {
    group: 'POS',
    pages: [
      { key: 'POS', label: 'Point of Sale' },
      { key: 'ZReport', label: 'Z-Report' },
    ],
  },
  {
    group: 'Kitchen',
    pages: [
      { key: 'Kitchen', label: 'Kitchen Screen' },
      { key: 'KitchenConsumption', label: 'Kitchen Consumption' },
      { key: 'KitchenStockCount', label: 'Kitchen Stock Count' },
    ],
  },
  {
    group: 'Bar',
    pages: [
      { key: 'Bar', label: 'Bar Screen' },
      { key: 'BarConsumption', label: 'Bar Consumption' },
      { key: 'BarStockCount', label: 'Bar Stock Count' },
    ],
  },
  {
    group: 'Lodge',
    pages: [
      { key: 'FrontDesk', label: 'Front Desk' },
      { key: 'CheckIn', label: 'Check In' },
    ],
  },
  {
    group: 'Stock',
    pages: [
      { key: 'StoreInventory', label: 'Store Inventory' },
      { key: 'KitchenInventory', label: 'Kitchen Inventory' },
      { key: 'BarInventory', label: 'Bar Inventory' },
      { key: 'GRN', label: 'GRN (Goods Received)' },
      { key: 'SIV', label: 'SIV (Stock Issue Voucher)' },
    ],
  },
  {
    group: 'Accounting',
    pages: [
      { key: 'AccountPayables', label: 'Account Payables' },
      { key: 'PaymentVouchers', label: 'Payment Vouchers' },
      { key: 'CashReceipts', label: 'Cash Receipts' },
      { key: 'CashReports', label: 'Cash Reports' },
      { key: 'CashBook', label: 'Cash Book' },
    ],
  },
  {
    group: 'Reports',
    pages: [
      { key: 'SalesReport', label: 'Sales Report' },
      { key: 'ProfitReport', label: 'Profit Report' },
      { key: 'RoomRevenue', label: 'Room Revenue' },
      { key: 'StockReport', label: 'Stock Report' },
    ],
  },
  {
    group: 'Setup',
    pages: [
      { key: 'Ingredients', label: 'Ingredients' },
      { key: 'MenuItems', label: 'Menu Items' },
      { key: 'RoomTypes', label: 'Room Types & Rooms' },
      { key: 'Tables', label: 'Tables' },
      { key: 'Suppliers', label: 'Suppliers' },
      { key: 'Categories', label: 'Categories' },
      { key: 'Users', label: 'Users' },
      { key: 'CloudSync', label: 'Cloud Sync' },
    ],
  },
];

const inputStyle = {
  width: '100%',
  padding: '11px 14px',
  border: `1.5px solid ${THEME.border}`,
  borderRadius: 10,
  fontSize: 14,
  outline: 'none',
  boxSizing: 'border-box',
};
const labelStyle = {
  fontSize: 12,
  fontWeight: 600,
  color: '#374151',
  display: 'block',
  marginBottom: 4,
};
const EMPTY = { firstName: '', lastName: '', email: '', password: '', phone: '', role: 'Cashier', status: 'Active' };

function PermissionsModal({ user, onSaved, onCancel }) {
  const { t } = useLanguage();
  const isAdmin = user.role === 'Administrator';
  const initPerms = Array.isArray(user.permissions) ? user.permissions : [];
  const [fullAccess, setFullAccess] = useState(isAdmin || initPerms.includes('All'));
  const [perms, setPerms] = useState(new Set(initPerms));
  const [saving, setSaving] = useState(false);

  const has = (key) => fullAccess || perms.has(key);

  const toggle = (key) => {
    setPerms((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const togglePage = (pageKey, checked) => {
    setPerms((prev) => {
      const next = new Set(prev);
      ACTIONS.forEach((a) => (checked ? next.add(`${pageKey}:${a}`) : next.delete(`${pageKey}:${a}`)));
      return next;
    });
  };

  const toggleGroup = (pages, checked) => {
    setPerms((prev) => {
      const next = new Set(prev);
      pages.forEach(({ key }) => ACTIONS.forEach((a) => (checked ? next.add(`${key}:${a}`) : next.delete(`${key}:${a}`))));
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    const permissions = fullAccess ? ['All'] : [...perms];
    try {
      await axios.put(`${API}/users/${user.id}`, {
        firstName: user.first_name,
        lastName: user.last_name,
        email: user.email,
        phone: user.phone || '',
        role: user.role,
        status: user.status,
        permissions,
      });
      toast.success('Permissions saved');
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error saving');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15,23,42,0.55)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1100,
        padding: 16,
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: 16,
          width: '100%',
          maxWidth: 720,
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 24px 64px rgba(0,0,0,0.3)',
        }}
      >
        <div
          style={{
            padding: '20px 28px',
            borderBottom: `1px solid ${THEME.border}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexShrink: 0,
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: 17, color: THEME.textMain }}>
              Permissions — {user.first_name} {user.last_name}
            </div>
            <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>
              {user.role} · {user.email}
            </div>
          </div>
          <button
            onClick={onCancel}
            style={{
              background: THEME.bgApp,
              border: 'none',
              width: 32,
              height: 32,
              borderRadius: '50%',
              cursor: 'pointer',
              color: THEME.textMuted,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MdClose size={18} />
          </button>
        </div>

        <div
          style={{
            padding: '14px 28px',
            borderBottom: `1px solid ${THEME.border}`,
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            background: fullAccess ? '#FFFBEB' : THEME.bgApp,
            flexShrink: 0,
          }}
        >
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: isAdmin ? 'not-allowed' : 'pointer' }}>
            <input
              type="checkbox"
              checked={fullAccess}
              disabled={isAdmin}
              onChange={(e) => {
                setFullAccess(e.target.checked);
                if (e.target.checked) setPerms(new Set());
              }}
              style={{ width: 18, height: 18, accentColor: THEME.primary, cursor: isAdmin ? 'not-allowed' : 'pointer' }}
            />
            <span style={{ fontWeight: 700, fontSize: 14, color: THEME.primary }}>{t('Full Access (All Pages)')}</span>
          </label>
          {isAdmin && <span style={{ fontSize: 12, color: THEME.textMuted }}>Administrators always have full access</span>}
          {fullAccess && !isAdmin && (
            <span style={{ fontSize: 12, color: THEME.textMuted }}>All permissions granted. Uncheck to set custom permissions.</span>
          )}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 28px' }}>
          {PAGE_GROUPS.map(({ group, pages }) => {
            const allChecked = !fullAccess && pages.every(({ key }) => ACTIONS.every((a) => perms.has(`${key}:${a}`)));
            const someChecked = !fullAccess && pages.some(({ key }) => ACTIONS.some((a) => perms.has(`${key}:${a}`)));
            return (
              <div key={group} style={{ marginBottom: 20 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    marginBottom: 8,
                    paddingBottom: 6,
                    borderBottom: `1px solid ${THEME.border}`,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={fullAccess || allChecked}
                    ref={(el) => {
                      if (el) el.indeterminate = !fullAccess && someChecked && !allChecked;
                    }}
                    disabled={fullAccess}
                    onChange={(e) => toggleGroup(pages, e.target.checked)}
                    style={{ width: 15, height: 15, accentColor: THEME.primary, cursor: fullAccess ? 'not-allowed' : 'pointer' }}
                  />
                  <span
                    style={{
                      fontWeight: 700,
                      fontSize: 13,
                      color: THEME.textMain,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                    }}
                  >
                    {group}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '200px repeat(4, 1fr)', gap: 0 }}>
                  <div />
                  {ACTIONS.map((a) => (
                    <div
                      key={a}
                      style={{
                        textAlign: 'center',
                        fontSize: 10,
                        fontWeight: 700,
                        color: THEME.textMuted,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        paddingBottom: 4,
                      }}
                    >
                      {t(a)}
                    </div>
                  ))}

                  {pages.map(({ key, label }) => {
                    const pageAllChecked = ACTIONS.every((a) => has(`${key}:${a}`));
                    return (
                      <React.Fragment key={key}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0' }}>
                          <input
                            type="checkbox"
                            checked={pageAllChecked}
                            disabled={fullAccess}
                            onChange={(e) => togglePage(key, e.target.checked)}
                            style={{ width: 14, height: 14, accentColor: THEME.primary, cursor: fullAccess ? 'not-allowed' : 'pointer' }}
                          />
                          <span style={{ fontSize: 13, color: '#374151' }}>{label}</span>
                        </div>
                        {ACTIONS.map((action) => (
                          <div
                            key={action}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '5px 0' }}
                          >
                            <input
                              type="checkbox"
                              checked={has(`${key}:${action}`)}
                              disabled={fullAccess}
                              onChange={() => toggle(`${key}:${action}`)}
                              style={{ width: 14, height: 14, accentColor: THEME.primary, cursor: fullAccess ? 'not-allowed' : 'pointer' }}
                            />
                          </div>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div
          style={{
            padding: '16px 28px',
            borderTop: `1px solid ${THEME.border}`,
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 10,
            flexShrink: 0,
          }}
        >
          <button
            onClick={onCancel}
            style={{
              padding: '10px 22px',
              background: THEME.bgApp,
              border: 'none',
              borderRadius: 10,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            {t('Cancel')}
          </button>
          <button
            onClick={save}
            disabled={saving}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              padding: '10px 24px',
              background: THEME.primary,
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              fontSize: 14,
              fontWeight: 700,
              cursor: saving ? 'not-allowed' : 'pointer',
            }}
          >
            <MdShield size={16} /> {saving ? t('Saving...') : t('Permissions')}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Users() {
  const { t } = useLanguage();
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [permUser, setPermUser] = useState(null);
  const { confirm, ConfirmDialog } = useConfirm();

  const load = () =>
    axios
      .get(`${API}/users`)
      .then((r) => setRows(r.data || []))
      .catch(() => {});

  useEffect(() => {
    load();
  }, []);

  const openAdd = () => {
    setForm(EMPTY);
    setEditing(null);
    setShowPw(false);
    setShowModal(true);
  };
  const openEdit = (row) => {
    setForm({
      firstName: row.first_name,
      lastName: row.last_name,
      email: row.email,
      password: '',
      phone: row.phone || '',
      role: row.role,
      status: row.status,
    });
    setEditing(row);
    setShowPw(false);
    setShowModal(true);
  };

  const f = (k) => ({
    value: form[k],
    onChange: (e) => setForm((p) => ({ ...p, [k]: e.target.value })),
  });

  const save = async () => {
    if (!form.firstName || !form.email) {
      toast.warning('First name and username are required');
      return;
    }
    if (!editing && !form.password) {
      toast.warning('Password is required for new users');
      return;
    }
    setLoading(true);
    try {
      if (editing) {
        await axios.put(`${API}/users/${editing.id}`, {
          firstName: form.firstName,
          lastName: form.lastName,
          email: form.email,
          phone: form.phone,
          role: form.role,
          status: form.status,
          permissions: editing.permissions || [],
          ...(form.password ? { password: form.password } : {}),
        });
      } else {
        await axios.post(`${API}/users`, {
          firstName: form.firstName,
          lastName: form.lastName,
          email: form.email,
          password: form.password,
          phone: form.phone,
          role: form.role,
          permissions: [],
        });
      }
      setShowModal(false);
      toast.success(editing ? t('User updated') : t('User created'));
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error saving');
    } finally {
      setLoading(false);
    }
  };

  const remove = async (id, name) => {
    if (!(await confirm(`Delete user "${name}"?`, { confirmText: 'Delete', danger: true }))) return;
    try {
      await axios.delete(`${API}/users/${id}`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error deleting');
    }
  };

  const filtered = rows.filter((r) =>
    `${r.first_name} ${r.last_name} ${r.email}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div
      style={{
        padding: '28px 32px',
        background: THEME.bgApp,
        minHeight: '100%',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      {ConfirmDialog}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 16,
          position: 'sticky',
          top: 0,
          zIndex: 10,
          background: THEME.bgApp,
          paddingBottom: 12,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain }}>{t('Users')}</h2>
        <button
          onClick={openAdd}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: THEME.primary,
            color: '#fff',
            border: 'none',
            borderRadius: 10,
            padding: '10px 18px',
            fontSize: 14,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <MdAdd /> {t('Add User')}
        </button>
      </div>

      <div style={{ position: 'relative', marginBottom: 20, maxWidth: 320 }}>
        <MdSearch
          style={{
            position: 'absolute',
            left: 12,
            top: '50%',
            transform: 'translateY(-50%)',
            color: THEME.textMuted,
            fontSize: 18,
          }}
        />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('Search users...')}
          style={{ ...inputStyle, paddingLeft: 36 }}
        />
      </div>

      <div
        style={{
          background: '#fff',
          borderRadius: 16,
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          border: `1px solid ${THEME.border}`,
          overflow: 'hidden',
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: THEME.textMain }}>
              {['Name', 'Username', 'Phone', 'Role', 'Status', 'Last Login', ''].map((h) => (
                <th
                  key={h}
                  style={{
                    padding: '13px 16px',
                    textAlign: 'left',
                    fontSize: 11,
                    fontWeight: 700,
                    color: '#94A3B8',
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: THEME.textMuted }}>
                  {t('No users found')}
                </td>
              </tr>
            )}
            {filtered.map((row) => {
              const rc = ROLE_COLORS[row.role] || '#64748B';
              return (
                <tr key={row.id} style={{ borderBottom: `1px solid ${THEME.border}` }}>
                  <td style={{ padding: '12px 16px', fontWeight: 600, fontSize: 14, color: THEME.textMain }}>
                    {row.first_name} {row.last_name}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{row.email}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{row.phone || '—'}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span
                      style={{
                        background: rc + '18',
                        color: rc,
                        padding: '3px 10px',
                        borderRadius: 20,
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      {row.role}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <span
                      style={{
                        background: row.status === 'Active' ? THEME.successLight : THEME.dangerLight,
                        color: row.status === 'Active' ? THEME.success : THEME.danger,
                        padding: '3px 10px',
                        borderRadius: 20,
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      {row.status === 'Active' ? t('Active') : t('Inactive')}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 12, color: THEME.textMuted }}>
                    {row.last_login ? new Date(row.last_login).toLocaleString() : 'Never'}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <button
                        onClick={() => setPermUser(row)}
                        title="Permissions"
                        style={{ background: 'none', border: 'none', color: THEME.primary, cursor: 'pointer', fontSize: 19, padding: 2 }}
                      >
                        <MdShield />
                      </button>
                      <button
                        onClick={() => openEdit(row)}
                        style={{ background: 'none', border: 'none', color: '#3B82F6', cursor: 'pointer', fontSize: 18, padding: 2 }}
                      >
                        <MdEdit />
                      </button>
                      <button
                        onClick={() => remove(row.id, `${row.first_name} ${row.last_name}`)}
                        style={{ background: 'none', border: 'none', color: THEME.danger, cursor: 'pointer', fontSize: 18, padding: 2 }}
                      >
                        <MdDelete />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Modal */}
      {showModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.55)',
            backdropFilter: 'blur(2px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              padding: 28,
              width: 480,
              boxShadow: '0 24px 64px rgba(0,0,0,0.25)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, color: THEME.textMain, fontWeight: 700 }}>
                {editing ? t('Edit User') : t('Add User')}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                style={{
                  background: THEME.bgApp,
                  border: 'none',
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  cursor: 'pointer',
                  color: THEME.textMuted,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <MdClose size={18} />
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div>
                <label style={labelStyle}>{t('First Name *')}</label>
                <input autoFocus style={inputStyle} {...f('firstName')} />
              </div>
              <div>
                <label style={labelStyle}>{t('Last Name')}</label>
                <input style={inputStyle} {...f('lastName')} />
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={labelStyle}>{t('Username *')}</label>
                <input type="text" style={inputStyle} {...f('email')} />
              </div>

              <div style={{ gridColumn: '1/-1' }}>
                <label style={labelStyle}>{editing ? t('New Password') : 'Password *'}</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPw ? 'text' : 'password'}
                    style={{ ...inputStyle, paddingRight: 40 }}
                    {...f('password')}
                    placeholder={editing ? 'Leave blank to keep current password' : 'Enter password'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((p) => !p)}
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: THEME.textMuted,
                      fontSize: 18,
                      display: 'flex',
                      alignItems: 'center',
                    }}
                  >
                    {showPw ? <MdVisibilityOff /> : <MdVisibility />}
                  </button>
                </div>
              </div>

              <div>
                <label style={labelStyle}>{t('Phone')}</label>
                <input style={inputStyle} {...f('phone')} />
              </div>
              <div>
                <label style={labelStyle}>{t('Role')}</label>
                <select style={inputStyle} {...f('role')}>
                  {ROLES.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </div>
              {editing && (
                <div>
                  <label style={labelStyle}>{t('Status')}</label>
                  <select style={inputStyle} {...f('status')}>
                    <option>{t('Active')}</option>
                    <option>{t('Inactive')}</option>
                  </select>
                </div>
              )}
            </div>
            {editing && (
              <div
                style={{
                  background: '#FFFBEB',
                  border: '1px solid #FDE68A',
                  borderRadius: 10,
                  padding: '9px 14px',
                  marginTop: 14,
                  fontSize: 12,
                  color: '#92400E',
                }}
              >
                Use the <strong>shield icon</strong> on the user list to manage page permissions.
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              <button
                onClick={save}
                disabled={loading}
                style={{
                  flex: 1,
                  padding: '12px',
                  background: THEME.primary,
                  color: '#fff',
                  border: 'none',
                  borderRadius: 10,
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {loading ? t('Saving...') : editing ? t('Update User') : t('Add User')}
              </button>
              <button
                onClick={() => setShowModal(false)}
                style={{
                  padding: '12px 20px',
                  background: THEME.bgApp,
                  color: '#374151',
                  border: 'none',
                  borderRadius: 10,
                  fontSize: 14,
                  cursor: 'pointer',
                }}
              >
                {t('Cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {permUser && (
        <PermissionsModal
          user={permUser}
          onSaved={() => {
            setPermUser(null);
            load();
          }}
          onCancel={() => setPermUser(null)}
        />
      )}
    </div>
  );
}