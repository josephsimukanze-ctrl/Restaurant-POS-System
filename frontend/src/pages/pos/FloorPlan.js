import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import {
  MdRefresh,
  MdTableRestaurant,
  MdAdd,
  MdClose,
  MdCancel,
  MdHotel,
  MdPeople,
  MdEventSeat,
} from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';

const API = process.env.REACT_APP_API_URL || '/api';

// ── UNIFIED PALETTE ─────────────────────────────────────────────────────
const C = {
  primary:    '#0F766E',
  primaryDk:  '#115E59',
  textMain:   '#0F172A',
  textMuted:  '#64748B',
  textLight:  '#94A3B8',
  bgApp:      '#F1F5F9',
  border:     '#E2E8F0',
  danger:     '#DC2626',
  dangerBg:   '#FEF2F2',
  dangerBdr:  '#FECACA',
  purple:     '#0F766E',
  rowAlt:     '#F8FAFC',
};

const STATUS_STYLE = {
  available:   { bg: 'linear-gradient(135deg, #4ade80 0%, #16a34a 100%)', glow: 'rgba(34,197,94,0.45)',  border: '#15803d', label: 'Available'    },
  just_seated: { bg: 'linear-gradient(135deg, #60a5fa 0%, #2563eb 100%)', glow: 'rgba(59,130,246,0.45)', border: '#1d4ed8', label: 'Just Seated'  },
  ordering:    { bg: 'linear-gradient(135deg, #fb923c 0%, #ea580c 100%)', glow: 'rgba(249,115,22,0.45)', border: '#c2410c', label: 'Ordering'     },
  eating:      { bg: 'linear-gradient(135deg, #f87171 0%, #dc2626 100%)', glow: 'rgba(239,68,68,0.45)',  border: '#b91c1c', label: 'Eating'       },
  long_stay:   { bg: 'linear-gradient(135deg, #b91c1c 0%, #7f1d1d 100%)', glow: 'rgba(185,28,28,0.65)',  border: '#7f1d1d', label: 'Long Stay', pulse: true },
  reserved:    { bg: 'linear-gradient(135deg, #c084fc 0%, #0F766E 100%)', glow: 'rgba(168,85,247,0.45)', border: '#115E59', label: 'Reserved'     },
  occupied:    { bg: 'linear-gradient(135deg, #f87171 0%, #dc2626 100%)', glow: 'rgba(239,68,68,0.45)',  border: '#b91c1c', label: 'Occupied'     },
};

function effectiveStatus(table, order) {
  if (table.status === 'reserved') return 'reserved';
  if (!order) return table.status === 'occupied' ? 'occupied' : 'available';
  const created = order.created_at ? new Date(order.created_at).getTime() : Date.now();
  const ageMin  = (Date.now() - created) / 60000;
  const total   = parseFloat(order.total_amount || 0);
  if (ageMin > 90) return 'long_stay';
  if (ageMin < 5 && total === 0) return 'just_seated';
  if (ageMin >= 30) return 'eating';
  return 'ordering';
}

