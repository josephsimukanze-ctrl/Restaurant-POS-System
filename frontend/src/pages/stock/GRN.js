import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdAdd, MdDelete, MdClose, MdSave, MdExpandMore, MdExpandLess } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

const inputStyle = { width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 7, fontSize: 13, outline: 'none', boxSizing: 'border-box' };
const labelStyle = { fontSize: 11, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 3 };

const EMPTY_FORM = { supplier_id: '', date: new Date().toISOString().slice(0, 10), payment_type: 'cash', notes: '' };

function GRNForm({ suppliers, ingredients, onSaved, onCancel }) {
  const [form, setForm]   = useState(EMPTY_FORM);
  const [items, setItems] = useState([{ ingredient_id: '', qty: '', unit_cost: '', total_cost: '' }]);
  const [saving, setSaving] = useState(false);

  const f = k => ({ value: form[k], onChange: e => setForm(p => ({ ...p, [k]: e.target.value })) });

  const updateItem = (i, k, v) => {
    setItems(prev => prev.map((row, idx) => {
      if (idx !== i) return row;
      const updated = { ...row, [k]: v };
      if (k === 'qty' || k === 'unit_cost') {
        const qty  = parseFloat(k === 'qty' ? v : row.qty) || 0;
        const cost = parseFloat(k === 'unit_cost' ? v : row.unit_cost) || 0;
        updated.total_cost = (qty * cost).toFixed(2);
      }
      return updated;
    }));
  };

  const addRow    = () => setItems(p => [...p, { ingredient_id: '', qty: '', unit_cost: '', total_cost: '' }]);
  const removeRow = i  => setItems(p => p.filter((_, idx) => idx !== i));

  const grandTotal = items.reduce((s, r) => s + parseFloat(r.total_cost || 0), 0);

  const save = async () => {
    const validItems = items.filter(r => r.ingredient_id && r.qty && r.unit_cost);
    if (validItems.length === 0) { alert('Add at least one item'); return; }
    setSaving(true);
    try {
      await axios.post(`${API}/grn`, { ...form, items: validItems });
      onSaved();
    } catch (err) { alert(err.response?.data?.error || 'Error saving GRN');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ background: '#fff', borderRadius: 12, padding: 24, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>New GRN</h3>
        <button onClick={onCancel} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
      </div>

      {/* Header fields */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginBottom: 20 }}>
        <div>
          <label style={labelStyle}>Supplier</label>
          <select style={inputStyle} {...f('supplier_id')}>
            <option value="">— Select supplier —</option>
            {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label style={labelStyle}>Date *</label>
          <input type="date" style={inputStyle} {...f('date')} />
        </div>
        <div>
          <label style={labelStyle}>Payment Type</label>
          <select style={inputStyle} {...f('payment_type')}>
            <option value="cash">Cash</option>
            <option value="credit">Credit (AP)</option>
          </select>
        </div>
        <div>
          <label style={labelStyle}>Notes</label>
          <input style={inputStyle} {...f('notes')} placeholder="Optional" />
        </div>
      </div>

      {/* Items table */}
      <div style={{ marginBottom: 16 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              {['Ingredient *', 'Qty *', 'Unit Cost ($) *', 'Total Cost ($)', ''].map(h => (
                <th key={h} style={{ padding: '8px 10px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((row, i) => (
              <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '6px 4px' }}>
                  <select value={row.ingredient_id} onChange={e => updateItem(i, 'ingredient_id', e.target.value)} style={{ ...inputStyle, minWidth: 160 }}>
                    <option value="">— Select —</option>
                    {ingredients.map(ing => <option key={ing.id} value={ing.id}>{ing.name} ({ing.unit})</option>)}
                  </select>
                </td>
                <td style={{ padding: '6px 4px' }}>
                  <input type="number" min="0" step="0.001" value={row.qty} onChange={e => updateItem(i, 'qty', e.target.value)} placeholder="0" style={{ ...inputStyle, width: 90 }} />
                </td>
                <td style={{ padding: '6px 4px' }}>
                  <input type="number" min="0" step="0.0001" value={row.unit_cost} onChange={e => updateItem(i, 'unit_cost', e.target.value)} placeholder="0.00" style={{ ...inputStyle, width: 110 }} />
                </td>
                <td style={{ padding: '6px 10px', fontWeight: 700, color: '#1e293b', fontSize: 14 }}>
                  ${parseFloat(row.total_cost || 0).toFixed(2)}
                </td>
                <td style={{ padding: '6px 4px' }}>
                  <button onClick={() => removeRow(i)} disabled={items.length === 1} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 18 }}><MdDelete /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button onClick={addRow} style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 5, background: '#f1f5f9', border: 'none', borderRadius: 7, padding: '7px 14px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>
          <MdAdd /> Add Row
        </button>
      </div>

      {/* Grand total + actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
        <div>
          <span style={{ fontSize: 13, color: '#64748b' }}>Grand Total: </span>
          <span style={{ fontSize: 20, fontWeight: 800, color: '#1e293b' }}>${grandTotal.toFixed(2)}</span>
          {form.payment_type === 'credit' && <span style={{ marginLeft: 10, fontSize: 12, color: '#f97316', fontWeight: 600 }}>→ Will create AP entry</span>}
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onCancel} style={{ padding: '10px 20px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>Cancel</button>
          <button onClick={save} disabled={saving} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 20px', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
            <MdSave /> {saving ? 'Saving...' : 'Post GRN'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function GRN() {
  const [grns, setGrns]         = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [loading, setLoading]   = useState(true);

  const loadGrns = () => {
    setLoading(true);
    axios.get(`${API}/grn`).then(r => setGrns(r.data)).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => {
    loadGrns();
    axios.get(`${API}/suppliers`).then(r => setSuppliers(r.data)).catch(() => {});
    axios.get(`${API}/ingredients`).then(r => setIngredients(r.data)).catch(() => {});
  }, []);

  const [details, setDetails] = useState({});
  const toggleExpand = async (id) => {
    if (expanded === id) { setExpanded(null); return; }
    setExpanded(id);
    if (!details[id]) {
      const r = await axios.get(`${API}/grn/${id}`).catch(() => ({ data: null }));
      if (r.data) setDetails(p => ({ ...p, [id]: r.data }));
    }
  };

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#1e293b' }}>Goods Received Notes (GRN)</h2>
        {!showForm && (
          <button onClick={() => setShowForm(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
            <MdAdd /> New GRN
          </button>
        )}
      </div>

      {showForm && (
        <GRNForm
          suppliers={suppliers}
          ingredients={ingredients}
          onSaved={() => { setShowForm(false); loadGrns(); }}
          onCancel={() => setShowForm(false)}
        />
      )}

      {/* GRN list */}
      <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        {loading && <div style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>Loading...</div>}
        {!loading && grns.length === 0 && <div style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No GRNs yet</div>}
        {grns.map((grn, idx) => {
          const isOpen = expanded === grn.id;
          const det    = details[grn.id];
          return (
            <div key={grn.id} style={{ borderBottom: idx < grns.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
              {/* Summary row */}
              <div style={{ display: 'flex', alignItems: 'center', padding: '14px 20px', gap: 16, cursor: 'pointer' }} onClick={() => toggleExpand(grn.id)}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: '#1e293b' }}>{grn.grn_number}</div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{grn.supplier_name || 'No supplier'} · {grn.date}</div>
                </div>
                <span style={{ background: grn.payment_type === 'credit' ? '#fef3c7' : '#dcfce7', color: grn.payment_type === 'credit' ? '#b45309' : '#15803d', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600, textTransform: 'capitalize' }}>
                  {grn.payment_type}
                </span>
                <div style={{ fontWeight: 800, fontSize: 16, color: '#1e293b', minWidth: 90, textAlign: 'right' }}>
                  ${parseFloat(grn.total_amount || 0).toFixed(2)}
                </div>
                <button style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 22 }}>
                  {isOpen ? <MdExpandLess /> : <MdExpandMore />}
                </button>
              </div>

              {/* Expanded items */}
              {isOpen && (
                <div style={{ padding: '0 20px 16px', background: '#fafafa', borderTop: '1px solid #f1f5f9' }}>
                  {!det && <div style={{ padding: '16px 0', color: '#94a3b8', fontSize: 13 }}>Loading items...</div>}
                  {det && (
                    <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 12 }}>
                      <thead>
                        <tr>
                          {['Ingredient', 'Unit', 'Qty', 'Unit Cost', 'Total Cost'].map(h => (
                            <th key={h} style={{ padding: '8px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {(det.items || []).map(item => (
                          <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '8px 12px', fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{item.ingredient_name}</td>
                            <td style={{ padding: '8px 12px', fontSize: 13, color: '#64748b' }}>{item.unit}</td>
                            <td style={{ padding: '8px 12px', fontSize: 13, color: '#374151' }}>{parseFloat(item.qty).toFixed(3)}</td>
                            <td style={{ padding: '8px 12px', fontSize: 13, color: '#374151' }}>${parseFloat(item.unit_cost).toFixed(4)}</td>
                            <td style={{ padding: '8px 12px', fontSize: 13, fontWeight: 700, color: '#1e293b' }}>${parseFloat(item.total_cost).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {det?.notes && <div style={{ marginTop: 10, fontSize: 13, color: '#64748b' }}>Notes: {det.notes}</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
