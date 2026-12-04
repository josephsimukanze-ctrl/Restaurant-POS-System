import React, { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import { MdCheck, MdRefresh, MdKitchen, MdErrorOutline } from 'react-icons/md';
import { io } from 'socket.io-client';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';
const SOCKET = process.env.REACT_APP_API_URL ? process.env.REACT_APP_API_URL.replace('/api', '') : '';

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  primaryBdr:   '#A7F3D0',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  successLight: '#ECFDF5',
  warning:      '#F59E0B',
  warningLight: '#FFFBEB',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
  blue:         '#3B82F6',
  blueLight:    '#EFF6FF',
};

function elapsed(createdAt) {
  const diff = Math.floor((Date.now() - new Date(createdAt).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

function urgencyColor(createdAt) {
  const mins = (Date.now() - new Date(createdAt).getTime()) / 60000;
  if (mins > 20) return THEME.danger;
  if (mins > 10) return THEME.warning;
  return THEME.primary;
}

function authHeaders() {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function StatPill({ label, value, color, bg }) {
  return (
    <div
      style={{
        background: bg || '#fff',
        borderRadius: 14,
        padding: '16px 20px',
        border: `1px solid ${THEME.border}`,
        minWidth: 150,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        position: 'relative',
        overflow: 'hidden',
        flex: '1 1 0',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 4,
          background: color,
          borderRadius: '14px 0 0 14px',
        }}
      />
      <div style={{ fontSize: 24, fontWeight: 800, color: THEME.textMain, lineHeight: 1.1 }}>
        {value}
      </div>
      <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 4, fontWeight: 500 }}>
        {label}
      </div>
    </div>
  );
}

export default function KitchenScreen() {
  const { t } = useLanguage();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);
  const socketRef = useRef(null);
  const timerRef = useRef(null);

  const load = () => {
    setError(null);
    axios
      .get(`${API}/kitchen/orders`, {
        timeout: 8000,
        headers: authHeaders(),
      })
      .then((r) => {
        setOrders(Array.isArray(r.data) ? r.data : []);
        setLastUpdate(new Date());
      })
      .catch((err) => {
        const msg = err.response?.data?.error || err.message || 'Failed to load orders';
        setError(`${err.response?.status || ''} ${msg}`.trim());
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();

    if (SOCKET) {
      socketRef.current = io(SOCKET, {
        auth: { token: localStorage.getItem('token') || '' },
      });
      socketRef.current.emit('join-kitchen');
      socketRef.current.on('new-order', () => load());
      socketRef.current.on('item-ready', () => load());
    }

    timerRef.current = setInterval(load, 30000);
    const clockTimer = setInterval(() => setOrders((p) => [...p]), 10000);

    return () => {
      if (socketRef.current) socketRef.current.disconnect();
      clearInterval(timerRef.current);
      clearInterval(clockTimer);
    };
  }, []);

  const markReady = async (itemId) => {
    try {
      await axios.patch(`${API}/kitchen/items/${itemId}/ready`, {}, { headers: authHeaders() });
      load();
    } catch (_) {}
  };

  const markAllReady = async (order) => {
    for (const item of order.items) {
      if (item.status !== 'ready') {
        await axios
          .patch(`${API}/kitchen/items/${item.id}/ready`, {}, { headers: authHeaders() })
          .catch(() => {});
      }
    }
    load();
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: THEME.bgApp,
        color: THEME.textMain,
        fontFamily: 'Inter, system-ui, sans-serif',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div style={{ width: '100%', maxWidth: 1400, padding: '28px 32px' }}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 28,
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: 16,
                background: THEME.primaryLight,
                border: `1px solid ${THEME.primaryBdr}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <MdKitchen style={{ fontSize: 28, color: THEME.primary }} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em' }}>
                {t('Kitchen Screen')}
              </h1>
              <div style={{ fontSize: 13.5, color: THEME.textMuted, marginTop: 4 }}>
                {lastUpdate ? `Updated ${elapsed(lastUpdate)}` : t('Loading...')}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                background: '#fff',
                borderRadius: 12,
                padding: '10px 18px',
                fontSize: 14,
                color: THEME.textMuted,
                border: `1px solid ${THEME.border}`,
                fontWeight: 600,
              }}
            >
              {new Date().toLocaleTimeString()}
            </div>
            <button
              onClick={load}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                background: '#fff',
                border: `1px solid ${THEME.border}`,
                color: THEME.textMain,
                borderRadius: 12,
                padding: '10px 18px',
                cursor: 'pointer',
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              <MdRefresh size={18} /> {t('Refresh')}
            </button>
          </div>
        </div>

        {/* Error banner */}
        {error && (
          <div
            style={{
              background: THEME.dangerLight,
              border: `1px solid ${THEME.dangerBdr}`,
              color: THEME.danger,
              borderRadius: 14,
              padding: '14px 18px',
              marginBottom: 24,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              fontSize: 14,
            }}
          >
            <MdErrorOutline size={20} style={{ flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, marginBottom: 2 }}>Failed to load orders</div>
              <div style={{ fontSize: 12.5, opacity: 0.9 }}>{error}</div>
            </div>
            <button
              onClick={load}
              style={{
                background: THEME.danger,
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                padding: '8px 16px',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              Retry
            </button>
          </div>
        )}

        {/* Stats — centered and equal width */}
        <div
          style={{
            display: 'flex',
            gap: 16,
            marginBottom: 28,
            flexWrap: 'wrap',
            justifyContent: 'center',
          }}
        >
          <StatPill
            label={t('Active Orders')}
            value={orders.length}
            color={THEME.blue}
            bg={THEME.blueLight}
          />
          <StatPill
            label={t('Total Items')}
            value={orders.reduce((s, o) => s + (o.items?.length || 0), 0)}
            color={THEME.warning}
            bg={THEME.warningLight}
          />
          <StatPill
            label={t('Ready')}
            value={orders.reduce(
              (s, o) => s + (o.items?.filter((i) => i.status === 'ready').length || 0),
              0
            )}
            color={THEME.success}
            bg={THEME.successLight}
          />
        </div>

        {loading && (
          <div style={{ textAlign: 'center', color: THEME.textMuted, padding: 60, fontSize: 15 }}>
            {t('Loading orders...')}
          </div>
        )}

        {!loading && !error && orders.length === 0 && (
          <div
            style={{
              textAlign: 'center',
              padding: 80,
              color: THEME.textMuted,
              background: '#fff',
              borderRadius: 16,
              border: `1px dashed ${THEME.border}`,
              maxWidth: 480,
              margin: '0 auto',
            }}
          >
            <div
              style={{
                width: 88,
                height: 88,
                borderRadius: '50%',
                background: THEME.bgApp,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 18px',
              }}
            >
              <MdKitchen style={{ fontSize: 44, color: THEME.textLight }} />
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, color: THEME.textMain, marginBottom: 6 }}>
              {t('No active orders')}
            </div>
            <div style={{ fontSize: 14 }}>{t('New orders will appear here automatically')}</div>
          </div>
        )}

        {/* Order cards — centered grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
            gap: 18,
            justifyContent: 'center',
          }}
        >
          {orders.map((order) => {
            const items = order.items || [];
            const allReady = items.length > 0 && items.every((i) => i.status === 'ready');
            const urgency = urgencyColor(order.created_at);
            const readyCount = items.filter((i) => i.status === 'ready').length;
            const progressPct = items.length > 0 ? Math.round((readyCount / items.length) * 100) : 0;

            return (
              <div
                key={order.id}
                style={{
                  background: '#fff',
                  borderRadius: 16,
                  overflow: 'hidden',
                  border: `1px solid ${allReady ? THEME.primaryBdr : THEME.border}`,
                  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                  display: 'flex',
                  flexDirection: 'column',
                  maxWidth: 420,
                  margin: '0 auto',
                  width: '100%',
                }}
              >
                {/* Progress bar */}
                <div style={{ height: 5, background: THEME.bgApp }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${progressPct}%`,
                      background: allReady ? THEME.success : urgency,
                      transition: 'width 0.3s',
                    }}
                  />
                </div>

                {/* Header */}
                <div
                  style={{
                    padding: '16px 18px',
                    background: allReady ? THEME.successLight : THEME.bgApp,
                    borderBottom: `1px solid ${THEME.border}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 18, fontWeight: 800 }}>{order.order_number}</div>
                    <div
                      style={{
                        fontSize: 13,
                        color: THEME.textMuted,
                        marginTop: 3,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {order.table_number
                        ? `Table ${order.table_number}`
                        : order.guest_name
                        ? `Room — ${order.guest_name}`
                        : 'Order'}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div
                      style={{
                        fontSize: 14,
                        fontWeight: 700,
                        color: allReady ? THEME.success : urgency,
                      }}
                    >
                      {elapsed(order.created_at)}
                    </div>
                    <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 3 }}>
                      {readyCount}/{items.length} ready
                    </div>
                  </div>
                </div>

                {/* Items */}
                <div style={{ padding: '16px 18px', flex: 1 }}>
                  {items.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 14,
                        marginBottom: 14,
                        opacity: item.status === 'ready' ? 0.55 : 1,
                      }}
                    >
                      <div
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 12,
                          background: THEME.bgApp,
                          border: `1px solid ${THEME.border}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 14,
                          fontWeight: 800,
                          flexShrink: 0,
                        }}
                      >
                        {item.qty}×
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 15,
                            fontWeight: 700,
                            textDecoration: item.status === 'ready' ? 'line-through' : 'none',
                            color: item.status === 'ready' ? THEME.textMuted : THEME.textMain,
                            wordBreak: 'break-word',
                          }}
                        >
                          {item.item_name}
                        </div>
                        {item.modifier_summary && (
                          <div style={{ fontSize: 12.5, color: THEME.warning, marginTop: 3 }}>
                            {item.modifier_summary}
                          </div>
                        )}
                        {item.notes && (
                          <div
                            style={{
                              fontSize: 12.5,
                              color: THEME.textMuted,
                              fontStyle: 'italic',
                              marginTop: 3,
                            }}
                          >
                            {item.notes}
                          </div>
                        )}
                      </div>
                      {item.status !== 'ready' ? (
                        <button
                          onClick={() => markReady(item.id)}
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: '50%',
                            background: THEME.primary,
                            border: 'none',
                            color: '#fff',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <MdCheck size={20} />
                        </button>
                      ) : (
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: '50%',
                            background: THEME.successLight,
                            border: `1px solid ${THEME.primaryBdr}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <MdCheck size={20} style={{ color: THEME.success }} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Footer */}
                {!allReady && items.length > 0 ? (
                  <div style={{ padding: '0 18px 18px' }}>
                    <button
                      onClick={() => markAllReady(order)}
                      style={{
                        width: '100%',
                        padding: '13px',
                        background: THEME.primary,
                        border: 'none',
                        borderRadius: 12,
                        color: '#fff',
                        fontSize: 14.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                      }}
                    >
                      <MdCheck size={18} /> {t('Mark All Ready')}
                    </button>
                  </div>
                ) : items.length > 0 ? (
                  <div
                    style={{
                      padding: '12px 18px 18px',
                      textAlign: 'center',
                      fontSize: 13.5,
                      color: THEME.success,
                      fontWeight: 700,
                      background: THEME.successLight,
                      borderTop: `1px solid ${THEME.primaryBdr}`,
                    }}
                  >
                    ✓ {t('All items ready — waiting for service')}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}