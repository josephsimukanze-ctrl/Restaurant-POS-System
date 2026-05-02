import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { MdPrint, MdRefresh } from 'react-icons/md';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';
const todayStr = () => new Date().toISOString().slice(0, 10);

const fmt = (d) => new Date(d + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const fmtDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

const METHOD_COLOR = { Cash: '#15803d', Card: '#2563eb', 'Mobile Money': '#7c3aed' };

export default function ZReport() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const isManager = user && ['Administrator', 'Manager'].includes(user.role);

  const [date, setDate]         = useState(todayStr());
  const [cashierId, setCashierId] = useState(user?.id || '');
  const [cashiers, setCashiers]  = useState([]);
  const [data, setData]          = useState(null);
  const [loading, setLoading]    = useState(false);

  const load = useCallback((d = date, cid = cashierId) => {
    setLoading(true);
    const params = cid ? `?date=${d}&cashier_id=${cid}` : `?date=${d}`;
    axios.get(`${API}/reports/z-report${params}`)
      .then(r => setData(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [date, cashierId]); // eslint-disable-line

  const loadCashiers = (d) => {
    axios.get(`${API}/reports/cashiers?from=${d}&to=${d}`)
      .then(r => setCashiers(r.data))
      .catch(() => {});
  };

  useEffect(() => { load(); if (isManager) loadCashiers(date); }, []); // eslint-disable-line

  const handleDateChange = (d) => {
    setDate(d);
    load(d, cashierId);
    if (isManager) loadCashiers(d);
  };

  const handleCashierChange = (cid) => {
    setCashierId(cid);
    load(date, cid);
  };

  const print = () => {
    if (!data) return;
    const fmt2 = (v) => parseFloat(v || 0).toFixed(2);
    const printedAt = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const cashierName = data.cashier?.full_name || user?.firstName + ' ' + user?.lastName || 'All Cashiers';

    const paymentRows = (data.payments || []).map(p =>
      `<tr><td>${p.method}</td><td style="text-align:right">${p.count}</td><td style="text-align:right;font-weight:700">$${fmt2(p.total)}</td></tr>`
    ).join('');

    const txRows = (data.orders || []).map((o, i) => {
      const isRev = o.status === 'reversed';
      const loc = o.table_number ? `Table ${o.table_number}` : o.guest_name ? `Room — ${o.guest_name}` : '—';
      return `<tr style="${isRev ? 'opacity:0.5;text-decoration:line-through' : i%2===1 ? 'background:#f9fafb' : ''}">
        <td>${fmt(o.created_at)}</td>
        <td>${o.order_number}</td>
        <td>${loc}</td>
        <td style="text-align:right;font-weight:600">${isRev ? 'VOID' : '$'+fmt2(o.total_amount)}</td>
      </tr>`;
    }).join('');

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
    <style>
      @page{size:80mm auto;margin:4mm}
      *{box-sizing:border-box;margin:0;padding:0}
      body{font-family:'Courier New',monospace;font-size:11px;width:72mm;color:#000}
      .c{text-align:center}.sep{text-align:center;margin:6px 0;font-size:10px}
      table{width:100%;border-collapse:collapse}
      td,th{padding:2px 4px}
      th{font-weight:700;border-bottom:1px solid #000}
      .total-row td{font-weight:800;border-top:1px solid #000;font-size:12px}
      h2{font-size:14px;font-weight:900}
    </style></head><body>
    <div class="c"><h2>SIDAN Hub</h2><div>Z-REPORT</div></div>
    <div class="sep">================================</div>
    <table><tbody>
      <tr><td>Date</td><td style="text-align:right">${fmtDate(date)}</td></tr>
      <tr><td>Cashier</td><td style="text-align:right">${cashierName}</td></tr>
      <tr><td>Printed</td><td style="text-align:right">${printedAt}</td></tr>
    </tbody></table>
    <div class="sep">================================</div>
    <div style="font-weight:700;margin-bottom:4px">PAYMENT SUMMARY</div>
    <table><thead><tr><th>Method</th><th style="text-align:right">Count</th><th style="text-align:right">Amount</th></tr></thead>
    <tbody>${paymentRows}</tbody>
    <tfoot><tr class="total-row"><td>TOTAL</td><td style="text-align:right">${data.summary.total_orders}</td><td style="text-align:right">$${fmt2(data.summary.total_revenue)}</td></tr></tfoot>
    </table>
    <div class="sep">================================</div>
    <div style="font-weight:700;margin-bottom:4px">TRANSACTIONS</div>
    <table><thead><tr><th>Time</th><th>Order#</th><th>Location</th><th style="text-align:right">Total</th></tr></thead>
    <tbody>${txRows}</tbody></table>
    <div class="sep">================================</div>
    <table><tbody>
      <tr><td>Total Orders</td><td style="text-align:right;font-weight:700">${data.summary.total_orders}</td></tr>
      <tr><td>Reversals/Voids</td><td style="text-align:right">${data.summary.total_reversals}</td></tr>
      <tr><td style="font-weight:800">NET REVENUE</td><td style="text-align:right;font-weight:800">$${fmt2(data.summary.total_revenue)}</td></tr>
    </tbody></table>
    <div class="sep">================================</div>
    <div class="c" style="margin-top:8px;font-size:10px">*** END OF Z-REPORT ***</div>
    </body></html>`;

    const w = window.open('', '_blank', 'width=340,height=600');
    if (!w) return;
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 300);
  };

  const inputSt = { padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none' };

  const paymentMap = {};
  (data?.payments || []).forEach(p => { paymentMap[p.method] = p; });

  const closed   = (data?.orders || []).filter(o => o.status === 'closed');
  const reversed = (data?.orders || []).filter(o => o.status === 'reversed');

  return (
    <div style={{ padding: 32 }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, position: 'sticky', top: 0, zIndex: 10, background: '#f1f5f9', paddingBottom: 12, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#0d1b4b' }}>{t('Z-Report')}</h2>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>{t('End-of-shift sales summary')}</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={() => load()} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 16px', background: '#f1f5f9', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
            <MdRefresh /> {t('Refresh')}
          </button>
          <button onClick={print} disabled={!data} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 20px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, cursor: 'pointer', fontSize: 13, fontWeight: 700 }}>
            <MdPrint /> {t('Print Z-Report')}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 24, background: '#fff', padding: '14px 18px', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', flexWrap: 'wrap', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>{t('Date')}</div>
          <input type="date" value={date} onChange={e => handleDateChange(e.target.value)} style={inputSt} />
        </div>
        {isManager && (
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>{t('Cashier')}</div>
            <select value={cashierId} onChange={e => handleCashierChange(e.target.value)} style={{ ...inputSt, minWidth: 180 }}>
              {cashiers.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              {cashiers.length === 0 && <option value={user?.id}>{user?.firstName} {user?.lastName}</option>}
            </select>
          </div>
        )}
        <button onClick={() => { const t = todayStr(); setDate(t); load(t, cashierId); if (isManager) loadCashiers(t); }}
          style={{ marginTop: 18, padding: '9px 16px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
          {t('Today')}
        </button>
      </div>

      {loading && <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>{t('Loading...')}</div>}

      {!loading && data && (
        <>
          {/* Summary cards */}
          <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
            <div style={{ background: '#fff', borderRadius: 14, padding: '18px 22px', flex: 1, minWidth: 140, boxShadow: '0 2px 8px rgba(0,0,0,0.07)', borderLeft: '4px solid #0d1b4b', textAlign: 'center' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>{t('Orders')}</div>
              <div style={{ fontSize: 30, fontWeight: 800, color: '#0d1b4b' }}>{data.summary.total_orders}</div>
            </div>
            <div style={{ background: '#fff', borderRadius: 14, padding: '18px 22px', flex: 1, minWidth: 160, boxShadow: '0 2px 8px rgba(0,0,0,0.07)', borderLeft: '4px solid #10b981', textAlign: 'center' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>{t('Net Revenue')}</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: '#15803d' }}>${data.summary.total_revenue.toFixed(2)}</div>
            </div>
            {(data.payments || []).map(p => (
              <div key={p.method} style={{ background: '#fff', borderRadius: 14, padding: '18px 22px', flex: 1, minWidth: 140, boxShadow: '0 2px 8px rgba(0,0,0,0.07)', borderLeft: `4px solid ${METHOD_COLOR[p.method] || '#64748b'}`, textAlign: 'center' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>{p.method}</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: METHOD_COLOR[p.method] || '#374151' }}>${parseFloat(p.total).toFixed(2)}</div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{p.count} payments</div>
              </div>
            ))}
            {data.summary.total_reversals > 0 && (
              <div style={{ background: '#fff', borderRadius: 14, padding: '18px 22px', flex: 1, minWidth: 120, boxShadow: '0 2px 8px rgba(0,0,0,0.07)', borderLeft: '4px solid #ef4444', textAlign: 'center' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>{t('Voids')}</div>
                <div style={{ fontSize: 28, fontWeight: 800, color: '#dc2626' }}>{data.summary.total_reversals}</div>
              </div>
            )}
          </div>

          {/* Cashier + date info */}
          {data.cashier && (
            <div style={{ background: '#fff', borderRadius: 12, padding: '12px 18px', marginBottom: 20, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', display: 'flex', gap: 24, alignItems: 'center' }}>
              <div><span style={{ fontSize: 12, color: '#64748b' }}>Cashier: </span><span style={{ fontWeight: 700, color: '#0d1b4b', fontSize: 14 }}>{data.cashier.full_name}</span></div>
              <div><span style={{ fontSize: 12, color: '#64748b' }}>Date: </span><span style={{ fontWeight: 600, fontSize: 13 }}>{fmtDate(date)}</span></div>
              <div><span style={{ fontSize: 12, color: '#64748b' }}>Role: </span><span style={{ fontSize: 13, color: '#64748b' }}>{data.cashier.role}</span></div>
            </div>
          )}

          {/* Transaction list */}
          <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
            <div style={{ padding: '14px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 700, fontSize: 15, color: '#0d1b4b' }}>Transactions</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>{data.orders.length} total · {closed.length} closed · {reversed.length} voided</div>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#0d1b4b' }}>
                  {['Time', 'Order #', 'Location', 'Items', 'Total', 'Status'].map((h, i) => (
                    <th key={h} style={{ padding: '10px 16px', textAlign: i >= 3 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#94a3b8', letterSpacing: '0.04em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.orders.length === 0 && (
                  <tr><td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('No transactions for this date')}</td></tr>
                )}
                {data.orders.map((o, i) => {
                  const isRev = o.status === 'reversed';
                  const loc = o.table_number ? `Table ${o.table_number}` : o.guest_name ? `Room — ${o.guest_name}` : '—';
                  return (
                    <tr key={o.id} style={{ borderBottom: '1px solid #f1f5f9', background: isRev ? '#fff1f2' : i % 2 === 0 ? '#fff' : '#f8fafc', opacity: isRev ? 0.7 : 1 }}>
                      <td style={{ padding: '10px 16px', color: '#64748b', fontSize: 12 }}>{fmt(o.created_at)}</td>
                      <td style={{ padding: '10px 16px', fontWeight: 700, color: '#0d1b4b' }}>{o.order_number}</td>
                      <td style={{ padding: '10px 16px', color: '#374151' }}>{loc}</td>
                      <td style={{ padding: '10px 16px', textAlign: 'right', color: '#64748b' }}>{o.item_count}</td>
                      <td style={{ padding: '10px 16px', textAlign: 'right', fontWeight: 700, color: isRev ? '#94a3b8' : '#15803d', textDecoration: isRev ? 'line-through' : 'none' }}>
                        ${parseFloat(o.total_amount || 0).toFixed(2)}
                      </td>
                      <td style={{ padding: '10px 16px', textAlign: 'right' }}>
                        <span style={{ background: isRev ? '#fee2e2' : '#dcfce7', color: isRev ? '#dc2626' : '#15803d', padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>
                          {isRev ? 'Voided' : 'Closed'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {closed.length > 0 && (
                <tfoot>
                  <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                    <td colSpan={4} style={{ padding: '12px 16px', fontWeight: 700, color: '#374151' }}>Total · {closed.length} orders</td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 800, color: '#15803d', fontSize: 15 }}>${data.summary.total_revenue.toFixed(2)}</td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </>
      )}
    </div>
  );
}
