import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdAdd, MdDelete, MdEdit, MdClose, MdSave, MdExpandMore, MdExpandLess, MdPayment, MdPrint } from 'react-icons/md';
import { useLanguage } from '../../context/LanguageContext';
import { openPrint, a4, header, footer } from '../../utils/print';
import toast from '../../utils/toast';
import useConfirm from '../../hooks/useConfirm';
import IngredientPicker from '../../components/IngredientPicker';

const API = process.env.REACT_APP_API_URL || '/api';

// ── UNIFIED PALETTE ─────────────────────────────────────────────────────
const C = {
  primary:    '#0F766E',
  primaryDk:  '#115E59',
  textMain:   '#0F172A',
  textMuted:  '#64748B',
  textLight:  '#94A3B8',
  bgApp:      '#F1F5F9',
  bgRow:      '#F8FAFC',
  border:     '#E2E8F0',
  borderSoft: '#F1F5F9',
  success:    '#059669',
  successBg:  '#ECFDF5',
  successBdr: '#A7F3D0',
  warning:    '#B45309',
  warningBg:  '#FEF3C7',
  danger:     '#DC2626',
  dangerBg:   '#FEF2F2',
  dangerBdr:  '#FECACA',
  blue:       '#2563EB',
};

const inputStyle = { width: '100%', padding: '8px 10px', border: `1.5px solid ${C.border}`, borderRadius: 8, fontSize: 13, outline: 'none', boxSizing: 'border-box', background: '#fff', color: C.textMain };
const labelStyle = { fontSize: 11, fontWeight: 600, color: C.textMuted, display: 'block', marginBottom: 3, textTransform: 'uppercase', letterSpacing: '0.04em' };

const today = () => new Date().toISOString().slice(0, 10);
const EMPTY_FORM = { supplier_id: '', date: today(), notes: '' };

const AP_STATUS_STYLE = {
  'Not Paid':       { bg: C.dangerBg,  color: C.danger },
  'Partially Paid': { bg: C.warningBg, color: C.warning },
  'Paid':           { bg: C.successBg, color: C.success },
};

