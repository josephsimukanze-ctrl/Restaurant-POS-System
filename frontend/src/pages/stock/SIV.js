import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdAdd, MdDelete, MdEdit, MdClose, MdSave, MdExpandMore, MdExpandLess, MdPrint, MdFileDownload } from 'react-icons/md';
import { openPrint, a4, header, footer } from '../../utils/print';
import toast from '../../utils/toast';
import useConfirm from '../../hooks/useConfirm';
import { useLanguage } from '../../context/LanguageContext';
import { toCSV, downloadCSV } from '../../utils/csv';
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
  warningBdr: '#FDE68A',
  danger:     '#DC2626',
  dangerBg:   '#FEF2F2',
  dangerBdr:  '#FECACA',
  blue:       '#2563EB',
};

const inputStyle = { width: '100%', padding: '8px 10px', border: `1.5px solid ${C.border}`, borderRadius: 8, fontSize: 13, outline: 'none', boxSizing: 'border-box', background: '#fff', color: C.textMain };
const labelStyle = { fontSize: 11, fontWeight: 600, color: C.textMuted, display: 'block', marginBottom: 3, textTransform: 'uppercase', letterSpacing: '0.04em' };
const today = () => new Date().toISOString().slice(0, 10);

// Kitchen = green, Bar = amber — semantic, matches identity across the app
const DEST_COLORS = {
  kitchen: { bg: C.successBg, color: C.success, border: C.successBdr },
  bar:     { bg: C.warningBg, color: C.warning, border: C.warningBdr },
};

