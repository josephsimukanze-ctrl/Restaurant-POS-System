import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { MdArrowBack, MdPayment, MdAdd, MdPrint } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

const STATUS_STYLE = {
  pending:    { bg: '#fef3c7', color: '#b45309', label: 'Pending' },
  in_kitchen: { bg: '#dbeafe', color: '#1d4ed8', label: 'In Kitchen' },
  in_bar:     { bg: '#fef3c7', color: '#b45309', label: 'In Bar' },
  ready:      { bg: '#dcfce7', color: '#15803d', label: 'Ready' },
  served:     { bg: '#f1f5f9', color: '#64748b', label: 'Served' },
};

export default function Billing() {
  const { orderId } = useParams();
  const navigate    = useNavigate();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    axios.get(`${API}/orders/${orderId}`)
      .then(r => setOrder(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [orderId]);

  const addMoreItems = () => {
    if (order?.table_id) navigate(`/pos/order/${order.table_id}`);
    else navigate(`/pos/order/room`);
  };

  const print = () => {
    window.print();
  };

  if (loading) return <div style={{ padding: 40, color: '#64748b' }}>Loading order...</div>;
  if (!order)  return <div style={{ padding: 40, color: '#ef4444' }}>Order not found</div>;

  const subtotal    = (order.items || []).reduce((sum, i) => sum + i.line_total, 0);
  const isOpen      = order.status === 'open';
  const notReady    = (order.items || []).filter(i => !['ready','served'].includes(i.status));
  const canPay      = notReady.length === 0;

  return (
    <div style={{ padding: 32, maxWidth: 640, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
        <button onClick={() => navigate('/pos')} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 22 }}><MdArrowBack /></button>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0, fontSize: 20, color: '#1e293b' }}>{order.order_number}</h2>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>
            {order.table_number ? `Table ${order.table_number}` : order.guest_name ? `Room Service — ${order.guest_name}` : 'Order'}
            {' · '}{new Date(order.created_at).toLocaleTimeString()}
          </div>
        </div>
        <span style={{ padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, background: isOpen ? '#dcfce7' : '#f1f5f9', color: isOpen ? '#15803d' : '#64748b' }}>
          {order.status.toUpperCase()}
        </span>
      </div>

      {/* Order Items */}
      <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'hidden', marginBottom: 16 }}>
        <div style={{ padding: '14px 20px', borderBottom: '1px solid #f1f5f9', fontSize: 13, fontWeight: 700, color: '#374151' }}>
          Order Items
        </div>
        {(order.items || []).map((item, idx) => {
          const ss = STATUS_STYLE[item.status] || STATUS_STYLE.pending;
          return (
            <div key={item.id} style={{ padding: '14px 20px', borderBottom: idx < order.items.length - 1 ? '1px solid #f1f5f9' : 'none', display: 'flex', alignItems: 'flex-start', gap: 12 }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#374151', flexShrink: 0 }}>
                {item.qty}×
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#1e293b' }}>{item.item_name}</div>
                {item.modifier_summary && <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{item.modifier_summary}</div>}
                {item.notes && <div style={{ fontSize: 12, color: '#94a3b8', fontStyle: 'italic', marginTop: 1 }}>{item.notes}</div>}
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>${item.unit_price.toFixed(2)}{item.modifier_price > 0 ? ` + $${item.modifier_price.toFixed(2)}` : ''} each</div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#1e293b' }}>${item.line_total.toFixed(2)}</div>
                <span style={{ fontSize: 11, background: ss.bg, color: ss.color, padding: '2px 8px', borderRadius: 10, fontWeight: 600 }}>{ss.label}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Totals */}
      <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', padding: '16px 20px', marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={{ fontSize: 13, color: '#64748b' }}>Subtotal</span>
          <span style={{ fontSize: 13, fontWeight: 600 }}>${subtotal.toFixed(2)}</span>
        </div>
        <div style={{ height: 1, background: '#f1f5f9', margin: '10px 0' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 16, fontWeight: 700, color: '#1e293b' }}>Total</span>
          <span style={{ fontSize: 20, fontWeight: 700, color: '#1e293b' }}>${parseFloat(order.total_amount || 0).toFixed(2)}</span>
        </div>
      </div>

      {/* Actions */}
      {isOpen && (
        <>
          {!canPay && (
            <div style={{ background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 10, padding: '12px 16px', marginBottom: 12, fontSize: 13, color: '#92400e', fontWeight: 600 }}>
              ⏳ Waiting for {notReady.length} item{notReady.length !== 1 ? 's' : ''} to be ready —{' '}
              {notReady.map(i => i.item_name).join(', ')}
            </div>
          )}
          <div style={{ display: 'flex', gap: 12 }}>
            <button onClick={addMoreItems} style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, padding: '13px', background: '#f1f5f9', color: '#374151', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer', justifyContent: 'center' }}>
              <MdAdd /> Add Items
            </button>
            <button onClick={print} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '13px 18px', background: '#f1f5f9', color: '#374151', border: 'none', borderRadius: 10, fontSize: 14, cursor: 'pointer' }}>
              <MdPrint />
            </button>
            <button
              onClick={() => canPay && navigate(`/pos/payment/${orderId}`)}
              disabled={!canPay}
              style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 2, padding: '13px', background: canPay ? '#3b82f6' : '#94a3b8', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: canPay ? 'pointer' : 'not-allowed', justifyContent: 'center' }}>
              <MdPayment /> {canPay ? 'Proceed to Payment' : 'Waiting for Items...'}
            </button>
          </div>
        </>
      )}

      {!isOpen && (
        <div style={{ textAlign: 'center', padding: '20px', background: '#f0fdf4', borderRadius: 10, color: '#15803d', fontWeight: 600 }}>
          Order closed — Payment received
        </div>
      )}
    </div>
  );
}