// ── GRN Form ─────────────────────────────────────────────────────────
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
    <div style={{ background: '#fff', borderRadius: 14, padding: 24, boxShadow: '0 1px 3px rgba(0,0,0,0.05)', border: `1px solid ${C.border}`, marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 17, color: C.textMain, fontWeight: 800 }}>{t('New GRN')}</h3>
        <button onClick={onCancel} style={{ background: C.bgRow, border: 'none', borderRadius: 8, width: 32, height: 32, cursor: 'pointer', color: C.textMuted, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>
          <MdClose />
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginBottom: 20 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 }}>
            <label style={{ ...labelStyle, marginBottom: 0 }}>{t('Supplier')}</label>
            <button type="button" onClick={() => setAddingSupplier(p => !p)}
              style={{ background: 'none', border: 'none', color: C.blue, fontSize: 11, fontWeight: 700, cursor: 'pointer', padding: 0 }}>
              {addingSupplier ? t('Cancel') : t('+ New')}
            </button>
          </div>
          {addingSupplier ? (
            <div style={{ display: 'flex', gap: 6 }}>
              <input value={newSupName} onChange={e => setNewSupName(e.target.value)} placeholder="Name *" style={{ ...inputStyle, flex: 2 }} autoFocus />
              <input value={newSupPhone} onChange={e => setNewSupPhone(e.target.value)} placeholder="Phone" style={{ ...inputStyle, flex: 1 }} />
              <button onClick={quickAddSupplier} disabled={savingSup || !newSupName.trim()}
                style={{ padding: '0 12px', background: C.primary, color: '#fff', border: 'none', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: savingSup || !newSupName.trim() ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap' }}>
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
            <tr style={{ background: C.textMain }}>
              {['Ingredient *', 'Qty *', 'Unit Cost ($) *', 'Total Cost ($)', ''].map((h, i) => (
                <th key={h} style={{
                  padding: '8px 10px',
                  textAlign: i === 3 ? 'right' : 'left',
                  fontSize: 10.5, fontWeight: 700, color: C.textLight,
                  letterSpacing: '0.05em', textTransform: 'uppercase',
                }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((row, i) => (
              <tr key={i} style={{ borderBottom: `1px solid ${C.borderSoft}` }}>
                <td style={{ padding: '6px 4px' }}>
                  <IngredientPicker
                    ingredients={ingredients}
                    value={row.ingredient_id}
                    onChange={(ing) => updateItem(i, 'ingredient_id', ing.id || '')}
                    placeholder="— Select —"
                    minWidth={160}
                  />
                </td>
                <td style={{ padding: '6px 4px' }}><input type="number" min="0" step="0.001" value={row.qty} onChange={e => updateItem(i, 'qty', e.target.value)} placeholder="0" style={{ ...inputStyle, width: 90 }} /></td>
                <td style={{ padding: '6px 4px' }}><input type="number" min="0" step="0.0001" value={row.unit_cost} onChange={e => updateItem(i, 'unit_cost', e.target.value)} placeholder="0.00" style={{ ...inputStyle, width: 110 }} /></td>
                <td style={{ padding: '6px 10px', fontWeight: 700, color: C.textMain, fontSize: 14, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>${parseFloat(row.total_cost || 0).toFixed(2)}</td>
                <td style={{ padding: '6px 4px', textAlign: 'center' }}><button onClick={() => removeRow(i)} disabled={items.length === 1} style={{ background: 'none', border: 'none', color: C.danger, cursor: items.length === 1 ? 'not-allowed' : 'pointer', fontSize: 18, opacity: items.length === 1 ? 0.3 : 1 }}><MdDelete /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <button onClick={addRow} style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 5, background: C.bgApp, border: `1px solid ${C.border}`, borderRadius: 7, padding: '7px 14px', fontSize: 13, cursor: 'pointer', color: '#374151', fontWeight: 600 }}>
          <MdAdd /> Add Row
        </button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 16, borderTop: `1px solid ${C.border}`, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <span style={{ fontSize: 13, color: C.textMuted }}>Grand Total: </span>
          <span style={{ fontSize: 22, fontWeight: 800, color: C.textMain, fontVariantNumeric: 'tabular-nums' }}>${grandTotal.toFixed(2)}</span>
          <span style={{ marginLeft: 10, fontSize: 12, color: C.warning, fontWeight: 600 }}>→ AP entry will be created</span>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onCancel} style={{ padding: '10px 20px', background: C.bgApp, border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 14, cursor: 'pointer', color: '#374151', fontWeight: 600 }}>Cancel</button>
          <button onClick={save} disabled={saving} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 20px', background: saving ? C.textLight : C.primary, color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', boxShadow: saving ? 'none' : '0 4px 12px rgba(15,118,110,0.25)' }}>
            <MdSave /> {saving ? 'Saving...' : 'Post GRN'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Edit Modal ───────────────────────────────────────────────────────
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
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: '100%', maxWidth: 700, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(0,0,0,0.30)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, color: C.textMain, fontSize: 17, fontWeight: 800 }}>Edit {grn.grn_number}</h3>
          <button onClick={onCancel} style={{ background: C.bgRow, border: 'none', borderRadius: 8, width: 32, height: 32, cursor: 'pointer', color: C.textMuted, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>
            <MdClose />
          </button>
        </div>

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

        <div style={{ fontSize: 11, fontWeight: 700, color: C.textMuted, marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Items</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 12 }}>
          <thead>
            <tr style={{ background: C.bgRow, borderBottom: `1px solid ${C.border}` }}>
              {['Ingredient *', 'Qty *', 'Unit Cost *', 'Total', ''].map((h, i) => (
                <th key={h} style={{ padding: '7px 8px', textAlign: i === 3 ? 'right' : 'left', fontSize: 10.5, fontWeight: 700, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((row, i) => (
              <tr key={i} style={{ borderBottom: `1px solid ${C.borderSoft}` }}>
                <td style={{ padding: '5px 4px' }}>
                  <IngredientPicker
                    ingredients={ingredients}
                    value={row.ingredient_id}
                    onChange={(ing) => updateItem(i, 'ingredient_id', ing.id || '')}
                    placeholder="— Select —"
                    minWidth={150}
                  />
                </td>
                <td style={{ padding: '5px 4px' }}><input type="number" min="0" step="0.001" value={row.qty} onChange={e => updateItem(i,'qty',e.target.value)} style={{ ...inputStyle, width: 80 }} /></td>
                <td style={{ padding: '5px 4px' }}><input type="number" min="0" step="0.0001" value={row.unit_cost} onChange={e => updateItem(i,'unit_cost',e.target.value)} style={{ ...inputStyle, width: 90 }} /></td>
                <td style={{ padding: '5px 10px', fontWeight: 700, fontSize: 13, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>${parseFloat(row.total_cost||0).toFixed(2)}</td>
                <td style={{ textAlign: 'center' }}><button onClick={() => removeRow(i)} disabled={items.length===1} style={{ background: 'none', border: 'none', color: C.danger, cursor: items.length === 1 ? 'not-allowed' : 'pointer', fontSize: 17, opacity: items.length === 1 ? 0.3 : 1 }}><MdDelete /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
          <button onClick={addRow} style={{ display: 'flex', alignItems: 'center', gap: 5, background: C.bgApp, border: `1px solid ${C.border}`, borderRadius: 7, padding: '7px 14px', fontSize: 13, cursor: 'pointer', fontWeight: 600, color: '#374151' }}>
            <MdAdd /> Add Row
          </button>
          <span style={{ fontWeight: 800, color: C.textMain, fontVariantNumeric: 'tabular-nums' }}>Total: ${grandTotal.toFixed(2)}</span>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={save} disabled={saving} style={{ flex: 1, padding: '11px', background: C.primary, color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', boxShadow: '0 4px 12px rgba(15,118,110,0.25)' }}>
            {saving ? 'Saving...' : 'Update GRN'}
          </button>
          <button onClick={onCancel} style={{ padding: '11px 20px', background: C.bgApp, border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 14, cursor: 'pointer', color: '#374151', fontWeight: 600 }}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

// ── Pay Modal ────────────────────────────────────────────────────────
function PayModal({ grn, onPaid, onCancel }) {
  const [amount, setAmount] = useState(parseFloat(grn.balance_on_grn || grn.total_amount).toFixed(2));
  const [date, setDate]     = useState(today());
  const [notes, setNotes]   = useState('');
  const [saving, setSaving] = useState(false);
  const balance = parseFloat(grn.balance_on_grn ?? grn.total_amount ?? 0);

  const inputStyle2 = { width: '100%', padding: '10px 12px', border: `1.5px solid ${C.border}`, borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box', background: '#fff' };
  const labelStyle2 = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 };

  const save = async () => {
    setSaving(true);
    try {
      await axios.post(`${API}/grn/${grn.id}/pay`, { amount: parseFloat(amount), payment_date: date, notes });
      onPaid();
    } catch (err) { toast.error(err.response?.data?.error || 'Error');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: 420, boxShadow: '0 24px 64px rgba(0,0,0,0.30)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, color: C.textMain, fontSize: 17, fontWeight: 800 }}>Pay GRN — {grn.grn_number}</h3>
          <button onClick={onCancel} style={{ background: C.bgRow, border: 'none', borderRadius: 8, width: 32, height: 32, cursor: 'pointer', color: C.textMuted, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>
            <MdClose />
          </button>
        </div>

        <div style={{ background: C.bgRow, borderRadius: 10, padding: '14px 16px', marginBottom: 20, border: `1px solid ${C.border}` }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: C.textMain }}>{grn.supplier_name || 'No supplier'}</div>
          <div style={{ display: 'flex', gap: 24, marginTop: 10 }}>
            <div>
              <div style={{ fontSize: 10.5, color: C.textMuted, textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.04em' }}>Total</div>
              <div style={{ fontWeight: 700, color: C.textMain, fontVariantNumeric: 'tabular-nums' }}>${parseFloat(grn.total_amount).toFixed(2)}</div>
            </div>
            <div>
              <div style={{ fontSize: 10.5, color: C.textMuted, textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.04em' }}>Paid</div>
              <div style={{ fontWeight: 700, color: C.success, fontVariantNumeric: 'tabular-nums' }}>${parseFloat(grn.amount_paid_on_grn || 0).toFixed(2)}</div>
            </div>
            <div>
              <div style={{ fontSize: 10.5, color: C.textMuted, textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.04em' }}>Balance</div>
              <div style={{ fontWeight: 700, color: C.danger, fontVariantNumeric: 'tabular-nums' }}>${balance.toFixed(2)}</div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div><label style={labelStyle2}>Amount *</label>
            <input type="number" min="0" step="0.01" max={balance} value={amount} onChange={e => setAmount(e.target.value)} style={inputStyle2} />
          </div>
          <div><label style={labelStyle2}>Payment Date *</label>
            <input type="date" value={date} onChange={e => setDate(e.target.value)} style={inputStyle2} />
          </div>
          <div><label style={labelStyle2}>Notes</label>
            <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional" style={inputStyle2} />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
          <button onClick={save} disabled={saving} style={{ flex: 1, padding: '11px', background: C.primary, color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', boxShadow: '0 4px 12px rgba(15,118,110,0.25)' }}>
            {saving ? 'Paying...' : 'Confirm Payment'}
          </button>
          <button onClick={onCancel} style={{ padding: '11px 20px', background: C.bgApp, border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 14, cursor: 'pointer', color: '#374151', fontWeight: 600 }}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ────────────────────────────────────────────────────────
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

  const dateInputStyle = { padding: '9px 12px', border: `1.5px solid ${C.border}`, borderRadius: 8, fontSize: 13, outline: 'none', cursor: 'pointer', background: '#fff', color: C.textMain };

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
    <div style={{ padding: 32, fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      {ConfirmDialog}

      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: C.textMain, letterSpacing: '-0.02em' }}>{t('Goods Received Notes')}</h2>
          <div style={{ fontSize: 13, color: C.textMuted, marginTop: 3 }}>Record stock arrivals from suppliers</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={printListGRN} disabled={grns.length===0} style={{ display: 'flex', alignItems: 'center', gap: 6, background: C.bgApp, border: `1px solid ${C.border}`, borderRadius: 10, padding: '9px 16px', fontSize: 13.5, fontWeight: 600, cursor: grns.length===0 ? 'not-allowed' : 'pointer', color: '#374151', opacity: grns.length===0 ? 0.5 : 1 }}>
            <MdPrint /> {t('Print List')}
          </button>
          {!showForm && (
            <button onClick={() => setShowForm(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, background: C.primary, color: '#fff', border: 'none', borderRadius: 10, padding: '9px 18px', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(15,118,110,0.25)' }}>
              <MdAdd /> {t('New GRN')}
            </button>
          )}
        </div>
      </div>

      {/* Date filter */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20, background: '#fff', padding: '12px 16px', borderRadius: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.05)', border: `1px solid ${C.border}`, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: C.textMuted }}>{t('Date:')}</span>
        <input type="date" value={fromDate} onChange={e => handleDateChange('from', e.target.value)} style={dateInputStyle} />
        <span style={{ color: C.textLight }}>to</span>
        <input type="date" value={toDate} onChange={e => handleDateChange('to', e.target.value)} style={dateInputStyle} />
        <button onClick={() => { setFromDate(today()); setToDate(today()); loadGrns(today(), today()); }}
          style={{ padding: '9px 16px', background: C.bgApp, border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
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
      <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 1px 3px rgba(0,0,0,0.05)', border: `1px solid ${C.border}`, overflow: 'hidden' }}>
        {loading && <div style={{ padding: '40px', textAlign: 'center', color: C.textMuted }}>Loading...</div>}
        {!loading && grns.length === 0 && <div style={{ padding: '40px', textAlign: 'center', color: C.textMuted }}>{t('No GRNs for selected date range')}</div>}
        {grns.map((grn, idx) => {
          const isOpen = expanded === grn.id;
          const det    = details[grn.id];
          const apSt   = AP_STATUS_STYLE[grn.payment_status] || AP_STATUS_STYLE['Not Paid'];
          const isPaid = grn.payment_status === 'Paid';

          return (
            <div key={grn.id} style={{ borderBottom: idx < grns.length - 1 ? `1px solid ${C.borderSoft}` : 'none' }}>
              <div style={{ display: 'flex', alignItems: 'center', padding: '14px 20px', gap: 12, transition: 'background 0.12s' }}
                onMouseEnter={e => { if (!isOpen) e.currentTarget.style.background = C.bgRow; }}
                onMouseLeave={e => { if (!isOpen) e.currentTarget.style.background = 'transparent'; }}>
                <div style={{ flex: 1, cursor: 'pointer', minWidth: 0 }} onClick={() => toggleExpand(grn.id)}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: C.textMain }}>{grn.grn_number}</div>
                  <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>{grn.supplier_name || 'No supplier'} · {grn.date}</div>
                </div>

                {grn.supplier_id && (
                  <span style={{ background: apSt.bg, color: apSt.color, padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}>
                    {grn.payment_status}
                  </span>
                )}
                {grn.supplier_id && !isPaid && (
                  <span style={{ fontSize: 12, color: C.danger, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                    {t('Balance')}: ${parseFloat(grn.balance_on_grn || 0).toFixed(2)}
                  </span>
                )}
                <div style={{ fontWeight: 800, fontSize: 16, color: C.textMain, minWidth: 90, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                  ${parseFloat(grn.total_amount || 0).toFixed(2)}
                </div>

                {grn.supplier_id && !isPaid && (
                  <button onClick={e => { e.stopPropagation(); setPayModal(grn); }}
                    style={{ display: 'flex', alignItems: 'center', gap: 5, background: C.primary, color: '#fff', border: 'none', borderRadius: 8, padding: '7px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer', boxShadow: '0 2px 6px rgba(15,118,110,0.20)' }}>
                    <MdPayment size={15} /> {t('Pay')}
                  </button>
                )}

                <button onClick={e => { e.stopPropagation(); printSingleGRN(grn); }}
                  title="Print this GRN"
                  style={{ background: 'none', border: 'none', color: C.textMuted, cursor: 'pointer', fontSize: 17, padding: 6, borderRadius: 6, transition: 'all 0.15s' }}
                  onMouseEnter={e => { e.currentTarget.style.background = C.bgApp; e.currentTarget.style.color = C.textMain; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = C.textMuted; }}>
                  <MdPrint />
                </button>
                <button onClick={e => { e.stopPropagation(); setEditModal(grn); }}
                  title="Edit this GRN"
                  style={{ background: 'none', border: 'none', color: C.blue, cursor: 'pointer', fontSize: 18, padding: 6, borderRadius: 6, transition: 'all 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.background = C.bgApp}
                  onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                  <MdEdit />
                </button>
                <button onClick={e => { e.stopPropagation(); deleteGrn(grn); }}
                  title="Delete this GRN"
                  style={{ background: 'none', border: 'none', color: C.danger, cursor: 'pointer', fontSize: 18, padding: 6, borderRadius: 6, transition: 'all 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.background = C.bgApp}
                  onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                  <MdDelete />
                </button>
                <button onClick={() => toggleExpand(grn.id)} style={{ background: 'none', border: 'none', color: C.textMuted, cursor: 'pointer', fontSize: 22, padding: 4 }}>
                  {isOpen ? <MdExpandLess /> : <MdExpandMore />}
                </button>
              </div>

              {isOpen && (
                <div style={{ padding: '12px 20px 20px 32px', background: C.bgRow, borderTop: `1px solid ${C.borderSoft}`, borderLeft: `3px solid ${C.primary}`, marginLeft: 16 }}>
                  {!det && <div style={{ padding: '16px 0', color: C.textMuted, fontSize: 13 }}>Loading items...</div>}
                  {det && (
                    <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 8 }}>
                      <thead>
                        <tr>
                          {[
                            { label: 'Ingredient', align: 'left' },
                            { label: 'Unit', align: 'left' },
                            { label: 'Qty', align: 'right' },
                            { label: 'Unit Cost', align: 'right' },
                            { label: 'Total Cost', align: 'right' },
                          ].map((h, i) => (
                            <th key={i} style={{ padding: '8px 12px', textAlign: h.align, fontSize: 10.5, fontWeight: 700, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em', borderBottom: `1px solid ${C.border}` }}>{h.label}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {(det.items || []).map(item => (
                          <tr key={item.id} style={{ borderBottom: `1px solid ${C.borderSoft}` }}>
                            <td style={{ padding: '8px 12px', fontSize: 13, fontWeight: 600, color: C.textMain }}>{item.ingredient_name}</td>
                            <td style={{ padding: '8px 12px', fontSize: 12.5, color: C.textMuted }}>{item.unit}</td>
                            <td style={{ padding: '8px 12px', fontSize: 13, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{parseFloat(item.qty).toFixed(3)}</td>
                            <td style={{ padding: '8px 12px', fontSize: 13, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>${parseFloat(item.unit_cost).toFixed(4)}</td>
                            <td style={{ padding: '8px 12px', fontSize: 13, fontWeight: 700, color: C.textMain, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>${parseFloat(item.total_cost).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {det?.notes && <div style={{ marginTop: 12, fontSize: 13, color: C.textMuted, fontStyle: 'italic' }}>Notes: {det.notes}</div>}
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