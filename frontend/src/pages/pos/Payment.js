import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { MdArrowBack, MdCheck } from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { isStrictLogoutEnabled } from '../../utils/strictLogout';
import SplitPaymentEditor from '../../components/SplitPaymentEditor';

const API = process.env.REACT_APP_API_URL || '/api';

export default function Payment() {
  const { t } = useLanguage();
  const { orderId } = useParams();
  const navigate    = useNavigate();
  const { logout }  = useAuth();
  const [order, setOrder]   = useState(null);
  const [notes, setNotes]   = useState('');
  const [splitState, setSplitState] = useState({ payments: [], totalTendered: 0, change: 0, balance: 0, isEnough: false });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    axios.get(`${API}/orders/${orderId}`)
      .then(r => setOrder(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [orderId]);

  const total = parseFloat(order?.total_amount || 0);

  const confirm = async () => {
    if (!splitState.isEnough) { toast.warning('Total tendered is less than the bill'); return; }
    setSubmitting(true);
    try {
      await axios.post(`${API}/payments`, {
        order_id: parseInt(orderId),
        amount:   total,
        tendered: splitState.totalTendered,
        payments: splitState.payments,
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

  if (loading) return <div style={{ padding: 40, color: '#64748b' }}>{t('Loading...')}</div>;
  if (!order)  return <div style={{ padding: 40, color: '#ef4444' }}>{t('Order not found')}</div>;

  const inputStyle = { width: '100%', padding: '10px 14px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 15, outline: 'none', boxSizing: 'border-box' };

  return (
    <div style={{ padding: 32, maxWidth: 520, margin: '0 auto' }}>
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

      {/* Split payment editor */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 10 }}>{t('Payment Methods')}</div>
        <SplitPaymentEditor
          total={total}
          initial={[{ method: 'Cash', amount: total.toFixed(2) }]}
          onChange={setSplitState}
        />
      </div>

      {/* Notes */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 6 }}>{t('Notes (optional)')}</div>
        <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Any payment notes..." style={inputStyle} />
      </div>

      {/* Confirm */}
      <button onClick={confirm} disabled={!splitState.isEnough || submitting}
        style={{ width: '100%', padding: '16px', background: splitState.isEnough ? '#10b981' : '#e2e8f0', color: splitState.isEnough ? '#fff' : '#94a3b8', border: 'none', borderRadius: 12, fontSize: 16, fontWeight: 800, cursor: splitState.isEnough ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <MdCheck size={22} /> {submitting ? t('Processing...') : t('Confirm Payment')}
      </button>
    </div>
  );
}