// ── SIV Form ─────────────────────────────────────────────────────────
function SIVForm({ ingredients, onSaved, onCancel }) {
  const { t } = useLanguage();
  const [toLocation, setToLocation] = useState('kitchen');
  const [date, setDate]   = useState(today());
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([{ ingredient_id: '', qty: '', available: null }]);
  const [saving, setSaving] = useState(false);

  const updateItem = (i, k, v) => {
    setItems(prev => prev.map((row, idx) => {
      if (idx !== i) return row;
      const updated = { ...row, [k]: v };
      if (k === 'ingredient_id') {
        const ing = ingredients.find(ing => ing.id === parseInt(v));
        updated.available = ing ? parseFloat(ing.store_stock || 0) : null;
        updated.unit = ing ? ing.unit : '';
      }
      return updated;
    }));
  };

  const addRow    = () => setItems(p => [...p, { ingredient_id: '', qty: '', available: null }]);
  const removeRow = i  => setItems(p => p.filter((_, idx) => idx !== i));

  const save = async () => {
    const validItems = items.filter(r => r.ingredient_id && r.qty);
    if (validItems.length === 0) { toast.warning('Add at least one item'); return; }
    const overQty = validItems.find(r => parseFloat(r.qty) > (r.available || 0));
    if (overQty) { toast.warning('Quantity exceeds store stock for one or more items'); return; }
    setSaving(true);
    try {
      await axios.post(`${API}/siv`, { to_location: toLocation, date, notes, items: validItems });
      onSaved();
    } catch (err) { toast.error(err.response?.data?.error || 'Error saving SIV');
    } finally { setSaving(false); }
  };

  const dc = DEST_COLORS[toLocation];

  return (
    <div style={{ background: '#fff', borderRadius: 14, padding: 24, boxShadow: '0 1px 3px rgba(0,0,0,0.05)', border: `1px solid ${C.border}`, marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 17, color: C.textMain, fontWeight: 800 }}>New SIV — Store → ?</h3>
        <button onClick={onCancel} style={{ background: C.bgRow, border: 'none', borderRadius: 8, width: 32, height: 32, cursor: 'pointer', color: C.textMuted, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>
          <MdClose />
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 14, marginBottom: 20 }}>
        <div><label style={labelStyle}>{t('Issue To')} *</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {['kitchen', 'bar'].map(loc => {
              const c = DEST_COLORS[loc];
              return (
                <button key={loc} onClick={() => setToLocation(loc)}
                  style={{
                    flex: 1, padding: '9px', border: toLocation === loc ? `2px solid ${c.color}` : `1px solid ${C.border}`,
                    borderRadius: 8, background: toLocation === loc ? c.bg : '#fff',
                    color: toLocation === loc ? c.color : '#374151',
                    fontSize: 13, fontWeight: 700, cursor: 'pointer', textTransform: 'capitalize',
                    transition: 'all 0.15s',
                  }}>
                  {loc}
                </button>
              );
            })}
          </div>
        </div>
        <div><label style={labelStyle}>{t('Date')} *</label><input type="date" style={inputStyle} value={date} onChange={e => setDate(e.target.value)} /></div>
        <div><label style={labelStyle}>{t('Notes')}</label><input style={inputStyle} value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('Optional')} /></div>
      </div>

      <div style={{ background: C.bgRow, borderRadius: 10, padding: '10px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, border: `1px solid ${C.border}` }}>
        <span style={{ fontWeight: 700, color: C.primary }}>Store</span>
        <span style={{ color: C.textLight }}>→</span>
        <span style={{ fontWeight: 700, color: dc.color, background: dc.bg, padding: '3px 12px', borderRadius: 20, textTransform: 'capitalize', border: `1px solid ${dc.border}` }}>{toLocation}</span>
      </div>

      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 12 }}>
        <thead>
          <tr style={{ background: C.textMain }}>
            {[t('Ingredient *'), t('Store Available'), t('Qty to Issue *'), t('Unit'), ''].map((h, i) => (
              <th key={h} style={{
                padding: '8px 10px',
                textAlign: i === 1 || i === 2 ? 'right' : 'left',
                fontSize: 10.5, fontWeight: 700, color: C.textLight,
                letterSpacing: '0.05em', textTransform: 'uppercase',
              }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((row, i) => {
            const isOver = row.available !== null && parseFloat(row.qty || 0) > row.available;
            return (
              <tr key={i} style={{ borderBottom: `1px solid ${C.borderSoft}` }}>
                <td style={{ padding: '6px 4px' }}>
                  <IngredientPicker
                    ingredients={ingredients}
                    value={row.ingredient_id}
                    onChange={(ing) => updateItem(i, 'ingredient_id', ing.id || '')}
                    placeholder={t('— Select —')}
                    minWidth={160}
                  />
                </td>
                <td style={{ padding: '6px 10px', fontSize: 13, color: row.available <= 0 ? C.danger : '#374151', fontWeight: 500, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                  {row.available !== null ? `${row.available.toFixed(3)} ${row.unit || ''}` : '—'}
                </td>
                <td style={{ padding: '6px 4px', textAlign: 'right' }}>
                  <input type="number" min="0" step="0.001" value={row.qty} onChange={e => updateItem(i, 'qty', e.target.value)} placeholder="0"
                    style={{ ...inputStyle, width: 100, borderColor: isOver ? C.danger : C.border, textAlign: 'right' }} />
                  {isOver && <div style={{ fontSize: 10, color: C.danger, marginTop: 2, textAlign: 'right', fontWeight: 600 }}>Exceeds available</div>}
                </td>
                <td style={{ padding: '6px 10px', fontSize: 13, color: C.textMuted }}>{row.unit || '—'}</td>
                <td style={{ padding: '6px 4px', textAlign: 'center' }}>
                  <button onClick={() => removeRow(i)} disabled={items.length === 1}
                    style={{ background: 'none', border: 'none', color: C.danger, cursor: items.length === 1 ? 'not-allowed' : 'pointer', fontSize: 18, opacity: items.length === 1 ? 0.3 : 1 }}>
                    <MdDelete />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <button onClick={addRow} style={{ display: 'flex', alignItems: 'center', gap: 5, background: C.bgApp, border: `1px solid ${C.border}`, borderRadius: 7, padding: '7px 14px', fontSize: 13, cursor: 'pointer', color: '#374151', marginBottom: 20, fontWeight: 600 }}>
        <MdAdd /> {t('Add Row')}
      </button>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
        <button onClick={onCancel} style={{ padding: '10px 20px', background: C.bgApp, border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 14, cursor: 'pointer', color: '#374151', fontWeight: 600 }}>{t('Cancel')}</button>
        <button onClick={save} disabled={saving}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 20px', background: saving ? C.textLight : C.primary, color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', boxShadow: saving ? 'none' : '0 4px 12px rgba(15,118,110,0.25)' }}>
          <MdSave /> {saving ? 'Issuing...' : `Issue to ${toLocation.charAt(0).toUpperCase() + toLocation.slice(1)}`}
        </button>
      </div>
    </div>
  );
}

// ── Edit Modal ───────────────────────────────────────────────────────
function EditModal({ siv, ingredients, onSaved, onCancel }) {
  const { t } = useLanguage();
  const [date, setDate]       = useState(siv.date);
  const [notes, setNotes]     = useState(siv.notes || '');
  const [toLocation, setToLocation] = useState(siv.to_location || 'kitchen');
  const [items, setItems]     = useState([]);
  const [saving, setSaving]   = useState(false);

  useEffect(() => {
    axios.get(`${API}/siv/${siv.id}`).then(r => {
      setItems((r.data.items || []).map(i => ({
        ingredient_id: String(i.ingredient_id), qty: String(i.qty),
        available: null, unit: i.unit || ''
      })));
    }).catch(() => {});
  }, []); // eslint-disable-line

  const updateItem = (i, k, v) => setItems(prev => prev.map((row, idx) => {
    if (idx !== i) return row;
    const upd = { ...row, [k]: v };
    if (k === 'ingredient_id') {
      const ing = ingredients.find(ing => ing.id === parseInt(v));
      upd.available = ing ? parseFloat(ing.store_stock || 0) + parseFloat(row.qty || 0) : null;
      upd.unit = ing ? ing.unit : '';
    }
    return upd;
  }));

  const addRow    = () => setItems(p => [...p, { ingredient_id: '', qty: '', available: null, unit: '' }]);
  const removeRow = i  => setItems(p => p.filter((_, idx) => idx !== i));
  const dc = DEST_COLORS[toLocation] || DEST_COLORS.kitchen;

  const save = async () => {
    const validItems = items.filter(r => r.ingredient_id && r.qty);
    if (validItems.length === 0) { toast.warning('At least one item required'); return; }
    setSaving(true);
    try {
      await axios.put(`${API}/siv/${siv.id}`, { date, notes, to_location: toLocation, items: validItems });
      toast.success(t('SIV updated'));
      onSaved();
    } catch (err) { toast.error(err.response?.data?.error || 'Error');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: '100%', maxWidth: 640, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(0,0,0,0.30)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, color: C.textMain, fontSize: 17, fontWeight: 800 }}>Edit {siv.siv_number}</h3>
          <button onClick={onCancel} style={{ background: C.bgRow, border: 'none', borderRadius: 8, width: 32, height: 32, cursor: 'pointer', color: C.textMuted, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>
            <MdClose />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 14, marginBottom: 20 }}>
          <div><label style={labelStyle}>{t('Issue To')}</label>
            <div style={{ display: 'flex', gap: 8 }}>
              {['kitchen','bar'].map(loc => {
                const c = DEST_COLORS[loc];
                return (
                  <button key={loc} onClick={() => setToLocation(loc)}
                    style={{
                      flex: 1, padding: '9px', border: toLocation === loc ? `2px solid ${c.color}` : `1px solid ${C.border}`,
                      borderRadius: 8, background: toLocation === loc ? c.bg : '#fff',
                      color: toLocation === loc ? c.color : '#374151',
                      fontSize: 13, fontWeight: 700, cursor: 'pointer', textTransform: 'capitalize',
                      transition: 'all 0.15s',
                    }}>{loc}</button>
                );
              })}
            </div>
          </div>
          <div><label style={labelStyle}>{t('Date')} *</label><input type="date" value={date} onChange={e => setDate(e.target.value)} style={inputStyle} /></div>
          <div><label style={labelStyle}>{t('Notes')}</label><input value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('Optional')} style={inputStyle} /></div>
        </div>

        <div style={{ fontSize: 11, fontWeight: 700, color: C.textMuted, marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Items</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 12 }}>
          <thead>
            <tr style={{ background: C.bgRow, borderBottom: `1px solid ${C.border}` }}>
              {[t('Ingredient *'), t('Store Available'), 'Qty *', t('Unit'), ''].map((h, i) => (
                <th key={h} style={{ padding: '7px 8px', textAlign: i === 1 || i === 2 ? 'right' : 'left', fontSize: 10.5, fontWeight: 700, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((row, i) => {
              const isOver = row.available !== null && parseFloat(row.qty||0) > row.available;
              return (
                <tr key={i} style={{ borderBottom: `1px solid ${C.borderSoft}` }}>
                  <td style={{ padding: '5px 4px' }}>
                    <IngredientPicker
                      ingredients={ingredients}
                      value={row.ingredient_id}
                      onChange={(ing) => updateItem(i, 'ingredient_id', ing.id || '')}
                      placeholder={t('— Select —')}
                      minWidth={150}
                    />
                  </td>
                  <td style={{ padding: '5px 10px', fontSize: 13, color: row.available<=0 ? C.danger : '#374151', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    {row.available !== null ? `${row.available.toFixed(3)} ${row.unit || ''}` : '—'}
                  </td>
                  <td style={{ padding: '5px 4px', textAlign: 'right' }}>
                    <input type="number" min="0" step="0.001" value={row.qty} onChange={e => updateItem(i, 'qty', e.target.value)}
                      style={{ ...inputStyle, width: 90, borderColor: isOver ? C.danger : C.border, textAlign: 'right' }} />
                  </td>
                  <td style={{ padding: '5px 10px', fontSize: 13, color: C.textMuted }}>{row.unit || '—'}</td>
                  <td style={{ textAlign: 'center' }}>
                    <button onClick={() => removeRow(i)} disabled={items.length===1}
                      style={{ background: 'none', border: 'none', color: C.danger, cursor: items.length === 1 ? 'not-allowed' : 'pointer', fontSize: 17, opacity: items.length === 1 ? 0.3 : 1 }}>
                      <MdDelete />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <button onClick={addRow} style={{ display: 'flex', alignItems: 'center', gap: 5, background: C.bgApp, border: `1px solid ${C.border}`, borderRadius: 7, padding: '7px 14px', fontSize: 13, cursor: 'pointer', marginBottom: 16, fontWeight: 600 }}>
          <MdAdd /> {t('Add Row')}
        </button>

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={save} disabled={saving}
            style={{ flex: 1, padding: '11px', background: saving ? C.textLight : C.primary, color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', boxShadow: saving ? 'none' : '0 4px 12px rgba(15,118,110,0.25)' }}>
            {saving ? t('Loading...') : t('Update SIV')}
          </button>
          <button onClick={onCancel} style={{ padding: '11px 20px', background: C.bgApp, border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 14, cursor: 'pointer', color: '#374151', fontWeight: 600 }}>{t('Cancel')}</button>
        </div>
      </div>
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────────────
export default function SIV() {
  const { t } = useLanguage();
  const [sivs, setSivs]           = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [showForm, setShowForm]   = useState(false);
  const [expanded, setExpanded]   = useState(null);
  const [editModal, setEditModal] = useState(null);
  const [details, setDetails]     = useState({});
  const [loading, setLoading]     = useState(true);
  const [fromDate, setFromDate]   = useState(today());
  const [toDate, setToDate]       = useState(today());
  const { confirm, ConfirmDialog } = useConfirm();

  const loadSivs = (from = fromDate, to = toDate) => {
    setLoading(true);
    axios.get(`${API}/siv?from=${from}&to=${to}`).then(r => setSivs(r.data)).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => {
    loadSivs();
    axios.get(`${API}/ingredients`).then(r => setIngredients(r.data)).catch(() => {});
  }, []); // eslint-disable-line

  const handleDateChange = (field, val) => {
    const next = { from: fromDate, to: toDate, [field]: val };
    if (field === 'from') setFromDate(val);
    else setToDate(val);
    loadSivs(next.from, next.to);
  };

  const toggleExpand = async (id) => {
    if (expanded === id) { setExpanded(null); return; }
    setExpanded(id);
    if (!details[id]) {
      const r = await axios.get(`${API}/siv/${id}`).catch(() => ({ data: null }));
      if (r.data) setDetails(p => ({ ...p, [id]: r.data }));
    }
  };

  const exportCsv = async () => {
    if (sivs.length === 0) { toast.warning('No SIVs to export'); return; }
    try {
      const detailMap = { ...details };
      const missing = sivs.filter(s => !detailMap[s.id]);
      if (missing.length > 0) {
        toast.info(`Loading details for ${missing.length} SIV${missing.length === 1 ? '' : 's'}...`);
        const fetched = await Promise.all(missing.map(s =>
          axios.get(`${API}/siv/${s.id}`).then(r => ({ id: s.id, data: r.data })).catch(() => ({ id: s.id, data: null }))
        ));
        for (const f of fetched) if (f.data) detailMap[f.id] = f.data;
        setDetails(detailMap);
      }

      const headers = ['siv_number','date','from_location','to_location','notes','ingredient','unit','qty'];
      const rows = [];
      for (const s of sivs) {
        const det = detailMap[s.id];
        const items = det?.items || [];
        if (items.length === 0) {
          rows.push({ siv_number: s.siv_number, date: s.date, from_location: s.from_location || 'store', to_location: s.to_location, notes: s.notes || '', ingredient: '', unit: '', qty: '' });
        } else {
          for (const item of items) {
            rows.push({ siv_number: s.siv_number, date: s.date, from_location: s.from_location || 'store', to_location: s.to_location, notes: s.notes || '', ingredient: item.ingredient_name, unit: item.unit, qty: parseFloat(item.qty).toFixed(3) });
          }
        }
      }
      downloadCSV(`siv_${fromDate}_to_${toDate}.csv`, toCSV(rows, headers));
    } catch (err) { toast.error(err.response?.data?.error || 'Export failed'); }
  };

  const deleteSiv = async (siv) => {
    if (!await confirm(`Delete ${siv.siv_number}? ${t('This will reverse all stock movements')}`, { confirmText: 'Delete', danger: true })) return;
    try {
      await axios.delete(`${API}/siv/${siv.id}`);
      toast.success(t('SIV deleted'));
      setDetails(p => { const n = { ...p }; delete n[siv.id]; return n; });
      loadSivs();
    } catch (err) { toast.error(err.response?.data?.error || 'Error deleting'); }
  };

  const dateInputStyle = { padding: '9px 12px', border: `1.5px solid ${C.border}`, borderRadius: 8, fontSize: 13, outline: 'none', cursor: 'pointer', background: '#fff', color: C.textMain };

  return (
    <div style={{ padding: 32, fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      {ConfirmDialog}

      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: C.textMain, letterSpacing: '-0.02em' }}>{t('Store Issue Vouchers (SIV)')}</h2>
          <div style={{ fontSize: 13, color: C.textMuted, marginTop: 3 }}>Issue stock from the store to Kitchen or Bar</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={() => {
            const fmt = v => parseFloat(v||0).toFixed(3);
            const DEST = {
              kitchen: { color: C.success },
              bar:     { color: C.warning },
            };
            const tRows = sivs.map((s,i) => {
              const dc = DEST[s.to_location] || DEST.kitchen;
              return `<tr style="${i%2===1?'background:#fafafa':''}">
                <td style="font-weight:700">${s.siv_number}</td>
                <td>${s.date}</td>
                <td style="font-weight:700;color:${C.primary}">Store</td>
                <td>→</td>
                <td style="font-weight:700;color:${dc.color};text-transform:capitalize">${s.to_location}</td>
                <td>${s.notes||'—'}</td>
              </tr>`;
            }).join('');
            openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
              ${header('Store Issue Vouchers (SIV)', 'Stock', `${fromDate} — ${toDate}`)}
              <div class="stats" style="grid-template-columns:repeat(2,1fr)">
                <div class="stat"><div class="stat-lbl">Total SIVs</div><div class="stat-val">${sivs.length}</div></div>
                <div class="stat"><div class="stat-lbl">Period</div><div class="stat-val" style="font-size:13px">${fromDate} — ${toDate}</div></div>
              </div>
              <table><thead><tr><th>SIV Number</th><th>Date</th><th>From</th><th></th><th>To</th><th>Notes</th></tr></thead>
              <tbody>${tRows}</tbody>
              </table>${footer()}</body></html>`);
          }} style={{ display: 'flex', alignItems: 'center', gap: 6, background: C.bgApp, border: `1px solid ${C.border}`, borderRadius: 10, padding: '9px 16px', fontSize: 13.5, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
            <MdPrint /> {t('Print')}
          </button>
          <button onClick={exportCsv} title="Export current SIVs to CSV"
            style={{ display: 'flex', alignItems: 'center', gap: 6, background: C.bgApp, border: `1px solid ${C.border}`, borderRadius: 10, padding: '9px 16px', fontSize: 13.5, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
            <MdFileDownload /> Export CSV
          </button>
          {!showForm && (
            <button onClick={() => setShowForm(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, background: C.primary, color: '#fff', border: 'none', borderRadius: 10, padding: '9px 18px', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(15,118,110,0.25)' }}>
              <MdAdd /> {t('New SIV')}
            </button>
          )}
        </div>
      </div>

      {/* Date filter */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20, background: '#fff', padding: '12px 16px', borderRadius: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.05)', border: `1px solid ${C.border}`, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: C.textMuted }}>{t('Date:')}</span>
        <input type="date" value={fromDate} onChange={e => handleDateChange('from', e.target.value)} style={dateInputStyle} />
        <span style={{ color: C.textLight }}>{t('to')}</span>
        <input type="date" value={toDate} onChange={e => handleDateChange('to', e.target.value)} style={dateInputStyle} />
        <button onClick={() => { setFromDate(today()); setToDate(today()); loadSivs(today(), today()); }}
          style={{ padding: '9px 16px', background: C.bgApp, border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
          {t('Today')}
        </button>
      </div>

      {showForm && (
        <SIVForm ingredients={ingredients}
          onSaved={() => { setShowForm(false); loadSivs(); }}
          onCancel={() => setShowForm(false)}
        />
      )}

      <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 1px 3px rgba(0,0,0,0.05)', border: `1px solid ${C.border}`, overflow: 'hidden' }}>
        {loading && <div style={{ padding: '40px', textAlign: 'center', color: C.textMuted }}>{t('Loading...')}</div>}
        {!loading && sivs.length === 0 && <div style={{ padding: '40px', textAlign: 'center', color: C.textMuted }}>{t('No SIVs for selected date range')}</div>}
        {sivs.map((siv, idx) => {
          const isOpen = expanded === siv.id;
          const det    = details[siv.id];
          const dc     = DEST_COLORS[siv.to_location] || DEST_COLORS.kitchen;
          return (
            <div key={siv.id} style={{ borderBottom: idx < sivs.length - 1 ? `1px solid ${C.borderSoft}` : 'none' }}>
              <div style={{ display: 'flex', alignItems: 'center', padding: '14px 20px', gap: 16, transition: 'background 0.12s' }}
                onMouseEnter={e => { if (!isOpen) e.currentTarget.style.background = C.bgRow; }}
                onMouseLeave={e => { if (!isOpen) e.currentTarget.style.background = 'transparent'; }}>
                <div style={{ flex: 1, cursor: 'pointer', minWidth: 0 }} onClick={() => toggleExpand(siv.id)}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: C.textMain }}>{siv.siv_number}</div>
                  <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>{siv.date}{siv.notes ? ` · ${siv.notes}` : ''}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <span style={{ color: C.primary, fontWeight: 700 }}>Store</span>
                  <span style={{ color: C.textLight }}>→</span>
                  <span style={{ background: dc.bg, color: dc.color, border: `1px solid ${dc.border}`, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700, textTransform: 'capitalize' }}>{siv.to_location}</span>
                </div>
                <button onClick={e => { e.stopPropagation(); setEditModal(siv); }}
                  title="Edit this SIV"
                  style={{ background: 'none', border: 'none', color: C.blue, cursor: 'pointer', fontSize: 18, padding: 6, borderRadius: 6, transition: 'background 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.background = C.bgApp}
                  onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                  <MdEdit />
                </button>
                <button onClick={e => { e.stopPropagation(); deleteSiv(siv); }}
                  title="Delete this SIV"
                  style={{ background: 'none', border: 'none', color: C.danger, cursor: 'pointer', fontSize: 18, padding: 6, borderRadius: 6, transition: 'background 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.background = C.bgApp}
                  onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                  <MdDelete />
                </button>
                <button onClick={() => toggleExpand(siv.id)} style={{ background: 'none', border: 'none', color: C.textMuted, cursor: 'pointer', fontSize: 22, padding: 4 }}>
                  {isOpen ? <MdExpandLess /> : <MdExpandMore />}
                </button>
              </div>

              {isOpen && (
                <div style={{ padding: '12px 20px 20px 32px', background: C.bgRow, borderTop: `1px solid ${C.borderSoft}`, borderLeft: `3px solid ${C.primary}`, marginLeft: 16 }}>
                  {!det && <div style={{ padding: '16px 0', color: C.textMuted, fontSize: 13 }}>{t('Loading...')}</div>}
                  {det && (
                    <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 8 }}>
                      <thead>
                        <tr>
                          {[
                            { label: 'Ingredient', align: 'left' },
                            { label: 'Unit', align: 'left' },
                            { label: 'Qty Issued', align: 'right' },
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
                            <td style={{ padding: '8px 12px', fontSize: 14, fontWeight: 700, color: dc.color, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{parseFloat(item.qty).toFixed(3)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {editModal && (
        <EditModal siv={editModal} ingredients={ingredients}
          onSaved={() => { setEditModal(null); setDetails(p => { const n = { ...p }; delete n[editModal.id]; return n; }); loadSivs(); }}
          onCancel={() => setEditModal(null)}
        />
      )}
    </div>
  );
}