import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { MdRefresh, MdClose, MdPrint } from 'react-icons/md';
import { openPrint, a4, header, footer } from '../../utils/print';
import toast from '../../utils/toast';
import useConfirm from '../../hooks/useConfirm';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

const API     = process.env.REACT_APP_API_URL || '/api';
const todayStr = new Date().toISOString().slice(0, 10);

const fmt = (d) => new Date(d + 'Z').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const fmtTime = (d) => new Date(d + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const ITEM_STATUS = {
  pending:    { bg: '#fef3c7', color: '#b45309' },
  in_kitchen: { bg: '#dbeafe', color: '#1d4ed8' },
  in_bar:     { bg: '#fef3c7', color: '#b45309' },
  ready:      { bg: '#dcfce7', color: '#15803d' },
  served:     { bg: '#f1f5f9', color: '#64748b' },
};

// ── Gradient summary card ─────────────────────────────────────────────────────
function StatCard({ label, value, sub, gradient, icon }) {
  return (
    <div style={{ borderRadius: 14, padding: '20px 22px', background: gradient, color: '#fff', boxShadow: '0 4px 16px rgba(0,0,0,0.15)', display: 'flex', alignItems: 'center', gap: 16, position: 'relative', overflow: 'hidden', flex: 1, minWidth: 160 }}>
      <div style={{ position: 'absolute', right: -12, top: -12, width: 80, height: 80, borderRadius: '50%', background: 'rgba(255,255,255,0.1)' }} />
      <div style={{ width: 48, height: 48, borderRadius: 12, background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>{icon}</div>
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, opacity: 0.85, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>{label}</div>
        <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1 }}>{value}</div>
        {sub && <div style={{ fontSize: 11, opacity: 0.7, marginTop: 3 }}>{sub}</div>}
      </div>
    </div>
  );
}

// ── View Order Modal ──────────────────────────────────────────────────────────
function ViewModal({ orderId, onClose, onReverse, canReverse }) {
  const [order, setOrder]       = useState(null);
  const [loading, setLoading]   = useState(true);
  const [reversing, setReversing] = useState(false);
  const { confirm, ConfirmDialog } = useConfirm();

  useEffect(() => {
    axios.get(`${API}/orders/${orderId}`)
      .then(r => setOrder(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [orderId]);

  const handleReverse = async () => {
    if (!await confirm(`Reverse order ${order.order_number}? This will restore all stock and remove the payment record.`, { title: 'Reverse Order', confirmText: 'Reverse', danger: true })) return;
    setReversing(true);
    try {
      await axios.post(`${API}/orders/${orderId}/reverse`);
      onReverse();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to reverse order.');
    } finally { setReversing(false); }
  };

  const printReceipt = () => {
    if (!order) return;
    const rows = (order.items || []).map(i => `
      <tr><td colspan="3" style="font-weight:700;padding-top:6px">${i.item_name}</td></tr>
      <tr><td style="padding-left:10px;color:#555">${i.qty}×</td><td style="text-align:right">$${parseFloat(i.unit_price).toFixed(2)}</td><td style="text-align:right;font-weight:700">$${parseFloat(i.line_total).toFixed(2)}</td></tr>
      ${i.modifier_summary ? `<tr><td colspan="3" style="padding-left:10px;font-size:10px;color:#888">${i.modifier_summary}</td></tr>` : ''}
    `).join('');
    const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
    <style>@page{size:80mm auto;margin:3mm}body{font-family:'Courier New',monospace;font-size:11px;width:74mm}table{width:100%;border-collapse:collapse}.c{text-align:center}.div{text-align:center;margin:4px 0;font-size:10px}</style>
    </head><body>
    <div class="c" style="font-size:14px;font-weight:800">SIDAN Lodge & Restaurant</div>
    <div class="div">========================================</div>
    <div class="c" style="font-size:12px;font-weight:700">RECEIPT</div>
    <div class="div">========================================</div>
    <table>
      <tr><td>Order #</td><td style="text-align:right;font-weight:700">${order.order_number}</td></tr>
      <tr><td>Date</td><td style="text-align:right">${fmt(order.created_at)}</td></tr>
      <tr><td>Time</td><td style="text-align:right">${fmtTime(order.created_at)}</td></tr>
      <tr><td>Location</td><td style="text-align:right">${order.table_number ? `Table ${order.table_number}` : order.guest_name ? `Room — ${order.guest_name}` : 'Order'}</td></tr>
    </table>
    <div class="div">----------------------------------------</div>
    <table>${rows}</table>
    <div class="div">----------------------------------------</div>
    <table>
      <tr style="font-size:14px;font-weight:800"><td>TOTAL</td><td style="text-align:right">$${parseFloat(order.total_amount).toFixed(2)}</td></tr>
    </table>
    <div class="div">========================================</div>
    <div class="c">Thank you!</div>
    </body></html>`;
    const w = window.open('', '_blank', 'width=420,height=600');
    if (!w) return;
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 250);
  };

  return (
    <>
    {ConfirmDialog}
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: '#fff', borderRadius: 14, width: 420, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(0,0,0,0.35)', display: 'flex', flexDirection: 'column' }}>
        {loading ? (
          <div style={{ padding: 48, textAlign: 'center', color: '#94a3b8' }}>Loading...</div>
        ) : !order ? (
          <div style={{ padding: 48, textAlign: 'center', color: '#ef4444' }}>Order not found</div>
        ) : (
          <>
            <div style={{ padding: '28px 28px 20px', fontFamily: 'monospace' }}>
              {/* Header */}
              <div style={{ textAlign: 'center', marginBottom: 16 }}>
                <div style={{ fontSize: 16, fontWeight: 800, fontFamily: 'sans-serif' }}>SIDAN Lodge & Restaurant</div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>Official Receipt</div>
                {order.status === 'reversed' && (
                  <div style={{ marginTop: 8, display: 'inline-block', background: '#fee2e2', color: '#dc2626', borderRadius: 20, padding: '3px 12px', fontSize: 11, fontWeight: 700 }}>✕ REVERSED</div>
                )}
              </div>

              <div style={{ borderTop: '1px dashed #d1d5db', margin: '12px 0' }} />

              {/* Order info */}
              <div style={{ fontSize: 12, marginBottom: 12 }}>
                {[
                  ['Order #',   order.order_number],
                  ['Date',      fmt(order.created_at)],
                  ['Time',      fmtTime(order.created_at)],
                  ['Location',  order.table_number ? `Table ${order.table_number}` : order.guest_name ? `Room — ${order.guest_name}` : '—'],
                  ['Type',      order.type === 'room_service' ? 'Room Service' : 'Table Order'],
                ].map(([l, v]) => (
                  <div key={l} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ color: '#64748b' }}>{l}</span>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>

              <div style={{ borderTop: '1px dashed #d1d5db', margin: '12px 0' }} />

              {/* Items */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', fontSize: 11, color: '#64748b', marginBottom: 6, fontWeight: 600 }}>
                  <span style={{ flex: 2 }}>ITEM</span>
                  <span style={{ textAlign: 'center', width: 36 }}>QTY</span>
                  <span style={{ textAlign: 'right', width: 60 }}>PRICE</span>
                  <span style={{ textAlign: 'right', width: 64 }}>TOTAL</span>
                </div>
                {(order.items || []).map((item, i) => {
                  const ss = ITEM_STATUS[item.status] || ITEM_STATUS.pending;
                  return (
                    <div key={i} style={{ marginBottom: 6 }}>
                      <div style={{ display: 'flex', fontSize: 12, alignItems: 'center' }}>
                        <span style={{ flex: 2, fontWeight: 600 }}>{item.item_name}</span>
                        <span style={{ textAlign: 'center', width: 36 }}>{item.qty}</span>
                        <span style={{ textAlign: 'right', width: 60 }}>${parseFloat(item.unit_price).toFixed(2)}</span>
                        <span style={{ textAlign: 'right', width: 64, fontWeight: 700 }}>${parseFloat(item.line_total).toFixed(2)}</span>
                      </div>
                      {item.modifier_summary && <div style={{ fontSize: 10, color: '#f59e0b', paddingLeft: 0 }}>{item.modifier_summary}</div>}
                      <span style={{ fontSize: 10, background: ss.bg, color: ss.color, padding: '1px 6px', borderRadius: 8, fontWeight: 600 }}>
                        {item.status?.replace('_', ' ')}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div style={{ borderTop: '1px dashed #d1d5db', margin: '12px 0' }} />

              {/* Total */}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 800 }}>
                <span>TOTAL</span>
                <span>${parseFloat(order.total_amount).toFixed(2)}</span>
              </div>

              <div style={{ borderTop: '1px dashed #d1d5db', margin: '16px 0 8px' }} />
              <div style={{ textAlign: 'center', fontSize: 11, color: '#94a3b8' }}>Thank you for your visit!</div>
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: 8, padding: '12px 24px 20px', borderTop: '1px solid #f1f5f9', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <button onClick={onClose} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', border: '1.5px solid #e2e8f0', borderRadius: 8, background: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#374151' }}>
                <MdClose size={14} /> Close
              </button>
              <button onClick={printReceipt} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', border: 'none', borderRadius: 8, background: '#1e293b', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 700 }}>
                <MdPrint size={14} /> Print
              </button>
              {canReverse && order.status !== 'reversed' && (
                <button onClick={handleReverse} disabled={reversing} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', border: 'none', borderRadius: 8, background: reversing ? '#94a3b8' : '#ef4444', color: '#fff', cursor: reversing ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 700 }}>
                  {reversing ? 'Reversing…' : 'Reverse Order'}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
    </>
  );
}

// ── Item Breakdown Modal ──────────────────────────────────────────────────────
function BreakdownModal({ item, from, to, onClose }) {
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get(`${API}/reports/item-breakdown?menu_item_id=${item.id}&from=${from}&to=${to}`)
      .then(r => setRows(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [item.id, from, to]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 640, maxHeight: '88vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 64px rgba(0,0,0,0.35)' }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 16, color: '#1e293b' }}>{item.item_name}</div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{item.category_name || '—'} · {from === to ? from : `${from} → ${to}`}</div>
          </div>
          <button onClick={onClose} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '6px 14px', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#374151' }}>Close</button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>Loading...</div>
          ) : rows.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>No sales in this period.</div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc' }}>
                  {['#', 'Date', 'Time', 'Order #', 'Location', 'Qty', 'Unit Price', 'Total'].map((h, i) => (
                    <th key={h} style={{ padding: '10px 14px', textAlign: i >= 5 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                    <td style={{ padding: '9px 14px', color: '#94a3b8', fontSize: 11 }}>{i + 1}</td>
                    <td style={{ padding: '9px 14px', color: '#475569' }}>{fmt(r.created_at)}</td>
                    <td style={{ padding: '9px 14px', color: '#94a3b8', fontSize: 12 }}>{fmtTime(r.created_at)}</td>
                    <td style={{ padding: '9px 14px', fontWeight: 700, color: '#3b82f6' }}>{r.order_number}</td>
                    <td style={{ padding: '9px 14px', color: '#374151' }}>{r.table_number ? `Table ${r.table_number}` : r.guest_name ? `Room — ${r.guest_name}` : '—'}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 600 }}>{r.qty}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', color: '#374151' }}>${parseFloat(r.unit_price).toFixed(2)}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 700, color: '#10b981' }}>${parseFloat(r.line_total).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: '#1e293b' }}>
                  <td colSpan={5} style={{ padding: '10px 14px', fontWeight: 700, color: '#94a3b8', fontSize: 12 }}>Total · {rows.length} order{rows.length !== 1 ? 's' : ''}</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 800, color: '#fff' }}>{rows.reduce((s, r) => s + r.qty, 0)}</td>
                  <td />
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 800, color: '#10b981' }}>${rows.reduce((s, r) => s + parseFloat(r.line_total), 0).toFixed(2)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Main SalesReport ──────────────────────────────────────────────────────────
export default function SalesReport() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const canReverse = user && (user.role === 'Administrator' || user.role === 'Manager');

  const [tab, setTab]         = useState('transactions');
  const [from, setFrom]       = useState(todayStr);
  const [to, setTo]           = useState(todayStr);
  const [cashierId, setCashierId] = useState('all');
  const [location, setLocation]   = useState('all');
  const [cashiers, setCashiers]   = useState([]);

  const [transactions, setTransactions] = useState([]);
  const [txLoading, setTxLoading]       = useState(false);
  const [itemSummary, setItemSummary]   = useState([]);
  const [itemLoading, setItemLoading]   = useState(false);

  const [viewId, setViewId]       = useState(null);
  const [breakdown, setBreakdown] = useState(null);

  const loadCashiers = useCallback(() => {
    axios.get(`${API}/reports/cashiers?from=${from}&to=${to}`).then(r => setCashiers(r.data)).catch(() => {});
  }, [from, to]);

  const loadTransactions = useCallback(() => {
    setTxLoading(true);
    let url = `${API}/reports/transactions?from=${from}&to=${to}`;
    if (cashierId !== 'all') url += `&cashier_id=${cashierId}`;
    if (location  !== 'all') url += `&location=${location}`;
    axios.get(url).then(r => setTransactions(r.data)).catch(() => {}).finally(() => setTxLoading(false));
  }, [from, to, cashierId, location]);

  const loadItemSummary = useCallback(() => {
    setItemLoading(true);
    let url = `${API}/reports/item-summary?from=${from}&to=${to}`;
    if (location !== 'all') url += `&location=${location}`;
    axios.get(url).then(r => setItemSummary(r.data)).catch(() => {}).finally(() => setItemLoading(false));
  }, [from, to, location]);

  useEffect(() => {
    loadCashiers();
    loadTransactions();
  }, [from, to, cashierId, location]); // eslint-disable-line

  useEffect(() => {
    if (tab === 'byItem') loadItemSummary();
  }, [tab, from, to, location]); // eslint-disable-line

  const closed    = transactions.filter(r => r.status === 'closed');
  const reversed  = transactions.filter(r => r.status === 'reversed');
  const tableRev  = closed.filter(r => r.type === 'table').reduce((s, r) => s + parseFloat(r.total_amount || 0), 0);
  const roomRev   = closed.filter(r => r.type === 'room_service').reduce((s, r) => s + parseFloat(r.total_amount || 0), 0);
  const totalRev  = closed.reduce((s, r) => s + parseFloat(r.total_amount || 0), 0);

  const inputStyle = { padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none', background: '#f8fafc', color: '#1e293b' };
  const tabStyle = (active) => ({
    padding: '10px 22px', border: 'none', background: 'none', cursor: 'pointer', fontSize: 14,
    fontWeight: 700, color: active ? '#3b82f6' : '#64748b',
    borderBottom: active ? '3px solid #3b82f6' : '3px solid transparent', marginBottom: -2,
  });

  const handlePrint = () => {
    const fmt = v => parseFloat(v||0).toFixed(2);
    const fmtD = d => new Date(d+'Z').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
    const fmtT = d => new Date(d+'Z').toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});

    if (tab === 'byItem') {
      const totRev  = itemSummary.reduce((s,r)=>s+parseFloat(r.total_revenue||0),0);
      const totCost = itemSummary.reduce((s,r)=>s+parseFloat(r.total_cost||0),0);
      const totGP   = itemSummary.reduce((s,r)=>s+parseFloat(r.gross_profit||0),0);
      const totMgn  = totRev > 0 ? (((totRev-totCost)/totRev)*100).toFixed(1) : '—';
      const iRows = itemSummary.map((r,i) => {
        const hasCost = parseFloat(r.unit_cost) > 0;
        const mgn = hasCost ? parseFloat(r.margin).toFixed(1)+'%' : '—';
        return `<tr style="${i%2===1?'background:#fafafa':''}">
          <td style="text-align:right;color:#9ca3af">${i+1}</td>
          <td style="font-weight:700">${r.item_name}</td>
          <td style="color:#6b7280">${r.category_name||'—'}</td>
          <td style="text-transform:capitalize;font-size:10px">${r.routes_to}</td>
          <td style="text-align:right;font-weight:700">${parseFloat(r.total_qty).toFixed(0)}</td>
          <td style="text-align:right;color:#6b7280">$${fmt(r.avg_price)}</td>
          <td style="text-align:right;font-weight:700;color:#16a34a">$${fmt(r.total_revenue)}</td>
          <td style="text-align:right;color:#6b7280">${hasCost?'$'+fmt(r.unit_cost):'—'}</td>
          <td style="text-align:right;color:#6b7280">${hasCost?'$'+fmt(r.total_cost):'—'}</td>
          <td style="text-align:right;font-weight:700;color:${parseFloat(r.gross_profit)>=0?'#16a34a':'#dc2626'}">$${fmt(r.gross_profit)}</td>
          <td style="text-align:right">${mgn}</td>
        </tr>`;
      }).join('');
      openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}td,th{font-size:11px}th{font-size:10px}</style></head><body>
        ${header('Sales by Item', 'Reports', `${from} — ${to}`)}
        <div class="stats" style="grid-template-columns:repeat(4,1fr)">
          <div class="stat"><div class="stat-lbl">Total Items</div><div class="stat-val">${itemSummary.length}</div></div>
          <div class="stat"><div class="stat-lbl">Total Revenue</div><div class="stat-val" style="color:#16a34a">$${fmt(totRev)}</div></div>
          <div class="stat"><div class="stat-lbl">Total Cost</div><div class="stat-val" style="color:#b45309">$${fmt(totCost)}</div></div>
          <div class="stat"><div class="stat-lbl">Gross Profit</div><div class="stat-val" style="color:#16a34a">$${fmt(totGP)}</div></div>
        </div>
        <table><thead><tr><th style="text-align:right">#</th><th>Item</th><th>Category</th><th>Route</th><th style="text-align:right">Qty</th><th style="text-align:right">Avg Price</th><th style="text-align:right">Revenue</th><th style="text-align:right">Unit Cost</th><th style="text-align:right">Total Cost</th><th style="text-align:right">Gross Profit</th><th style="text-align:right">Margin</th></tr></thead>
        <tbody>${iRows}</tbody>
        <tfoot><tr class="tot"><td colspan="4">Total · ${itemSummary.length} items</td><td></td><td></td><td style="text-align:right;color:#16a34a">$${fmt(totRev)}</td><td></td><td style="text-align:right">$${fmt(totCost)}</td><td style="text-align:right;color:#16a34a">$${fmt(totGP)}</td><td style="text-align:right">${totMgn}${totMgn!=='—'?'':''}</td></tr></tfoot>
        </table>${footer()}</body></html>`);
      return;
    }

    const tRows = transactions.map((r,i) => {
      const isRev = r.status==='reversed';
      return `<tr style="${isRev?'opacity:.6;background:#fff1f2':i%2===1?'background:#fafafa':''}">
        <td style="font-weight:700">${r.order_number}</td>
        <td>${fmtD(r.created_at)}</td><td style="color:#9ca3af;font-size:10px">${fmtT(r.created_at)}</td>
        <td>${r.type==='room_service'?'Room':'Table'}</td>
        <td>${r.table_number?'Table '+r.table_number:r.guest_name||'—'}</td>
        <td style="text-align:right">${r.item_count}</td>
        <td style="text-align:right;font-weight:700;${isRev?'text-decoration:line-through;color:#9ca3af':'color:#16a34a'}">$${fmt(r.total_amount)}</td>
        <td style="font-size:10px">${r.cashier_name||'—'}</td>
      </tr>`;
    }).join('');
    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header('Sales Report', 'Reports', `${from} — ${to}`)}
      <div class="stats" style="grid-template-columns:repeat(4,1fr)">
        <div class="stat"><div class="stat-lbl">Total Orders</div><div class="stat-val">${closed.length}</div></div>
        <div class="stat"><div class="stat-lbl">Total Revenue</div><div class="stat-val" style="color:#16a34a">$${fmt(totalRev)}</div></div>
        <div class="stat"><div class="stat-lbl">Table Revenue</div><div class="stat-val" style="color:#b45309">$${fmt(tableRev)}</div></div>
        <div class="stat"><div class="stat-lbl">Reversals</div><div class="stat-val" style="color:#dc2626">${reversed.length}</div></div>
      </div>
      <table><thead><tr><th>Order #</th><th>Date</th><th>Time</th><th>Type</th><th>Location</th><th style="text-align:right">Items</th><th style="text-align:right">Total</th><th>Cashier</th></tr></thead>
      <tbody>${tRows}</tbody>
      <tfoot><tr class="tot"><td colspan="6">Total · ${closed.length} orders</td><td style="text-align:right;color:#16a34a">$${fmt(totalRev)}</td><td></td></tr></tfoot>
      </table>${footer()}</body></html>`);
  };

  return (
    <div style={{ padding: 32, background: '#f8fafc', minHeight: '100vh' }}>

      {/* Page header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, position: 'sticky', top: 0, zIndex: 10, background: '#f1f5f9', paddingBottom: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#0d1b4b' }}>{t('Sales Report')}</h2>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>{t('View and filter completed sales transactions')}</div>
        </div>
        <button onClick={handlePrint} disabled={tab === 'byItem' ? itemSummary.length === 0 : transactions.length === 0} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
          <MdPrint /> {t('Print')}
        </button>
      </div>

      {/* Filter bar */}
      <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e2e8f0', padding: '18px 20px', marginBottom: 24, display: 'flex', gap: 14, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 5 }}>{t('From')}</div>
          <input type="date" value={from} onChange={e => setFrom(e.target.value)} style={inputStyle} />
        </div>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 5 }}>{t('To')}</div>
          <input type="date" value={to} onChange={e => setTo(e.target.value)} style={inputStyle} />
        </div>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 5 }}>Location</div>
          <select value={location} onChange={e => setLocation(e.target.value)} style={{ ...inputStyle, paddingRight: 28 }}>
            <option value="all">{t('All Locations')}</option>
            <option value="kitchen">Kitchen</option>
            <option value="bar">Bar</option>
            <option value="lodge">Lodge (Room Service)</option>
          </select>
        </div>
        {cashiers.length > 1 && (
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 5 }}>Cashier</div>
            <select value={cashierId} onChange={e => setCashierId(e.target.value)} style={{ ...inputStyle, paddingRight: 28 }}>
              <option value="all">{t('All Cashiers')}</option>
              {cashiers.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
            </select>
          </div>
        )}
        <button onClick={() => { setFrom(todayStr); setTo(todayStr); setCashierId('all'); setLocation('all'); }} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', color: '#374151', border: 'none', borderRadius: 8, padding: '10px 18px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
          {t('Reset Today')}
        </button>
      </div>

      {/* Summary cards */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
        <StatCard label="Total Orders"  value={closed.length}               sub={`${reversed.length} reversed`}  gradient="linear-gradient(135deg,#2563eb,#1d4ed8)" icon="🧾" />
        <StatCard label="Total Revenue" value={`$${totalRev.toFixed(2)}`}   sub={location === 'kitchen' ? 'Kitchen items only' : location === 'bar' ? 'Bar items only' : location === 'lodge' ? 'Lodge only' : 'All locations'} gradient="linear-gradient(135deg,#16a34a,#15803d)" icon="💰" />
        <StatCard label={location === 'bar' ? 'Bar Revenue' : location === 'lodge' ? 'Lodge Revenue' : 'Kitchen Revenue'} value={`$${tableRev.toFixed(2)}`} sub={`${closed.filter(r=>r.type==='table').length} table orders`} gradient="linear-gradient(135deg,#d97706,#b45309)" icon={location === 'bar' ? '🍺' : location === 'lodge' ? '🛏️' : '🍽️'} />
        <StatCard label="Room Revenue"  value={`$${roomRev.toFixed(2)}`}    sub={`${closed.filter(r=>r.type==='room_service').length} room orders`} gradient="linear-gradient(135deg,#7c3aed,#6d28d9)" icon="🛏️" />
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '2px solid #e2e8f0', marginBottom: 20 }}>
        <button style={tabStyle(tab === 'transactions')} onClick={() => setTab('transactions')}>{t('Transactions')}</button>
        <button style={tabStyle(tab === 'byItem')}       onClick={() => { setTab('byItem'); if (itemSummary.length === 0) loadItemSummary(); }}>{t('By Item')}</button>
      </div>

      {/* ── Transactions Tab ── */}
      {tab === 'transactions' && (
        <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
          <div style={{ padding: '14px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: 15, color: '#1e293b' }}>{t('Sales Transactions')}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>{transactions.length} records · {closed.length} active</div>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#1e293b' }}>
                {[t('Order #'), t('Date'), t('Time'), t('Type'), t('Location'), t('Items'), t('Total'), t('Cashier'), 'Status', ''].map((h, i) => (
                  <th key={h} style={{ padding: '11px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#94a3b8', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {txLoading && <tr><td colSpan={10} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('Loading...')}</td></tr>}
              {!txLoading && transactions.length === 0 && <tr><td colSpan={10} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('No transactions found.')}</td></tr>}
              {transactions.map((row, i) => {
                const isRev = row.status === 'reversed';
                return (
                  <tr key={row.id} style={{ background: isRev ? '#fff1f2' : i % 2 === 0 ? '#fff' : '#f8fafc', borderBottom: '1px solid #f1f5f9', opacity: isRev ? 0.7 : 1 }}>
                    <td style={{ padding: '11px 14px', fontWeight: 700, color: '#1e293b' }}>{row.order_number}</td>
                    <td style={{ padding: '11px 14px', color: '#475569', whiteSpace: 'nowrap' }}>{fmt(row.created_at)}</td>
                    <td style={{ padding: '11px 14px', color: '#94a3b8', fontSize: 12 }}>{fmtTime(row.created_at)}</td>
                    <td style={{ padding: '11px 14px', color: '#64748b' }}>{row.type === 'room_service' ? 'Room' : 'Table'}</td>
                    <td style={{ padding: '11px 14px', color: '#374151' }}>{row.table_number ? `Table ${row.table_number}` : row.guest_name || '—'}</td>
                    <td style={{ padding: '11px 14px', color: '#64748b' }}>{row.item_count}</td>
                    <td style={{ padding: '11px 14px', fontWeight: 700, color: isRev ? '#94a3b8' : '#10b981' }}>
                      <span style={{ textDecoration: isRev ? 'line-through' : 'none' }}>${parseFloat(row.total_amount || 0).toFixed(2)}</span>
                    </td>
                    <td style={{ padding: '11px 14px', color: '#64748b', fontSize: 12 }}>{row.cashier_name || '—'}</td>
                    <td style={{ padding: '11px 14px' }}>
                      <span style={{ background: isRev ? '#fee2e2' : '#dcfce7', color: isRev ? '#dc2626' : '#16a34a', padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>
                        {isRev ? 'Reversed' : 'Closed'}
                      </span>
                    </td>
                    <td style={{ padding: '11px 14px' }}>
                      <button onClick={() => setViewId(row.id)} style={{ background: '#1e293b', color: '#fff', border: 'none', borderRadius: 6, padding: '5px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>{t('View')}</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {closed.length > 0 && (
              <tfoot>
                <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                  <td colSpan={6} style={{ padding: '12px 14px', fontWeight: 700, color: '#374151', fontSize: 13 }}>Total · {closed.length} orders</td>
                  <td style={{ padding: '12px 14px', fontWeight: 800, color: '#10b981', fontSize: 15 }}>${totalRev.toFixed(2)}</td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}

      {/* ── By Item Tab ── */}
      {tab === 'byItem' && (
        <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
          <div style={{ padding: '14px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: 15, color: '#1e293b' }}>{t('Sales by Item')}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>{itemSummary.length} menu items · Click a row to see breakdown</div>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#1e293b' }}>
                {['#', t('Item'), t('Category'), t('Routes To'), t('Qty Sold'), t('Avg Price'), t('Total Revenue'), t('Unit Cost'), t('Total Cost'), t('Gross Profit'), t('Margin %')].map((h, i) => (
                  <th key={h} style={{ padding: '11px 14px', textAlign: i >= 4 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#94a3b8', letterSpacing: 0.5 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {itemLoading && <tr><td colSpan={11} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('Loading...')}</td></tr>}
              {!itemLoading && itemSummary.length === 0 && <tr><td colSpan={11} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('No items sold in this period.')}</td></tr>}
              {itemSummary.map((item, i) => (
                <tr key={item.id} onClick={() => setBreakdown(item)} style={{ background: i % 2 === 0 ? '#fff' : '#f8fafc', borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }}
                  onMouseEnter={e => e.currentTarget.style.background = '#eff6ff'}
                  onMouseLeave={e => e.currentTarget.style.background = i % 2 === 0 ? '#fff' : '#f8fafc'}>
                  <td style={{ padding: '11px 14px', color: '#94a3b8', fontSize: 11 }}>{i + 1}</td>
                  <td style={{ padding: '11px 14px', fontWeight: 700, color: '#1e293b' }}>{item.item_name}</td>
                  <td style={{ padding: '11px 14px', color: '#64748b' }}>{item.category_name || '—'}</td>
                  <td style={{ padding: '11px 14px' }}>
                    <span style={{ background: item.routes_to === 'bar' ? '#fef3c7' : '#dcfce7', color: item.routes_to === 'bar' ? '#b45309' : '#15803d', padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700, textTransform: 'capitalize' }}>
                      {item.routes_to}
                    </span>
                  </td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 700 }}>{parseFloat(item.total_qty).toFixed(0)}</td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', color: '#64748b' }}>${parseFloat(item.avg_price).toFixed(2)}</td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 800, color: '#10b981' }}>${parseFloat(item.total_revenue).toFixed(2)}</td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', color: parseFloat(item.unit_cost) > 0 ? '#64748b' : '#cbd5e1' }}>{parseFloat(item.unit_cost) > 0 ? `$${parseFloat(item.unit_cost).toFixed(2)}` : '—'}</td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', color: parseFloat(item.total_cost) > 0 ? '#64748b' : '#cbd5e1' }}>{parseFloat(item.total_cost) > 0 ? `$${parseFloat(item.total_cost).toFixed(2)}` : '—'}</td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 700, color: parseFloat(item.gross_profit) >= 0 ? '#10b981' : '#ef4444' }}>${parseFloat(item.gross_profit).toFixed(2)}</td>
                  <td style={{ padding: '11px 14px', textAlign: 'right' }}>
                    {parseFloat(item.unit_cost) > 0
                      ? <span style={{ background: parseFloat(item.margin) >= 50 ? '#dcfce7' : parseFloat(item.margin) >= 25 ? '#fef3c7' : '#fee2e2', color: parseFloat(item.margin) >= 50 ? '#15803d' : parseFloat(item.margin) >= 25 ? '#b45309' : '#dc2626', padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>{parseFloat(item.margin).toFixed(1)}%</span>
                      : <span style={{ color: '#cbd5e1' }}>—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
            {itemSummary.length > 0 && (
              <tfoot>
                <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                  <td colSpan={4} style={{ padding: '12px 14px', fontWeight: 700, color: '#374151', fontSize: 13 }}>Total · {itemSummary.length} items</td>
                  <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800 }}>{itemSummary.reduce((s, r) => s + parseFloat(r.total_qty), 0).toFixed(0)}</td>
                  <td />
                  <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#10b981', fontSize: 15 }}>${itemSummary.reduce((s, r) => s + parseFloat(r.total_revenue), 0).toFixed(2)}</td>
                  <td />
                  <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#64748b' }}>${itemSummary.reduce((s, r) => s + parseFloat(r.total_cost || 0), 0).toFixed(2)}</td>
                  <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#10b981' }}>${itemSummary.reduce((s, r) => s + parseFloat(r.gross_profit || 0), 0).toFixed(2)}</td>
                  <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#64748b' }}>
                    {(() => { const rev = itemSummary.reduce((s,r)=>s+parseFloat(r.total_revenue||0),0); const cost = itemSummary.reduce((s,r)=>s+parseFloat(r.total_cost||0),0); return rev > 0 ? `${(((rev-cost)/rev)*100).toFixed(1)}%` : '—'; })()}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}

      {/* Modals */}
      {viewId    && <ViewModal orderId={viewId} onClose={() => setViewId(null)} onReverse={loadTransactions} canReverse={canReverse} />}
      {breakdown && <BreakdownModal item={breakdown} from={from} to={to} onClose={() => setBreakdown(null)} />}
    </div>
  );
}
