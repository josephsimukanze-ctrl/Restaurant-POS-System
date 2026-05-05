import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdAdd, MdClose, MdSearch, MdEdit, MdDelete } from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';

const inputStyle = { width: '100%', padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' };
const labelStyle = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 };

const EMPTY = { source: '', amount: '', notes: '', receipt_date: new Date().toISOString().slice(0, 10) };

export default function CashReceipts() {
  const { t } = useLanguage();
  const today = new Date().toISOString().slice(0, 10);
  const [rows, setRows]           = useState([]);
  const [search, setSearch]       = useState('');
  const [fromDate, setFromDate]   = useState(today);
  const [toDate, setToDate]       = useState(today);
  const [showModal, setShowModal] = useState(false);
  const [editRow, setEditRow]     = useState(null);
  const [form, setForm]           = useState(EMPTY);
  const [saving, setSaving]       = useState(false);
  const [loading, setLoading]     = useState(true);

  const load = (from = fromDate, to = toDate) => {
    setLoading(true);
    const params = [];
    if (from) params.push(`from=${from}`);
    if (to)   params.push(`to=${to}`);
    axios.get(`${API}/cash-receipts${params.length ? '?' + params.join('&') : ''}`).then(r => setRows(r.data)).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { load(fromDate, toDate); }, [fromDate, toDate]); // eslint-disable-line

  const f = k => ({ value: form[k], onChange: e => setForm(p => ({ ...p, [k]: e.target.value })) });

  const openNew = () => { setEditRow(null); setForm(EMPTY); setShowModal(true); };
  const openEdit = (row) => { setEditRow(row); setForm({ source: row.source, amount: row.amount, notes: row.notes || '', receipt_date: row.receipt_date }); setShowModal(true); };

  const save = async () => {
    if (!form.source || !form.amount || !form.receipt_date) { toast.warning('Fill in all required fields'); return; }
    setSaving(true);
    try {
      if (editRow) {
        await axios.put(`${API}/cash-receipts/${editRow.id}`, form);
        toast.success('Receipt updated');
      } else {
        await axios.post(`${API}/cash-receipts`, form);
        toast.success('Receipt added');
      }
      setShowModal(false);
      setForm(EMPTY);
      setEditRow(null);
      load();
    } catch (err) { toast.error(err.response?.data?.error || 'Error');
    } finally { setSaving(false); }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete CR ${row.cr_number}? This cannot be undone.`)) return;
    try {
      await axios.delete(`${API}/cash-receipts/${row.id}`);
      toast.success('Receipt deleted');
      load();
    } catch (err) { toast.error('Failed to delete'); }
  };

  const filtered = rows.filter(r =>
    (r.source || '').toLowerCase().includes(search.toLowerCase()) ||
    (r.cr_number || '').toLowerCase().includes(search.toLowerCase())
  );

  const totalAmount = filtered.reduce((s, r) => s + parseFloat(r.amount || 0), 0);

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, position: 'sticky', top: 0, zIndex: 10, background: '#f1f5f9', paddingBottom: 12 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>{t('Cash Receipts')}</h2>
        <button onClick={openNew} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#10b981', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
          <MdAdd /> {t('New Receipt')}
        </button>
      </div>

      <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
        <div style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#10b981' }}>${totalAmount.toFixed(2)}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>Total {fromDate || toDate ? `${fromDate || '…'} → ${toDate || '…'}` : '(all time)'}</div>
        </div>
        <div style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#374151' }}>{filtered.length}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>{t('Receipts')}</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 18 }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder={t('Search source or CR number...')} style={{ ...inputStyle, paddingLeft: 36 }} />
        </div>
        <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} style={{ ...inputStyle, width: 160 }} />
        <span style={{ color: '#94a3b8', fontSize: 13 }}>to</span>
        <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} style={{ ...inputStyle, width: 160 }} />
        <button onClick={() => { setFromDate(''); setToDate(''); }} style={{ padding: '9px 16px', background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#374151', whiteSpace: 'nowrap' }}>All</button>
      </div>

      <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              {['CR Number', 'Date', 'Source', 'Notes', 'Amount', ''].map(h => (
                <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{t(h)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('Loading...')}</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('No receipts found')}</td></tr>}
            {filtered.map(row => (
              <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '12px 16px', fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{row.cr_number}</td>
                <td style={{ padding: '12px 16px', fontSize: 13, color: '#64748b' }}>{row.receipt_date}</td>
                <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 600, color: '#1e293b' }}>{row.source}</td>
                <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{row.notes || '—'}</td>
                <td style={{ padding: '12px 16px', fontSize: 15, fontWeight: 700, color: '#10b981' }}>${parseFloat(row.amount).toFixed(2)}</td>
                <td style={{ padding: '12px 16px', display: 'flex', gap: 8 }}>
                  <button onClick={() => openEdit(row)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#3b82f6', fontSize: 18 }}><MdEdit /></button>
                  <button onClick={() => remove(row)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', fontSize: 18 }}><MdDelete /></button>
                </td>
              </tr>
            ))}
          </tbody>
          {filtered.length > 0 && (
            <tfoot>
              <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                <td colSpan={4} style={{ padding: '12px 16px', fontSize: 13, fontWeight: 700, color: '#374151' }}>{t('Total')}</td>
                <td style={{ padding: '12px 16px', fontSize: 15, fontWeight: 800, color: '#10b981' }}>${totalAmount.toFixed(2)}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: 420, boxShadow: '0 24px 64px rgba(0,0,0,0.22)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 17 }}>{editRow ? t('Edit Cash Receipt') : t('New Cash Receipt')}</h3>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div><label style={labelStyle}>{t('Source *')}</label><input autoFocus style={inputStyle} {...f('source')} placeholder={t('e.g. Table Sales, Room Revenue, Other')} /></div>
              <div><label style={labelStyle}>{t('Amount ($) *')}</label><input type="number" min="0" step="0.01" style={inputStyle} {...f('amount')} /></div>
              <div><label style={labelStyle}>{t('Notes')}</label><input style={inputStyle} {...f('notes')} placeholder="Optional" /></div>
              <div><label style={labelStyle}>{t('Receipt Date *')}</label><input type="date" style={inputStyle} {...f('receipt_date')} /></div>
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              <button onClick={save} disabled={saving} style={{ flex: 1, padding: '11px', background: '#10b981', color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                {saving ? t('Saving...') : editRow ? t('Update Receipt') : t('Add Receipt')}
              </button>
              <button onClick={() => setShowModal(false)} style={{ padding: '11px 20px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>{t('Cancel')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
