import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdAdd, MdDelete, MdEdit, MdClose, MdSave, MdExpandMore, MdExpandLess, MdPayment, MdPrint } from 'react-icons/md';
import { useLanguage } from '../../context/LanguageContext';
import { openPrint, a4, header, footer } from '../../utils/print';
import toast from '../../utils/toast';
import useConfirm from '../../hooks/useConfirm';

const API = process.env.REACT_APP_API_URL || '/api';

const inputStyle = { width: '100%', padding: '8px 10px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none', boxSizing: 'border-box' };
const labelStyle = { fontSize: 11, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 3 };

const today = () => new Date().toISOString().slice(0, 10);
const EMPTY_FORM = { supplier_id: '', date: today(), notes: '' };

const AP_STATUS_STYLE = {
  'Not Paid':       { bg: '#fee2e2', color: '#dc2626' },
  'Partially Paid': { bg: '#fef3c7', color: '#b45309' },
  'Paid':           { bg: '#dcfce7', color: '#15803d' },
};

function GRNForm({ suppliers: initialSuppliers, ingredients, onSaved, onCancel }) {
  const { t } = useLanguage();
  const [form, setForm]         = useState(EMPTY_FORM);
  const [items, setItems]       = useState([{ ingredient_id: '', qty: '', unit_cost: '', total_cost: '' }]);
  const [saving, setSaving]     = useState(false);
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [addingSupplier, setAddingSupplier] = useState(false);
  const [newSupName, setNewSupName]         = useState('');
  const [newSupPhone, setNewSupPhone]       = useState('');
  const [savingSup, setSavingSup]           = useState(false);

  const quickAddSupplier = async () => {
    if (!newSupName.trim()) return;
    setSavingSup(true);
    try {
      const r = await axios.post(`${API}/suppliers`, { name: newSupName.trim(), phone: newSupPhone.trim(), status: 'Active' });
      const updated = await axios.get(`${API}/suppliers`);
      setSuppliers(updated.data);
      setForm(p => ({ ...p, supplier_id: String(r.data.id) }));
      setAddingSupplier(false);
      setNewSupName(''); setNewSupPhone('');
      toast.success('Supplier added');
    } catch (err) { toast.error(err.response?.data?.error || 'Error');
    } finally { setSavingSup(false); }
  };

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
    if (validItems.length === 0) { toast.warning('Add at least one item'); return; }
    setSaving(true);
    try {
      await axios.post(`${API}/grn`, { ...form, items: validItems });
      onSaved();
    } catch (err) { toast.error(err.response?.data?.error || 'Error saving GRN');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ background: '#fff', borderRadius: 14, padding: 24, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 16, color: '#0d1b4b' }}>{t('New GRN')}</h3>
        <button onClick={onCancel} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginBottom: 20 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 }}>
            <label style={{ ...labelStyle, marginBottom: 0 }}>{t('Supplier')}</label>
            <button type="button" onClick={() => setAddingSupplier(p => !p)}
              style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: 11, fontWeight: 700, cursor: 'pointer', padding: 0 }}>
              {addingSupplier ? t('Cancel') : t('+ New')}
            </button>
          </div>
          {addingSupplier ? (
            <div style={{ display: 'flex', gap: 6 }}>
              <input value={newSupName} onChange={e => setNewSupName(e.target.value)} placeholder="Name *" style={{ ...inputStyle, flex: 2 }} autoFocus />
              <input value={newSupPhone} onChange={e => setNewSupPhone(e.target.value)} placeholder="Phone" style={{ ...inputStyle, flex: 1 }} />
              <button onClick={quickAddSupplier} disabled={savingSup || !newSupName.trim()} style={{ padding: '0 10px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                {savingSup ? '...' : 'Add'}
              </button>
            </div>
          ) : (
            <select style={inputStyle} {...f('supplier_id')}>
              <option value="">{t('— Select supplier —')}</option>
              {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
        </div>
        <div><label style={labelStyle}>Date *</label><input type="date" style={inputStyle} {...f('date')} /></div>
        <div><label style={labelStyle}>Notes</label><input style={inputStyle} {...f('notes')} placeholder="Optional" /></div>
      </div>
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
                <td style={{ padding: '6px 4px' }}><input type="number" min="0" step="0.001" value={row.qty} onChange={e => updateItem(i, 'qty', e.target.value)} placeholder="0" style={{ ...inputStyle, width: 90 }} /></td>
                <td style={{ padding: '6px 4px' }}><input type="number" min="0" step="0.0001" value={row.unit_cost} onChange={e => updateItem(i, 'unit_cost', e.target.value)} placeholder="0.00" style={{ ...inputStyle, width: 110 }} /></td>
                <td style={{ padding: '6px 10px', fontWeight: 700, color: '#0d1b4b', fontSize: 14 }}>${parseFloat(row.total_cost || 0).toFixed(2)}</td>
                <td style={{ padding: '6px 4px' }}><button onClick={() => removeRow(i)} disabled={items.length === 1} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 18 }}><MdDelete /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <button onClick={addRow} style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 5, background: '#f1f5f9', border: 'none', borderRadius: 7, padding: '7px 14px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>
          <MdAdd /> Add Row
        </button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
        <div>
          <span style={{ fontSize: 13, color: '#64748b' }}>Grand Total: </span>
          <span style={{ fontSize: 20, fontWeight: 800, color: '#0d1b4b' }}>${grandTotal.toFixed(2)}</span>
          <span style={{ marginLeft: 10, fontSize: 12, color: '#f97316', fontWeight: 600 }}>→ AP entry will be created</span>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onCancel} style={{ padding: '10px 20px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>Cancel</button>
          <button onClick={save} disabled={saving} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 20px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
            <MdSave /> {saving ? 'Saving...' : 'Post GRN'}
          </button>
        </div>
      </div>
    </div>
  );
}

function EditModal({ grn, suppliers, ingredients, onSaved, onCancel }) {
  const [form, setForm]   = useState({ supplier_id: grn.supplier_id || '', date: grn.date, notes: grn.notes || '' });
  const [items, setItems] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios.get(`${API}/grn/${grn.id}`).then(r => {
      setItems((r.data.items || []).map(i => ({ ingredient_id: String(i.ingredient_id), qty: String(i.qty), unit_cost: String(i.unit_cost), total_cost: (parseFloat(i.qty)*parseFloat(i.unit_cost)).toFixed(2) })));
    }).catch(() => {});
  }, []); // eslint-disable-line

  const f = k => ({ value: form[k], onChange: e => setForm(p => ({ ...p, [k]: e.target.value })) });

  const updateItem = (i, k, v) => setItems(prev => prev.map((row, idx) => {
    if (idx !== i) return row;
    const upd = { ...row, [k]: v };
    if (k === 'qty' || k === 'unit_cost') {
      const q = parseFloat(k==='qty'?v:row.qty)||0, c = parseFloat(k==='unit_cost'?v:row.unit_cost)||0;
      upd.total_cost = (q*c).toFixed(2);
    }
    return upd;
  }));

  const addRow    = () => setItems(p => [...p, { ingredient_id: '', qty: '', unit_cost: '', total_cost: '' }]);
  const removeRow = i  => setItems(p => p.filter((_, idx) => idx !== i));
  const grandTotal = items.reduce((s, r) => s + parseFloat(r.total_cost || 0), 0);

  const save = async () => {
    const validItems = items.filter(r => r.ingredient_id && r.qty && r.unit_cost);
    if (validItems.length === 0) { toast.warning('At least one item required'); return; }
    setSaving(true);
    try {
      await axios.put(`${API}/grn/${grn.id}`, { ...form, items: validItems });
      toast.success('GRN updated');
      onSaved();
    } catch (err) { toast.error(err.response?.data?.error || 'Error');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: '100%', maxWidth: 680, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(0,0,0,0.22)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, color: '#0d1b4b' }}>Edit {grn.grn_number}</h3>
          <button onClick={onCancel} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
        </div>

        {/* Header */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px,1fr))', gap: 14, marginBottom: 20 }}>
          <div><label style={labelStyle}>Supplier</label>
            <select style={inputStyle} {...f('supplier_id')}>
              <option value="">— No supplier —</option>
              {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div><label style={labelStyle}>Date *</label><input type="date" style={inputStyle} {...f('date')} /></div>
          <div><label style={labelStyle}>Notes</label><input style={inputStyle} {...f('notes')} placeholder="Optional" /></div>
        </div>

        {/* Items */}
        <>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#0d1b4b', marginBottom: 10 }}>Items</div>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 10 }}>
            <thead><tr style={{ background: '#f8fafc' }}>
              {['Ingredient *','Qty *','Unit Cost *','Total',''].map(h => (
                <th key={h} style={{ padding: '7px 8px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {items.map((row, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '5px 4px' }}>
                    <select value={row.ingredient_id} onChange={e => updateItem(i,'ingredient_id',e.target.value)} style={{ ...inputStyle, minWidth: 150 }}>
                      <option value="">— Select —</option>
                      {ingredients.map(ing => <option key={ing.id} value={ing.id}>{ing.name} ({ing.unit})</option>)}
                    </select>
                  </td>
                  <td style={{ padding: '5px 4px' }}><input type="number" min="0" step="0.001" value={row.qty} onChange={e => updateItem(i,'qty',e.target.value)} style={{ ...inputStyle, width: 80 }} /></td>
                  <td style={{ padding: '5px 4px' }}><input type="number" min="0" step="0.0001" value={row.unit_cost} onChange={e => updateItem(i,'unit_cost',e.target.value)} style={{ ...inputStyle, width: 90 }} /></td>
                  <td style={{ padding: '5px 10px', fontWeight: 700, fontSize: 13 }}>${parseFloat(row.total_cost||0).toFixed(2)}</td>
                  <td><button onClick={() => removeRow(i)} disabled={items.length===1} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 17 }}><MdDelete /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <button onClick={addRow} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#f1f5f9', border: 'none', borderRadius: 7, padding: '7px 14px', fontSize: 13, cursor: 'pointer' }}>
              <MdAdd /> Add Row
            </button>
            <span style={{ fontWeight: 800, color: '#0d1b4b' }}>Total: ${grandTotal.toFixed(2)}</span>
          </div>
        </>

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={save} disabled={saving} style={{ flex: 1, padding: '11px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
            {saving ? 'Saving...' : 'Update GRN'}
          </button>
          <button onClick={onCancel} style={{ padding: '11px 20px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

function PayModal({ grn, onPaid, onCancel }) {
  const [amount, setAmount] = useState(parseFloat(grn.balance_on_grn || grn.total_amount).toFixed(2));
  const [date, setDate]     = useState(today());
  const [notes, setNotes]   = useState('');
  const [saving, setSaving] = useState(false);
  const balance = parseFloat(grn.balance_on_grn ?? grn.total_amount ?? 0);

  const save = async () => {
    setSaving(true);
    try {
      await axios.post(`${API}/grn/${grn.id}/pay`, { amount: parseFloat(amount), payment_date: date, notes });
      onPaid();
    } catch (err) { toast.error(err.response?.data?.error || 'Error');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: 400, boxShadow: '0 24px 64px rgba(0,0,0,0.22)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, color: '#0d1b4b' }}>Pay GRN — {grn.grn_number}</h3>
          <button onClick={onCancel} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
        </div>
        <div style={{ background: '#f8fafc', borderRadius: 8, padding: '12px 16px', marginBottom: 20 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#0d1b4b' }}>{grn.supplier_name || 'No supplier'}</div>
          <div style={{ display: 'flex', gap: 24, marginTop: 8 }}>
            <div><div style={{ fontSize: 11, color: '#94a3b8' }}>Total</div><div style={{ fontWeight: 700 }}>${parseFloat(grn.total_amount).toFixed(2)}</div></div>
            <div><div style={{ fontSize: 11, color: '#94a3b8' }}>Paid</div><div style={{ fontWeight: 700, color: '#15803d' }}>${parseFloat(grn.amount_paid_on_grn || 0).toFixed(2)}</div></div>
            <div><div style={{ fontSize: 11, color: '#94a3b8' }}>Balance</div><div style={{ fontWeight: 700, color: '#dc2626' }}>${balance.toFixed(2)}</div></div>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div><label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>Amount *</label>
            <input type="number" min="0" step="0.01" max={balance} value={amount} onChange={e => setAmount(e.target.value)} style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' }} />
          </div>
          <div><label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>Payment Date *</label>
            <input type="date" value={date} onChange={e => setDate(e.target.value)} style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' }} />
          </div>
          <div><label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>Notes</label>
            <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional" style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' }} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
          <button onClick={save} disabled={saving} style={{ flex: 1, padding: '11px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
            {saving ? 'Paying...' : 'Confirm Payment'}
          </button>
          <button onClick={onCancel} style={{ padding: '11px 20px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

export default function GRN() {
  const { t } = useLanguage();
  const [grns, setGrns]           = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [showForm, setShowForm]   = useState(false);
  const [expanded, setExpanded]   = useState(null);
  const [payModal, setPayModal]   = useState(null);
  const [editModal, setEditModal] = useState(null);
  const [details, setDetails]     = useState({});
  const [loading, setLoading]     = useState(true);
  const [fromDate, setFromDate]   = useState(today());
  const [toDate, setToDate]       = useState(today());
  const { confirm, ConfirmDialog } = useConfirm();

  const loadGrns = (from = fromDate, to = toDate) => {
    setLoading(true);
    axios.get(`${API}/grn?from=${from}&to=${to}`).then(r => setGrns(r.data)).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => {
    loadGrns();
    axios.get(`${API}/suppliers`).then(r => setSuppliers(r.data)).catch(() => {});
    axios.get(`${API}/ingredients`).then(r => setIngredients(r.data)).catch(() => {});
  }, []); // eslint-disable-line

  const handleDateChange = (field, val) => {
    const next = { from: fromDate, to: toDate, [field]: val };
    if (field === 'from') setFromDate(val);
    else setToDate(val);
    loadGrns(next.from, next.to);
  };

  const toggleExpand = async (id) => {
    if (expanded === id) { setExpanded(null); return; }
    setExpanded(id);
    if (!details[id]) {
      const r = await axios.get(`${API}/grn/${id}`).catch(() => ({ data: null }));
      if (r.data) setDetails(p => ({ ...p, [id]: r.data }));
    }
  };

  const deleteGrn = async (grn) => {
    if (!await confirm(`Delete ${grn.grn_number}? This will reverse all stock movements.`, { confirmText: 'Delete', danger: true })) return;
    try {
      await axios.delete(`${API}/grn/${grn.id}`);
      toast.success('GRN deleted');
      setDetails(p => { const n = { ...p }; delete n[grn.id]; return n; });
      loadGrns();
    } catch (err) { toast.error(err.response?.data?.error || 'Error deleting'); }
  };

  const dateInputStyle = { padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none', cursor: 'pointer' };

  const printSingleGRN = async (grn) => {
    const fmt = v => parseFloat(v||0).toFixed(2);
    const det = details[grn.id] || (await axios.get(`${API}/grn/${grn.id}`).then(r => { setDetails(p=>({...p,[grn.id]:r.data})); return r.data; }).catch(()=>null));
    if (!det) return;
    const itemRows = (det.items||[]).map((item,i)=>`
      <tr style="${i%2===1?'background:#fafafa':''}">
        <td style="padding:7px 10px;font-weight:600">${item.ingredient_name}</td>
        <td style="padding:7px 10px">${item.unit}</td>
        <td style="padding:7px 10px;text-align:right">${parseFloat(item.qty).toFixed(3)}</td>
        <td style="padding:7px 10px;text-align:right">$${fmt(item.unit_cost)}</td>
        <td style="padding:7px 10px;text-align:right;font-weight:700">$${fmt(item.total_cost)}</td>
      </tr>`).join('');
    const sigs = [['Prepared By',''],['Checked By',''],['Received By','']].map(([l,n])=>`
      <div style="text-align:center">
        <div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:4px">${l}</div>
        <div style="min-height:16px;font-size:11px;font-weight:600;margin-bottom:4px">${n}</div>
        <div style="height:30px;border-bottom:1.5px solid #000;margin-bottom:3px"></div>
        <div style="font-size:9px;text-align:center">Name / Signature / Date</div>
      </div>`).join('');
    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header(grn.grn_number, 'Goods Received Note', grn.date)}
      <div class="stats" style="grid-template-columns:repeat(3,1fr)">
        <div class="stat"><div class="stat-lbl">Supplier</div><div class="stat-val" style="font-size:13px">${grn.supplier_name||'—'}</div></div>
        <div class="stat"><div class="stat-lbl">Date</div><div class="stat-val" style="font-size:13px">${grn.date}</div></div>
        <div class="stat"><div class="stat-lbl">Total Amount</div><div class="stat-val">$${fmt(grn.total_amount)}</div></div>
      </div>
      ${det.notes?`<div style="margin-bottom:12px;font-size:12px;color:#64748b">Notes: ${det.notes}</div>`:''}
      <table style="margin-bottom:20px"><thead><tr><th>Ingredient</th><th>Unit</th><th style="text-align:right">Qty</th><th style="text-align:right">Unit Cost</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>${itemRows}</tbody>
      <tfoot><tr class="tot"><td colspan="4" style="text-align:right">Grand Total</td><td style="text-align:right">$${fmt(grn.total_amount)}</td></tr></tfoot>
      </table>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:24px;margin-top:28px">${sigs}</div>
      ${footer()}</body></html>`);
  };

  const printListGRN = async () => {
    const fmt = v => parseFloat(v||0).toFixed(2);
    const total = grns.reduce((s,g)=>s+parseFloat(g.total_amount||0),0);
    // Load items for all GRNs
    const allDetails = await Promise.all(grns.map(g =>
      details[g.id] ? Promise.resolve(details[g.id]) : axios.get(`${API}/grn/${g.id}`).then(r=>r.data).catch(()=>({items:[]}))
    ));
    const detMap = {};
    grns.forEach((g,i) => { detMap[g.id] = allDetails[i]; });

    const grnBlocks = grns.map((g,gi)=>{
      const det = detMap[g.id] || { items: [] };
      const apSt = {'Not Paid':'#dc2626','Partially Paid':'#b45309','Paid':'#16a34a'}[g.payment_status]||'#dc2626';
      const itemRows = (det.items||[]).map((item,i)=>`
        <tr style="background:${i%2===1?'#fafafa':'#fff'}">
          <td style="padding:5px 10px 5px 20px;color:#374151">${item.ingredient_name}</td>
          <td style="padding:5px 10px">${item.unit}</td>
          <td style="padding:5px 10px;text-align:right">${parseFloat(item.qty).toFixed(3)}</td>
          <td style="padding:5px 10px;text-align:right">$${fmt(item.unit_cost)}</td>
          <td style="padding:5px 10px;text-align:right;font-weight:600">$${fmt(item.total_cost)}</td>
        </tr>`).join('');
      return `
        <tr style="background:#f0f0f0;border-top:2px solid #0d1b4b">
          <td style="padding:8px 10px;font-weight:800;font-size:13px" colspan="2">${g.grn_number} — ${g.supplier_name||'—'}</td>
          <td style="padding:8px 10px;color:#64748b">${g.date}</td>
          <td style="padding:8px 10px;text-align:right;font-weight:700;color:${apSt}">${g.payment_status||'—'}</td>
          <td style="padding:8px 10px;text-align:right;font-weight:800">$${fmt(g.total_amount)}</td>
        </tr>
        ${itemRows}`;
    }).join('');

    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}
      table{font-size:11px}</style></head><body>
      ${header('GRN List — Full Detail', 'Stock', `${fromDate} — ${toDate}`)}
      <div class="stats" style="grid-template-columns:repeat(2,1fr)">
        <div class="stat"><div class="stat-lbl">Total GRNs</div><div class="stat-val">${grns.length}</div></div>
        <div class="stat"><div class="stat-lbl">Total Value</div><div class="stat-val" style="color:#0d1b4b">$${fmt(total)}</div></div>
      </div>
      <table><thead><tr><th colspan="2">GRN / Supplier</th><th>Date</th><th>AP Status</th><th style="text-align:right">Total</th></tr>
      <tr style="background:#e8edf5"><td colspan="2" style="padding:4px 10px;font-size:10px;color:#64748b">Ingredient</td><td style="padding:4px 10px;font-size:10px;color:#64748b">Unit</td><td style="padding:4px 10px;text-align:right;font-size:10px;color:#64748b">Qty</td><td style="padding:4px 10px;text-align:right;font-size:10px;color:#64748b">Total Cost</td></tr>
      </thead><tbody>${grnBlocks}</tbody>
      <tfoot><tr class="tot"><td colspan="4">Total · ${grns.length} GRNs</td><td style="text-align:right">$${fmt(total)}</td></tr></tfoot>
      </table>${footer()}</body></html>`);
  };

  return (
    <div style={{ padding: 32 }}>
      {ConfirmDialog}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#0d1b4b' }}>{t('Goods Received Notes (GRN)')}</h2>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={printListGRN} disabled={grns.length===0} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
            <MdPrint /> {t('Print List')}
          </button>
          {!showForm && (
            <button onClick={() => setShowForm(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
              <MdAdd /> {t('New GRN')}
            </button>
          )}
        </div>
      </div>

      {/* Date filter */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20, background: '#fff', padding: '12px 16px', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>{t('Date:')}</span>
        <input type="date" value={fromDate} onChange={e => handleDateChange('from', e.target.value)} style={dateInputStyle} />
        <span style={{ color: '#94a3b8' }}>to</span>
        <input type="date" value={toDate} onChange={e => handleDateChange('to', e.target.value)} style={dateInputStyle} />
        <button onClick={() => { setFromDate(today()); setToDate(today()); loadGrns(today(), today()); }}
          style={{ padding: '8px 14px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
          Today
        </button>
      </div>

      {showForm && (
        <GRNForm suppliers={suppliers} ingredients={ingredients}
          onSaved={() => { setShowForm(false); loadGrns(); }}
          onCancel={() => setShowForm(false)}
        />
      )}

      {/* GRN list */}
      <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        {loading && <div style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>Loading...</div>}
        {!loading && grns.length === 0 && <div style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('No GRNs for selected date range')}</div>}
        {grns.map((grn, idx) => {
          const isOpen = expanded === grn.id;
          const det    = details[grn.id];
          const apSt   = AP_STATUS_STYLE[grn.payment_status] || AP_STATUS_STYLE['Not Paid'];
          const isPaid = grn.payment_status === 'Paid';
          return (
            <div key={grn.id} style={{ borderBottom: idx < grns.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
              <div style={{ display: 'flex', alignItems: 'center', padding: '14px 20px', gap: 12 }}>
                <div style={{ flex: 1, cursor: 'pointer' }} onClick={() => toggleExpand(grn.id)}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: '#0d1b4b' }}>{grn.grn_number}</div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{grn.supplier_name || 'No supplier'} · {grn.date}</div>
                </div>

                {grn.supplier_id && (
                  <span style={{ background: apSt.bg, color: apSt.color, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700 }}>
                    {grn.payment_status}
                  </span>
                )}
                {grn.supplier_id && !isPaid && (
                  <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 600 }}>{t('Balance')}: ${parseFloat(grn.balance_on_grn || 0).toFixed(2)}</span>
                )}
                <div style={{ fontWeight: 800, fontSize: 16, color: '#0d1b4b', minWidth: 90, textAlign: 'right' }}>
                  ${parseFloat(grn.total_amount || 0).toFixed(2)}
                </div>

                {grn.supplier_id && !isPaid && (
                  <button onClick={e => { e.stopPropagation(); setPayModal(grn); }}
                    style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 7, padding: '7px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                    <MdPayment size={15} /> {t('Pay')}
                  </button>
                )}

                <button onClick={e => { e.stopPropagation(); printSingleGRN(grn); }}
                  title="Print this GRN"
                  style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 17, padding: 4 }}>
                  <MdPrint />
                </button>
                <button onClick={e => { e.stopPropagation(); setEditModal(grn); }}
                  style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', fontSize: 18, padding: 4 }}>
                  <MdEdit />
                </button>
                <button onClick={e => { e.stopPropagation(); deleteGrn(grn); }}
                  style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 18, padding: 4 }}>
                  <MdDelete />
                </button>
                <button onClick={() => toggleExpand(grn.id)} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 22 }}>
                  {isOpen ? <MdExpandLess /> : <MdExpandMore />}
                </button>
              </div>

              {isOpen && (
                <div style={{ padding: '0 20px 16px', background: '#fafafa', borderTop: '1px solid #f1f5f9' }}>
                  {!det && <div style={{ padding: '16px 0', color: '#94a3b8', fontSize: 13 }}>Loading items...</div>}
                  {det && (
                    <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 12 }}>
                      <thead>
                        <tr>{['Ingredient', 'Unit', 'Qty', 'Unit Cost', 'Total Cost'].map(h => (
                          <th key={h} style={{ padding: '8px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
                        ))}</tr>
                      </thead>
                      <tbody>
                        {(det.items || []).map(item => (
                          <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '8px 12px', fontSize: 13, fontWeight: 600, color: '#0d1b4b' }}>{item.ingredient_name}</td>
                            <td style={{ padding: '8px 12px', fontSize: 13, color: '#64748b' }}>{item.unit}</td>
                            <td style={{ padding: '8px 12px', fontSize: 13 }}>{parseFloat(item.qty).toFixed(3)}</td>
                            <td style={{ padding: '8px 12px', fontSize: 13 }}>${parseFloat(item.unit_cost).toFixed(4)}</td>
                            <td style={{ padding: '8px 12px', fontSize: 13, fontWeight: 700, color: '#0d1b4b' }}>${parseFloat(item.total_cost).toFixed(2)}</td>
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

      {payModal && <PayModal grn={payModal} onPaid={() => { setPayModal(null); loadGrns(); }} onCancel={() => setPayModal(null)} />}
      {editModal && (
        <EditModal grn={editModal} suppliers={suppliers} ingredients={ingredients}
          onSaved={() => { setEditModal(null); setDetails(p => { const n = { ...p }; delete n[editModal.id]; return n; }); loadGrns(); }}
          onCancel={() => setEditModal(null)}
        />
      )}
    </div>
  );
}
