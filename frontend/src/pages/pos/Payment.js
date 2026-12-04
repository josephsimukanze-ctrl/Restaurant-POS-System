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

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  danger:       '#EF4444',
};

export default function Payment() {
  const { t } = useLanguage();
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [order, setOrder] = useState(null);
  const [notes, setNotes] = useState('');
  const [splitState, setSplitState] = useState({
    payments: [],
    totalTendered: 0,
    change: 0,
    balance: 0,
    isEnough: false,
  });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    axios
      .get(`${API}/orders/${orderId}`)
      .then((r) => setOrder(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [orderId]);

  const total = parseFloat(order?.total_amount || 0);

  const confirm = async () => {
    if (!splitState.isEnough) {
      toast.warning('Total tendered is less than the bill');
      return;
    }
    setSubmitting(true);
    try {
      await axios.post(`${API}/payments`, {
        order_id: parseInt(orderId),
        amount: total,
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
    } finally {
      setSubmitting(false);
    }
  };

  if (loading)
    return (
      <div style={{ padding: 60, textAlign: 'center', color: THEME.textMuted }}>
        {t('Loading...')}
      </div>
    );
  if (!order)
    return (
      <div style={{ padding: 60, textAlign: 'center', color: THEME.danger }}>
        {t('Order not found')}
      </div>
    );

  const inputStyle = {
    width: '100%',
    padding: '12px 14px',
    border: `1.5px solid ${THEME.border}`,
    borderRadius: 10,
    fontSize: 15,
    outline: 'none',
    boxSizing: 'border-box',
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: THEME.bgApp,
        fontFamily: 'Inter, system-ui, sans-serif',
        padding: '28px 20px',
      }}
    >
      <div style={{ maxWidth: 520, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
          <button
            onClick={() => navigate(`/pos/billing/${orderId}`)}
            style={{
              background: '#fff',
              border: `1px solid ${THEME.border}`,
              color: THEME.textMain,
              cursor: 'pointer',
              width: 40,
              height: 40,
              borderRadius: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MdArrowBack size={20} />
          </button>
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: THEME.textMain }}>
              Payment
            </h2>
            <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 2 }}>
              {order.order_number}
            </div>
          </div>
        </div>

        {/* Total Card */}
        <div
          style={{
            background: '#0F172A',
            borderRadius: 16,
            padding: '24px',
            marginBottom: 20,
            textAlign: 'center',
            color: '#fff',
          }}
        >
          <div style={{ fontSize: 13, color: '#94A3B8', marginBottom: 6 }}>
            {t('Total Due')}
          </div>
          <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.02em' }}>
            ${total.toFixed(2)}
          </div>
          <div style={{ fontSize: 13, color: '#94A3B8', marginTop: 6 }}>
            {order.table_number
              ? `Table ${order.table_number}`
              : order.guest_name
              ? `Room — ${order.guest_name}`
              : ''}
          </div>
        </div>

        {/* Split Payment */}
        <div
          style={{
            background: '#fff',
            borderRadius: 16,
            border: `1px solid ${THEME.border}`,
            padding: '20px',
            marginBottom: 16,
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          }}
        >
          <div
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: THEME.textMain,
              marginBottom: 12,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span
              style={{
                width: 4,
                height: 14,
                background: THEME.primary,
                borderRadius: 2,
              }}
            />
            {t('Payment Methods')}
          </div>
          <SplitPaymentEditor
            total={total}
            initial={[{ method: 'Cash', amount: total.toFixed(2) }]}
            onChange={setSplitState}
          />
        </div>

        {/* Notes */}
        <div
          style={{
            background: '#fff',
            borderRadius: 16,
            border: `1px solid ${THEME.border}`,
            padding: '20px',
            marginBottom: 20,
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          }}
        >
          <div
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: THEME.textMain,
              marginBottom: 8,
            }}
          >
            {t('Notes (optional)')}
          </div>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Any payment notes..."
            style={inputStyle}
          />
        </div>

        {/* Confirm Button */}
        <button
          onClick={confirm}
          disabled={!splitState.isEnough || submitting}
          style={{
            width: '100%',
            padding: '16px',
            background: splitState.isEnough ? THEME.primary : '#E2E8F0',
            color: splitState.isEnough ? '#fff' : THEME.textMuted,
            border: 'none',
            borderRadius: 12,
            fontSize: 16,
            fontWeight: 700,
            cursor: splitState.isEnough ? 'pointer' : 'not-allowed',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            boxShadow: splitState.isEnough
              ? '0 4px 14px rgba(15,118,110,0.3)'
              : 'none',
          }}
        >
          <MdCheck size={22} />
          {submitting ? t('Processing...') : t('Confirm Payment')}
        </button>
      </div>
    </div>
  );
}