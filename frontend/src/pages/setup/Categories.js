import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdAdd, MdEdit, MdDelete, MdClose, MdCheck } from 'react-icons/md';
import toast from '../../utils/toast';
import useConfirm from '../../hooks/useConfirm';

const API = process.env.REACT_APP_API_URL || '/api';

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  danger:       '#EF4444',
};

const COLORS = ['#6B7280', '#EF4444', '#F97316', '#F59E0B', '#10B981', '#3B82F6', '#0F766E', '#EC4899'];

function CategorySection({ title, endpoint }) {
  const [rows, setRows] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', color: '#6B7280' });
  const [loading, setLoading] = useState(false);
  const { confirm, ConfirmDialog } = useConfirm();

  const load = () =>
    axios
      .get(`${API}/${endpoint}`)
      .then((r) => setRows(r.data || []))
      .catch(() => {});

  useEffect(() => {
    load();
  }, []);

  const openAdd = () => {
    setForm({ name: '', description: '', color: '#6B7280' });
    setEditing(null);
    setShowForm(true);
  };
  const openEdit = (row) => {
    setForm({ name: row.name, description: row.description || '', color: row.color || '#6B7280' });
    setEditing(row.id);
    setShowForm(true);
  };

  const save = async () => {
    if (!form.name.trim()) {
      toast.warning('Name is required');
      return;
    }
    setLoading(true);
    try {
      if (editing) await axios.put(`${API}/${endpoint}/${editing}`, form);
      else await axios.post(`${API}/${endpoint}`, form);
      setShowForm(false);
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
      await axios.delete(`${API}/${endpoint}/${id}`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error deleting');
    }
  };

  const inputStyle = {
    width: '100%',
    padding: '11px 14px',
    border: `1.5px solid ${THEME.border}`,
    borderRadius: 10,
    fontSize: 14,
    outline: 'none',
    boxSizing: 'border-box',
  };

  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 16,
        padding: 24,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        border: `1px solid ${THEME.border}`,
        flex: 1,
        minWidth: 320,
      }}
    >
      {ConfirmDialog}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: THEME.textMain }}>{title}</h3>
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
            padding: '8px 14px',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <MdAdd /> Add
        </button>
      </div>

      {/* Form */}
      {showForm && (
        <div
          style={{
            background: THEME.bgApp,
            border: `1px solid ${THEME.border}`,
            borderRadius: 12,
            padding: 16,
            marginBottom: 16,
          }}
        >
          <div style={{ marginBottom: 12 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>
              Name *
            </label>
            <input
              autoFocus
              style={inputStyle}
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Category name"
            />
          </div>
          <div style={{ marginBottom: 12 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>
              Description
            </label>
            <input
              style={inputStyle}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Optional"
            />
          </div>
          <div style={{ marginBottom: 14 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 6 }}>
              Color
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              {COLORS.map((c) => (
                <div
                  key={c}
                  onClick={() => setForm((p) => ({ ...p, color: c }))}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    background: c,
                    cursor: 'pointer',
                    border: form.color === c ? `3px solid ${THEME.textMain}` : '2px solid transparent',
                  }}
                />
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={save}
              disabled={loading}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                background: THEME.success,
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                padding: '8px 16px',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <MdCheck /> {loading ? 'Saving...' : 'Save'}
            </button>
            <button
              onClick={() => setShowForm(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                background: '#fff',
                color: '#374151',
                border: `1px solid ${THEME.border}`,
                borderRadius: 8,
                padding: '8px 14px',
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              <MdClose /> Cancel
            </button>
          </div>
        </div>
      )}

      {/* List */}
      {rows.length === 0 && !showForm && (
        <p style={{ color: THEME.textMuted, fontSize: 14, textAlign: 'center', padding: '20px 0' }}>
          No categories yet
        </p>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {rows.map((row) => (
          <div
            key={row.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '12px 14px',
              background: THEME.bgApp,
              borderRadius: 10,
              border: `1px solid ${THEME.border}`,
            }}
          >
            <div
              style={{
                width: 14,
                height: 14,
                borderRadius: '50%',
                background: row.color || '#6B7280',
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: THEME.textMain }}>{row.name}</div>
              {row.description && (
                <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>{row.description}</div>
              )}
            </div>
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
        ))}
      </div>
    </div>
  );
}

export default function Categories() {
  return (
    <div
      style={{
        padding: '28px 32px',
        background: THEME.bgApp,
        minHeight: '100%',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      <h2 style={{ margin: '0 0 24px', fontSize: 24, fontWeight: 800, color: THEME.textMain }}>
        Categories
      </h2>
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <CategorySection title="Ingredient Categories" endpoint="ingredient-categories" />
        <CategorySection title="Menu Categories" endpoint="menu-categories" />
      </div>
    </div>
  );
}