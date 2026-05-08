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

const inputStyle = { width: '100%', padding: '8px 10px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none', boxSizing: 'border-box' };
const labelStyle = { fontSize: 11, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 3 };
const today = () => new Date().toISOString().slice(0, 10);

const DEST_COLORS = { kitchen: { bg: '#dcfce7', color: '#15803d' }, bar: { bg: '#fef3c7', color: '#b45309' } };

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
    <div style={{ background: '#fff', borderRadius: 14, padding: 24, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 16, color: '#0d1b4b' }}>New SIV — Store → ?</h3>
        <button onClick={onCancel} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 14, marginBottom: 20 }}>
        <div><label style={labelStyle}>{t('Issue To')} *</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {['kitchen', 'bar'].map(loc => {
              const c = DEST_COLORS[loc];
              return (
                <button key={loc} onClick={() => setToLocation(loc)}
                  style={{ flex: 1, padding: '9px', border: toLocation === loc ? `2px solid ${c.color}` : '1px solid #d1d5db', borderRadius: 8, background: toLocation === loc ? c.bg : '#fff', color: toLocation === loc ? c.color : '#374151', fontSize: 13, fontWeight: 700, cursor: 'pointer', textTransform: 'capitalize' }}>
                  {loc}
                </button>
              );
            })}
          </div>
        </div>
        <div><label style={labelStyle}>{t('Date')} *</label><input type="date" style={inputStyle} value={date} onChange={e => setDate(e.target.value)} /></div>
        <div><label style={labelStyle}>{t('Notes')}</label><input style={inputStyle} value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('Optional')} /></div>
      </div>
      <div style={{ background: '#f8fafc', borderRadius: 8, padding: '10px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
        <span style={{ fontWeight: 700, color: '#6366f1' }}>Store</span>
        <span style={{ color: '#94a3b8' }}>→</span>
        <span style={{ fontWeight: 700, color: dc.color, background: dc.bg, padding: '2px 10px', borderRadius: 10, textTransform: 'capitalize' }}>{toLocation}</span>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 12 }}>
        <thead>
          <tr style={{ background: '#f8fafc' }}>
            {[t('Ingredient *'), t('Store Available'), t('Qty to Issue *'), t('Unit'), ''].map(h => (
              <th key={h} style={{ padding: '8px 10px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((row, i) => {
            const isOver = row.available !== null && parseFloat(row.qty || 0) > row.available;
            return (
              <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '6px 4px' }}>
                  <IngredientPicker
                    ingredients={ingredients}
                    value={row.ingredient_id}
                    onChange={(ing) => updateItem(i, 'ingredient_id', ing.id || '')}
                    placeholder={t('— Select —')}
                    minWidth={160}
                  />
                </td>
                <td style={{ padding: '6px 10px', fontSize: 13, color: row.available <= 0 ? '#ef4444' : '#374151', fontWeight: 500 }}>
                  {row.available !== null ? `${row.available.toFixed(3)} ${row.unit || ''}` : '—'}
                </td>
                <td style={{ padding: '6px 4px' }}>
                  <input type="number" min="0" step="0.001" value={row.qty} onChange={e => updateItem(i, 'qty', e.target.value)} placeholder="0"
                    style={{ ...inputStyle, width: 100, borderColor: isOver ? '#ef4444' : '#e2e8f0' }} />
                  {isOver && <div style={{ fontSize: 10, color: '#ef4444', marginTop: 2 }}>Exceeds available</div>}
                </td>
                <td style={{ padding: '6px 10px', fontSize: 13, color: '#64748b' }}>{row.unit || '—'}</td>
                <td style={{ padding: '6px 4px' }}>
                  <button onClick={() => removeRow(i)} disabled={items.length === 1} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 18 }}><MdDelete /></button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <button onClick={addRow} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#f1f5f9', border: 'none', borderRadius: 7, padding: '7px 14px', fontSize: 13, cursor: 'pointer', color: '#374151', marginBottom: 20 }}>
        <MdAdd /> {t('Add Row')}
      </button>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
        <button onClick={onCancel} style={{ padding: '10px 20px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>{t('Cancel')}</button>
        <button onClick={save} disabled={saving} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 20px', background: dc.color, color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
          <MdSave /> {saving ? 'Issuing...' : `Issue to ${toLocation.charAt(0).toUpperCase() + toLocation.slice(1)}`}
        </button>
      </div>
    </div>
  );
}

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
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: '100%', maxWidth: 620, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(0,0,0,0.22)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, color: '#0d1b4b' }}>Edit {siv.siv_number}</h3>
          <button onClick={onCancel} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 14, marginBottom: 20 }}>
          <div><label style={labelStyle}>{t('Issue To')}</label>
            <div style={{ display: 'flex', gap: 8 }}>
              {['kitchen','bar'].map(loc => {
                const c = DEST_COLORS[loc];
                return <button key={loc} onClick={() => setToLocation(loc)}
                  style={{ flex: 1, padding: '9px', border: toLocation===loc?`2px solid ${c.color}`:'1px solid #d1d5db', borderRadius: 8, background: toLocation===loc?c.bg:'#fff', color: toLocation===loc?c.color:'#374151', fontSize: 13, fontWeight: 700, cursor: 'pointer', textTransform: 'capitalize' }}>{loc}</button>;
              })}
            </div>
          </div>
          <div><label style={labelStyle}>{t('Date')} *</label><input type="date" value={date} onChange={e => setDate(e.target.value)} style={inputStyle} /></div>
          <div><label style={labelStyle}>{t('Notes')}</label><input value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('Optional')} style={inputStyle} /></div>
        </div>

        <div style={{ fontSize: 13, fontWeight: 700, color: '#0d1b4b', marginBottom: 10 }}>Items</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 10 }}>
          <thead><tr style={{ background: '#f8fafc' }}>
            {[t('Ingredient *'),t('Store Available'),'Qty *',t('Unit'),''].map(h => (
              <th key={h} style={{ padding: '7px 8px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
            ))}
          </tr></thead>
          <tbody>
            {items.map((row, i) => {
              const isOver = row.available !== null && parseFloat(row.qty||0) > row.available;
              return (
                <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '5px 4px' }}>
                    <IngredientPicker
                      ingredients={ingredients}
                      value={row.ingredient_id}
                      onChange={(ing) => updateItem(i, 'ingredient_id', ing.id || '')}
                      placeholder={t('— Select —')}
                      minWidth={150}
                    />
                  </td>
                  <td style={{ padding: '5px 10px', fontSize: 13, color: row.available<=0?'#ef4444':'#374151' }}>
                    {row.available!==null?`${row.available.toFixed(3)} ${row.unit||''}` : '—'}
                  </td>
                  <td style={{ padding: '5px 4px' }}>
                    <input type="number" min="0" step="0.001" value={row.qty} onChange={e => updateItem(i,'qty',e.target.value)}
                      style={{ ...inputStyle, width: 90, borderColor: isOver?'#ef4444':'#e2e8f0' }} />
                  </td>
                  <td style={{ padding: '5px 10px', fontSize: 13, color: '#64748b' }}>{row.unit||'—'}</td>
                  <td><button onClick={() => removeRow(i)} disabled={items.length===1} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 17 }}><MdDelete /></button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <button onClick={addRow} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#f1f5f9', border: 'none', borderRadius: 7, padding: '7px 14px', fontSize: 13, cursor: 'pointer', marginBottom: 16 }}>
          <MdAdd /> {t('Add Row')}
        </button>

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={save} disabled={saving} style={{ flex: 1, padding: '11px', background: dc.color, color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
            {saving ? t('Loading...') : t('Update SIV')}
          </button>
          <button onClick={onCancel} style={{ padding: '11px 20px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>{t('Cancel')}</button>
        </div>
      </div>
    </div>
  );
}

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
      // Ensure we have line items for every visible SIV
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

  const dateInputStyle = { padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none', cursor: 'pointer' };

  return (
    <div style={{ padding: 32 }}>
      {ConfirmDialog}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#0d1b4b' }}>{t('Store Issue Vouchers (SIV)')}</h2>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={() => {
            const fmt = v => parseFloat(v||0).toFixed(3);
            const DEST = { kitchen: { bg:'#dcfce7', color:'#15803d' }, bar: { bg:'#fef3c7', color:'#b45309' } };
            const tRows = sivs.map((s,i) => {
              const dc = DEST[s.to_location] || DEST.kitchen;
              return `<tr style="${i%2===1?'background:#fafafa':''}">
                <td style="font-weight:700">${s.siv_number}</td>
                <td>${s.date}</td>
                <td style="font-weight:700;color:#6366f1">Store</td>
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
          }} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
            <MdPrint /> {t('Print')}
          </button>
          <button onClick={exportCsv} title="Export current SIVs to CSV"
            style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
            <MdFileDownload /> Export CSV
          </button>
          {!showForm && (
            <button onClick={() => setShowForm(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
              <MdAdd /> {t('New SIV')}
            </button>
          )}
        </div>
      </div>

      {/* Date filter */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20, background: '#fff', padding: '12px 16px', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>{t('Date:')}</span>
        <input type="date" value={fromDate} onChange={e => handleDateChange('from', e.target.value)} style={dateInputStyle} />
        <span style={{ color: '#94a3b8' }}>{t('to')}</span>
        <input type="date" value={toDate} onChange={e => handleDateChange('to', e.target.value)} style={dateInputStyle} />
        <button onClick={() => { setFromDate(today()); setToDate(today()); loadSivs(today(), today()); }}
          style={{ padding: '8px 14px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
          {t('Today')}
        </button>
      </div>

      {showForm && (
        <SIVForm ingredients={ingredients}
          onSaved={() => { setShowForm(false); loadSivs(); }}
          onCancel={() => setShowForm(false)}
        />
      )}

      <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        {loading && <div style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('Loading...')}</div>}
        {!loading && sivs.length === 0 && <div style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('No SIVs for selected date range')}</div>}
        {sivs.map((siv, idx) => {
          const isOpen = expanded === siv.id;
          const det    = details[siv.id];
          const dc     = DEST_COLORS[siv.to_location] || DEST_COLORS.kitchen;
          return (
            <div key={siv.id} style={{ borderBottom: idx < sivs.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
              <div style={{ display: 'flex', alignItems: 'center', padding: '14px 20px', gap: 16 }}>
                <div style={{ flex: 1, cursor: 'pointer' }} onClick={() => toggleExpand(siv.id)}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: '#0d1b4b' }}>{siv.siv_number}</div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{siv.date}{siv.notes ? ` · ${siv.notes}` : ''}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <span style={{ color: '#6366f1', fontWeight: 600 }}>Store</span>
                  <span style={{ color: '#94a3b8' }}>→</span>
                  <span style={{ background: dc.bg, color: dc.color, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600, textTransform: 'capitalize' }}>{siv.to_location}</span>
                </div>
                <button onClick={e => { e.stopPropagation(); setEditModal(siv); }}
                  style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', fontSize: 18, padding: 4 }}>
                  <MdEdit />
                </button>
                <button onClick={e => { e.stopPropagation(); deleteSiv(siv); }}
                  style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 18, padding: 4 }}>
                  <MdDelete />
                </button>
                <button onClick={() => toggleExpand(siv.id)} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 22 }}>
                  {isOpen ? <MdExpandLess /> : <MdExpandMore />}
                </button>
              </div>

              {isOpen && (
                <div style={{ padding: '0 20px 16px', background: '#fafafa', borderTop: '1px solid #f1f5f9' }}>
                  {!det && <div style={{ padding: '16px 0', color: '#94a3b8', fontSize: 13 }}>{t('Loading...')}</div>}
                  {det && (
                    <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 12 }}>
                      <thead>
                        <tr>{['Ingredient', 'Unit', 'Qty Issued'].map(h => (
                          <th key={h} style={{ padding: '8px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
                        ))}</tr>
                      </thead>
                      <tbody>
                        {(det.items || []).map(item => (
                          <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '8px 12px', fontSize: 13, fontWeight: 600, color: '#0d1b4b' }}>{item.ingredient_name}</td>
                            <td style={{ padding: '8px 12px', fontSize: 13, color: '#64748b' }}>{item.unit}</td>
                            <td style={{ padding: '8px 12px', fontSize: 14, fontWeight: 700, color: dc.color }}>{parseFloat(item.qty).toFixed(3)}</td>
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