const FLOOR_KEYFRAMES = `
@keyframes floorPulse {
  0%, 100% { box-shadow: 0 4px 14px rgba(185,28,28,0.55), 0 0 0 0 rgba(239,68,68,0.55); }
  50%      { box-shadow: 0 6px 22px rgba(185,28,28,0.85), 0 0 0 8px rgba(239,68,68,0.05); }
}
@keyframes softFadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
@keyframes spin { to { transform: rotate(360deg); } }
`;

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
    } finally {
      setSaving(false);
    }
  };

  const inputSt = {
    width: '100%',
    padding: '11px 13px',
    border: `1.5px solid ${C.border}`,
    borderRadius: 10,
    fontSize: 14,
    outline: 'none',
    boxSizing: 'border-box',
    background: '#fff',
  };
  const labelSt = {
    fontSize: 12,
    fontWeight: 600,
    color: '#374151',
    display: 'block',
    marginBottom: 5,
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15,23,42,0.55)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1100,
        animation: 'softFadeIn 0.15s ease',
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: 18,
          padding: 30,
          width: 440,
          boxShadow: '0 24px 64px rgba(0,0,0,0.35)',
          animation: 'softFadeIn 0.2s ease',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
          <div>
            <h3 style={{ margin: 0, color: C.danger, fontSize: 18, fontWeight: 800 }}>{t('Cancel Order')}</h3>
            <div style={{ fontSize: 13, color: C.textMuted, marginTop: 3 }}>
              {order.order_number} · Table {order.table_number || '—'}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: C.rowAlt,
              border: 'none',
              width: 32,
              height: 32,
              borderRadius: '50%',
              fontSize: 18,
              cursor: 'pointer',
              color: C.textMuted,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MdClose />
          </button>
        </div>

        <div
          style={{
            background: C.dangerBg,
            border: `1px solid ${C.dangerBdr}`,
            borderRadius: 12,
            padding: '12px 16px',
            marginBottom: 20,
            fontSize: 13,
            color: '#B91C1C',
            display: 'flex',
            gap: 10,
          }}
        >
          <span style={{ fontSize: 16 }}>⚠</span>
          <span>This action requires manager authorisation and cannot be undone. Stock will be restored.</span>
        </div>

        <form onSubmit={submit}>
          <div style={{ marginBottom: 16 }}>
            <label style={labelSt}>{t('Reason for cancellation *')}</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder={t('e.g. Customer left, wrong order, duplicate entry...')}
              style={{ ...inputSt, resize: 'vertical', fontFamily: 'inherit' }}
            />
          </div>
          <div style={{ marginBottom: 22 }}>
            <label style={labelSt}>{t('Manager Password *')}</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('Enter manager / administrator password')}
                style={{ ...inputSt, paddingRight: 60 }}
              />
              <button
                type="button"
                onClick={() => setShowPw((p) => !p)}
                style={{
                  position: 'absolute',
                  right: 8,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: C.rowAlt,
                  border: 'none',
                  cursor: 'pointer',
                  color: C.textMuted,
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: 6,
                }}
              >
                {showPw ? t('Hide') : t('Show')}
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="submit"
              disabled={saving}
              style={{
                flex: 1,
                padding: '12px',
                background: saving ? C.textLight : C.danger,
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                fontSize: 14,
                fontWeight: 700,
                cursor: saving ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <MdCancel /> {saving ? t('Cancelling...') : t('Confirm Cancel')}
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '12px 22px',
                background: C.rowAlt,
                border: `1px solid ${C.border}`,
                borderRadius: 10,
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
                color: '#374151',
              }}
            >
              {t('Back')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, color }) {
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 14,
        padding: '14px 18px',
        flex: '1 1 140px',
        minWidth: 140,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        border: `1px solid ${C.border}`,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        position: 'relative',
        overflow: 'hidden',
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
      <div
        style={{
          width: 38,
          height: 38,
          borderRadius: 10,
          background: `${color}18`,
          color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 18,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontSize: 20,
            fontWeight: 800,
            color: C.textMain,
            lineHeight: 1.15,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {value}
        </div>
        <div
          style={{
            fontSize: 12,
            color: C.textMuted,
            fontWeight: 500,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {label}
        </div>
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
  const [tab, setTab]               = useState('tables');
  const [tables, setTables]         = useState([]);
  const [orders, setOrders]         = useState([]);
  const [rooms, setRooms]           = useState([]);
  const [bookings, setBookings]     = useState([]);
  const [roomOrders, setRoomOrders] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [contextMenu, setContextMenu] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [, setTick] = useState(0);
  const menuRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setTick((x) => x + 1), 30000);
    return () => clearInterval(timer);
  }, []);

  const load = async () => {
    setLoading(true);
    try {
      const [tRes, oRes, rRes, bRes] = await Promise.all([
        axios.get(`${API}/tables`),
        axios.get(`${API}/orders?status=open`),
        axios.get(`${API}/rooms`),
        axios.get(`${API}/bookings?status=checked_in`),
      ]);
      setTables(tRes.data || []);
      setOrders(oRes.data || []);
      setRooms(rRes.data || []);
      setBookings(bRes.data || []);
      setRoomOrders((oRes.data || []).filter((o) => o.type === 'room_service'));
    } catch (_) {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [location.key]);

  useEffect(() => {
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setContextMenu(null);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const tableOrderMap = {};
  orders.forEach((o) => {
    if (o.table_id) tableOrderMap[o.table_id] = o;
  });

  const visibleTables = isPrivileged
    ? tables
    : tables.filter((t) => t.status !== 'occupied' || tableOrderMap[t.id]);

  const roomBookingMap = {};
  bookings.forEach((b) => {
    roomBookingMap[b.room_id] = b;
  });

  const bookingOrderMap = {};
  roomOrders.forEach((o) => {
    if (o.booking_id) bookingOrderMap[o.booking_id] = o;
  });

  const handleTableClick = (table) => {
    setContextMenu(null);
    navigate(`/pos/order/${table.id}`);
  };

  const handleContextMenu = (e, table, order) => {
    if (!order) return;
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, table, order });
  };

  const CANVAS_H = 520;

  const tabBtn = (key, label, Icon, count, countColor) => {
    const active = tab === key;
    return (
      <button
        onClick={() => setTab(key)}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          padding: '11px 20px',
          minWidth: 130,
          border: 'none',
          background: active ? '#fff' : 'transparent',
          cursor: 'pointer',
          fontSize: 14,
          fontWeight: 700,
          color: active ? C.textMain : C.textMuted,
          borderRadius: 10,
          boxShadow: active ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
          transition: 'all 0.15s',
        }}
      >
        <Icon size={18} /> {label}
        {count !== undefined && (
          <span
            style={{
              background: count > 0 ? countColor : C.border,
              color: count > 0 ? '#fff' : C.textMuted,
              borderRadius: 20,
              padding: '2px 9px',
              fontSize: 11,
              fontWeight: 700,
              minWidth: 20,
              textAlign: 'center',
            }}
          >
            {count}
          </span>
        )}
      </button>
    );
  };

  return (
    <div
      style={{ padding: '28px 32px', animation: 'softFadeIn 0.25s ease', background: C.bgApp, minHeight: '100%' }}
      onClick={() => setContextMenu(null)}
    >
      <style>{FLOOR_KEYFRAMES}</style>

      {/* ── Header ───────────────────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          marginBottom: 22,
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div style={{ minWidth: 260 }}>
          <h2
            style={{
              margin: 0,
              fontSize: 24,
              fontWeight: 800,
              color: C.textMain,
              letterSpacing: '-0.02em',
            }}
          >
            {t('Point of Sale')}
          </h2>
          <div style={{ fontSize: 13, color: C.textMuted, marginTop: 4 }}>
            {t('Live floor view — click a table to start or view an order')}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={load}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: '#fff',
              color: '#374151',
              border: `1.5px solid ${C.border}`,
              borderRadius: 10,
              padding: '9px 16px',
              fontSize: 13.5,
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = '#F1F5F9')}
            onMouseLeave={(e) => (e.currentTarget.style.background = '#fff')}
          >
            <MdRefresh size={18} /> {t('Refresh')}
          </button>
          {tab === 'rooms' && (
            <button
              onClick={() => navigate('/pos/order/room')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: C.purple,
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                padding: '9px 18px',
                fontSize: 13.5,
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(15,118,110,0.25)',
              }}
            >
              <MdAdd size={18} /> {t('New Room Service')}
            </button>
          )}
        </div>
      </div>

      {/* ── Tabs ─────────────────────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 22,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            background: C.bgApp,
            padding: 4,
            borderRadius: 12,
            border: `1px solid ${C.border}`,
            gap: 4,
          }}
        >
          {tabBtn('tables', t('Tables'), MdTableRestaurant, orders.filter((o) => o.table_id).length, C.danger)}
          {tabBtn('rooms', t('Rooms'), MdHotel, bookings.length, C.purple)}
        </div>
      </div>

      {/* ── TABLES TAB ───────────────────────────────────────────────── */}
      {tab === 'tables' && (
        <>
          {/* Legend */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 10,
              marginBottom: 18,
            }}
          >
            <div
              style={{
                display: 'flex',
                gap: 10,
                flexWrap: 'wrap',
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              {['available', 'just_seated', 'ordering', 'eating', 'long_stay', 'reserved'].map((s) => (
                <div
                  key={s}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    background: '#fff',
                    border: `1px solid ${C.border}`,
                    borderRadius: 20,
                    padding: '5px 12px 5px 6px',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                  }}
                >
                  <div
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: '50%',
                      background: STATUS_STYLE[s].bg,
                      boxShadow: `0 1px 4px ${STATUS_STYLE[s].glow}`,
                      flexShrink: 0,
                    }}
                  />
                  <span style={{ fontSize: 12, color: '#374151', fontWeight: 600 }}>
                    {STATUS_STYLE[s].label}
                  </span>
                </div>
              ))}
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: C.textLight,
                fontStyle: 'italic',
                textAlign: 'center',
              }}
            >
              {t('Right-click occupied table to cancel order')}
            </div>
          </div>

          {/* Floor Canvas */}
          <div
            style={{
              backgroundImage:
                'linear-gradient(180deg, #ffffff 0%, #F8FAFC 100%), radial-gradient(circle, #cbd5e1 1px, transparent 1px)',
              backgroundSize: 'auto, 28px 28px',
              backgroundPosition: '0 0, 0 0',
              backgroundRepeat: 'no-repeat, repeat',
              border: `1.5px solid ${C.border}`,
              borderRadius: 16,
              position: 'relative',
              width: '100%',
              minHeight: CANVAS_H,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              boxShadow: 'inset 0 2px 8px rgba(15,23,42,0.04), 0 1px 3px rgba(0,0,0,0.03)',
            }}
          >
            {loading ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 14,
                  color: C.textMuted,
                  padding: 40,
                }}
              >
                <div
                  style={{
                    width: 36,
                    height: 36,
                    border: `3px solid ${C.border}`,
                    borderTopColor: C.primary,
                    borderRadius: '50%',
                    animation: 'spin 0.8s linear infinite',
                  }}
                />
                <div style={{ fontSize: 14, fontWeight: 500 }}>{t('Loading floor plan...')}</div>
              </div>
            ) : tables.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 40, maxWidth: 420 }}>
                <div
                  style={{
                    width: 88,
                    height: 88,
                    borderRadius: '50%',
                    background: C.bgApp,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 16px',
                  }}
                >
                  <MdTableRestaurant style={{ fontSize: 44, color: C.textLight }} />
                </div>
                <div style={{ fontSize: 18, fontWeight: 800, color: C.textMain, marginBottom: 6 }}>
                  {t('No tables set up yet')}
                </div>
                <div style={{ fontSize: 13.5, color: C.textMuted, marginBottom: 20 }}>
                  Get started by adding your first table.
                </div>
                <button
                  onClick={() => navigate('/setup/tables')}
                  style={{
                    padding: '11px 24px',
                    background: C.primary,
                    color: '#fff',
                    border: 'none',
                    borderRadius: 10,
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(15,118,110,0.25)',
                  }}
                >
                  {t('Set Up Tables')}
                </button>
              </div>
            ) : (
              visibleTables.map((table) => {
                const order = tableOrderMap[table.id];
                const status = effectiveStatus(table, order);
                const st = STATUS_STYLE[status] || STATUS_STYLE.available;
                const w = table.width || 80;
                const h = table.height || 80;
                const isCircle = table.shape === 'circle';
                const baseShadow = `0 4px 14px ${st.glow}, inset 0 2px 0 rgba(255,255,255,0.18)`;

                return (
                  <div
                    key={table.id}
                    onClick={() => handleTableClick(table)}
                    onContextMenu={(e) => handleContextMenu(e, table, order)}
                    title={
                      order
                        ? `${st.label} · click to view bill · right-click to cancel`
                        : `${st.label} · click to start order`
                    }
                    style={{
                      position: 'absolute',
                      left: table.x_pos || 0,
                      top: table.y_pos || 0,
                      width: w,
                      height: h,
                      background: st.bg,
                      border: `2px solid ${st.border}`,
                      borderRadius: isCircle ? '50%' : 12,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      color: '#fff',
                      fontWeight: 700,
                      userSelect: 'none',
                      boxShadow: baseShadow,
                      transition: 'transform 120ms ease, box-shadow 120ms ease',
                      animation: st.pulse ? 'floorPulse 1.6s ease-in-out infinite' : 'none',
                      textShadow: '0 1px 2px rgba(0,0,0,0.25)',
                      textAlign: 'center',
                    }}
                    onMouseEnter={(e) => {
                      if (!st.pulse) {
                        e.currentTarget.style.transform = 'translateY(-2px) scale(1.04)';
                        e.currentTarget.style.boxShadow = `0 8px 22px ${st.glow}, inset 0 2px 0 rgba(255,255,255,0.22)`;
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!st.pulse) {
                        e.currentTarget.style.transform = 'translateY(0) scale(1)';
                        e.currentTarget.style.boxShadow = baseShadow;
                      }
                    }}
                    onMouseDown={(e) => {
                      e.currentTarget.style.transform = 'scale(0.97)';
                    }}
                    onMouseUp={(e) => {
                      if (!st.pulse) e.currentTarget.style.transform = 'translateY(-2px) scale(1.04)';
                    }}
                  >
                    <div style={{ fontSize: 19, lineHeight: 1.05, letterSpacing: 0.3 }}>{table.number}</div>
                    <div style={{ fontSize: 10, opacity: 0.92, marginTop: 1 }}>
                      {table.capacity} {t('seats')}
                    </div>
                    {order && (
                      <div
                        style={{
                          fontSize: 11,
                          background: 'rgba(0,0,0,0.3)',
                          borderRadius: 6,
                          padding: '2px 7px',
                          marginTop: 4,
                          fontWeight: 800,
                        }}
                      >
                        ${parseFloat(order.total_amount || 0).toFixed(2)}
                      </div>
                    )}
                    {table.name && (
                      <div style={{ fontSize: 9, opacity: 0.85, marginTop: 2 }}>{table.name}</div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Summary cards */}
          <div style={{ display: 'flex', gap: 14, marginTop: 20, flexWrap: 'wrap' }}>
            <StatCard
              icon={<MdTableRestaurant />}
              label={t('Total Tables')}
              value={visibleTables.length}
              color={C.textMain}
            />
            <StatCard
              icon={<MdEventSeat />}
              label={t('Available')}
              value={visibleTables.filter((t) => t.status === 'available').length}
              color="#22c55e"
            />
            <StatCard
              icon={<MdPeople />}
              label={t('Occupied')}
              value={visibleTables.filter((t) => t.status === 'occupied').length}
              color="#ef4444"
            />
            <StatCard
              icon={<MdEventSeat />}
              label={t('Reserved')}
              value={visibleTables.filter((t) => t.status === 'reserved').length}
              color="#f59e0b"
            />
            <StatCard
              icon={<MdTableRestaurant />}
              label={t('Open Orders')}
              value={orders.filter((o) => o.table_id).length}
              color="#3b82f6"
            />
          </div>
        </>
      )}

      {/* ── ROOMS TAB ────────────────────────────────────────────────── */}
      {tab === 'rooms' && (
        <>
          <div
            style={{
              fontSize: 12.5,
              color: C.textLight,
              marginBottom: 14,
              textAlign: 'center',
            }}
          >
            {t('Click an occupied room to add room service orders')} · {bookings.length} guest
            {bookings.length !== 1 ? 's' : ''} checked in
          </div>

          <div
            style={{
              backgroundImage:
                'linear-gradient(180deg, #ffffff 0%, #F8FAFC 100%), radial-gradient(circle, #cbd5e1 1px, transparent 1px)',
              backgroundSize: 'auto, 28px 28px',
              border: `1.5px solid ${C.border}`,
              borderRadius: 16,
              padding: rooms.length > 0 ? 20 : 0,
              minHeight: CANVAS_H,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'inset 0 2px 8px rgba(15,23,42,0.04)',
            }}
          >
            {loading ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 14,
                  color: C.textMuted,
                  padding: 40,
                }}
              >
                <div
                  style={{
                    width: 36,
                    height: 36,
                    border: `3px solid ${C.border}`,
                    borderTopColor: C.primary,
                    borderRadius: '50%',
                    animation: 'spin 0.8s linear infinite',
                  }}
                />
                <div style={{ fontSize: 14, fontWeight: 500 }}>{t('Loading rooms...')}</div>
              </div>
            ) : rooms.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 40, maxWidth: 420 }}>
                <div
                  style={{
                    width: 88,
                    height: 88,
                    borderRadius: '50%',
                    background: C.bgApp,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 16px',
                  }}
                >
                  <MdHotel style={{ fontSize: 44, color: C.textLight }} />
                </div>
                <div style={{ fontSize: 18, fontWeight: 800, color: C.textMain, marginBottom: 6 }}>
                  {t('No rooms set up yet')}
                </div>
                <div style={{ fontSize: 13.5, color: C.textMuted, marginBottom: 20 }}>
                  Get started by adding your first room.
                </div>
                <button
                  onClick={() => navigate('/setup/room-types')}
                  style={{
                    padding: '11px 24px',
                    background: C.primary,
                    color: '#fff',
                    border: 'none',
                    borderRadius: 10,
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(15,118,110,0.25)',
                  }}
                >
                  {t('Set Up Rooms')}
                </button>
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                  gap: 14,
                  width: '100%',
                  alignSelf: 'flex-start',
                }}
              >
                {rooms.map((room) => {
                  const booking = roomBookingMap[room.id];
                  const roomOrder = booking ? bookingOrderMap[booking.id] : null;
                  const isOccupied = room.status === 'occupied' && booking;
                  const bg = isOccupied
                    ? C.purple
                    : room.status === 'maintenance'
                    ? '#CBD5E1'
                    : '#22c55e';

                  return (
                    <div
                      key={room.id}
                      onClick={() => {
                        if (isOccupied) navigate(`/pos/order/room?bookingId=${booking.id}`);
                      }}
                      style={{
                        background: bg,
                        borderRadius: 14,
                        padding: '18px 16px',
                        cursor: isOccupied ? 'pointer' : 'default',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.10)',
                        border: `2px solid ${
                          isOccupied ? '#115E59' : room.status === 'maintenance' ? '#94A3B8' : '#16a34a'
                        }`,
                        transition: 'transform 0.15s, box-shadow 0.15s',
                        textAlign: 'center',
                        position: 'relative',
                        overflow: 'hidden',
                      }}
                      onMouseEnter={(e) => {
                        if (isOccupied) {
                          e.currentTarget.style.transform = 'translateY(-2px)';
                          e.currentTarget.style.boxShadow = '0 8px 22px rgba(15,118,110,0.35)';
                        }
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = 'translateY(0)';
                        e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.10)';
                      }}
                    >
                      <div
                        style={{
                          position: 'absolute',
                          top: 10,
                          right: 10,
                          background: 'rgba(0,0,0,0.18)',
                          borderRadius: 10,
                          padding: '2px 8px',
                          fontSize: 10,
                          fontWeight: 700,
                          color: '#fff',
                          letterSpacing: '0.04em',
                          textTransform: 'uppercase',
                        }}
                      >
                        {isOccupied ? 'Occupied' : room.status === 'maintenance' ? 'Maint.' : 'Free'}
                      </div>
                      <div
                        style={{
                          fontSize: 24,
                          fontWeight: 800,
                          color: '#fff',
                          letterSpacing: '-0.02em',
                        }}
                      >
                        {room.number}
                      </div>
                      <div
                        style={{
                          fontSize: 11.5,
                          color: 'rgba(255,255,255,0.85)',
                          marginTop: 4,
                          fontWeight: 500,
                        }}
                      >
                        {room.type_name || room.status}
                      </div>
                      {isOccupied && booking && (
                        <>
                          <div
                            style={{
                              fontSize: 12.5,
                              color: '#E9D5FF',
                              marginTop: 8,
                              fontWeight: 700,
                            }}
                          >
                            {booking.guest_name}
                          </div>
                          {roomOrder ? (
                            <div
                              style={{
                                marginTop: 8,
                                background: 'rgba(0,0,0,0.24)',
                                borderRadius: 8,
                                padding: '5px 9px',
                                fontSize: 11,
                                color: '#fff',
                                fontWeight: 700,
                              }}
                            >
                              {t('Active order')} · ${parseFloat(roomOrder.total_amount || 0).toFixed(2)}
                            </div>
                          ) : (
                            <div
                              style={{
                                marginTop: 8,
                                fontSize: 11,
                                color: 'rgba(255,255,255,0.7)',
                              }}
                            >
                              {t('Tap to order')}
                            </div>
                          )}
                        </>
                      )}
                      {!isOccupied && room.status === 'available' && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/lodge/check-in?roomId=${room.id}`);
                          }}
                          style={{
                            marginTop: 10,
                            padding: '6px 14px',
                            background: 'rgba(255,255,255,0.25)',
                            color: '#fff',
                            border: '1px solid rgba(255,255,255,0.5)',
                            borderRadius: 8,
                            fontSize: 11.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                            width: '100%',
                            transition: 'background 0.15s',
                          }}
                          onMouseEnter={(e) =>
                            (e.currentTarget.style.background = 'rgba(255,255,255,0.35)')
                          }
                          onMouseLeave={(e) =>
                            (e.currentTarget.style.background = 'rgba(255,255,255,0.25)')
                          }
                        >
                          {t('Check In')}
                        </button>
                      )}
                      {!isOccupied && room.status !== 'available' && (
                        <div
                          style={{
                            marginTop: 8,
                            fontSize: 11,
                            color: 'rgba(255,255,255,0.9)',
                            textTransform: 'capitalize',
                            fontWeight: 600,
                          }}
                        >
                          {room.status}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: 14, marginTop: 20, flexWrap: 'wrap' }}>
            <StatCard icon={<MdHotel />} label={t('Total Rooms')} value={rooms.length} color={C.textMain} />
            <StatCard
              icon={<MdEventSeat />}
              label={t('Available')}
              value={rooms.filter((r) => r.status === 'available').length}
              color="#22c55e"
            />
            <StatCard
              icon={<MdPeople />}
              label={t('Occupied')}
              value={rooms.filter((r) => r.status === 'occupied').length}
              color={C.purple}
            />
            <StatCard
              icon={<MdEventSeat />}
              label={t('Maintenance')}
              value={rooms.filter((r) => r.status === 'maintenance').length}
              color={C.textMuted}
            />
            <StatCard
              icon={<MdTableRestaurant />}
              label={t('Active Orders')}
              value={roomOrders.length}
              color="#f59e0b"
            />
          </div>
        </>
      )}

      {/* Context menu */}
      {contextMenu && (
        <div
          ref={menuRef}
          style={{
            position: 'fixed',
            left: contextMenu.x,
            top: contextMenu.y,
            background: '#fff',
            borderRadius: 12,
            boxShadow: '0 16px 40px rgba(0,0,0,0.18)',
            zIndex: 1000,
            minWidth: 220,
            overflow: 'hidden',
            border: `1px solid ${C.border}`,
            animation: 'softFadeIn 0.12s ease',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{
              padding: '10px 14px',
              background: C.rowAlt,
              borderBottom: `1px solid ${C.border}`,
              fontSize: 11.5,
              fontWeight: 700,
              color: C.textMuted,
              letterSpacing: '0.03em',
              textTransform: 'uppercase',
            }}
          >
            Table {contextMenu.table.number} — {contextMenu.order?.order_number}
          </div>
          <button
            onClick={() => {
              setContextMenu(null);
              navigate(`/pos/order/${contextMenu.table.id}`);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              width: '100%',
              padding: '12px 16px',
              background: 'none',
              border: 'none',
              textAlign: 'left',
              fontSize: 14,
              cursor: 'pointer',
              color: C.textMain,
              fontWeight: 600,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = C.rowAlt)}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
          >
            📋 Open Order / Add Items
          </button>
          <button
            onClick={() => {
              setCancelTarget(contextMenu.order);
              setContextMenu(null);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              width: '100%',
              padding: '12px 16px',
              background: 'none',
              border: 'none',
              borderTop: '1px solid #F1F5F9',
              textAlign: 'left',
              fontSize: 14,
              cursor: 'pointer',
              color: C.danger,
              fontWeight: 600,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = C.dangerBg)}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
          >
            ❌ Cancel Order
          </button>
        </div>
      )}

      {cancelTarget && (
        <CancelModal
          order={cancelTarget}
          onCancelled={() => {
            setCancelTarget(null);
            load();
          }}
          onClose={() => setCancelTarget(null)}
        />
      )}
    </div>
  );
}