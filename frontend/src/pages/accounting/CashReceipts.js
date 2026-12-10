import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdAdd, MdClose, MdSearch, MdEdit, MdDelete, MdAttachMoney, MdReceipt } from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';

// ── UNIFIED PALETTE ─────────────────────────────────────────────────────
const C = {
  primary:      '#0F766E',
  primaryDk:    '#115E59',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  bgRow:        '#F8FAFC',
  border:       '#E2E8F0',
  borderSoft:   '#F1F5F9',
  success:      '#059669',
  successBg:    '#ECFDF5',
  danger:       '#DC2626',
  dangerBg:     '#FEF2F2',
  blue:         '#2563EB',
};

// ── SHARED STYLES ───────────────────────────────────────────────────────
const btnGhost = {
  display: 'flex', alignItems: 'center', gap: 6,
  background: '#fff', border: `1.5px solid ${C.border}`,
  borderRadius: 10, padding: '0 16px', height: 40,
  fontSize: 13.5, fontWeight: 600, color: C.textMain,
  cursor: 'pointer', transition: 'background 0.15s',
};
const btnPrimary = {
  ...btnGhost,
  background: C.primary, borderColor: C.primary,
  color: '#fff', fontWeight: 700,
  boxShadow: '0 4px 12px rgba(15,118,110,0.25)',
};
const ctlSt = {
  height: 40, boxSizing: 'border-box',
  padding: '0 14px', border: `1.5px solid ${C.border}`,
  borderRadius: 10, fontSize: 13.5, outline: 'none',
  background: '#fff', color: C.textMain, fontFamily: 'inherit',
};
const pageSt = {
  padding: '28px 32px', background: C.bgApp, minHeight: '100%',
  fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
};
const tableWrap = {
  background: '#fff', borderRadius: 16,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  border: `1px solid ${C.border}`, overflow: 'hidden',
};
const overlay = {
  position: 'fixed', inset: 0,
  background: 'rgba(15,23,42,0.55)',
  backdropFilter: 'blur(2px)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  padding: 16, zIndex: 1000,
};
const closeBtn = {
  background: C.bgApp, border: 'none',
  width: 32, height: 32, borderRadius: '50%',
  cursor: 'pointer', color: C.textMuted,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  flexShrink: 0, transition: 'background 0.15s',
};
const inputSt = {
  width: '100%', height: 40, boxSizing: 'border-box',
  padding: '0 14px',
  border: `1.5px solid ${C.border}`, borderRadius: 10,
  fontSize: 13.5, outline: 'none', background: '#fff', color: C.textMain,
  fontFamily: 'inherit',
};
const labelSt = {
  fontSize: 11.5, fontWeight: 700, color: C.textMuted,
  display: 'block', marginBottom: 5,
  textTransform: 'uppercase', letterSpacing: '0.04em',
};

// Column widths — 6 columns
const COLS = {
  cr:      140,
  date:    130,
  source:  200,
  notes:   'auto',
  amount:  130,
  actions: 90,
};

const isoToday = () => new Date().toISOString().slice(0, 10);
const EMPTY = { source: '', amount: '', notes: '', receipt_date: isoToday() };

