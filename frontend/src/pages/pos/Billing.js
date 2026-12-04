import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  MdArrowBack,
  MdPayment,
  MdAdd,
  MdPrint,
  MdRefresh,
  MdCheckCircle,
  MdHourglassEmpty,
} from 'react-icons/md';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { isStrictLogoutEnabled } from '../../utils/strictLogout';

const API = process.env.REACT_APP_API_URL || '/api';

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  successLight: '#ECFDF5',
  warning:      '#F59E0B',
  warningLight: '#FFFBEB',
  danger:       '#EF4444',
};

const STATUS_META = {
  pending:    { bg: '#F1F5F9', color: '#64748B', label: 'Pending',    icon: '⏳' },
  in_kitchen: { bg: '#DBEAFE', color: '#1D4ED8', label: 'In Kitchen', icon: '🍳' },
  in_bar:     { bg: '#FEF3C7', color: '#B45309', label: 'In Bar',     icon: '🍺' },
  ready:      { bg: '#DCFCE7', color: '#15803D', label: 'Ready',      icon: '✓'  },
  served:     { bg: '#F0FDF4', color: '#15803D', label: 'Served',     icon: '✓'  },
};

export default function Billing() {
  const { t } = useLanguage();
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    axios
      .get(`${API}/orders/${orderId}`)
      .then((r) => setOrder(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [orderId]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [load]);

  const addMoreItems = () => {
    if (order?.table_id) navigate(`/pos/order/${order.table_id}`);
    else navigate('/pos/order/room');
  };

  const printBill = async () => {
    try {
      await axios.post(`${API}/orders/${orderId}/print-bill`);
    } catch (_) {}
    if (isStrictLogoutEnabled()) {
      logout();
      navigate('/login');
    }
  };

  if (loading && !order)
    return (
      <div style={{ padding: 60, textAlign: 'center', color: THEME.textMuted }}>
        {t('Loading order...')}
      </div>
    );
  if (!order)
    return (
      <div style={{ padding: 60, textAlign: 'center', color: THEME.danger }}>
        {t('Order not found')}
      </div>
    );

  const items = order.items || [];
  const isOpen = order.status === 'open';
  const readyCount = items.filter((i) => ['ready', 'served'].includes(i.status)).length;
  const notReady = items.filter((i) => !['ready', 'served'].includes(i.status));
  const canPay = items.length > 0;
  const allReady = readyCount === items.length && items.length > 0;
  const progressPct = items.length > 0 ? (readyCount / items.length) * 100 : 0;

  const cardStyle = {
    background: '#fff',
    borderRadius: 16,
    border: `1px solid ${THEME.border}`,
    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
    overflow: 'hidden',
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: THEME.bgApp,
        fontFamily: 'Inter, system-ui, sans-serif',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Header */}
      <div
        style={{
          background: '#0F172A',
          color: '#fff',
          padding: '18px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: 16,
        }}
      >
        <button
          onClick={() => navigate('/pos')}
          style={{
            background: 'rgba(255,255,255,0.1)',
            border: 'none',
            color: '#fff',
            cursor: 'pointer',
            width: 38,
            height: 38,
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MdArrowBack size={20} />
        </button>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 800, fontSize: 18 }}>{order.order_number}</div>
          <div style={{ fontSize: 13, color: '#94A3B8', marginTop: 3 }}>
            {order.table_number
              ? `Table ${order.table_number}`
              : order.guest_name
              ? `Room Service — ${order.guest_name}`
              : 'Order'}
            {' · '}
            {new Date(order.created_at + 'Z').toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </div>
        </div>
        <button
          onClick={load}
          style={{
            background: 'rgba(255,255,255,0.1)',
            border: 'none',
            borderRadius: 10,
            color: '#CBD5E1',
            cursor: 'pointer',
            padding: '8px',
          }}
        >
          <MdRefresh size={18} />
        </button>
        <span
          style={{
            padding: '6px 14px',
            borderRadius: 20,
            fontSize: 12,
            fontWeight: 700,
            background: isOpen ? THEME.success : '#475569',
            color: '#fff',
          }}
        >
          {order.status.toUpperCase()}
        </span>
      </div>

      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '24px 16px 140px',
          maxWidth: 600,
          width: '100%',
          margin: '0 auto',
        }}
      >
        {/* Status Banner */}
        {isOpen && items.length > 0 && (
          <div
            style={{
              ...cardStyle,
              padding: '18px 20px',
              marginBottom: 16,
              background: allReady ? THEME.successLight : THEME.warningLight,
              borderColor: allReady ? '#A7F3D0' : '#FDE68A',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {allReady ? (
                  <MdCheckCircle style={{ color: THEME.success, fontSize: 22 }} />
                ) : (
                  <MdHourglassEmpty style={{ color: THEME.warning, fontSize: 22 }} />
                )}
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15, color: THEME.textMain }}>
                    {allReady
                      ? t('All items ready!')
                      : `Waiting for ${notReady.length} item${notReady.length !== 1 ? 's' : ''}`}
                  </div>
                  <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 2 }}>
                    {readyCount} of {items.length} items ready
                  </div>
                </div>
              </div>
              <div
                style={{
                  fontSize: 18,
                  fontWeight: 800,
                  color: allReady ? THEME.success : THEME.warning,
                }}
              >
                {readyCount}/{items.length}
              </div>
            </div>
            <div
              style={{
                marginTop: 14,
                background: '#E2E8F0',
                borderRadius: 99,
                height: 8,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${progressPct}%`,
                  height: '100%',
                  background: allReady ? THEME.success : THEME.warning,
                  borderRadius: 99,
                  transition: 'width 0.4s ease',
                }}
              />
            </div>
          </div>
        )}

        {/* Items Card */}
        <div style={{ ...cardStyle, marginBottom: 16 }}>
          <div
            style={{
              padding: '16px 20px',
              borderBottom: `1px solid ${THEME.border}`,
              fontWeight: 700,
              fontSize: 14,
              color: THEME.textMain,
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
            {t('Order Items')}
          </div>

          {items.map((item, idx) => {
            const ss = STATUS_META[item.status] || STATUS_META.pending;
            const ready = ['ready', 'served'].includes(item.status);
            return (
              <div
                key={item.id}
                style={{
                  padding: '16px 20px',
                  borderBottom: idx < items.length - 1 ? `1px solid ${THEME.border}` : 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  background: ready ? THEME.successLight : '#fff',
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    background: ready ? '#DCFCE7' : THEME.bgApp,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 14,
                    fontWeight: 800,
                    color: ready ? '#15803D' : THEME.textMuted,
                    flexShrink: 0,
                  }}
                >
                  {item.qty}×
                </div>

                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: THEME.textMain }}>
                    {item.item_name}
                  </div>
                  {item.modifier_summary && (
                    <div style={{ fontSize: 12, color: THEME.warning, marginTop: 3 }}>
                      {item.modifier_summary}
                    </div>
                  )}
                  {item.notes && (
                    <div
                      style={{
                        fontSize: 12,
                        color: THEME.textMuted,
                        fontStyle: 'italic',
                        marginTop: 2,
                      }}
                    >
                      {item.notes}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 4 }}>
                    ${parseFloat(item.unit_price).toFixed(2)} each
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color: THEME.textMain }}>
                    ${parseFloat(item.line_total).toFixed(2)}
                  </div>
                  <div
                    style={{
                      marginTop: 6,
                      fontSize: 11.5,
                      background: ss.bg,
                      color: ss.color,
                      padding: '4px 10px',
                      borderRadius: 20,
                      fontWeight: 700,
                      display: 'inline-block',
                    }}
                  >
                    {ss.icon} {t(ss.label)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Totals */}
        <div style={{ ...cardStyle, padding: '20px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 14,
              color: THEME.textMuted,
              marginBottom: 12,
            }}
          >
            <span>Subtotal</span>
            <span style={{ fontWeight: 600 }}>
              ${parseFloat(order.subtotal || 0).toFixed(2)}
            </span>
          </div>
          <div style={{ height: 1, background: THEME.border, margin: '14px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 17, fontWeight: 700, color: THEME.textMain }}>Total</span>
            <span style={{ fontSize: 26, fontWeight: 900, color: THEME.textMain }}>
              ${parseFloat(order.total_amount || 0).toFixed(2)}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar */}
      {isOpen && (
        <div
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            background: '#fff',
            borderTop: `1px solid ${THEME.border}`,
            padding: '16px 20px',
            boxShadow: '0 -4px 20px rgba(0,0,0,0.05)',
          }}
        >
          <div style={{ maxWidth: 600, margin: '0 auto' }}>
            <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
              <button
                onClick={addMoreItems}
                style={{
                  flex: 1,
                  padding: '13px',
                  background: THEME.bgApp,
                  border: 'none',
                  borderRadius: 12,
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <MdAdd size={18} /> Add Items
              </button>
              <button
                onClick={printBill}
                style={{
                  padding: '13px 18px',
                  background: THEME.bgApp,
                  border: 'none',
                  borderRadius: 12,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <MdPrint size={20} />
              </button>
            </div>
            <button
              onClick={() => canPay && navigate(`/pos/payment/${orderId}`)}
              disabled={!canPay}
              style={{
                width: '100%',
                padding: '16px',
                background: canPay ? THEME.primary : '#CBD5E1',
                color: '#fff',
                border: 'none',
                borderRadius: 12,
                fontSize: 16,
                fontWeight: 700,
                cursor: canPay ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                boxShadow: canPay ? '0 4px 14px rgba(15,118,110,0.3)' : 'none',
              }}
            >
              <MdPayment size={20} />
              {canPay
                ? 'Proceed to Payment'
                : `Waiting for items (${readyCount}/${items.length})`}
            </button>
          </div>
        </div>
      )}

      {!isOpen && (
        <div
          style={{
            background: THEME.successLight,
            borderTop: '1px solid #BBF7D0',
            padding: '24px',
            textAlign: 'center',
            fontWeight: 700,
            color: '#15803D',
            fontSize: 15,
          }}
        >
          ✓ Order Closed — Payment Received
        </div>
      )}
    </div>
  );
}