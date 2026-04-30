import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdAdd, MdEdit, MdDelete, MdClose, MdSearch } from 'react-icons/md';
import toast from '../../utils/toast';
import useConfirm from '../../hooks/useConfirm';

const API = process.env.REACT_APP_API_URL || '/api';

const ROLES = ['Administrator','Manager','Cashier','Waiter','Kitchen','Bar','FrontDesk','StoreKeeper'];
const EMPTY = { firstName: '', lastName: '', email: '', password: '', phone: '', role: 'Cashier', status: 'Active' };

const inputStyle = { width: '100%', padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' };
const labelStyle = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 };

const ROLE_COLORS = { Administrator: '#7c3aed', Manager: '#2563eb', Cashier: '#0891b2', Waiter: '#059669', Kitchen: '#d97706', Bar: '#db2777', FrontDesk: '#6366f1', StoreKeeper: '#64748b' };

export default function Users() {
  const [rows, setRows]         = useState([]);
  const [search, setSearch]     = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing]   = useState(null);
  const [form, setForm]         = useState(EMPTY);
  const [loading, setLoading]   = useState(false);
  const { confirm, ConfirmDialog } = useConfirm();

  const load = () => axios.get(`${API}/users`).then(r => setRows(r.data)).catch(() => {});
  useEffect(() => { load(); }, []);

  const openAdd  = () => { setForm(EMPTY); setEditing(null); setShowModal(true); };
  const openEdit = (row) => {
    setForm({ firstName: row.first_name, lastName: row.last_name, email: row.email, password: '', phone: row.phone || '', role: row.role, status: row.status });
    setEditing(row.id); setShowModal(true);
  };
  const f = k => ({ value: form[k], onChange: e => setForm(p => ({ ...p, [k]: e.target.value })) });

  const save = async () => {
    if (!form.firstName || !form.email) { toast.warning('First name and username are required'); return; }
    if (!editing && !form.password) { toast.warning('Password is required'); return; }
    setLoading(true);
    try {
      if (editing) await axios.put(`${API}/users/${editing}`, { firstName: form.firstName, lastName: form.lastName, email: form.email, phone: form.phone, role: form.role, status: form.status, permissions: [] });
      else         await axios.post(`${API}/users`, { firstName: form.firstName, lastName: form.lastName, email: form.email, password: form.password, phone: form.phone, role: form.role, permissions: [] });
      setShowModal(false); load();
    } catch (err) { toast.error(err.response?.data?.error || 'Error saving');
    } finally { setLoading(false); }
  };

  const remove = async (id, name) => {
    if (!await confirm(`Delete user "${name}"?`, { confirmText: 'Delete', danger: true })) return;
    try { await axios.delete(`${API}/users/${id}`); load(); }
    catch (err) { toast.error(err.response?.data?.error || 'Error deleting'); }
  };

  const filtered = rows.filter(r => `${r.first_name} ${r.last_name} ${r.email}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div style={{ padding: 32 }}>
      {ConfirmDialog}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>Users</h2>
        <button onClick={openAdd} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
          <MdAdd /> Add User
        </button>
      </div>

      <div style={{ position: 'relative', marginBottom: 20, maxWidth: 320 }}>
        <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 18 }} />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search users..." style={{ ...inputStyle, paddingLeft: 36 }} />
      </div>

      <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              {['Name','Username','Phone','Role','Status','Last Login',''].map(h => (
                <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && <tr><td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No users found</td></tr>}
            {filtered.map(row => {
              const roleColor = ROLE_COLORS[row.role] || '#64748b';
              return (
                <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ fontWeight: 600, fontSize: 14, color: '#1e293b' }}>{row.first_name} {row.last_name}</div>
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{row.email}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{row.phone || '—'}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ background: roleColor + '18', color: roleColor, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700 }}>{row.role}</span>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ background: row.status === 'Active' ? '#dcfce7' : '#fee2e2', color: row.status === 'Active' ? '#15803d' : '#dc2626', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>{row.status}</span>
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 12, color: '#64748b' }}>{row.last_login ? new Date(row.last_login).toLocaleString() : 'Never'}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button onClick={() => openEdit(row)} style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', fontSize: 18 }}><MdEdit /></button>
                      <button onClick={() => remove(row.id, `${row.first_name} ${row.last_name}`)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 18 }}><MdDelete /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: 480, boxShadow: '0 24px 64px rgba(0,0,0,0.22)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0 }}>{editing ? 'Edit User' : 'Add User'}</h3>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div><label style={labelStyle}>First Name *</label><input autoFocus style={inputStyle} {...f('firstName')} /></div>
              <div><label style={labelStyle}>Last Name</label><input style={inputStyle} {...f('lastName')} /></div>
              <div style={{ gridColumn: '1/-1' }}><label style={labelStyle}>Username *</label><input type="text" style={inputStyle} {...f('email')} /></div>
              {!editing && <div style={{ gridColumn: '1/-1' }}><label style={labelStyle}>Password *</label><input type="password" style={inputStyle} {...f('password')} /></div>}
              <div><label style={labelStyle}>Phone</label><input style={inputStyle} {...f('phone')} /></div>
              <div><label style={labelStyle}>Role</label>
                <select style={inputStyle} {...f('role')}>
                  {ROLES.map(r => <option key={r}>{r}</option>)}
                </select>
              </div>
              {editing && <div><label style={labelStyle}>Status</label>
                <select style={inputStyle} {...f('status')}><option>Active</option><option>Inactive</option></select>
              </div>}
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              <button onClick={save} disabled={loading} style={{ flex: 1, padding: '11px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
                {loading ? 'Saving...' : editing ? 'Update User' : 'Add User'}
              </button>
              <button onClick={() => setShowModal(false)} style={{ padding: '11px 20px', background: '#f1f5f9', color: '#374151', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
