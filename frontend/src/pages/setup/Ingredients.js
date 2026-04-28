import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdAdd, MdEdit, MdDelete, MdClose, MdSearch } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

const EMPTY = { name: '', category_id: '', unit: 'kg', location: 'store', reorder_level: '', opening_cost_price: '', opening_balance_store: '', opening_balance_kitchen: '', opening_balance_bar: '', status: 'Active' };
const UNITS = ['kg','g','L','ml','pcs','bottle','box','bag','bunch'];
const LOCATIONS = ['store','kitchen','bar'];

const inputStyle = { width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, outline: 'none', boxSizing: 'border-box' };
const labelStyle = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 };

const locationBadge = { store: { bg: '#dbeafe', color: '#1d4ed8' }, kitchen: { bg: '#dcfce7', color: '#15803d' }, bar: { bg: '#fef3c7', color: '#b45309' } };

export default function Ingredients() {
  const [rows, setRows]           = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch]       = useState('');
  const [filterLoc, setFilterLoc] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing]     = useState(null);
  const [form, setForm]           = useState(EMPTY);
  const [loading, setLoading]     = useState(false);

  const load = () => axios.get(`${API}/ingredients`).then(r => setRows(r.data)).catch(() => {});
  const loadCats = () => axios.get(`${API}/ingredient-categories`).then(r => setCategories(r.data)).catch(() => {});

  useEffect(() => { load(); loadCats(); }, []);

  const openAdd  = () => { setForm(EMPTY); setEditing(null); setShowModal(true); };
  const openEdit = (row) => {
    setForm({ name: row.name, category_id: row.category_id || '', unit: row.unit, location: row.location, reorder_level: row.reorder_level || '', opening_balance_store: '', opening_balance_kitchen: '', opening_balance_bar: '', status: row.status });
    setEditing(row.id); setShowModal(true);
  };

  const f = k => ({ value: form[k], onChange: e => setForm(p => ({ ...p, [k]: e.target.value })) });

  const save = async () => {
    if (!form.name.trim()) return;
    setLoading(true);
    try {
      const payload = { ...form, category_id: form.category_id || null };
      if (editing) await axios.put(`${API}/ingredients/${editing}`, payload);
      else         await axios.post(`${API}/ingredients`, payload);
      setShowModal(false);
      load();
    } catch (err) { alert(err.response?.data?.error || 'Error saving');
    } finally { setLoading(false); }
  };

  const remove = async (id, name) => {
    if (!window.confirm(`Delete "${name}"?`)) return;
    try { await axios.delete(`${API}/ingredients/${id}`); load(); }
    catch (err) { alert(err.response?.data?.error || 'Error deleting'); }
  };

  const filtered = rows.filter(r => {
    const matchSearch = r.name.toLowerCase().includes(search.toLowerCase());
    const matchLoc    = filterLoc ? r.location === filterLoc : true;
    return matchSearch && matchLoc;
  });

  const stockForLocation = (row) => {
    if (row.location === 'kitchen') return row.kitchen_stock;
    if (row.location === 'bar')     return row.bar_stock;
    return row.store_stock;
  };

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#1e293b' }}>Ingredients</h2>
        <button onClick={openAdd} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
          <MdAdd /> Add Ingredient
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 18 }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search ingredients..." style={{ ...inputStyle, paddingLeft: 36 }} />
        </div>
        <select value={filterLoc} onChange={e => setFilterLoc(e.target.value)} style={{ ...inputStyle, width: 160 }}>
          <option value="">All Locations</option>
          <option value="store">Store</option>
          <option value="kitchen">Kitchen</option>
          <option value="bar">Bar</option>
        </select>
      </div>

      {/* Table */}
      <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              {['Name','Category','Unit','Location','Avg Cost','Store Stock','Kitchen Stock','Bar Stock','Reorder Level','Status',''].map(h => (
                <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={10} style={{ padding: '32px 16px', textAlign: 'center', color: '#94a3b8', fontSize: 14 }}>No ingredients found</td></tr>
            )}
            {filtered.map(row => {
              const loc = locationBadge[row.location] || locationBadge.store;
              const lowStock = row.reorder_level > 0 && row.store_stock <= row.reorder_level;
              return (
                <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9', background: lowStock ? '#fff7ed' : 'transparent' }}>
                  <td style={{ padding: '12px 16px', fontWeight: 600, color: '#1e293b', fontSize: 14 }}>
                    {row.name}
                    {lowStock && <span style={{ marginLeft: 6, fontSize: 11, color: '#f97316', fontWeight: 600 }}>LOW</span>}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{row.category_name || '—'}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{row.unit}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ background: loc.bg, color: loc.color, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600, textTransform: 'capitalize' }}>{row.location}</span>
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>${(row.avg_cost || 0).toFixed(4)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{(row.store_stock || 0).toFixed(2)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{(row.kitchen_stock || 0).toFixed(2)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{(row.bar_stock || 0).toFixed(2)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{row.reorder_level || '—'}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ background: row.status === 'Active' ? '#dcfce7' : '#f1f5f9', color: row.status === 'Active' ? '#16a34a' : '#64748b', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>{row.status}</span>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button onClick={() => openEdit(row)} style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', fontSize: 18 }}><MdEdit /></button>
                      <button onClick={() => remove(row.id, row.name)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 18 }}><MdDelete /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#fff', borderRadius: 12, padding: 28, width: 520, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 17 }}>{editing ? 'Edit Ingredient' : 'Add Ingredient'}</h3>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={labelStyle}>Name *</label>
                <input autoFocus style={inputStyle} {...f('name')} placeholder="e.g. Fish, Chilli, Rum" />
              </div>
              <div>
                <label style={labelStyle}>Category</label>
                <select style={inputStyle} {...f('category_id')}>
                  <option value="">— None —</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Unit</label>
                <select style={inputStyle} {...f('unit')}>
                  {UNITS.map(u => <option key={u}>{u}</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Primary Location</label>
                <select style={inputStyle} {...f('location')}>
                  {LOCATIONS.map(l => <option key={l} value={l} style={{ textTransform: 'capitalize' }}>{l.charAt(0).toUpperCase()+l.slice(1)}</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Reorder Level</label>
                <input type="number" min="0" step="0.01" style={inputStyle} {...f('reorder_level')} placeholder="0" />
              </div>

              {!editing && (
                <>
                  <div style={{ gridColumn: '1/-1' }}>
                    <div style={{ height: 1, background: '#e2e8f0', margin: '4px 0 8px' }} />
                    <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#374151' }}>Opening Cost & Balance</p>
                    <p style={{ margin: '2px 0 0', fontSize: 12, color: '#94a3b8' }}>Current cost price and stock on hand before the system starts</p>
                  </div>
                  <div style={{ gridColumn: '1/-1' }}>
                    <label style={labelStyle}>Opening Cost Price (per unit) *</label>
                    <input type="number" min="0" step="0.0001" style={inputStyle} {...f('opening_cost_price')} placeholder="e.g. 3.00" />
                    <p style={{ margin: '4px 0 0', fontSize: 11, color: '#94a3b8' }}>This becomes the initial average cost. Updated automatically by GRN.</p>
                  </div>
                  <div>
                    <label style={labelStyle}>Store Opening Balance</label>
                    <input type="number" min="0" step="0.01" style={inputStyle} {...f('opening_balance_store')} placeholder="0" />
                  </div>
                  <div>
                    <label style={labelStyle}>Kitchen Opening Balance</label>
                    <input type="number" min="0" step="0.01" style={inputStyle} {...f('opening_balance_kitchen')} placeholder="0" />
                  </div>
                  <div>
                    <label style={labelStyle}>Bar Opening Balance</label>
                    <input type="number" min="0" step="0.01" style={inputStyle} {...f('opening_balance_bar')} placeholder="0" />
                  </div>
                </>
              )}

              {editing && (
                <div>
                  <label style={labelStyle}>Status</label>
                  <select style={inputStyle} {...f('status')}>
                    <option>Active</option>
                    <option>Inactive</option>
                  </select>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
              <button onClick={save} disabled={loading} style={{ flex: 1, padding: '11px', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
                {loading ? 'Saving...' : editing ? 'Update' : 'Add Ingredient'}
              </button>
              <button onClick={() => setShowModal(false)} style={{ padding: '11px 20px', background: '#f1f5f9', color: '#374151', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
