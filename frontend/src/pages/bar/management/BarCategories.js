import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  MdAdd,
  MdCategory,
  MdSearch,
  MdEdit,
  MdDelete,
  MdRefresh,
  MdClose,
  MdLocalBar,
} from 'react-icons/md';
import toast from '../../../utils/toast';
import useConfirm from '../../../hooks/useConfirm';

const API = process.env.REACT_APP_API_URL || '/api';

const COLORS = [
  '#0F766E', '#2563EB', '#7C3AED', '#DB2777',
  '#EA580C', '#CA8A04', '#16A34A', '#64748B',
];

const THEME = {
  primary: '#0F766E',
  primaryDark: '#115E59',
  bg: '#F1F5F9',
  white: '#FFFFFF',
  text: '#0F172A',
  muted: '#64748B',
  border: '#E2E8F0',
  danger: '#DC2626',
  success: '#059669',
};

const emptyForm = {
  name: '',
  description: '',
  color: '#0F766E',
  status: 'Active',
};

export default function BarCategories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const { confirm, ConfirmDialog } = useConfirm();

  const loadCategories = async () => {
    setLoading(true);
    try {
      const response = await axios.get(`${API}/bar-management/categories`);
      setCategories(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load bar categories');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return categories;

    return categories.filter(category =>
      category.name.toLowerCase().includes(term) ||
      (category.description || '').toLowerCase().includes(term)
    );
  }, [categories, search]);

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openEdit = category => {
    setEditing(category);
    setForm({
      name: category.name || '',
      description: category.description || '',
      color: category.color || '#0F766E',
      status: category.status || 'Active',
    });
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;
    setShowForm(false);
    setEditing(null);
    setForm(emptyForm);
  };

  const submit = async e => {
    e.preventDefault();

    if (!form.name.trim()) {
      toast.error('Enter a category name');
      return;
    }

    setSaving(true);

    try {
      if (editing) {
        await axios.put(`${API}/bar-management/categories/${editing.id}`, form);
        toast.success('Bar category updated');
      } else {
        await axios.post(`${API}/bar-management/categories`, form);
        toast.success('Bar category created');
      }

      closeForm();
      await loadCategories();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save category');
    } finally {
      setSaving(false);
    }
  };

  const deleteCategory = async category => {
    const accepted = await confirm(
      `Are you sure you want to delete "${category.name}"? This action will hide it from the active category list.`,
      {
        title: 'Delete Bar Category',
        confirmText: 'Delete',
        cancelText: 'Cancel',
        danger: true,
      }
    );

    if (!accepted) return;

    try {
      await axios.delete(`${API}/bar-management/categories/${category.id}`);
      toast.success('Bar category deleted');
      await loadCategories();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete category');
    }
  };

  const cardStyle = {
    background: THEME.white,
    border: `1px solid ${THEME.border}`,
    borderRadius: 14,
    boxShadow: '0 1px 3px rgba(15,23,42,0.04)',
  };

  const inputStyle = {
    width: '100%',
    height: 42,
    padding: '0 12px',
    border: `1px solid ${THEME.border}`,
    borderRadius: 9,
    outline: 'none',
    fontSize: 14,
    boxSizing: 'border-box',
    background: '#fff',
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: THEME.bg,
      padding: '28px 32px',
      fontFamily: 'Inter, system-ui, sans-serif',
    }}>
      <div style={{ maxWidth: 1400, margin: '0 auto' }}>

        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
          marginBottom: 24,
        }}>
          <div>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              marginBottom: 5,
            }}>
              <MdLocalBar size={25} color={THEME.primary} />
              <h2 style={{
                margin: 0,
                color: THEME.text,
                fontSize: 25,
                fontWeight: 800,
              }}>
                Bar Categories
              </h2>
            </div>
            <div style={{ color: THEME.muted, fontSize: 13 }}>
              Organise your bar products into independent categories
            </div>
          </div>

          <button
            onClick={openAdd}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              height: 42,
              padding: '0 18px',
              background: THEME.primary,
              color: '#fff',
              border: 'none',
              borderRadius: 9,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <MdAdd size={20} /> Add Category
          </button>
        </div>

        {/* Summary */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: 14,
          marginBottom: 22,
        }}>
          {[
            {
              label: 'Total Categories',
              value: categories.length,
              icon: <MdCategory size={23} />,
              color: '#0F766E',
              bg: '#CCFBF1',
            },
            {
              label: 'Active Categories',
              value: categories.filter(c => c.status === 'Active').length,
              icon: <MdLocalBar size={23} />,
              color: '#059669',
              bg: '#D1FAE5',
            },
            {
              label: 'Inactive Categories',
              value: categories.filter(c => c.status !== 'Active').length,
              icon: <MdCategory size={23} />,
              color: '#D97706',
              bg: '#FEF3C7',
            },
          ].map((item, index) => (
            <div key={index} style={{
              ...cardStyle,
              padding: 19,
              display: 'flex',
              alignItems: 'center',
              gap: 14,
            }}>
              <div style={{
                width: 46,
                height: 46,
                borderRadius: 12,
                background: item.bg,
                color: item.color,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                {item.icon}
              </div>
              <div>
                <div style={{ fontSize: 23, fontWeight: 800, color: THEME.text }}>
                  {item.value}
                </div>
                <div style={{ fontSize: 12, color: THEME.muted }}>
                  {item.label}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Category list */}
        <div style={{ ...cardStyle, overflow: 'hidden' }}>
          <div style={{
            padding: '17px 20px',
            borderBottom: `1px solid ${THEME.border}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, color: THEME.text }}>
                Category List
              </div>
              <div style={{ fontSize: 12, color: THEME.muted, marginTop: 3 }}>
                {filtered.length} categor{filtered.length === 1 ? 'y' : 'ies'} found
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <div style={{ position: 'relative' }}>
                <MdSearch style={{
                  position: 'absolute',
                  left: 11,
                  top: 11,
                  color: THEME.muted,
                  fontSize: 19,
                }} />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search categories..."
                  style={{ ...inputStyle, width: 250, paddingLeft: 37 }}
                />
              </div>

              <button
                onClick={loadCategories}
                title="Refresh"
                style={{
                  height: 42,
                  width: 42,
                  border: `1px solid ${THEME.border}`,
                  borderRadius: 9,
                  background: '#fff',
                  cursor: 'pointer',
                  color: THEME.muted,
                }}
              >
                <MdRefresh size={20} />
              </button>
            </div>
          </div>

          {loading ? (
            <div style={{ padding: 55, textAlign: 'center', color: THEME.muted }}>
              Loading bar categories...
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: '65px 20px', textAlign: 'center' }}>
              <MdCategory size={45} color="#CBD5E1" />
              <div style={{ fontWeight: 700, color: THEME.text, marginTop: 10 }}>
                {search ? 'No matching categories' : 'No bar categories yet'}
              </div>
              <div style={{ color: THEME.muted, fontSize: 13, marginTop: 5 }}>
                {search
                  ? 'Try another search term.'
                  : 'Create your first category to organise your bar products.'}
              </div>
              {!search && (
                <button
                  onClick={openAdd}
                  style={{
                    marginTop: 17,
                    border: 'none',
                    borderRadius: 8,
                    background: THEME.primary,
                    color: '#fff',
                    padding: '10px 16px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <MdAdd style={{ verticalAlign: 'middle' }} /> Create Category
                </button>
              )}
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{
                width: '100%',
                borderCollapse: 'collapse',
                minWidth: 650,
              }}>
                <thead>
                  <tr style={{ background: '#F8FAFC' }}>
                    {['Category', 'Description', 'Status', 'Created', 'Actions'].map((heading, index) => (
                      <th key={heading} style={{
                        padding: '14px 18px',
                        textAlign: index === 4 ? 'right' : 'left',
                        fontSize: 11,
                        color: THEME.muted,
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        letterSpacing: '.04em',
                        borderBottom: `1px solid ${THEME.border}`,
                      }}>
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(category => (
                    <tr key={category.id}>
                      <td style={{ padding: '15px 18px', borderBottom: `1px solid ${THEME.border}` }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                          <div style={{
                            width: 36,
                            height: 36,
                            borderRadius: 10,
                            background: `${category.color || THEME.primary}18`,
                            color: category.color || THEME.primary,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                            <MdCategory size={20} />
                          </div>
                          <span style={{ fontWeight: 700, color: THEME.text, fontSize: 14 }}>
                            {category.name}
                          </span>
                        </div>
                      </td>
                      <td style={{
                        padding: '15px 18px',
                        borderBottom: `1px solid ${THEME.border}`,
                        color: THEME.muted,
                        fontSize: 13,
                      }}>
                        {category.description || '—'}
                      </td>
                      <td style={{ padding: '15px 18px', borderBottom: `1px solid ${THEME.border}` }}>
                        <span style={{
                          display: 'inline-block',
                          borderRadius: 20,
                          padding: '5px 10px',
                          fontSize: 11,
                          fontWeight: 800,
                          background: category.status === 'Active' ? '#D1FAE5' : '#F1F5F9',
                          color: category.status === 'Active' ? '#047857' : '#64748B',
                        }}>
                          {category.status}
                        </span>
                      </td>
                      <td style={{
                        padding: '15px 18px',
                        borderBottom: `1px solid ${THEME.border}`,
                        fontSize: 12,
                        color: THEME.muted,
                      }}>
                        {category.created_at
                          ? new Date(category.created_at.replace(' ', 'T') + 'Z').toLocaleDateString()
                          : '—'}
                      </td>
                      <td style={{
                        padding: '15px 18px',
                        borderBottom: `1px solid ${THEME.border}`,
                        textAlign: 'right',
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 7 }}>
                          <button
                            onClick={() => openEdit(category)}
                            title="Edit category"
                            style={{
                              width: 34,
                              height: 34,
                              border: '1px solid #BFDBFE',
                              borderRadius: 8,
                              color: '#2563EB',
                              background: '#EFF6FF',
                              cursor: 'pointer',
                            }}
                          >
                            <MdEdit size={17} />
                          </button>
                          <button
                            onClick={() => deleteCategory(category)}
                            title="Delete category"
                            style={{
                              width: 34,
                              height: 34,
                              border: '1px solid #FECACA',
                              borderRadius: 8,
                              color: THEME.danger,
                              background: '#FEF2F2',
                              cursor: 'pointer',
                            }}
                          >
                            <MdDelete size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Modal */}
      {showForm && (
        <div
          onMouseDown={e => {
            if (e.target === e.currentTarget) closeForm();
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(15,23,42,.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
          }}
        >
          <form
            onSubmit={submit}
            style={{
              width: '100%',
              maxWidth: 480,
              background: '#fff',
              borderRadius: 16,
              boxShadow: '0 20px 60px rgba(0,0,0,.2)',
              overflow: 'hidden',
            }}
          >
            <div style={{
              padding: '19px 22px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: `1px solid ${THEME.border}`,
            }}>
              <div>
                <div style={{ fontSize: 17, fontWeight: 800, color: THEME.text }}>
                  {editing ? 'Edit Bar Category' : 'New Bar Category'}
                </div>
                <div style={{ color: THEME.muted, fontSize: 12, marginTop: 3 }}>
                  Enter the category details below
                </div>
              </div>
              <button
                type="button"
                onClick={closeForm}
                style={{
                  border: 'none',
                  background: '#F1F5F9',
                  borderRadius: 8,
                  width: 34,
                  height: 34,
                  cursor: 'pointer',
                  color: THEME.muted,
                }}
              >
                <MdClose size={20} />
              </button>
            </div>

            <div style={{ padding: 22 }}>
              <label style={labelStyle}>Category Name *</label>
              <input
                autoFocus
                required
                maxLength={100}
                value={form.name}
                onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Beers, Wines, Spirits"
                style={{ ...inputStyle, marginBottom: 17 }}
              />

              <label style={labelStyle}>Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                placeholder="Describe this category..."
                style={{
                  ...inputStyle,
                  height: 'auto',
                  padding: 12,
                  resize: 'vertical',
                  marginBottom: 17,
                }}
              />

              <label style={labelStyle}>Category Colour</label>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
                marginBottom: 19,
              }}>
                {COLORS.map(color => (
                  <button
                    type="button"
                    key={color}
                    onClick={() => setForm(p => ({ ...p, color }))}
                    title={color}
                    style={{
                      width: 29,
                      height: 29,
                      borderRadius: '50%',
                      border: form.color === color ? '3px solid #0F172A' : '2px solid #fff',
                      outline: form.color === color ? '1px solid #0F172A' : '1px solid #CBD5E1',
                      background: color,
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>

              {editing && (
                <>
                  <label style={labelStyle}>Status</label>
                  <select
                    value={form.status}
                    onChange={e => setForm(p => ({ ...p, status: e.target.value }))}
                    style={{ ...inputStyle, marginBottom: 18 }}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </>
              )}

              <div style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 9,
                paddingTop: 17,
                borderTop: `1px solid ${THEME.border}`,
              }}>
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  style={secondaryButton}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{
                    ...primaryButton,
                    opacity: saving ? .65 : 1,
                  }}
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Category'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {ConfirmDialog}
    </div>
  );
}

const labelStyle = {
  display: 'block',
  fontSize: 12,
  fontWeight: 700,
  color: '#475569',
  marginBottom: 7,
};

const primaryButton = {
  border: 'none',
  borderRadius: 8,
  padding: '11px 17px',
  background: '#0F766E',
  color: '#fff',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
};

const secondaryButton = {
  border: '1px solid #E2E8F0',
  borderRadius: 8,
  padding: '11px 17px',
  background: '#fff',
  color: '#475569',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
};
