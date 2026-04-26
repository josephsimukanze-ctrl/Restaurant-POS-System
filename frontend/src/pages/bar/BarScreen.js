import React, { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import { MdCheck, MdRefresh, MdLocalBar } from 'react-icons/md';
import { io } from 'socket.io-client';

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
  if (mins > 15) return '#ef4444';
  if (mins > 8)  return '#f59e0b';
  return '#f97316';
}

export default function BarScreen() {
  const [orders, setOrders]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(null);
  const socketRef = useRef(null);

  const load = () => {
    axios.get(`${API}/bar/orders`)
      .then(r => { setOrders(r.data); setLastUpdate(new Date()); })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    if (SOCKET) {
      socketRef.current = io(SOCKET);
      socketRef.current.emit('join-bar');
      socketRef.current.on('new-order', () => load());
      socketRef.current.on('item-ready', () => load());
    }
    const pollTimer  = setInterval(load, 30000);
    const clockTimer = setInterval(() => setOrders(p => [...p]), 10000);
    return () => {
      if (socketRef.current) socketRef.current.disconnect();
      clearInterval(pollTimer);
      clearInterval(clockTimer);
    };
  }, []);

  const markReady = async (itemId) => {
    try { await axios.patch(`${API}/bar/items/${itemId}/ready`); load(); } catch (_) {}
  };

  const markAllReady = async (order) => {
    for (const item of order.items) {
      if (item.status !== 'ready') await axios.patch(`${API}/bar/items/${item.id}/ready`).catch(() => {});
    }
    load();
  };

  return (
    <div style={{ minHeight: '100vh', background: '#1c0a00', color: '#fff', padding: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <MdLocalBar style={{ fontSize: 32, color: '#f97316' }} />
          <div>
            <h1 style={{ margin: 0, fontSize: 22 }}>Bar Screen</h1>
            <div style={{ fontSize: 12, color: '#78350f' }}>{lastUpdate ? `Updated ${elapsed(lastUpdate)}` : 'Loading...'}</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <div style={{ background: '#27100a', borderRadius: 10, padding: '8px 16px', fontSize: 14, color: '#78350f' }}>{new Date().toLocaleTimeString()}</div>
          <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#27100a', border: 'none', color: '#78350f', borderRadius: 8, padding: '8px 14px', cursor: 'pointer', fontSize: 14 }}>
            <MdRefresh /> Refresh
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
        {[
          { label: 'Active Orders', value: orders.length,                                                                    color: '#f97316' },
          { label: 'Total Drinks',  value: orders.reduce((s, o) => s + o.items.length, 0),                                   color: '#fb923c' },
          { label: 'Ready',         value: orders.reduce((s, o) => s + o.items.filter(i => i.status === 'ready').length, 0), color: '#10b981' },
        ].map(s => (
          <div key={s.label} style={{ background: '#27100a', borderRadius: 10, padding: '12px 20px' }}>
            <div style={{ fontSize: 24, fontWeight: 800, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: '#78350f' }}>{s.label}</div>
          </div>
        ))}
      </div>

      {loading && <div style={{ textAlign: 'center', color: '#78350f', padding: 40 }}>Loading orders...</div>}

      {!loading && orders.length === 0 && (
        <div style={{ textAlign: 'center', padding: 60, color: '#3d1a00' }}>
          <MdLocalBar style={{ fontSize: 64, marginBottom: 12 }} />
          <div style={{ fontSize: 18, fontWeight: 600 }}>No active bar orders</div>
          <div style={{ fontSize: 14, color: '#78350f', marginTop: 6 }}>New drink orders will appear here automatically</div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
        {orders.map(order => {
          const allReady = order.items.every(i => i.status === 'ready');
          const urgency  = urgencyColor(order.created_at);
          return (
            <div key={order.id} style={{ background: '#27100a', borderRadius: 12, overflow: 'hidden', border: `2px solid ${allReady ? '#10b981' : urgency}` }}>
              <div style={{ padding: '14px 16px', background: allReady ? '#064e3b' : '#1c0a00', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 18, fontWeight: 800 }}>{order.order_number}</div>
                  <div style={{ fontSize: 13, color: '#78350f' }}>
                    {order.table_number ? `Table ${order.table_number}` : order.guest_name ? `Room — ${order.guest_name}` : 'Order'}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: urgency }}>{elapsed(order.created_at)}</div>
                  <div style={{ fontSize: 11, color: '#78350f' }}>{order.items.filter(i => i.status === 'ready').length}/{order.items.length} ready</div>
                </div>
              </div>

              <div style={{ padding: '12px 16px' }}>
                {order.items.map(item => (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, opacity: item.status === 'ready' ? 0.5 : 1 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: '#1c0a00', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, color: '#f97316', flexShrink: 0 }}>
                      {item.qty}×
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: item.status === 'ready' ? '#78350f' : '#fff', textDecoration: item.status === 'ready' ? 'line-through' : 'none' }}>
                        {item.item_name}
                      </div>
                      {item.modifier_summary && <div style={{ fontSize: 12, color: '#f97316', marginTop: 1 }}>{item.modifier_summary}</div>}
                      {item.notes && <div style={{ fontSize: 12, color: '#78350f', fontStyle: 'italic', marginTop: 1 }}>{item.notes}</div>}
                    </div>
                    {item.status !== 'ready' ? (
                      <button onClick={() => markReady(item.id)} style={{ width: 36, height: 36, borderRadius: '50%', background: '#f97316', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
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

              {!allReady && (
                <div style={{ padding: '0 16px 16px' }}>
                  <button onClick={() => markAllReady(order)} style={{ width: '100%', padding: '10px', background: '#f97316', border: 'none', borderRadius: 8, color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    <MdCheck /> Mark All Ready
                  </button>
                </div>
              )}
              {allReady && (
                <div style={{ padding: '0 16px 16px', textAlign: 'center', fontSize: 13, color: '#10b981', fontWeight: 700 }}>
                  ✓ All drinks ready — waiting for service
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
