import React, { useEffect, useMemo, useState, useRef, useCallback } from 'react';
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
  MdSearch,
  MdMeetingRoom,
  MdBed,
  MdOutlinePayments,
  MdArrowForward,
  MdOutlineCheckCircle,
  MdOutlineAccessTime,
  MdErrorOutline,
} from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';

const API = process.env.REACT_APP_API_URL || '/api';

const C = {
  primary: '#0F766E',
  primaryDk: '#115E59',
  textMain: '#0F172A',
  textMuted: '#64748B',
  textLight: '#94A3B8',
  bgApp: '#F1F5F9',
  border: '#E2E8F0',
  danger: '#DC2626',
  dangerBg: '#FEF2F2',
  dangerBdr: '#FECACA',
  purple: '#0F766E',
  rowAlt: '#F8FAFC',
};

const STATUS_STYLE = {
  available: {
    bg: 'linear-gradient(135deg, #4ade80 0%, #16a34a 100%)',
    glow: 'rgba(34,197,94,0.45)',
    border: '#15803d',
    label: 'Available',
  },
  just_seated: {
    bg: 'linear-gradient(135deg, #60a5fa 0%, #2563eb 100%)',
    glow: 'rgba(59,130,246,0.45)',
    border: '#1d4ed8',
    label: 'Just Seated',
  },
  ordering: {
    bg: 'linear-gradient(135deg, #fb923c 0%, #ea580c 100%)',
    glow: 'rgba(249,115,22,0.45)',
    border: '#c2410c',
    label: 'Ordering',
  },
  eating: {
    bg: 'linear-gradient(135deg, #f87171 0%, #dc2626 100%)',
    glow: 'rgba(239,68,68,0.45)',
    border: '#b91c1c',
    label: 'Eating',
  },
  long_stay: {
    bg: 'linear-gradient(135deg, #b91c1c 0%, #7f1d1d 100%)',
    glow: 'rgba(185,28,28,0.65)',
    border: '#7f1d1d',
    label: 'Long Stay',
    pulse: true,
  },
  reserved: {
    bg: 'linear-gradient(135deg, #c084fc 0%, #0F766E 100%)',
    glow: 'rgba(168,85,247,0.45)',
    border: '#115E59',
    label: 'Reserved',
  },
  occupied: {
    bg: 'linear-gradient(135deg, #f87171 0%, #dc2626 100%)',
    glow: 'rgba(239,68,68,0.45)',
    border: '#b91c1c',
    label: 'Occupied',
  },
};

const FLOOR_KEYFRAMES = `
@keyframes floorPulse {
  0%, 100% {
    box-shadow: 0 4px 14px rgba(185,28,28,0.55),
    0 0 0 0 rgba(239,68,68,0.55);
  }
  50% {
    box-shadow: 0 6px 22px rgba(185,28,28,0.85),
    0 0 0 8px rgba(239,68,68,0.05);
  }
}
@keyframes softFadeIn {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: none; }
}
@keyframes spin {
  to { transform: rotate(360deg); }
}
`;

function effectiveStatus(table, order) {
  if (table.status === 'reserved') return 'reserved';

  if (!order) {
    return table.status === 'occupied' ? 'occupied' : 'available';
  }

  const created = order.created_at
    ? new Date(order.created_at).getTime()
    : Date.now();

  const ageMin = (Date.now() - created) / 60000;
  const total = parseFloat(order.total_amount || 0);

  if (ageMin > 90) return 'long_stay';
  if (ageMin < 5 && total === 0) return 'just_seated';
  if (ageMin >= 30) return 'eating';

  return 'ordering';
}

function getRoomStatus(room, booking) {
  const status = String(room.status || '').toLowerCase();

  if (booking || status === 'occupied') return 'occupied';
  if (status === 'reserved') return 'reserved';
  if (status === 'maintenance' || status === 'out_of_service') return 'maintenance';

  return 'available';
}

