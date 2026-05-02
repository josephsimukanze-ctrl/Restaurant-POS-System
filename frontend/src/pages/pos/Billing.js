import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { MdArrowBack, MdPayment, MdAdd, MdPrint, MdRefresh, MdCheckCircle, MdHourglassEmpty } from 'react-icons/md';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';

const STATUS_META = {
  pending:    { bg: '#f1f5f9', color: '#64748b', label: 'Pending',    icon: '⏳' },
  in_kitchen: { bg: '#dbeafe', color: '#1d4ed8', label: 'In Kitchen', icon: '🍳' },
  in_bar:     { bg: '#fef3c7', color: '#b45309', label: 'In Bar',     icon: '🍺' },
  ready:      { bg: '#dcfce7', color: '#15803d', label: 'Ready',      icon: '✓'  },
  served:     { bg: '#f0fdf4', color: '#15803d', label: 'Served',     icon: '✓'  },
};

export default function Billing() {
  const { t } = useLanguage();
  const { orderId } = useParams();
  const navigate    = useNavigate();
  const [order, setOrder]   = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    axios.get(`${API}/orders/${orderId}`)
      .then(r => setOrder(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [orderId]);

  useEffect(() => {
    load();
    // Auto-refresh every 10 seconds so item statuses update live
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [load]);

  const addMoreItems = () => {
    if (order?.table_id) navigate(`/pos/order/${order.table_id}`);
    else navigate(`/pos/order/room`);
  };

  const printBill = () => {
    const rows = (order.items || []).map(i => `
      <tr>
        <td style="padding:6px 8px;font-weight:600">${i.item_name}${i.modifier_summary ? `<br><span style="font-size:10px;color:#888">${i.modifier_summary}</span>` : ''}</td>
        <td style="padding:6px 8px;text-align:center">${i.qty}</td>
        <td style="padding:6px 8px;text-align:right">$${parseFloat(i.unit_price).toFixed(2)}</td>
        <td style="padding:6px 8px;text-align:right;font-weight:700">$${parseFloat(i.line_total).toFixed(2)}</td>
      </tr>
    `).join('');

    const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
    <style>
      @page { size: 80mm auto; margin: 3mm; }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { width: 74mm; font-family: 'Courier New', monospace; font-size: 11px; color: #000; font-weight: 700; }
      .c { text-align: center; }
      .div { text-align: center; margin: 4px 0; font-size: 10px; }
      table { width: 100%; border-collapse: collapse; font-size: 11px; }
      td { vertical-align: top; }
    </style></head><body>
    <div class="c" style="font-size:15px;letter-spacing:1px">SIDAN Lodge & Restaurant</div>
    <div class="div">========================================</div>
    <div class="c" style="font-size:12px">BILL</div>
    <div class="div">========================================</div>
    <table>
      <tr><td>Order #</td><td style="text-align:right">${order.order_number}</td></tr>
      <tr><td>${order.table_number ? 'Table' : 'Room'}</td><td style="text-align:right">${order.table_number ? `Table ${order.table_number}` : order.guest_name || '—'}</td></tr>
      <tr><td>Time</td><td style="text-align:right">${new Date(order.created_at + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td></tr>
    </table>
    <div class="div">----------------------------------------</div>
    <table>
      <tr style="font-size:10px;border-bottom:1px solid #000">
        <td style="padding:2px 8px">ITEM</td>
        <td style="text-align:center;padding:2px 8px">QTY</td>
        <td style="text-align:right;padding:2px 8px">PRICE</td>
        <td style="text-align:right;padding:2px 8px">TOTAL</td>
      </tr>
      ${rows}
    </table>
    <div class="div">----------------------------------------</div>
    <table>
      <tr style="font-size:15px;font-weight:800"><td>TOTAL</td><td style="text-align:right">$${parseFloat(order.total_amount || 0).toFixed(2)}</td></tr>
    </table>
    <div class="div">========================================</div>
    <div class="c">Thank you for dining with us!</div>
    </body></html>`;

    const w = window.open('', '_blank', 'width=420,height=600');
    if (!w) return;
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 250);
  };

  if (loading && !order) return <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>{t('Loading order...')}</div>;
  if (!order) return <div style={{ padding: 40, color: '#ef4444' }}>{t('Order not found')}</div>;

  const items    = order.items || [];
  const isOpen   = order.status === 'open';
  const readyCount  = items.filter(i => ['ready', 'served'].includes(i.status)).length;
  const notReady    = items.filter(i => !['ready', 'served'].includes(i.status));
  const canPay      = items.length > 0;
  const allReady    = readyCount === items.length && items.length > 0;
  const progressPct = items.length > 0 ? (readyCount / items.length) * 100 : 0;

  return (
    <div style={{ minHeight: '100vh', background: '#f1f5f9', display: 'flex', flexDirection: 'column' }}>

      {/* Top bar */}
      <div style={{ background: '#1e293b', color: '#fff', padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0 }}>
        <button onClick={() => navigate('/pos')} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 24, display: 'flex', alignItems: 'center' }}>
          <MdArrowBack />
        </button>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 800, fontSize: 17 }}>{order.order_number}</div>
          <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 1 }}>
            {order.table_number ? `Table ${order.table_number}` : order.guest_name ? `Room Service — ${order.guest_name}` : 'Order'}
            {' · '}
            {new Date(order.created_at + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={load} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: 8, color: '#94a3b8', cursor: 'pointer', padding: '7px', display: 'flex', alignItems: 'center' }}>
            <MdRefresh size={18} />
          </button>
          <span style={{ padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, background: isOpen ? '#10b981' : '#475569', color: '#fff' }}>
            {order.status.toUpperCase()}
          </span>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 16px', maxWidth: 560, width: '100%', margin: '0 auto' }}>

        {/* Ready progress */}
        {isOpen && items.length > 0 && (
          <div style={{ background: '#fff', borderRadius: 12, padding: '16px 20px', marginBottom: 16, boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {allReady
                  ? <MdCheckCircle style={{ color: '#10b981', fontSize: 20 }} />
                  : <MdHourglassEmpty style={{ color: '#f59e0b', fontSize: 20 }} />
                }
                <span style={{ fontWeight: 700, fontSize: 14, color: '#1e293b' }}>
                  {allReady ? t('All items ready!') : `Waiting for ${notReady.length} item${notReady.length !== 1 ? 's' : ''}...`}
                </span>
              </div>
              <span style={{ fontSize: 13, fontWeight: 700, color: allReady ? '#10b981' : '#f59e0b' }}>
                {readyCount} / {items.length}
              </span>
            </div>
            <div style={{ background: '#f1f5f9', borderRadius: 99, height: 8, overflow: 'hidden' }}>
              <div style={{ width: `${progressPct}%`, height: '100%', background: allReady ? '#10b981' : '#f59e0b', borderRadius: 99, transition: 'width 0.4s ease' }} />
            </div>
            {!allReady && (
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 8 }}>
                Still waiting: {notReady.map(i => i.item_name).join(', ')}
              </div>
            )}
          </div>
        )}

        {/* Items card */}
        <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', overflow: 'hidden', marginBottom: 16 }}>
          <div style={{ padding: '14px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 700, fontSize: 14, color: '#374151' }}>{t('Order Items')}</span>
            <span style={{ fontSize: 12, color: '#94a3b8' }}>{items.length} item{items.length !== 1 ? 's' : ''}</span>
          </div>

          {items.map((item, idx) => {
            const ss    = STATUS_META[item.status] || STATUS_META.pending;
            const ready = ['ready', 'served'].includes(item.status);
            return (
              <div key={item.id} style={{ padding: '14px 20px', borderBottom: idx < items.length - 1 ? '1px solid #f8fafc' : 'none', display: 'flex', alignItems: 'center', gap: 14, background: ready ? '#f0fdf4' : '#fff', transition: 'background 0.3s' }}>

                {/* Qty badge */}
                <div style={{ width: 36, height: 36, borderRadius: 10, background: ready ? '#dcfce7' : '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, color: ready ? '#15803d' : '#374151', flexShrink: 0 }}>
                  {item.qty}×
                </div>

                {/* Details */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: ready ? '#15803d' : '#1e293b' }}>{item.item_name}</div>
                  {item.modifier_summary && <div style={{ fontSize: 11, color: '#f59e0b', marginTop: 1 }}>{item.modifier_summary}</div>}
                  {item.notes && <div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', marginTop: 1 }}>{item.notes}</div>}
                  <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>${parseFloat(item.unit_price).toFixed(2)} each</div>
                </div>

                {/* Right side */}
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 800, color: '#1e293b', marginBottom: 4 }}>
                    ${parseFloat(item.line_total).toFixed(2)}
                  </div>
                  <span style={{ fontSize: 11, background: ss.bg, color: ss.color, padding: '3px 9px', borderRadius: 20, fontWeight: 700 }}>
                    {ss.icon} {t(ss.label)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Totals card */}
        <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', padding: '16px 20px', marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 13, color: '#64748b' }}>
            <span>{t('Subtotal')}</span>
            <span style={{ fontWeight: 600 }}>${parseFloat(order.subtotal || 0).toFixed(2)}</span>
          </div>
          <div style={{ height: 1, background: '#e2e8f0', margin: '12px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 18, fontWeight: 800, color: '#1e293b' }}>{t('Total')}</span>
            <span style={{ fontSize: 28, fontWeight: 900, color: '#1e293b' }}>${parseFloat(order.total_amount || 0).toFixed(2)}</span>
          </div>
        </div>

      </div>

      {/* Bottom action bar */}
      {isOpen && (
        <div style={{ background: '#fff', borderTop: '1px solid #e2e8f0', padding: '16px 20px', flexShrink: 0, maxWidth: 560, width: '100%', margin: '0 auto' }}>
          <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
            <button onClick={addMoreItems} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, flex: 1, padding: '12px', background: '#f1f5f9', color: '#374151', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
              <MdAdd /> {t('Add Items')}
            </button>
            <button onClick={printBill} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '12px 16px', background: '#f1f5f9', color: '#374151', border: 'none', borderRadius: 10, fontSize: 20, cursor: 'pointer' }}>
              <MdPrint />
            </button>
          </div>
          <button
            onClick={() => canPay && navigate(`/pos/payment/${orderId}`)}
            disabled={!canPay}
            style={{ width: '100%', padding: '15px', background: canPay ? 'linear-gradient(135deg,#10b981,#059669)' : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 12, fontSize: 16, fontWeight: 800, cursor: canPay ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: canPay ? '0 4px 16px rgba(16,185,129,0.35)' : 'none', transition: 'all 0.3s' }}>
            <MdPayment size={22} />
            {canPay ? t('Proceed to Payment') : `Waiting — ${readyCount}/${items.length} ${t('Ready')}`}
          </button>
        </div>
      )}

      {!isOpen && (
        <div style={{ background: '#f0fdf4', borderTop: '1px solid #bbf7d0', padding: '20px', textAlign: 'center', flexShrink: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#15803d' }}>✓ Order Closed — Payment Received</div>
        </div>
      )}
    </div>
  );
}
