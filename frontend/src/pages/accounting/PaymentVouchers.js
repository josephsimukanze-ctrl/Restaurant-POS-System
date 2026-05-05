import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdAdd, MdSearch, MdPrint } from 'react-icons/md';
import { openPrint, a4, header, footer } from '../../utils/print';
import { useLanguage } from '../../context/LanguageContext';
import PVModal from '../../components/PVModal';

const API = process.env.REACT_APP_API_URL || '/api';

const inputStyle = { width: '100%', padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' };
const labelStyle = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 };

export default function PaymentVouchers() {
  const { t } = useLanguage();
  const [rows, setRows]         = useState([]);
  const [search, setSearch]     = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading]   = useState(true);

  const load = () => {
    setLoading(true);
    const q = dateFilter ? `?date=${dateFilter}` : '';
    axios.get(`${API}/payment-vouchers${q}`).then(r => setRows(r.data)).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [dateFilter]);


  const filtered = rows.filter(r =>
    (r.payee || '').toLowerCase().includes(search.toLowerCase()) ||
    (r.reason || '').toLowerCase().includes(search.toLowerCase()) ||
    (r.pv_number || '').toLowerCase().includes(search.toLowerCase())
  );

  const totalAmount = filtered.reduce((s, r) => s + parseFloat(r.amount || 0), 0);

  const handlePrint = () => {
    const fmt = v => parseFloat(v || 0).toFixed(2);
    const label = dateFilter || 'All Dates';
    const rows = filtered.map((r, i) => `
      <tr style="${i%2===1?'background:#fafafa':''}">
        <td>${r.pv_number}</td><td>${r.payment_date}</td>
        <td style="font-weight:600">${r.payee}</td>
        <td>${r.reason || '—'}</td>
        <td style="text-align:right;font-weight:700;color:#dc2626">$${fmt(r.amount)}</td>
      </tr>`).join('');
    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header('Payment Vouchers', 'Accounting', label)}
      <div class="stats" style="grid-template-columns:repeat(2,1fr)">
        <div class="stat"><div class="stat-lbl">Total Vouchers</div><div class="stat-val">${filtered.length}</div></div>
        <div class="stat"><div class="stat-lbl">Total Amount</div><div class="stat-val" style="color:#dc2626">$${fmt(totalAmount)}</div></div>
      </div>
      <table><thead><tr><th>PV Number</th><th>Date</th><th>Payee</th><th>Reason</th><th style="text-align:right">Amount</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr class="tot"><td colspan="4" style="text-align:right">Total</td><td style="text-align:right;color:#dc2626">$${fmt(totalAmount)}</td></tr></tfoot>
      </table>${footer()}</body></html>`);
  };

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, position: 'sticky', top: 0, zIndex: 10, background: '#f1f5f9', paddingBottom: 12 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>{t('Payment Vouchers')}</h2>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={handlePrint} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 16px', fontSize: 14, cursor: 'pointer', color: '#374151', fontWeight: 600 }}>
            <MdPrint /> {t('Print')}
          </button>
          <button onClick={() => setShowModal(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
            <MdAdd /> {t('New Voucher')}
          </button>
        </div>
      </div>

      {/* Summary */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
        <div style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#ef4444' }}>${totalAmount.toFixed(2)}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>Total {dateFilter ? `on ${dateFilter}` : '(all)'}</div>
        </div>
        <div style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#374151' }}>{filtered.length}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>{t('Vouchers')}</div>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 18 }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder={t('Search payee or reason...')} style={{ ...inputStyle, paddingLeft: 36 }} />
        </div>
        <input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)} style={{ ...inputStyle, width: 180 }} />
        {dateFilter && <button onClick={() => setDateFilter('')} style={{ padding: '9px 14px', background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 13, cursor: 'pointer', color: '#374151' }}>Clear</button>}
      </div>

      {/* Table */}
      <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              {['PV Number', 'Date', 'Payee', 'Reason', 'Amount'].map(h => (
                <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{t(h)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={5} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('Loading...')}</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={5} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('No vouchers found')}</td></tr>}
            {filtered.map(row => (
              <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '12px 16px', fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{row.pv_number}</td>
                <td style={{ padding: '12px 16px', fontSize: 13, color: '#64748b' }}>{row.payment_date}</td>
                <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 600, color: '#1e293b' }}>{row.payee}</td>
                <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{row.reason || '—'}</td>
                <td style={{ padding: '12px 16px', fontSize: 15, fontWeight: 700, color: '#ef4444' }}>${parseFloat(row.amount).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
          {filtered.length > 0 && (
            <tfoot>
              <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                <td colSpan={4} style={{ padding: '12px 16px', fontSize: 13, fontWeight: 700, color: '#374151' }}>{t('Total')}</td>
                <td style={{ padding: '12px 16px', fontSize: 15, fontWeight: 800, color: '#ef4444' }}>${totalAmount.toFixed(2)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {showModal && <PVModal onSaved={() => { setShowModal(false); load(); }} onClose={() => setShowModal(false)} />}
    </div>
  );
}