function StatusBadge({ status }) {
  const styles = {
    available: { bg: '#DCFCE7', color: '#15803D', label: 'Available' },
    occupied: { bg: '#FEE2E2', color: '#B91C1C', label: 'Occupied' },
    reserved: { bg: '#EDE9FE', color: '#6D28D9', label: 'Reserved' },
    maintenance: { bg: '#FEF3C7', color: '#92400E', label: 'Maintenance' },
  };

  const s = styles[status] || styles.available;

  return (
    <span style={{
      background: s.bg,
      color: s.color,
      padding: '5px 11px',
      borderRadius: 20,
      fontSize: 11,
      fontWeight: 800,
      whiteSpace: 'nowrap',
    }}>
      {s.label}
    </span>
  );
}

function CancelModal({ order, onCancelled, onClose }) {
  const { t } = useLanguage();
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const submit = async (e) => {
    e.preventDefault();

    if (!reason.trim()) {
      toast.warning('Reason is required');
      return;
    }

    if (!password) {
      toast.warning('Manager password is required');
      return;
    }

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
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: 18,
          padding: 30,
          width: '100%',
          maxWidth: 440,
          boxShadow: '0 24px 64px rgba(0,0,0,0.35)',
        }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 18,
        }}>
          <div>
            <h3 style={{
              margin: 0,
              color: C.danger,
              fontSize: 18,
              fontWeight: 800,
            }}>
              {t('Cancel Order')}
            </h3>

            <div style={{
              fontSize: 13,
              color: C.textMuted,
              marginTop: 3,
            }}>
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
            }}
          >
            <MdClose />
          </button>
        </div>

        <div style={{
          background: C.dangerBg,
          border: `1px solid ${C.dangerBdr}`,
          borderRadius: 12,
          padding: '12px 16px',
          marginBottom: 20,
          fontSize: 13,
          color: '#B91C1C',
        }}>
          ⚠ This action requires manager authorisation and cannot be undone.
          Stock will be restored.
        </div>

        <form onSubmit={submit}>
          <div style={{ marginBottom: 16 }}>
            <label style={labelSt}>
              {t('Reason for cancellation *')}
            </label>

            <textarea
              value={reason}
              onChange={e => setReason(e.target.value)}
              rows={3}
              placeholder={t('e.g. Customer left, wrong order...')}
              style={{
                ...inputSt,
                resize: 'vertical',
                fontFamily: 'inherit',
              }}
            />
          </div>

          <div style={{ marginBottom: 22 }}>
            <label style={labelSt}>
              {t('Manager Password *')}
            </label>

            <div style={{ position: 'relative' }}>
              <input
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={t('Enter manager password')}
                style={{ ...inputSt, paddingRight: 60 }}
              />

              <button
                type="button"
                onClick={() => setShowPw(p => !p)}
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
                padding: 12,
                background: saving ? C.textLight : C.danger,
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                fontSize: 14,
                fontWeight: 700,
                cursor: saving ? 'not-allowed' : 'pointer',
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
    <div style={{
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
    }}>
      <div style={{
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        width: 4,
        background: color,
      }} />

      <div style={{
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
      }}>
        {icon}
      </div>

      <div style={{ minWidth: 0 }}>
        <div style={{
          fontSize: 20,
          fontWeight: 800,
          color: C.textMain,
          lineHeight: 1.15,
          fontVariantNumeric: 'tabular-nums',
        }}>
          {value}
        </div>

        <div style={{
          fontSize: 12,
          color: C.textMuted,
          fontWeight: 500,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}>
          {label}
        </div>
      </div>
    </div>
  );
}

