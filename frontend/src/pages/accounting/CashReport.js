import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { MdAdd, MdEdit, MdClose, MdSave, MdRefresh, MdPrint } from 'react-icons/md';
import { openPrint, a4, header, footer } from '../../utils/print';
import toast from '../../utils/toast';
import { useAuth } from '../../context/AuthContext';
import PVModal from '../../components/PVModal';

const API = process.env.REACT_APP_API_URL || '/api';
const todayStr = () => new Date().toISOString().slice(0, 10);

const STATUS_STYLE = {
  'OK':            { bg: '#dcfce7', color: '#15803d' },
  'Slight Surplus':{ bg: '#dbeafe', color: '#1d4ed8' },
  'Surplus':       { bg: '#dbeafe', color: '#1d4ed8' },
  'Slight Short':  { bg: '#fef3c7', color: '#b45309' },
  'Short':         { bg: '#fee2e2', color: '#dc2626' },
};

const inputStyle = {
  width: '100%', padding: '10px 12px',
  border: '1.5px solid #e2e8f0', borderRadius: 10,
  fontSize: 14, outline: 'none', boxSizing: 'border-box',
};
const labelStyle = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 };

function ReportForm({ date, cashierId, cashierName, onSaved, onCancel, existing }) {
  const [openingFloat, setOpeningFloat]   = useState(existing?.opening_float ?? '');
  const [cashSales, setCashSales]         = useState(0);
  const [cardSales, setCardSales]         = useState(0);
  const [mobileSales, setMobileSales]     = useState(0);
  const [tableCash, setTableCash]         = useState(0);
  const [roomServiceCash, setRoomServiceCash] = useState(0);
  const [lodgeCash, setLodgeCash]         = useState(0);
  const [tillExpenses, setTillExpenses]   = useState(0);
  const [pvList, setPvList]               = useState([]);
  const [showPVModal, setShowPVModal]     = useState(false);
  const [physicalCount, setPhysicalCount] = useState(existing?.physical_count ?? '');
  const [comment, setComment]             = useState(existing?.comment ?? '');
  const [loading, setLoading]             = useState(true);
  const [saving, setSaving]               = useState(false);

  const loadPVs = () => {
    axios.get(`${API}/payment-vouchers?date=${date}&cashier_id=${cashierId}`)
      .then(r => { setPvList(r.data); setTillExpenses(r.data.reduce((s, p) => s + parseFloat(p.amount || 0), 0)); })
      .catch(() => {});
  };

  useEffect(() => {
    axios.get(`${API}/cash-reports/daily?date=${date}&cashier_id=${cashierId}`)
      .then(r => {
        setCashSales(r.data.cash_sales || 0);
        setCardSales(r.data.card_sales || 0);
        setMobileSales(r.data.mobile_sales || 0);
        setTableCash(r.data.table_cash || 0);
        setRoomServiceCash(r.data.room_service_cash || 0);
        setLodgeCash(r.data.lodge_cash || 0);
        setTillExpenses(r.data.till_expenses || 0);
        if (r.data.existing && !existing) {
          setOpeningFloat(r.data.existing.opening_float ?? '');
          setPhysicalCount(r.data.existing.physical_count ?? '');
          setComment(r.data.existing.comment ?? '');
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    loadPVs();
  }, [date, cashierId]); // eslint-disable-line

  const float_    = parseFloat(openingFloat  || 0);
  const expenses_ = parseFloat(tillExpenses  || 0);
  const count_    = parseFloat(physicalCount || 0);
  const expected  = float_ + cashSales - expenses_;
  const difference = count_ - expected;

  const getStatus = (d) => {
    if (d === 0)             return 'OK';
    if (d > 0 && d < 10)    return 'Slight Surplus';
    if (d >= 10)             return 'Surplus';
    if (d < 0 && d > -10)   return 'Slight Short';
    return 'Short';
  };
  const status    = physicalCount !== '' ? getStatus(difference) : '—';
  const statusSt  = STATUS_STYLE[status] || { bg: '#f1f5f9', color: '#64748b' };

  const save = async () => {
    if (openingFloat === '')  { toast.warning('Enter opening float'); return; }
    if (physicalCount === '') { toast.warning('Enter physical closing count'); return; }
    setSaving(true);
    try {
      await axios.post(`${API}/cash-reports`, {
        date, cashier_id: cashierId,
        opening_float: float_, cash_sales: cashSales,
        card_sales: cardSales, mobile_sales: mobileSales,
        till_expenses: tillExpenses, physical_count: count_, comment,
      });
      toast.success('Cash report saved');
      onSaved();
    } catch (err) { toast.error(err.response?.data?.error || 'Error saving');
    } finally { setSaving(false); }
  };

  const row = (label, value, color) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid #f1f5f9' }}>
      <span style={{ fontSize: 13, color: '#64748b' }}>{label}</span>
      <span style={{ fontSize: 14, fontWeight: 600, color: color || '#0d1b4b' }}>${parseFloat(value || 0).toFixed(2)}</span>
    </div>
  );

  if (loading) return <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>Loading POS data...</div>;

  return (
    <div style={{ background: '#fff', borderRadius: 14, padding: 28, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 17, color: '#0d1b4b' }}>{existing ? 'Edit' : 'New'} Cash Report</h3>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 3 }}>{cashierName} · {date}</div>
        </div>
        <button onClick={onCancel} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>

        {/* Left — manual entry */}
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 14 }}>Manual Entry</div>
          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>Opening Float ($) *</label>
            <input type="number" min="0" step="0.01" autoFocus
              value={openingFloat} onChange={e => setOpeningFloat(e.target.value)}
              placeholder="Cash put in till at start of shift"
              style={inputStyle} />
          </div>
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <label style={{ ...labelStyle, marginBottom: 0 }}>Till Expenses (from PVs)</label>
              <button onClick={() => setShowPVModal(true)}
                style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                <MdAdd size={14} /> Add
              </button>
            </div>
            <div style={{ background: '#f8fafc', borderRadius: 8, padding: '8px 12px', fontSize: 14, fontWeight: 700, color: '#dc2626', border: '1.5px solid #e2e8f0' }}>
              ${parseFloat(tillExpenses || 0).toFixed(2)}
            </div>
            {pvList.length > 0 && (
              <div style={{ marginTop: 8, border: '1px solid #f1f5f9', borderRadius: 8, overflow: 'hidden' }}>
                {pvList.map(pv => (
                  <div key={pv.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderBottom: '1px solid #f8fafc', fontSize: 12 }}>
                    <span style={{ color: '#374151', fontWeight: 600 }}>{pv.payee}</span>
                    <span style={{ color: '#64748b', flex: 1, marginLeft: 8 }}>{pv.reason || '—'}</span>
                    <span style={{ color: '#dc2626', fontWeight: 700 }}>${parseFloat(pv.amount).toFixed(2)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>Physical Closing Count ($) *</label>
            <input type="number" min="0" step="0.01"
              value={physicalCount} onChange={e => setPhysicalCount(e.target.value)}
              placeholder="Actual cash counted in till"
              style={{ ...inputStyle, borderColor: '#c9a227', fontWeight: 700, fontSize: 16 }} />
          </div>
          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>Comment</label>
            <input value={comment} onChange={e => setComment(e.target.value)}
              placeholder="Optional note" style={inputStyle} />
          </div>
        </div>

        {/* Right — auto-populated + calculated */}
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 14 }}>
            Auto-populated from POS
            <span style={{ marginLeft: 6, background: '#dcfce7', color: '#15803d', padding: '1px 7px', borderRadius: 10, fontSize: 10, fontWeight: 600 }}>Live</span>
          </div>
          <div style={{ background: '#f8fafc', borderRadius: 10, padding: '4px 16px', marginBottom: 20 }}>
            {row('Opening Float',       openingFloat || 0, '#2563eb')}
            {row('Tables (Rest./Bar)', tableCash,         '#15803d')}
            {row('Room Service',        roomServiceCash,   '#15803d')}
            {row('Rooms (Lodge)',        lodgeCash,         '#15803d')}
            {row('Card Sales',          cardSales,         '#6366f1')}
            {row('Mobile / Transfer',   mobileSales,       '#0891b2')}
            {row('Till Expenses',       expenses_,         '#dc2626')}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#374151' }}>Expected in Till</span>
              <span style={{ fontSize: 15, fontWeight: 800, color: '#0d1b4b' }}>${expected.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#374151' }}>Physical Count</span>
              <span style={{ fontSize: 15, fontWeight: 800, color: '#c9a227' }}>{physicalCount !== '' ? `$${count_.toFixed(2)}` : '—'}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0' }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: '#374151' }}>Difference</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {physicalCount !== '' && (
                  <>
                    <span style={{ fontSize: 16, fontWeight: 800, color: difference >= 0 ? '#15803d' : '#dc2626' }}>
                      {difference >= 0 ? '+' : ''}${difference.toFixed(2)}
                    </span>
                    <span style={{ background: statusSt.bg, color: statusSt.color, padding: '2px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700 }}>{status}</span>
                  </>
                )}
                {physicalCount === '' && <span style={{ color: '#94a3b8', fontSize: 13 }}>Enter count above</span>}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
        <button onClick={onCancel} style={{ padding: '11px 22px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>Cancel</button>
        <button onClick={save} disabled={saving} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '11px 24px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer' }}>
          <MdSave /> {saving ? 'Saving...' : 'Save Report'}
        </button>
      </div>

      {showPVModal && (
        <PVModal
          defaultDate={date}
          onSaved={() => { setShowPVModal(false); loadPVs(); }}
          onClose={() => setShowPVModal(false)}
        />
      )}
    </div>
  );
}

export default function CashReport() {
  const { user } = useAuth();
  const [reports, setReports]     = useState([]);
  const [cashiers, setCashiers]   = useState([]);
  const [fromDate, setFromDate]   = useState(todayStr());
  const [toDate, setToDate]       = useState(todayStr());
  const [loading, setLoading]     = useState(true);
  const [showForm, setShowForm]   = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [formDate, setFormDate]   = useState(todayStr());
  const [formCashier, setFormCashier] = useState(null);

  const loadReports = useCallback((from = fromDate, to = toDate) => {
    setLoading(true);
    axios.get(`${API}/cash-reports?from=${from}&to=${to}`)
      .then(r => setReports(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [fromDate, toDate]);

  const loadCashiers = (date) => {
    const q = date ? `?date=${date}` : '';
    axios.get(`${API}/cash-reports/cashiers${q}`)
      .then(r => setCashiers(r.data))
      .catch(() => {});
  };

  useEffect(() => { loadReports(); loadCashiers(todayStr()); }, []); // eslint-disable-line

  // Refetch when the form's date changes — admins/managers with activity on
  // that date should appear in the picker even if they're not till-keepers.
  useEffect(() => { if (showForm) loadCashiers(formDate); }, [formDate, showForm]);

  const handleDateChange = (field, val) => {
    const next = { from: fromDate, to: toDate, [field]: val };
    if (field === 'from') setFromDate(val);
    else setToDate(val);
    loadReports(next.from, next.to);
  };

  const openNew = () => {
    // The manager / admin creates the report on behalf of each cashier.
    // Don't pre-select a cashier — force them to pick from the dropdown so
    // the in-form duplicate-check can fire when they choose someone.
    setFormDate(todayStr());
    setEditTarget(null);
    setFormCashier(null);
    setShowForm(true);
  };

  const openEdit = (rep) => {
    setFormDate(rep.date);
    setEditTarget(rep);
    setFormCashier({ id: rep.cashier_id, full_name: rep.cashier_name });
    setShowForm(true);
  };

  const dateInputStyle = { padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none', cursor: 'pointer' };

  const statusSt = (s) => STATUS_STYLE[s] || { bg: '#f1f5f9', color: '#64748b' };

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#0d1b4b' }}>Cash Reports</h2>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>End-of-shift till reconciliation per cashier</div>
        </div>
        {!showForm && (
          <button onClick={openNew} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
            <MdAdd /> New Report
          </button>
        )}
      </div>

      {/* Date filter */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20, background: '#fff', padding: '12px 16px', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>Date:</span>
        <input type="date" value={fromDate} onChange={e => handleDateChange('from', e.target.value)} style={dateInputStyle} />
        <span style={{ color: '#94a3b8' }}>to</span>
        <input type="date" value={toDate} onChange={e => handleDateChange('to', e.target.value)} style={dateInputStyle} />
        <button onClick={() => { const t = todayStr(); setFromDate(t); setToDate(t); loadReports(t, t); }}
          style={{ padding: '8px 14px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>Today</button>
        <button onClick={() => {
          const fmt = v => parseFloat(v||0).toFixed(2);
          const tRows = reports.map((r,i) => {
            const diff = parseFloat(r.difference);
            return `<tr style="${i%2===1?'background:#fafafa':''}">
              <td>${r.date}</td><td style="font-weight:600">${r.cashier_name}</td>
              <td style="text-align:right;color:#2563eb">$${fmt(r.opening_float)}</td>
              <td style="text-align:right;color:#16a34a">$${fmt(r.cash_sales)}</td>
              <td style="text-align:right;color:#dc2626">$${fmt(r.till_expenses)}</td>
              <td style="text-align:right;font-weight:700">$${fmt(r.expected)}</td>
              <td style="text-align:right;color:#c9a227;font-weight:700">$${fmt(r.physical_count)}</td>
              <td style="text-align:right;font-weight:800;color:${diff>=0?'#16a34a':'#dc2626'}">${diff>=0?'+':''}$${fmt(diff)}</td>
              <td style="text-align:center;font-weight:700;font-size:10px">${r.status}</td>
              <td style="font-size:10px;color:#6b7280">${r.comment||'—'}</td>
            </tr>`;
          }).join('');
          openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
            ${header('Cash Reports', 'Accounting — Till Reconciliation', `${fromDate} — ${toDate}`)}
            <table><thead><tr><th>Date</th><th>Cashier</th><th style="text-align:right">Float</th><th style="text-align:right">Cash Sales</th><th style="text-align:right">Expenses</th><th style="text-align:right">Expected</th><th style="text-align:right">Counted</th><th style="text-align:right">Difference</th><th style="text-align:center">Status</th><th>Comment</th></tr></thead>
            <tbody>${tRows}</tbody></table>${footer()}</body></html>`);
        }} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '8px 14px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
          <MdPrint size={14} /> Print
        </button>
        <button onClick={() => loadReports()} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '8px 14px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
          <MdRefresh size={14} /> Refresh
        </button>
      </div>

      {/* Form */}
      {showForm && (
        <>
          {/* Cashier + date — always visible. Cashier must be picked before the form renders. */}
          <div style={{ background: '#fff', borderRadius: 12, padding: '14px 18px', marginBottom: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>Date:</span>
            <input type="date" value={formDate} onChange={e => {
              const d = e.target.value;
              setFormDate(d);
              if (!formCashier) return;
              const existing = reports.find(r => r.date === d && r.cashier_id === formCashier.id);
              if (existing && !editTarget) toast.info(`${formCashier.full_name} already has a report for ${d} — loaded for edit.`);
              setEditTarget(existing || null);
            }} style={{ padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none' }} />
            <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>Cashier:</span>
            <select value={formCashier?.id || ''} onChange={e => {
              const c = cashiers.find(c => c.id === parseInt(e.target.value));
              if (!c) { setFormCashier(null); setEditTarget(null); return; }
              setFormCashier(c);
              const existing = reports.find(r => r.date === formDate && r.cashier_id === c.id);
              if (existing) toast.info(`${c.full_name} already has a report for ${formDate} — loaded for edit.`);
              setEditTarget(existing || null);
            }} style={{ padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none', minWidth: 200 }}>
              <option value="">— Pick a cashier —</option>
              {cashiers.map(c => <option key={c.id} value={c.id}>{c.full_name}{c.role ? ` (${c.role})` : ''}</option>)}
            </select>
            {!formCashier && (
              <span style={{ fontSize: 12, color: '#94a3b8', fontStyle: 'italic' }}>Pick a cashier to begin</span>
            )}
          </div>
          {formCashier && (
            <ReportForm
              key={`${formDate}-${formCashier.id}`}
              date={formDate}
              cashierId={formCashier.id}
              cashierName={formCashier.full_name}
              existing={editTarget}
              onSaved={() => { setShowForm(false); loadReports(); }}
              onCancel={() => setShowForm(false)}
            />
          )}
        </>
      )}

      {/* History table */}
      <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: '#0d1b4b' }}>
              {['Date', 'Cashier', 'Opening Float', 'Cash Sales', 'Expenses', 'Expected', 'Physical Count', 'Difference', 'Status', 'Comment', ''].map((h, i) => (
                <th key={h} style={{ padding: '11px 14px', textAlign: i >= 2 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#94a3b8', whiteSpace: 'nowrap', letterSpacing: '0.04em' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={11} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>Loading...</td></tr>}
            {!loading && reports.length === 0 && <tr><td colSpan={11} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No cash reports for selected period</td></tr>}
            {reports.map((r, i) => {
              const ss = statusSt(r.status);
              return (
                <tr key={r.id} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                  <td style={{ padding: '11px 14px', color: '#475569', whiteSpace: 'nowrap' }}>{r.date}</td>
                  <td style={{ padding: '11px 14px', fontWeight: 600, color: '#0d1b4b' }}>{r.cashier_name}</td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', color: '#2563eb', fontWeight: 600 }}>${parseFloat(r.opening_float).toFixed(2)}</td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', color: '#15803d', fontWeight: 600 }}>${parseFloat(r.cash_sales).toFixed(2)}</td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', color: '#dc2626' }}>${parseFloat(r.till_expenses).toFixed(2)}</td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 700 }}>${parseFloat(r.expected).toFixed(2)}</td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', color: '#c9a227', fontWeight: 700 }}>${parseFloat(r.physical_count).toFixed(2)}</td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 800, color: parseFloat(r.difference) >= 0 ? '#15803d' : '#dc2626' }}>
                    {parseFloat(r.difference) >= 0 ? '+' : ''}${parseFloat(r.difference).toFixed(2)}
                  </td>
                  <td style={{ padding: '11px 14px', textAlign: 'right' }}>
                    <span style={{ background: ss.bg, color: ss.color, padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}>{r.status}</span>
                  </td>
                  <td style={{ padding: '11px 14px', color: '#64748b', fontSize: 12, maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.comment || '—'}</td>
                  <td style={{ padding: '11px 14px' }}>
                    <button onClick={() => openEdit(r)} style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', fontSize: 17 }}><MdEdit /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
