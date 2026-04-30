import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdPayment, MdClose, MdRefresh, MdSearch, MdPrint } from 'react-icons/md';
import { openPrint, a4, header, footer } from '../../utils/print';
import toast from '../../utils/toast';

const API = process.env.REACT_APP_API_URL || '/api';

const inputStyle = { width: '100%', padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' };
const labelStyle = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 };

const STATUS_STYLE = {
  unpaid:  { bg: '#fee2e2', color: '#dc2626' },
  partial: { bg: '#fef3c7', color: '#b45309' },
  paid:    { bg: '#dcfce7', color: '#15803d' },
};

function PayModal({ ap, onPaid, onCancel }) {
  const [amount, setAmount]     = useState(parseFloat(ap.balance).toFixed(2));
  const [date, setDate]         = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes]       = useState('');
  const [saving, setSaving]     = useState(false);

  const save = async () => {
    const paid = parseFloat(amount);
    if (!paid || paid <= 0) { toast.warning('Enter a valid amount'); return; }
    if (paid > parseFloat(ap.balance)) { toast.warning('Amount exceeds balance'); return; }
    setSaving(true);
    try {
      await axios.post(`${API}/ap-payments`, { ap_id: ap.id, amount: paid, payment_date: date, notes });
      onPaid();
    } catch (err) { toast.error(err.response?.data?.error || 'Error');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: 420, boxShadow: '0 24px 64px rgba(0,0,0,0.22)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, fontSize: 17 }}>Pay Supplier</h3>
          <button onClick={onCancel} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
        </div>

        <div style={{ background: '#f8fafc', borderRadius: 8, padding: '12px 16px', marginBottom: 20 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#1e293b' }}>{ap.supplier_name}</div>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>GRN: {ap.grn_number}</div>
          <div style={{ display: 'flex', gap: 24, marginTop: 8 }}>
            <div><div style={{ fontSize: 11, color: '#94a3b8' }}>Original</div><div style={{ fontWeight: 700 }}>${parseFloat(ap.amount).toFixed(2)}</div></div>
            <div><div style={{ fontSize: 11, color: '#94a3b8' }}>Paid</div><div style={{ fontWeight: 700, color: '#15803d' }}>${parseFloat(ap.paid_amount).toFixed(2)}</div></div>
            <div><div style={{ fontSize: 11, color: '#94a3b8' }}>Balance</div><div style={{ fontWeight: 700, color: '#dc2626' }}>${parseFloat(ap.balance).toFixed(2)}</div></div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={labelStyle}>Amount to Pay *</label>
            <input type="number" min="0" step="0.01" max={ap.balance} style={inputStyle} value={amount} onChange={e => setAmount(e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>Payment Date *</label>
            <input type="date" style={inputStyle} value={date} onChange={e => setDate(e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>Notes</label>
            <input style={inputStyle} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional" />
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

export default function AccountPayables() {
  const [rows, setRows]         = useState([]);
  const [search, setSearch]     = useState('');
  const [filter, setFilter]     = useState('all');
  const [payModal, setPayModal] = useState(null);
  const [loading, setLoading]   = useState(true);

  const load = () => {
    setLoading(true);
    axios.get(`${API}/account-payables`).then(r => setRows(r.data)).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const filtered = rows.filter(r => {
    const matchSearch = (r.supplier_name || '').toLowerCase().includes(search.toLowerCase()) || (r.grn_number || '').toLowerCase().includes(search.toLowerCase());
    const matchFilter = filter === 'all' || r.status === filter;
    return matchSearch && matchFilter;
  });

  const totalOutstanding = rows.filter(r => r.status !== 'paid').reduce((s, r) => s + parseFloat(r.balance || 0), 0);
  const totalUnpaid      = rows.filter(r => r.status === 'unpaid').length;
  const totalPartial     = rows.filter(r => r.status === 'partial').length;

  const handlePrint = () => {
    const fmt = v => parseFloat(v || 0).toFixed(2);
    const rows = filtered.map((r, i) => {
      const ss = STATUS_STYLE[r.status] || STATUS_STYLE.unpaid;
      return `<tr style="${i%2===1?'background:#fafafa':''}">
        <td style="font-weight:600">${r.grn_number}</td>
        <td style="font-weight:600">${r.supplier_name}</td>
        <td>${r.created_at?.slice(0,10) || ''}</td>
        <td style="text-align:right">$${fmt(r.amount)}</td>
        <td style="text-align:right;color:#15803d">$${fmt(r.paid_amount)}</td>
        <td style="text-align:right;font-weight:700;color:${r.status!=='paid'?'#dc2626':'#64748b'}">$${fmt(r.balance)}</td>
        <td style="text-align:center;font-weight:700;color:${ss.color};text-transform:capitalize">${r.status}</td>
      </tr>`;
    }).join('');
    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header('Account Payables', 'Accounting', filter === 'all' ? 'All Statuses' : filter.charAt(0).toUpperCase()+filter.slice(1))}
      <div class="stats" style="grid-template-columns:repeat(3,1fr)">
        <div class="stat"><div class="stat-lbl">Total Outstanding</div><div class="stat-val" style="color:#dc2626">$${fmt(totalOutstanding)}</div></div>
        <div class="stat"><div class="stat-lbl">Unpaid</div><div class="stat-val">${totalUnpaid}</div></div>
        <div class="stat"><div class="stat-lbl">Partial</div><div class="stat-val">${totalPartial}</div></div>
      </div>
      <table><thead><tr><th>GRN</th><th>Supplier</th><th>Date</th><th style="text-align:right">Total</th><th style="text-align:right">Paid</th><th style="text-align:right">Balance</th><th style="text-align:center">Status</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr class="tot"><td colspan="5" style="text-align:right">Total Outstanding</td><td style="text-align:right;color:#dc2626">$${fmt(totalOutstanding)}</td><td></td></tr></tfoot>
      </table>${footer()}</body></html>`);
  };

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>Account Payables</h2>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={handlePrint} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 14, cursor: 'pointer', color: '#374151', fontWeight: 600 }}>
            <MdPrint /> Print
          </button>
          <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 14, cursor: 'pointer', color: '#374151' }}>
            <MdRefresh /> Refresh
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
        {[
          { label: 'Total Outstanding', value: `$${totalOutstanding.toFixed(2)}`, color: '#dc2626', big: true },
          { label: 'Unpaid',   value: totalUnpaid,  color: '#dc2626' },
          { label: 'Partial',  value: totalPartial, color: '#b45309' },
          { label: 'Total APs', value: rows.length, color: '#374151' },
        ].map(s => (
          <div key={s.label} style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', minWidth: 130 }}>
            <div style={{ fontSize: s.big ? 22 : 26, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 18 }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search supplier or GRN..." style={{ ...inputStyle, paddingLeft: 36 }} />
        </div>
        <div style={{ display: 'flex', gap: 0, borderRadius: 8, overflow: 'hidden', border: '1px solid #e2e8f0' }}>
          {[['all','All'], ['unpaid','Unpaid'], ['partial','Partial'], ['paid','Paid']].map(([val, label]) => (
            <button key={val} onClick={() => setFilter(val)}
              style={{ padding: '9px 16px', background: filter === val ? '#3b82f6' : '#fff', color: filter === val ? '#fff' : '#374151', border: 'none', fontSize: 13, fontWeight: filter === val ? 700 : 400, cursor: 'pointer' }}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              {['GRN', 'Supplier', 'Date', 'Total Amount', 'Paid', 'Balance', 'Status', ''].map(h => (
                <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>Loading...</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No payables found</td></tr>}
            {filtered.map(row => {
              const ss = STATUS_STYLE[row.status] || STATUS_STYLE.unpaid;
              return (
                <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '12px 16px', fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{row.grn_number}</td>
                  <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 600, color: '#1e293b' }}>{row.supplier_name}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#64748b' }}>{row.created_at?.slice(0, 10)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 600 }}>${parseFloat(row.amount).toFixed(2)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 14, color: '#15803d', fontWeight: 600 }}>${parseFloat(row.paid_amount).toFixed(2)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 700, color: row.status !== 'paid' ? '#dc2626' : '#64748b' }}>${parseFloat(row.balance).toFixed(2)}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ background: ss.bg, color: ss.color, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700, textTransform: 'capitalize' }}>{row.status}</span>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    {row.status !== 'paid' && (
                      <button onClick={() => setPayModal(row)}
                        style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 7, padding: '7px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                        <MdPayment size={15} /> Pay
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {payModal && (
        <PayModal ap={payModal} onPaid={() => { setPayModal(null); load(); }} onCancel={() => setPayModal(null)} />
      )}
    </div>
  );
}