function RoomCard({ room, booking, roomOrder, onRoomService, t }) {
  const status = getRoomStatus(room, booking);

  return (
    <div style={{
      background: '#fff',
      border: `1px solid ${C.border}`,
      borderRadius: 17,
      padding: 20,
      boxShadow: '0 2px 8px rgba(15,23,42,0.04)',
      transition: 'transform 150ms ease, box-shadow 150ms ease',
      minWidth: 0,
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 18,
        gap: 10,
      }}>
        <div style={{
          width: 46,
          height: 46,
          borderRadius: 13,
          background: '#CCFBF1',
          color: C.primary,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <MdHotel size={25} />
        </div>

        <StatusBadge status={status} />
      </div>

      <div style={{
        fontSize: 19,
        fontWeight: 800,
        color: C.textMain,
        marginBottom: 5,
      }}>
        {t('Room')} {room.number}
      </div>

      <div style={{
        fontSize: 13,
        color: C.textMuted,
        marginBottom: 16,
      }}>
        {room.type_name || t('Room type not assigned')}
      </div>

      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: '13px 0',
        borderTop: `1px solid ${C.border}`,
        borderBottom: `1px solid ${C.border}`,
        marginBottom: 15,
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 13,
        }}>
          <span style={{ color: C.textMuted }}>
            <MdMeetingRoom style={{ verticalAlign: 'middle', marginRight: 5 }} />
            {t('Floor')}
          </span>

          <strong>{room.floor || 1}</strong>
        </div>

        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 13,
        }}>
          <span style={{ color: C.textMuted }}>
            <MdOutlinePayments style={{ verticalAlign: 'middle', marginRight: 5 }} />
            {t('Rate')}
          </span>

          <strong style={{ color: C.primary }}>
            K{Number(room.rate_per_night || 0).toFixed(2)}/night
          </strong>
        </div>
      </div>

      {booking && (
        <div style={{
          background: '#F1F5F9',
          borderRadius: 10,
          padding: 11,
          marginBottom: 14,
          fontSize: 12,
          color: C.textMuted,
        }}>
          <div style={{
            fontWeight: 800,
            color: C.textMain,
            marginBottom: 4,
          }}>
            <MdOutlineCheckCircle style={{ verticalAlign: 'middle', marginRight: 5 }} />
            {t('Checked-in guest')}
          </div>

          {booking.booking_number || `Booking #${booking.id}`}
        </div>
      )}

      {roomOrder && (
        <div style={{
          background: '#ECFDF5',
          color: '#047857',
          borderRadius: 9,
          padding: 9,
          marginBottom: 14,
          fontSize: 12,
          fontWeight: 700,
        }}>
          {t('Room service order')}: K{Number(roomOrder.total_amount || 0).toFixed(2)}
        </div>
      )}

      <button
        onClick={() => onRoomService(room)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          padding: 11,
          border: 'none',
          borderRadius: 10,
          background: C.primary,
          color: '#fff',
          fontSize: 13,
          fontWeight: 800,
          cursor: 'pointer',
        }}
      >
        {t('Room Service')}
        <MdArrowForward size={17} />
      </button>
    </div>
  );
}

