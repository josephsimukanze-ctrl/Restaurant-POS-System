import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { MdArrowBack, MdCheck } from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { isStrictLogoutEnabled } from '../../utils/strictLogout';

const API = process.env.REACT_APP_API_URL || '/api';
const METHODS = ['Cash', 'Card', 'Mobile Money', 'Bank Transfer'];

export default function Payment() {
  const { t } = useLanguage();
  const { orderId } = useParams();
  const navigate    = useNavigate();
  const { logout }  = useAuth();
  const [order, setOrder]   = useState(null);
  const [method, setMethod] = useState('Cash');
  const [tendered, setTendered] = useState('');
  const [notes, setNotes]   = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    axios.get(`${API}/orders/${orderId}`)
      .then(r => { setOrder(r.data); setTendered(parseFloat(r.data.total_amount || 0).toFixed(2)); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [orderId]);

  const total    = parseFloat(order?.total_amount || 0);
  const tenAmt   = parseFloat(tendered) || 0;
  const change   = Math.max(0, tenAmt - total);
  const isEnough = tenAmt >= total;

  const confirm = async () => {
    if (!isEnough) { toast.warning('Amount tendered is less than total'); return; }
    setSubmitting(true);
    try {
      await axios.post(`${API}/payments`, {
        order_id: parseInt(orderId),
        amount:   total,
        tendered: tenAmt,
        method,
        notes,
      });
      if (isStrictLogoutEnabled()) {
        logout();
        navigate('/login');
      } else {
        navigate('/pos');
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'Payment failed');
    } finally { setSubmitting(false); }
  };

  const quickAmounts = total > 0 ? [total, Math.ceil(total / 5) * 5, Math.ceil(total / 10) * 10, Math.ceil(total / 50) * 50].filter((v, i, a) => a.indexOf(v) === i) : [];

  if (loading) return <div style={{ padding: 40, color: '#64748b' }}>{t('Loading...')}</div>;
  if (!order)  return <div style={{ padding: 40, color: '#ef4444' }}>{t('Order not found')}</div>;

  const inputStyle = { width: '100%', padding: '10px 14px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 15, outline: 'none', boxSizing: 'border-box' };

  return (
    <div style={{ padding: 32, maxWidth: 480, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
        <button onClick={() => navigate(`/pos/billing/${orderId}`)} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 22 }}><MdArrowBack /></button>
        <h2 style={{ margin: 0, fontSize: 20, color: '#1e293b' }}>Payment — {order.order_number}</h2>
      </div>

      {/* Total */}
      <div style={{ background: '#1e293b', borderRadius: 12, padding: '20px 24px', marginBottom: 20, textAlign: 'center' }}>
        <div style={{ fontSize: 13, color: '#94a3b8', marginBottom: 4 }}>{t('Total Due')}</div>
        <div style={{ fontSize: 36, fontWeight: 800, color: '#fff' }}>${total.toFixed(2)}</div>
        <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
          {order.table_number ? `Table ${order.table_number}` : order.guest_name ? `Room — ${order.guest_name}` : ''}
        </div>
      </div>

      {/* Payment method */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 10 }}>{t('Payment Method')}</div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {METHODS.map(m => (
            <button key={m} onClick={() => setMethod(m)}
              style={{ padding: '9px 18px', borderRadius: 8, border: method === m ? '2px solid #3b82f6' : '1px solid #d1d5db', background: method === m ? '#eff6ff' : '#fff', color: method === m ? '#1d4ed8' : '#374151', fontSize: 13, fontWeight: method === m ? 700 : 400, cursor: 'pointer' }}>
              {t(m)}
            </button>
          ))}
        </div>
      </div>

      {/* Amount tendered */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 8 }}>{t('Amount Tendered')}</div>
        <input type="number" min="0" step="0.01" value={tendered} onChange={e => setTendered(e.target.value)} style={{ ...inputStyle, fontSize: 24, fontWeight: 700, textAlign: 'center' }} />
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          {quickAmounts.map(amt => (
            <button key={amt} onClick={() => setTendered(amt.toFixed(2))}
              style={{ flex: 1, padding: '8px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', minWidth: 80 }}>
              ${amt.toFixed(2)}
            </button>
          ))}
        </div>
      </div>

      {/* Change */}
      <div style={{ background: isEnough ? '#f0fdf4' : '#fef2f2', borderRadius: 10, padding: '14px 20px', marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: isEnough ? '#15803d' : '#dc2626' }}>
          {isEnough ? t('Change') : 'Short by'}
        </span>
        <span style={{ fontSize: 22, fontWeight: 800, color: isEnough ? '#15803d' : '#dc2626' }}>
          ${isEnough ? change.toFixed(2) : Math.abs(tenAmt - total).toFixed(2)}
        </span>
      </div>

      {/* Notes */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 6 }}>{t('Notes (optional)')}</div>
        <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Any payment notes..." style={inputStyle} />
      </div>

      {/* Confirm */}
      <button onClick={confirm} disabled={!isEnough || submitting}
        style={{ width: '100%', padding: '16px', background: isEnough ? '#10b981' : '#e2e8f0', color: isEnough ? '#fff' : '#94a3b8', border: 'none', borderRadius: 12, fontSize: 16, fontWeight: 800, cursor: isEnough ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <MdCheck size={22} /> {submitting ? t('Processing...') : t('Confirm Payment')}
      </button>
    </div>
  );
}
