import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { MdRefresh, MdTableRestaurant, MdAdd, MdClose, MdCancel, MdHotel } from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';

const API = process.env.REACT_APP_API_URL || '/api';

const STATUS_STYLE = {
  available: { bg: '#22c55e', label: '#fff', border: '#16a34a' },
  occupied:  { bg: '#ef4444', label: '#fff', border: '#dc2626' },
  reserved:  { bg: '#f59e0b', label: '#fff', border: '#d97706' },
};

function CancelModal({ order, onCancelled, onClose }) {
  const { t } = useLanguage();
  const [password, setPassword] = useState('');
  const [reason, setReason]     = useState('');
  const [saving, setSaving]     = useState(false);
  const [showPw, setShowPw]     = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) { toast.warning('Reason is required'); return; }
    if (!password)      { toast.warning('Manager password is required'); return; }
    setSaving(true);
    try {
      await axios.post(`${API}/orders/${order.id}/cancel`, {
        manager_password: password,
        reason: reason.trim(),
      });
      toast.success(`Order ${order.order_number} cancelled`);
      onCancelled();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to cancel order');
    } finally { setSaving(false); }
  };

  const inputSt = { width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' };
  const labelSt = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: 420, boxShadow: '0 24px 64px rgba(0,0,0,0.3)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h3 style={{ margin: 0, color: '#dc2626', fontSize: 17 }}>{t('Cancel Order')}</h3>
            <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>{order.order_number} · Table {order.table_number || '—'}</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
        </div>

        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 14px', marginBottom: 18, fontSize: 13, color: '#b91c1c' }}>
          ⚠ This action requires manager authorisation and cannot be undone. Stock will be restored.
        </div>

        <form onSubmit={submit}>
          <div style={{ marginBottom: 14 }}>
            <label style={labelSt}>{t('Reason for cancellation *')}</label>
            <textarea value={reason} onChange={e => setReason(e.target.value)} rows={3}
              placeholder={t('e.g. Customer left, wrong order, duplicate entry...')}
              style={{ ...inputSt, resize: 'vertical', fontFamily: 'inherit' }} />
          </div>
          <div style={{ marginBottom: 20 }}>
            <label style={labelSt}>{t('Manager Password *')}</label>
            <div style={{ position: 'relative' }}>
              <input type={showPw ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
                placeholder={t('Enter manager / administrator password')}
                style={{ ...inputSt, paddingRight: 40 }} />
              <button type="button" onClick={() => setShowPw(p => !p)}
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', fontSize: 13 }}>
                {showPw ? t('Hide') : t('Show')}
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="submit" disabled={saving}
              style={{ flex: 1, padding: '12px', background: saving ? '#94a3b8' : '#dc2626', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <MdCancel /> {saving ? t('Cancelling...') : t('Confirm Cancel')}
            </button>
            <button type="button" onClick={onClose}
              style={{ padding: '12px 20px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>
              {t('Back')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function FloorPlan() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const isPrivileged = ['administrator', 'manager'].includes((user?.role || '').toLowerCase());
  const navigate = useNavigate();
  const location = useLocation();
  const [tab, setTab]             = useState('tables');
  const [tables, setTables]       = useState([]);
  const [orders, setOrders]       = useState([]);
  const [rooms, setRooms]         = useState([]);
  const [bookings, setBookings]   = useState([]);
  const [roomOrders, setRoomOrders] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [contextMenu, setContextMenu] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const menuRef = useRef(null);

  const load = async () => {
    setLoading(true);
    try {
      const [tRes, oRes, rRes, bRes] = await Promise.all([
        axios.get(`${API}/tables`),
        axios.get(`${API}/orders?status=open`),
        axios.get(`${API}/rooms`),
        axios.get(`${API}/bookings?status=checked_in`),
      ]);
      setTables(tRes.data);
      setOrders(oRes.data);
      setRooms(rRes.data);
      setBookings(bRes.data);
      // Room service open orders
      const roomSvcOrders = oRes.data.filter(o => o.type === 'room_service');
      setRoomOrders(roomSvcOrders);
    } catch (_) {}
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [location.key]);

  // Close context menu on outside click
  useEffect(() => {
    const handler = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setContextMenu(null); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const tableOrderMap = {};
  orders.forEach(o => { if (o.table_id) tableOrderMap[o.table_id] = o; });

  // Non-privileged users only see available tables + their own occupied tables
  const visibleTables = isPrivileged
    ? tables
    : tables.filter(t => t.status !== 'occupied' || tableOrderMap[t.id]);

  const roomBookingMap = {};
  bookings.forEach(b => { roomBookingMap[b.room_id] = b; });

  const bookingOrderMap = {};
  roomOrders.forEach(o => { if (o.booking_id) bookingOrderMap[o.booking_id] = o; });

  const handleTableClick = (table) => {
    setContextMenu(null);
    navigate(`/pos/order/${table.id}`);
  };

  const handleContextMenu = (e, table, order) => {
    if (!order) return; // only for occupied tables
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, table, order });
  };

  const CANVAS_H = 500;

  return (
    <div style={{ padding: 32 }} onClick={() => setContextMenu(null)}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>{t('POS')}</h2>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', color: '#374151', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 16px', fontSize: 14, cursor: 'pointer' }}>
            <MdRefresh /> {t('Refresh')}
          </button>
          {tab === 'rooms' && (
            <button onClick={() => navigate('/pos/order/room')} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#8b5cf6', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 16px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
              <MdAdd /> {t('New Room Service')}
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '2px solid #e2e8f0', marginBottom: 20 }}>
        <button onClick={() => setTab('tables')} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '10px 22px', border: 'none', background: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 700, color: tab==='tables' ? '#0d1b4b' : '#64748b', borderBottom: tab==='tables' ? '3px solid #c9a227' : '3px solid transparent', marginBottom: -2 }}>
          <MdTableRestaurant /> {t('Tables')}
          <span style={{ background: orders.filter(o=>o.table_id).length > 0 ? '#ef4444' : '#e2e8f0', color: orders.filter(o=>o.table_id).length > 0 ? '#fff' : '#64748b', borderRadius: 20, padding: '1px 7px', fontSize: 11, fontWeight: 700 }}>
            {orders.filter(o=>o.table_id).length}
          </span>
        </button>
        <button onClick={() => setTab('rooms')} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '10px 22px', border: 'none', background: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 700, color: tab==='rooms' ? '#0d1b4b' : '#64748b', borderBottom: tab==='rooms' ? '3px solid #c9a227' : '3px solid transparent', marginBottom: -2 }}>
          <MdHotel /> {t('Rooms')}
          <span style={{ background: bookings.length > 0 ? '#8b5cf6' : '#e2e8f0', color: bookings.length > 0 ? '#fff' : '#64748b', borderRadius: 20, padding: '1px 7px', fontSize: 11, fontWeight: 700 }}>
            {bookings.length}
          </span>
        </button>
      </div>

      {/* ── TABLES TAB ─────────────────────────────────────────────────── */}
      {tab === 'tables' && <>
      {/* Legend */}
      <div style={{ display: 'flex', gap: 20, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        {Object.entries(STATUS_STYLE).map(([s, style]) => (
          <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 14, height: 14, borderRadius: 3, background: style.bg }} />
            <span style={{ fontSize: 13, color: '#374151', textTransform: 'capitalize' }}>{s}</span>
          </div>
        ))}
        <div style={{ fontSize: 12, color: '#94a3b8' }}>{t('Right-click occupied table to cancel order')}</div>
      </div>

      {loading ? (
        <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>{t('Loading floor plan...')}</div>
      ) : tables.length === 0 ? (
        <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>
          <MdTableRestaurant style={{ fontSize: 48, marginBottom: 12 }} />
          <div style={{ fontSize: 16 }}>{t('No tables set up yet')}</div>
          <button onClick={() => navigate('/setup/tables')} style={{ marginTop: 16, padding: '10px 20px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, cursor: 'pointer' }}>
            {t('Set Up Tables')}
          </button>
        </div>
      ) : (
        <div style={{ background: '#fff', border: '2px solid #e2e8f0', borderRadius: 12, position: 'relative', width: '100%', minHeight: CANVAS_H, backgroundImage: 'radial-gradient(circle, #e2e8f0 1px, transparent 1px)', backgroundSize: '24px 24px', overflow: 'hidden' }}>
          {visibleTables.map(table => {
            const st    = STATUS_STYLE[table.status] || STATUS_STYLE.available;
            const w     = table.width  || 80;
            const h     = table.height || 80;
            const order = tableOrderMap[table.id];
            const isCircle = table.shape === 'circle';

            return (
              <div
                key={table.id}
                onClick={() => handleTableClick(table)}
                onContextMenu={(e) => handleContextMenu(e, table, order)}
                title={table.status === 'occupied' ? 'Click → view bill  |  Right-click → cancel' : 'Click to start order'}
                style={{
                  position: 'absolute',
                  left: table.x_pos || 0,
                  top:  table.y_pos || 0,
                  width: w, height: h,
                  background: st.bg,
                  border: `2px solid ${st.border}`,
                  borderRadius: isCircle ? '50%' : 10,
                  display: 'flex', flexDirection: 'column',
                  alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer', color: st.label, fontWeight: 700,
                  userSelect: 'none',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                  transition: 'transform 0.1s, box-shadow 0.1s',
                }}
                onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.05)'; e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.2)'; }}
                onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)';    e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.15)'; }}
              >
                <div style={{ fontSize: 16 }}>{table.number}</div>
                <div style={{ fontSize: 10, opacity: 0.9 }}>{table.capacity} {t('seats')}</div>
                {order && (
                  <div style={{ fontSize: 10, background: 'rgba(0,0,0,0.2)', borderRadius: 4, padding: '1px 6px', marginTop: 2 }}>
                    ${parseFloat(order.total_amount || 0).toFixed(2)}
                  </div>
                )}
                {table.name && <div style={{ fontSize: 9, opacity: 0.8, marginTop: 1 }}>{table.name}</div>}
              </div>
            );
          })}
        </div>
      )}

      {/* Summary bar */}
      <div style={{ display: 'flex', gap: 20, marginTop: 16, flexWrap: 'wrap' }}>
        {[
          { label: t('Total Tables'), value: visibleTables.length,                                          color: '#374151' },
          { label: t('Available'),    value: visibleTables.filter(t => t.status === 'available').length,    color: '#22c55e' },
          { label: t('Occupied'),     value: visibleTables.filter(t => t.status === 'occupied').length,     color: '#ef4444' },
          { label: t('Reserved'),     value: visibleTables.filter(t => t.status === 'reserved').length,     color: '#f59e0b' },
          { label: t('Open Orders'),  value: orders.filter(o=>o.table_id).length,                          color: '#3b82f6' },
        ].map(s => (
          <div key={s.label} style={{ background: '#fff', borderRadius: 8, padding: '10px 16px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
            <div style={{ fontSize: 20, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>{s.label}</div>
          </div>
        ))}
      </div>
      </>}

      {/* ── ROOMS TAB ──────────────────────────────────────────────────── */}
      {tab === 'rooms' && <>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>{t('Loading rooms...')}</div>
        ) : rooms.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>
            <MdHotel style={{ fontSize: 48, marginBottom: 12 }} />
            <div style={{ fontSize: 16 }}>{t('No rooms set up yet')}</div>
            <button onClick={() => navigate('/setup/room-types')} style={{ marginTop: 16, padding: '10px 20px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, cursor: 'pointer' }}>
              {t('Set Up Rooms')}
            </button>
          </div>
        ) : (
          <>
            <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 12 }}>
              {t('Click an occupied room to add room service orders')} · {bookings.length} guest{bookings.length !== 1 ? 's' : ''} checked in
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 12 }}>
              {rooms.map(room => {
                const booking = roomBookingMap[room.id];
                const roomOrder = booking ? bookingOrderMap[booking.id] : null;
                const isOccupied = room.status === 'occupied' && booking;
                const bg      = isOccupied ? '#8b5cf6' : room.status === 'maintenance' ? '#f1f5f9' : '#22c55e';
                const textCol = isOccupied || room.status === 'occupied' ? '#fff' : '#fff';

                return (
                  <div key={room.id}
                    onClick={() => {
                      if (isOccupied) navigate(`/pos/order/room?bookingId=${booking.id}`);
                    }}
                    style={{
                      background: bg, borderRadius: 12, padding: '16px 14px',
                      cursor: isOccupied ? 'pointer' : 'default',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
                      border: `2px solid ${isOccupied ? '#7c3aed' : room.status==='maintenance' ? '#cbd5e1' : '#16a34a'}`,
                      transition: 'transform 0.12s, box-shadow 0.12s',
                      textAlign: 'center',
                    }}
                    onMouseEnter={e => { if (isOccupied) { e.currentTarget.style.transform='scale(1.04)'; e.currentTarget.style.boxShadow='0 4px 16px rgba(0,0,0,0.2)'; } }}
                    onMouseLeave={e => { e.currentTarget.style.transform='scale(1)'; e.currentTarget.style.boxShadow='0 2px 8px rgba(0,0,0,0.12)'; }}
                  >
                    <div style={{ fontSize: 22, fontWeight: 800, color: textCol }}>Room {room.number}</div>
                    <div style={{ fontSize: 11, color: isOccupied ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.85)', marginTop: 4 }}>
                      {room.type_name || room.status}
                    </div>
                    {isOccupied && booking && (
                      <>
                        <div style={{ fontSize: 12, color: '#e9d5ff', marginTop: 6, fontWeight: 600 }}>{booking.guest_name}</div>
                        {roomOrder && (
                          <div style={{ marginTop: 6, background: 'rgba(0,0,0,0.2)', borderRadius: 8, padding: '4px 8px', fontSize: 11, color: '#fff', fontWeight: 700 }}>
                            {t('Active order')} · ${parseFloat(roomOrder.total_amount || 0).toFixed(2)}
                          </div>
                        )}
                        {!roomOrder && (
                          <div style={{ marginTop: 6, fontSize: 11, color: 'rgba(255,255,255,0.6)' }}>{t('Tap to order')}</div>
                        )}
                      </>
                    )}
                    {!isOccupied && room.status === 'available' && (
                      <button
                        onClick={e => { e.stopPropagation(); navigate(`/lodge/check-in?roomId=${room.id}`); }}
                        style={{ marginTop: 8, padding: '5px 14px', background: 'rgba(255,255,255,0.25)', color: '#fff', border: '1px solid rgba(255,255,255,0.5)', borderRadius: 8, fontSize: 11, fontWeight: 700, cursor: 'pointer', width: '100%' }}>
                        {t('Check In')}
                      </button>
                    )}
                    {!isOccupied && room.status !== 'available' && (
                      <div style={{ marginTop: 6, fontSize: 11, color: room.status==='maintenance' ? '#94a3b8' : 'rgba(255,255,255,0.8)', textTransform: 'capitalize' }}>
                        {room.status}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Room summary */}
            <div style={{ display: 'flex', gap: 16, marginTop: 20, flexWrap: 'wrap' }}>
              {[
                { label: t('Total Rooms'),   value: rooms.length,                                           color: '#374151' },
                { label: t('Available'),     value: rooms.filter(r=>r.status==='available').length,         color: '#22c55e' },
                { label: t('Occupied'),      value: rooms.filter(r=>r.status==='occupied').length,          color: '#8b5cf6' },
                { label: t('Maintenance'),   value: rooms.filter(r=>r.status==='maintenance').length,       color: '#64748b' },
                { label: t('Active Orders'), value: roomOrders.length,                                      color: '#f59e0b' },
              ].map(s => (
                <div key={s.label} style={{ background: '#fff', borderRadius: 8, padding: '10px 16px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
                  <div style={{ fontSize: 20, fontWeight: 700, color: s.color }}>{s.value}</div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>{s.label}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </>}

      {/* Right-click context menu */}
      {contextMenu && (
        <div ref={menuRef} style={{
          position: 'fixed', left: contextMenu.x, top: contextMenu.y,
          background: '#fff', borderRadius: 10, boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
          zIndex: 1000, minWidth: 200, overflow: 'hidden',
          border: '1px solid #e2e8f0',
        }} onClick={e => e.stopPropagation()}>
          <div style={{ padding: '8px 14px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', fontSize: 12, fontWeight: 700, color: '#64748b' }}>
            Table {contextMenu.table.number} — {contextMenu.order?.order_number}
          </div>
          <button onClick={() => { setContextMenu(null); navigate(`/pos/order/${contextMenu.table.id}`); }}
            style={{ display: 'block', width: '100%', padding: '11px 16px', background: 'none', border: 'none', textAlign: 'left', fontSize: 14, cursor: 'pointer', color: '#0d1b4b', fontWeight: 600 }}>
            📋 Open Order / Add Items
          </button>
          <button onClick={() => { setCancelTarget(contextMenu.order); setContextMenu(null); }}
            style={{ display: 'block', width: '100%', padding: '11px 16px', background: 'none', border: 'none', borderTop: '1px solid #f1f5f9', textAlign: 'left', fontSize: 14, cursor: 'pointer', color: '#dc2626', fontWeight: 600 }}>
            ❌ Cancel Order
          </button>
        </div>
      )}

      {/* Cancel Order modal */}
      {cancelTarget && (
        <CancelModal
          order={cancelTarget}
          onCancelled={() => { setCancelTarget(null); load(); }}
          onClose={() => setCancelTarget(null)}
        />
      )}
    </div>
  );
}