export default function FloorPlan() {
  const { t } = useLanguage();
  const { user } = useAuth();

  const isPrivileged = ['administrator', 'manager'].includes(
    (user?.role || '').toLowerCase()
  );

  const navigate = useNavigate();
  const location = useLocation();

  const [tab, setTab] = useState('tables');
  const [tables, setTables] = useState([]);
  const [orders, setOrders] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [roomOrders, setRoomOrders] = useState([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [roomSearch, setRoomSearch] = useState('');
  const [roomFilter, setRoomFilter] = useState('all');

  const [contextMenu, setContextMenu] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [tick, setTick] = useState(0);

  const menuRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setTick(x => x + 1), 30000);
    return () => clearInterval(timer);
  }, []);

  const load = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);

    setLoadError('');

    try {
      const results = await Promise.allSettled([
        axios.get(`${API}/tables`),
        axios.get(`${API}/orders?status=open`),
        axios.get(`${API}/rooms`),
        axios.get(`${API}/bookings?status=checked_in`),
      ]);

      const [tRes, oRes, rRes, bRes] = results;

      const failed = results.filter(r => r.status === 'rejected');

      if (failed.length) {
        console.error('Floor plan loading errors:', failed);
      }

      const getData = (result) => {
        if (result.status !== 'fulfilled') return [];
        const data = result.value.data;
        return Array.isArray(data) ? data : [];
      };

      setTables(getData(tRes));
      setOrders(getData(oRes));
      setRooms(getData(rRes));
      setBookings(getData(bRes));

      const loadedOrders = getData(oRes);
      setRoomOrders(loadedOrders.filter(o => o.type === 'room_service'));

      if (failed.length === results.length) {
        setLoadError('Unable to load floor plan data. Check your server connection.');
      } else if (rRes.status === 'rejected') {
        setLoadError('Unable to load rooms. Please check the rooms API.');
      }

      if (showRefresh && !failed.length) {
        toast.success('Floor plan refreshed');
      }
    } catch (err) {
      console.error('Floor plan error:', err);
      setLoadError(err.response?.data?.error || 'Unable to load floor plan.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, location.key]);

  useEffect(() => {
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setContextMenu(null);
      }
    };

    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const tableOrderMap = useMemo(() => {
    const map = {};
    orders.forEach(o => {
      if (o.table_id) map[o.table_id] = o;
    });
    return map;
  }, [orders]);

  const visibleTables = useMemo(() => (
    isPrivileged
      ? tables
      : tables.filter(t => t.status !== 'occupied' || tableOrderMap[t.id])
  ), [tables, isPrivileged, tableOrderMap]);

  const roomBookingMap = useMemo(() => {
    const map = {};
    bookings.forEach(b => {
      map[b.room_id] = b;
    });
    return map;
  }, [bookings]);

  const bookingOrderMap = useMemo(() => {
    const map = {};
    roomOrders.forEach(o => {
      if (o.booking_id) map[o.booking_id] = o;
    });
    return map;
  }, [roomOrders]);

  const filteredRooms = useMemo(() => {
    const search = roomSearch.trim().toLowerCase();

    return rooms.filter(room => {
      const booking = roomBookingMap[room.id];
      const status = getRoomStatus(room, booking);

      const matchesSearch =
        !search ||
        String(room.number || '').toLowerCase().includes(search) ||
        String(room.type_name || '').toLowerCase().includes(search) ||
        String(room.floor || '').toLowerCase().includes(search);

      const matchesStatus =
        roomFilter === 'all' || status === roomFilter;

      return matchesSearch && matchesStatus;
    });
  }, [rooms, roomSearch, roomFilter, roomBookingMap]);

  const roomStats = useMemo(() => {
    const stats = {
      total: rooms.length,
      available: 0,
      occupied: 0,
      reserved: 0,
      maintenance: 0,
    };

    rooms.forEach(room => {
      const status = getRoomStatus(room, roomBookingMap[room.id]);
      if (stats[status] !== undefined) stats[status]++;
    });

    return stats;
  }, [rooms, roomBookingMap]);

  const handleTableClick = (table) => {
    setContextMenu(null);
    navigate(`/pos/order/${table.id}`);
  };

  const handleContextMenu = (e, table, order) => {
    if (!order) return;
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, table, order });
  };

  const handleRoomService = (room) => {
    // Preserve the existing room-service route.
    // Room selection and booking linkage should be handled by that workflow.
    navigate('/pos/order/room', {
      state: { room },
    });
  };

  const CANVAS_H = 560;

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
        }}
      >
        <Icon size={18} />
        {label}

        <span style={{
          background: count > 0 ? countColor : C.border,
          color: count > 0 ? '#fff' : C.textMuted,
          borderRadius: 20,
          padding: '2px 9px',
          fontSize: 11,
          fontWeight: 700,
          minWidth: 20,
          textAlign: 'center',
        }}>
          {count}
        </span>
      </button>
    );
  };

  return (
    <div
      style={{
        background: C.bgApp,
        minHeight: '100vh',
        fontFamily: 'Inter, system-ui, sans-serif',
        display: 'flex',
        justifyContent: 'center',
      }}
      onClick={() => setContextMenu(null)}
    >
      <div style={{
        width: '100%',
        maxWidth: 1400,
        padding: '28px 32px',
        animation: 'softFadeIn 0.25s ease',
      }}>
        <style>{FLOOR_KEYFRAMES}</style>

        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          marginBottom: 22,
          flexWrap: 'wrap',
          gap: 16,
        }}>
          <div>
            <h2 style={{
              margin: 0,
              fontSize: 24,
              fontWeight: 800,
              color: C.textMain,
              letterSpacing: '-0.02em',
            }}>
              {t('Point of Sale')}
            </h2>

            <div style={{
              fontSize: 13,
              color: C.textMuted,
              marginTop: 4,
            }}>
              {tab === 'tables'
                ? t('Live floor view — click a table to start or view an order')
                : t('Lodge room overview — check availability and room service')}
            </div>
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}>
            <button
              onClick={() => load(true)}
              disabled={refreshing}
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
                cursor: refreshing ? 'wait' : 'pointer',
              }}
            >
              <MdRefresh
                size={18}
                style={{
                  animation: refreshing ? 'spin 0.8s linear infinite' : 'none',
                }}
              />
              {refreshing ? t('Refreshing...') : t('Refresh')}
            </button>

            {tab === 'rooms' && (
              <button
                onClick={() => navigate('/pos/order/room')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  background: C.primary,
                  color: '#fff',
                  border: 'none',
                  borderRadius: 10,
                  padding: '10px 17px',
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <MdAdd size={18} />
                {t('New Room Service')}
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div style={{
          display: 'inline-flex',
          background: '#E8EEF3',
          padding: 4,
          borderRadius: 12,
          border: `1px solid ${C.border}`,
          gap: 4,
          marginBottom: 22,
          flexWrap: 'wrap',
        }}>
          {tabBtn(
            'tables',
            t('Tables'),
            MdTableRestaurant,
            orders.filter(o => o.table_id).length,
            C.danger
          )}

          {tabBtn(
            'rooms',
            t('Rooms'),
            MdHotel,
            rooms.length,
            C.purple
          )}
        </div>

        {loadError && (
          <div style={{
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#B91C1C',
            borderRadius: 12,
            padding: 13,
            marginBottom: 18,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13,
          }}>
            <MdErrorOutline size={20} />
            {loadError}
            <button
              onClick={() => load(true)}
              style={{
                marginLeft: 'auto',
                border: 'none',
                background: 'transparent',
                color: '#B91C1C',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {t('Retry')}
            </button>
          </div>
        )}

        {/* TABLES */}
        {tab === 'tables' && (
          <>
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 10,
              marginBottom: 18,
            }}>
              <div style={{
                display: 'flex',
                gap: 10,
                flexWrap: 'wrap',
                justifyContent: 'center',
              }}>
                {['available', 'just_seated', 'ordering', 'eating', 'long_stay', 'reserved'].map(s => (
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
                    }}
                  >
                    <div style={{
                      width: 14,
                      height: 14,
                      borderRadius: '50%',
                      background: STATUS_STYLE[s].bg,
                      boxShadow: `0 1px 4px ${STATUS_STYLE[s].glow}`,
                    }} />

                    <span style={{
                      fontSize: 12,
                      color: '#374151',
                      fontWeight: 600,
                    }}>
                      {t(STATUS_STYLE[s].label)}
                    </span>
                  </div>
                ))}
              </div>

              <div style={{
                fontSize: 11.5,
                color: C.textLight,
                fontStyle: 'italic',
              }}>
                {t('Right-click occupied table to cancel order')}
              </div>
            </div>

            <div style={{
              backgroundImage: 'linear-gradient(180deg, #ffffff 0%, #F8FAFC 100%), radial-gradient(circle, #cbd5e1 1px, transparent 1px)',
              backgroundSize: 'auto, 28px 28px',
              border: `1.5px solid ${C.border}`,
              borderRadius: 16,
              position: 'relative',
              width: '100%',
              minHeight: CANVAS_H,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'auto',
              boxShadow: 'inset 0 2px 8px rgba(15,23,42,0.04)',
            }}>
              {loading ? (
                <div style={{
                  textAlign: 'center',
                  color: C.textMuted,
                }}>
                  <div style={{
                    width: 36,
                    height: 36,
                    border: `3px solid ${C.border}`,
                    borderTopColor: C.primary,
                    borderRadius: '50%',
                    animation: 'spin 0.8s linear infinite',
                    margin: '0 auto 12px',
                  }} />
                  <div>{t('Loading floor plan...')}</div>
                </div>
              ) : tables.length === 0 ? (
                <div style={{
                  textAlign: 'center',
                  padding: 40,
                }}>
                  <MdTableRestaurant style={{
                    fontSize: 48,
                    color: C.textLight,
                    marginBottom: 12,
                  }} />

                  <div style={{
                    fontSize: 18,
                    fontWeight: 800,
                    color: C.textMain,
                  }}>
                    {t('No tables set up yet')}
                  </div>

                  <button
                    onClick={() => navigate('/setup/tables')}
                    style={{
                      marginTop: 16,
                      padding: '11px 24px',
                      background: C.primary,
                      color: '#fff',
                      border: 'none',
                      borderRadius: 10,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {t('Set Up Tables')}
                  </button>
                </div>
              ) : (
                <div style={{
                  position: 'relative',
                  width: '100%',
                  height: CANVAS_H,
                  minWidth: 700,
                }}>
                  {visibleTables.map(table => {
                    const order = tableOrderMap[table.id];
                    const status = effectiveStatus(table, order);
                    const st = STATUS_STYLE[status] || STATUS_STYLE.available;

                    const w = table.width || 80;
                    const h = table.height || 80;
                    const isCircle = table.shape === 'circle';
                    const left = Math.max(20, table.x_pos || 0);
                    const top = Math.max(20, table.y_pos || 0);

                    return (
                      <div
                        key={`${table.id}-${tick}`}
                        onClick={() => handleTableClick(table)}
                        onContextMenu={e => handleContextMenu(e, table, order)}
                        title={order
                          ? `${st.label} · right-click to cancel`
                          : st.label}
                        style={{
                          position: 'absolute',
                          left,
                          top,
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
                          boxShadow: `0 4px 14px ${st.glow}`,
                          transition: 'transform 120ms ease',
                          animation: st.pulse
                            ? 'floorPulse 1.6s ease-in-out infinite'
                            : 'none',
                        }}
                        onMouseEnter={e => {
                          if (!st.pulse) {
                            e.currentTarget.style.transform =
                              'translateY(-2px) scale(1.04)';
                          }
                        }}
                        onMouseLeave={e => {
                          if (!st.pulse) e.currentTarget.style.transform = 'none';
                        }}
                      >
                        <div style={{ fontSize: 19 }}>
                          {table.number}
                        </div>

                        <div style={{
                          fontSize: 10,
                          opacity: 0.9,
                        }}>
                          {table.capacity} {t('seats')}
                        </div>

                        {order && (
                          <div style={{
                            fontSize: 11,
                            background: 'rgba(0,0,0,0.3)',
                            borderRadius: 6,
                            padding: '2px 7px',
                            marginTop: 4,
                            fontWeight: 800,
                          }}>
                            K{parseFloat(order.total_amount || 0).toFixed(2)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div style={{
              display: 'flex',
              gap: 14,
              marginTop: 20,
              flexWrap: 'wrap',
            }}>
              <StatCard
                icon={<MdTableRestaurant />}
                label={t('Total Tables')}
                value={visibleTables.length}
                color={C.textMain}
              />

              <StatCard
                icon={<MdEventSeat />}
                label={t('Available')}
                value={visibleTables.filter(t => t.status === 'available').length}
                color="#22c55e"
              />

              <StatCard
                icon={<MdPeople />}
                label={t('Occupied')}
                value={visibleTables.filter(t => t.status === 'occupied').length}
                color="#ef4444"
              />

              <StatCard
                icon={<MdEventSeat />}
                label={t('Reserved')}
                value={visibleTables.filter(t => t.status === 'reserved').length}
                color="#f59e0b"
              />

              <StatCard
                icon={<MdTableRestaurant />}
                label={t('Open Orders')}
                value={orders.filter(o => o.table_id).length}
                color="#3b82f6"
              />
            </div>
          </>
        )}

        {/* ROOMS */}
        {tab === 'rooms' && (
          <>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 13,
              marginBottom: 22,
            }}>
              <StatCard
                icon={<MdHotel />}
                label={t('Total Rooms')}
                value={roomStats.total}
                color={C.textMain}
              />

              <StatCard
                icon={<MdOutlineCheckCircle />}
                label={t('Available')}
                value={roomStats.available}
                color="#16a34a"
              />

              <StatCard
                icon={<MdPeople />}
                label={t('Occupied')}
                value={roomStats.occupied}
                color="#DC2626"
              />

              <StatCard
                icon={<MdOutlineAccessTime />}
                label={t('Reserved')}
                value={roomStats.reserved}
                color="#7C3AED"
              />
            </div>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              marginBottom: 18,
            }}>
              <div>
                <h3 style={{
                  fontSize: 18,
                  fontWeight: 800,
                  color: C.textMain,
                  margin: 0,
                }}>
                  {t('Lodge Rooms')}
                </h3>

                <div style={{
                  fontSize: 12,
                  color: C.textMuted,
                  marginTop: 4,
                }}>
                  {rooms.length} {t('rooms registered')}
                </div>
              </div>

              <div style={{
                display: 'flex',
                gap: 9,
                flexWrap: 'wrap',
              }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  background: '#fff',
                  border: `1px solid ${C.border}`,
                  borderRadius: 10,
                  padding: '0 11px',
                }}>
                  <MdSearch color={C.textLight} size={19} />

                  <input
                    value={roomSearch}
                    onChange={e => setRoomSearch(e.target.value)}
                    placeholder={t('Search rooms...')}
                    style={{
                      width: 160,
                      maxWidth: '100%',
                      padding: '10px 0',
                      border: 'none',
                      outline: 'none',
                      fontSize: 13,
                    }}
                  />
                </div>

                <select
                  value={roomFilter}
                  onChange={e => setRoomFilter(e.target.value)}
                  style={{
                    border: `1px solid ${C.border}`,
                    borderRadius: 10,
                    padding: '9px 12px',
                    background: '#fff',
                    color: C.textMain,
                    fontSize: 13,
                    outline: 'none',
                  }}
                >
                  <option value="all">{t('All rooms')}</option>
                  <option value="available">{t('Available')}</option>
                  <option value="occupied">{t('Occupied')}</option>
                  <option value="reserved">{t('Reserved')}</option>
                  <option value="maintenance">{t('Maintenance')}</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div style={{
                textAlign: 'center',
                padding: 60,
                color: C.textMuted,
              }}>
                <div style={{
                  width: 36,
                  height: 36,
                  border: `3px solid ${C.border}`,
                  borderTopColor: C.primary,
                  borderRadius: '50%',
                  animation: 'spin 0.8s linear infinite',
                  margin: '0 auto 12px',
                }} />
                {t('Loading rooms...')}
              </div>
            ) : rooms.length === 0 ? (
              <div style={{
                background: '#fff',
                border: `1px solid ${C.border}`,
                borderRadius: 16,
                textAlign: 'center',
                padding: 55,
              }}>
                <MdHotel size={48} color={C.textLight} />

                <h3 style={{
                  color: C.textMain,
                  marginBottom: 6,
                }}>
                  {t('No rooms found')}
                </h3>

                <p style={{
                  fontSize: 13,
                  color: C.textMuted,
                }}>
                  {t('Add rooms under Lodge Setup to see them here.')}
                </p>
              </div>
            ) : filteredRooms.length === 0 ? (
              <div style={{
                background: '#fff',
                border: `1px solid ${C.border}`,
                borderRadius: 16,
                textAlign: 'center',
                padding: 40,
                color: C.textMuted,
              }}>
                <MdSearch size={36} />
                <p>{t('No rooms match your search or filter.')}</p>

                <button
                  onClick={() => {
                    setRoomSearch('');
                    setRoomFilter('all');
                  }}
                  style={{
                    border: 'none',
                    background: C.primary,
                    color: '#fff',
                    padding: '9px 16px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    fontWeight: 700,
                  }}
                >
                  {t('Clear filters')}
                </button>
              </div>
            ) : (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(245px, 1fr))',
                gap: 17,
              }}>
                {filteredRooms.map(room => (
                  <RoomCard
                    key={room.id}
                    room={room}
                    booking={roomBookingMap[room.id]}
                    roomOrder={roomBookingMap[room.id]
                      ? bookingOrderMap[roomBookingMap[room.id].id]
                      : null}
                    onRoomService={handleRoomService}
                    t={t}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {/* TABLE CONTEXT MENU */}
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
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{
              padding: '10px 14px',
              background: C.rowAlt,
              borderBottom: `1px solid ${C.border}`,
              fontSize: 11.5,
              fontWeight: 700,
              color: C.textMuted,
              textTransform: 'uppercase',
            }}>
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
              load(true);
            }}
            onClose={() => setCancelTarget(null)}
          />
        )}
      </div>
    </div>
  );
}