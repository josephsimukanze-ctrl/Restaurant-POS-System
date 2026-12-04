import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdAdd, MdEdit, MdDelete, MdClose, MdSearch } from 'react-icons/md';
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
};

const EMPTY = { name: '', phone: '', email: '', address: '', contact_person: '', status: 'Active' };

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

export default function Suppliers() {
  const { t } = useLanguage();
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const { confirm, ConfirmDialog } = useConfirm();

  const load = () =>
    axios
      .get(`${API}/suppliers`)
      .then((r) => setRows(r.data || []))
      .catch(() => {});

  useEffect(() => {
    load();
  }, []);

  const openAdd = () => {
    setForm(EMPTY);
    setEditing(null);
    setShowModal(true);
  };
  const openEdit = (row) => {
    setForm({
      name: row.name,
      phone: row.phone || '',
      email: row.email || '',
      address: row.address || '',
      contact_person: row.contact_person || '',
      status: row.status,
    });
    setEditing(row.id);
    setShowModal(true);
  };

  const f = (k) => ({
    value: form[k],
    onChange: (e) => setForm((p) => ({ ...p, [k]: e.target.value })),
  });

  const save = async () => {
    if (!form.name.trim()) {
      toast.warning('Name is required');
      return;
    }
    setLoading(true);
    try {
      if (editing) await axios.put(`${API}/suppliers/${editing}`, form);
      else await axios.post(`${API}/suppliers`, form);
      setShowModal(false);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error saving');
    } finally {
      setLoading(false);
    }
  };

  const remove = async (id, name) => {
    if (!(await confirm(`Delete "${name}"?`, { confirmText: 'Delete', danger: true }))) return;
    try {
      await axios.delete(`${API}/suppliers/${id}`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error deleting');
    }
  };

  const filtered = rows.filter(
    (r) =>
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      (r.phone || '').includes(search)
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
        <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain }}>
          {t('Suppliers')}
        </h2>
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
          <MdAdd /> {t('Add Supplier')}
        </button>
      </div>

      {/* Search */}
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
          placeholder={t('Search suppliers...')}
          style={{ ...inputStyle, paddingLeft: 36 }}
        />
      </div>

      {/* Table */}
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
              {['Name', 'Phone', 'Email', 'Contact Person', 'Outstanding', 'Status', ''].map((h) => (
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
                  {h ? t(h) : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  style={{ padding: '32px 16px', textAlign: 'center', color: THEME.textMuted, fontSize: 14 }}
                >
                  {t('No suppliers found')}
                </td>
              </tr>
            )}
            {filtered.map((row) => (
              <tr key={row.id} style={{ borderBottom: `1px solid ${THEME.border}` }}>
                <td style={{ padding: '12px 16px', fontWeight: 600, color: THEME.textMain, fontSize: 14 }}>
                  {row.name}
                </td>
                <td style={{ padding: '12px 16px', fontSize: 14, color: '#374151' }}>{row.phone || '—'}</td>
                <td style={{ padding: '12px 16px', fontSize: 14, color: '#374151' }}>{row.email || '—'}</td>
                <td style={{ padding: '12px 16px', fontSize: 14, color: '#374151' }}>
                  {row.contact_person || '—'}
                </td>
                <td
                  style={{
                    padding: '12px 16px',
                    fontSize: 14,
                    color: row.outstanding > 0 ? THEME.danger : '#374151',
                    fontWeight: row.outstanding > 0 ? 600 : 400,
                  }}
                >
                  ${(row.outstanding || 0).toFixed(2)}
                </td>
                <td style={{ padding: '12px 16px' }}>
                  <span
                    style={{
                      background: row.status === 'Active' ? THEME.successLight : THEME.bgApp,
                      color: row.status === 'Active' ? THEME.success : THEME.textMuted,
                      padding: '3px 10px',
                      borderRadius: 20,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {row.status}
                  </span>
                </td>
                <td style={{ padding: '12px 16px' }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      onClick={() => openEdit(row)}
                      style={{ background: 'none', border: 'none', color: '#3B82F6', cursor: 'pointer', fontSize: 18 }}
                    >
                      <MdEdit />
                    </button>
                    <button
                      onClick={() => remove(row.id, row.name)}
                      style={{ background: 'none', border: 'none', color: THEME.danger, cursor: 'pointer', fontSize: 18 }}
                    >
                      <MdDelete />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal */}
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
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                {editing ? t('Edit Supplier') : t('Add Supplier')}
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
              <div style={{ gridColumn: '1/-1' }}>
                <label style={labelStyle}>{t('Name *')}</label>
                <input autoFocus style={inputStyle} {...f('name')} placeholder={t('Supplier name')} />
              </div>
              <div>
                <label style={labelStyle}>Phone</label>
                <input style={inputStyle} {...f('phone')} />
              </div>
              <div>
                <label style={labelStyle}>Email</label>
                <input type="email" style={inputStyle} {...f('email')} />
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={labelStyle}>Address</label>
                <input style={inputStyle} {...f('address')} />
              </div>
              <div>
                <label style={labelStyle}>Contact Person</label>
                <input style={inputStyle} {...f('contact_person')} />
              </div>
              <div>
                <label style={labelStyle}>{t('Status')}</label>
                <select style={inputStyle} {...f('status')}>
                  <option value="Active">{t('Active')}</option>
                  <option value="Inactive">{t('Inactive')}</option>
                </select>
              </div>
            </div>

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
                {loading ? t('Saving...') : editing ? t('Update') : t('Add Supplier')}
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
    </div>
  );
}