function StatCard({ icon, label, value, sub, color }) {
  return (
    <div style={{
      background: '#fff', borderRadius: 14, padding: '16px 18px',
      flex: '1 1 0', minWidth: 185,
      border: `1px solid ${C.border}`,
      boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
      display: 'flex', alignItems: 'center', gap: 14,
      position: 'relative', overflow: 'hidden',
    }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: color }} />
      <div style={{
        width: 42, height: 42, borderRadius: 12,
        background: `${color}15`, color,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 20, flexShrink: 0,
      }}>{icon}</div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 21, fontWeight: 800, color, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
        <div style={{ fontSize: 12, color: C.textMuted, fontWeight: 500, marginTop: 2 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color: C.textLight, marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
}

export default function CashReceipts() {
  const { t } = useLanguage();
  const today = isoToday();
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [showModal, setShowModal] = useState(false);
  const [editRow, setEditRow] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = (from = fromDate, to = toDate) => {
    setLoading(true);
    const params = [];
    if (from) params.push(`from=${from}`);
    if (to) params.push(`to=${to}`);
    axios.get(`${API}/cash-receipts${params.length ? '?' + params.join('&') : ''}`)
      .then((r) => setRows(Array.isArray(r.data) ? r.data : []))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(fromDate, toDate); }, [fromDate, toDate]); // eslint-disable-line

  // Close modal on Escape
  useEffect(() => {
    if (!showModal) return;
    const h = (e) => { if (e.key === 'Escape') setShowModal(false); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [showModal]);

  const f = (k) => ({
    value: form[k],
    onChange: (e) => setForm((p) => ({ ...p, [k]: e.target.value })),
  });

  const openNew = () => { setEditRow(null); setForm(EMPTY); setShowModal(true); };
  const openEdit = (row) => {
    setEditRow(row);
    setForm({ source: row.source, amount: row.amount, notes: row.notes || '', receipt_date: row.receipt_date });
    setShowModal(true);
  };

  const save = async () => {
    if (!form.source || !form.amount || !form.receipt_date) {
      toast.warning('Fill in all required fields');
      return;
    }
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
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete CR ${row.cr_number}? This cannot be undone.`)) return;
    try {
      await axios.delete(`${API}/cash-receipts/${row.id}`);
      toast.success('Receipt deleted');
      load();
    } catch (err) {
      toast.error('Failed to delete');
    }
  };

  const filtered = rows.filter(
    (r) =>
      (r.source || '').toLowerCase().includes(search.toLowerCase()) ||
      (r.cr_number || '').toLowerCase().includes(search.toLowerCase())
  );

  const totalAmount = filtered.reduce((s, r) => s + parseFloat(r.amount || 0), 0);
  const rangeLabel = fromDate || toDate ? `${fromDate || '…'} → ${toDate || '…'}` : 'All time';

  return (
    <div style={pageSt}>

      {/* Sticky Header */}
      <div style={{
        position: 'sticky', top: 0, zIndex: 10,
        background: C.bgApp, paddingBottom: 12, marginBottom: 20,
        display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between',
        gap: 12, flexWrap: 'wrap',
      }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: C.textMain, letterSpacing: '-0.02em' }}>
            {t('Cash Receipts')}
          </h2>
          <div style={{ fontSize: 13, color: C.textMuted, marginTop: 4 }}>
            {t('Record incoming cash — table sales, room revenue, other sources')}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={openNew} style={btnPrimary}>
            <MdAdd size={16} /> {t('New Receipt')}
          </button>
        </div>
      </div>

      {/* Stat cards */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 20, flexWrap: 'wrap' }}>
        <StatCard
          icon={<MdAttachMoney />}
          label={`Total · ${rangeLabel}`}
          value={`K${totalAmount.toFixed(2)}`}
          color={C.success}
          sub={`${filtered.length} receipt${filtered.length !== 1 ? 's' : ''}`}
        />
        <StatCard
          icon={<MdReceipt />}
          label={t('Receipts')}
          value={filtered.length}
          color={C.primary}
          sub={`${rows.length} total loaded`}
        />
      </div>

      {/* Filters */}
      <div style={{
        background: '#fff', border: `1px solid ${C.border}`,
        borderRadius: 12, padding: '12px 14px',
        marginBottom: 16, display: 'flex', gap: 12,
        alignItems: 'center', flexWrap: 'wrap',
      }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
          <MdSearch style={{
            position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
            color: C.textLight, fontSize: 18,
          }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search source or CR number...')}
            style={{ ...ctlSt, width: '100%', paddingLeft: 38 }}
          />
        </div>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          style={{ ...ctlSt, width: 160 }}
        />
        <span style={{ color: C.textLight, fontSize: 13 }}>{t('to')}</span>
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          style={{ ...ctlSt, width: 160 }}
        />
        <button
          onClick={() => { setFromDate(''); setToDate(''); }}
          style={btnGhost}
        >
          {t('All time')}
        </button>
      </div>

      {/* Table */}
      <div style={tableWrap}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: COLS.cr }} />
              <col style={{ width: COLS.date }} />
              <col style={{ width: COLS.source }} />
              <col style={{ width: COLS.notes }} />
              <col style={{ width: COLS.amount }} />
              <col style={{ width: COLS.actions }} />
            </colgroup>
            <thead>
              <tr style={{ background: C.textMain }}>
                {[
                  { label: 'CR Number', align: 'left' },
                  { label: 'Date', align: 'left' },
                  { label: 'Source', align: 'left' },
                  { label: 'Notes', align: 'left' },
                  { label: 'Amount', align: 'right' },
                  { label: '', align: 'center' },
                ].map((h, i) => (
                  <th key={i} style={{
                    padding: '13px 16px', textAlign: h.align,
                    fontSize: 10.5, fontWeight: 700,
                    color: C.textLight, letterSpacing: '0.05em',
                    textTransform: 'uppercase', whiteSpace: 'nowrap',
                  }}>{h.label ? t(h.label) : ''}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: C.textMuted, fontSize: 13.5 }}>{t('Loading...')}</td></tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr><td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: C.textMuted, fontSize: 13.5 }}>
                  {rows.length === 0 ? t('No receipts in this date range') : t('No receipts match your search')}
                </td></tr>
              )}
              {filtered.map((row, i) => (
                <tr
                  key={row.id}
                  style={{
                    borderBottom: `1px solid ${C.borderSoft}`,
                    background: i % 2 === 0 ? '#fff' : C.bgRow,
                    transition: 'background 0.12s',
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = '#F1F5F9'}
                  onMouseLeave={(e) => e.currentTarget.style.background = i % 2 === 0 ? '#fff' : C.bgRow}
                >
                  <td style={{ padding: '12px 16px', fontSize: 12.5, fontWeight: 600, color: C.textMain, fontFamily: 'ui-monospace, monospace', verticalAlign: 'middle' }}>
                    {row.cr_number}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: C.textMuted, fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                    {row.receipt_date}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 600, color: C.textMain, verticalAlign: 'middle', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {row.source}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151', verticalAlign: 'middle', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {row.notes || '—'}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 14.5, fontWeight: 700, color: C.success, textAlign: 'right', fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                    K{parseFloat(row.amount).toFixed(2)}
                  </td>
                  <td style={{ padding: '12px 16px', verticalAlign: 'middle' }}>
                    <div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                      <button
                        onClick={() => openEdit(row)}
                        title="Edit receipt"
                        style={{
                          background: 'none', border: 'none', cursor: 'pointer',
                          color: C.blue, fontSize: 18, padding: 6, borderRadius: 6,
                          display: 'flex', alignItems: 'center',
                          transition: 'background 0.15s',
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.background = C.bgApp}
                        onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                      >
                        <MdEdit />
                      </button>
                      <button
                        onClick={() => remove(row)}
                        title="Delete receipt"
                        style={{
                          background: 'none', border: 'none', cursor: 'pointer',
                          color: C.danger, fontSize: 18, padding: 6, borderRadius: 6,
                          display: 'flex', alignItems: 'center',
                          transition: 'background 0.15s',
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.background = C.dangerBg}
                        onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                      >
                        <MdDelete />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            {filtered.length > 0 && (
              <tfoot>
                <tr style={{ background: C.textMain }}>
                  <td colSpan={4} style={{ padding: '14px 16px', fontSize: 11, fontWeight: 700, color: C.textLight, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {t('Total')} · {filtered.length} receipt{filtered.length !== 1 ? 's' : ''}
                  </td>
                  <td style={{ padding: '14px 16px', fontSize: 15, fontWeight: 800, color: '#5EEAD4', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    ${totalAmount.toFixed(2)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Modal */}
      {showModal && (
        <div onClick={() => setShowModal(false)} style={overlay}>
          <div onClick={(e) => e.stopPropagation()} style={{
            background: '#fff', borderRadius: 16, padding: 28,
            width: 440, maxWidth: '100%',
            boxShadow: '0 24px 64px rgba(0,0,0,0.30)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: C.textMain }}>
                {editRow ? t('Edit Cash Receipt') : t('New Cash Receipt')}
              </h3>
              <button onClick={() => setShowModal(false)} style={closeBtn}><MdClose size={18} /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={labelSt}>{t('Source *')}</label>
                <input
                  autoFocus
                  style={inputSt}
                  {...f('source')}
                  placeholder={t('e.g. Table Sales, Room Revenue, Other')}
                />
              </div>
              <div>
                <label style={labelSt}>{t('Amount ($) *')}</label>
                <input type="number" min="0" step="0.01" style={inputSt} {...f('amount')} placeholder="0.00" />
              </div>
              <div>
                <label style={labelSt}>{t('Notes')}</label>
                <input style={inputSt} {...f('notes')} placeholder={t('Optional')} />
              </div>
              <div>
                <label style={labelSt}>{t('Receipt Date *')}</label>
                <input type="date" style={inputSt} {...f('receipt_date')} />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
              <button onClick={save} disabled={saving} style={{
                ...btnPrimary,
                flex: 1, justifyContent: 'center',
                height: 44, fontSize: 14,
                opacity: saving ? 0.6 : 1,
                cursor: saving ? 'not-allowed' : 'pointer',
              }}>
                {saving ? t('Saving...') : editRow ? t('Update Receipt') : t('Add Receipt')}
              </button>
              <button onClick={() => setShowModal(false)} style={{
                ...btnGhost,
                height: 44, fontSize: 14,
                justifyContent: 'center',
              }}>
                {t('Cancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}