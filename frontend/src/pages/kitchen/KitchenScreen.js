import React, { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import { MdCheck, MdRefresh, MdKitchen } from 'react-icons/md';
import { io } from 'socket.io-client';
import { useLanguage } from '../../context/LanguageContext';

const API    = process.env.REACT_APP_API_URL || '/api';
const SOCKET = process.env.REACT_APP_API_URL ? process.env.REACT_APP_API_URL.replace('/api', '') : '';

function elapsed(createdAt) {
  const diff = Math.floor((Date.now() - new Date(createdAt).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

function urgencyColor(createdAt) {
  const mins = (Date.now() - new Date(createdAt).getTime()) / 60000;
  if (mins > 20) return '#ef4444';
  if (mins > 10) return '#f59e0b';
  return '#22c55e';
}

export default function KitchenScreen() {
  const { t } = useLanguage();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(null);
  const socketRef = useRef(null);
  const timerRef  = useRef(null);

  const load = () => {
    axios.get(`${API}/kitchen/orders`)
      .then(r => { setOrders(r.data); setLastUpdate(new Date()); })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();

    // Socket.io for real-time updates
    if (SOCKET) {
      socketRef.current = io(SOCKET);
      socketRef.current.emit('join-kitchen');
      socketRef.current.on('new-order', () => load());
      socketRef.current.on('item-ready', () => load());
    }

    // Also poll every 30s as fallback
    timerRef.current = setInterval(load, 30000);

    // Re-render every 10s to update elapsed times
    const clockTimer = setInterval(() => setOrders(p => [...p]), 10000);

    return () => {
      if (socketRef.current) socketRef.current.disconnect();
      clearInterval(timerRef.current);
      clearInterval(clockTimer);
    };
  }, []);

  const markReady = async (itemId) => {
    try {
      await axios.patch(`${API}/kitchen/items/${itemId}/ready`);
      load();
    } catch (_) {}
  };

  const markAllReady = async (order) => {
    for (const item of order.items) {
      if (item.status !== 'ready') await axios.patch(`${API}/kitchen/items/${item.id}/ready`).catch(() => {});
    }
    load();
  };

  return (
    <div style={{ minHeight: '100vh', background: '#0f172a', color: '#fff', padding: 20 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <MdKitchen style={{ fontSize: 32, color: '#10b981' }} />
          <div>
            <h1 style={{ margin: 0, fontSize: 22, color: '#fff' }}>{t('Kitchen Screen')}</h1>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              {lastUpdate ? `Updated ${elapsed(lastUpdate)}` : t('Loading...')}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ background: '#1e293b', borderRadius: 10, padding: '8px 16px', fontSize: 14, color: '#94a3b8' }}>
            {new Date().toLocaleTimeString()}
          </div>
          <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#1e293b', border: 'none', color: '#94a3b8', borderRadius: 8, padding: '8px 14px', cursor: 'pointer', fontSize: 14 }}>
            <MdRefresh /> {t('Refresh')}
          </button>
        </div>
      </div>

      {/* Stats bar */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
        {[
          { label: 'Active Orders', value: orders.length, color: '#3b82f6' },
          { label: 'Total Items', value: orders.reduce((s, o) => s + o.items.length, 0), color: '#f59e0b' },
          { label: 'Ready', value: orders.reduce((s, o) => s + o.items.filter(i => i.status === 'ready').length, 0), color: '#10b981' },
        ].map(s => (
          <div key={s.label} style={{ background: '#1e293b', borderRadius: 10, padding: '12px 20px' }}>
            <div style={{ fontSize: 24, fontWeight: 800, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>{t(s.label)}</div>
          </div>
        ))}
      </div>

      {loading && <div style={{ textAlign: 'center', color: '#64748b', padding: 40 }}>{t('Loading orders...')}</div>}

      {!loading && orders.length === 0 && (
        <div style={{ textAlign: 'center', padding: 60, color: '#334155' }}>
          <MdKitchen style={{ fontSize: 64, marginBottom: 12 }} />
          <div style={{ fontSize: 18, fontWeight: 600 }}>{t('No active orders')}</div>
          <div style={{ fontSize: 14, color: '#475569', marginTop: 6 }}>{t('New orders will appear here automatically')}</div>
        </div>
      )}

      {/* Order cards grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
        {orders.map(order => {
          const allReady   = order.items.every(i => i.status === 'ready');
          const urgency    = urgencyColor(order.created_at);
          const elapsedStr = elapsed(order.created_at);

          return (
            <div key={order.id} style={{ background: '#1e293b', borderRadius: 12, overflow: 'hidden', border: `2px solid ${allReady ? '#10b981' : urgency}`, transition: 'border-color 0.3s' }}>
              {/* Card header */}
              <div style={{ padding: '14px 16px', background: allReady ? '#064e3b' : '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#fff' }}>{order.order_number}</div>
                  <div style={{ fontSize: 13, color: '#94a3b8' }}>
                    {order.table_number ? `Table ${order.table_number}` : order.guest_name ? `Room — ${order.guest_name}` : 'Order'}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: urgency }}>{elapsedStr}</div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    {order.items.filter(i => i.status === 'ready').length}/{order.items.length} ready
                  </div>
                </div>
              </div>

              {/* Items */}
              <div style={{ padding: '12px 16px' }}>
                {order.items.map(item => (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, opacity: item.status === 'ready' ? 0.5 : 1 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, color: '#fff', flexShrink: 0 }}>
                      {item.qty}×
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: item.status === 'ready' ? '#64748b' : '#fff', textDecoration: item.status === 'ready' ? 'line-through' : 'none' }}>
                        {item.item_name}
                      </div>
                      {item.modifier_summary && <div style={{ fontSize: 12, color: '#f59e0b', marginTop: 1 }}>{item.modifier_summary}</div>}
                      {item.notes && <div style={{ fontSize: 12, color: '#94a3b8', fontStyle: 'italic', marginTop: 1 }}>{item.notes}</div>}
                    </div>
                    {item.status !== 'ready' ? (
                      <button onClick={() => markReady(item.id)}
                        style={{ width: 36, height: 36, borderRadius: '50%', background: '#10b981', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <MdCheck size={20} />
                      </button>
                    ) : (
                      <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#064e3b', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <MdCheck size={20} style={{ color: '#10b981' }} />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Mark all ready button */}
              {!allReady && (
                <div style={{ padding: '0 16px 16px' }}>
                  <button onClick={() => markAllReady(order)}
                    style={{ width: '100%', padding: '10px', background: '#10b981', border: 'none', borderRadius: 8, color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    <MdCheck /> {t('Mark All Ready')}
                  </button>
                </div>
              )}
              {allReady && (
                <div style={{ padding: '0 16px 16px', textAlign: 'center', fontSize: 13, color: '#10b981', fontWeight: 700 }}>
                  ✓ {t('All items ready — waiting for service')}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
