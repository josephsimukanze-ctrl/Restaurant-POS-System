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
  MdOutlinePayments,
  MdArrowForward,
  MdOutlineCheckCircle,
  MdOutlineAccessTime,
  MdErrorOutline,
  MdKeyboardArrowUp,
  MdKeyboardArrowDown,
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
  purple: '#7C3AED', // was #0F766E — now a real purple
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
    bg: 'linear-gradient(135deg, #a78bfa 0%, #6d28d9 100%)',
    glow: 'rgba(124,58,237,0.45)',
    border: '#5b21b6',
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

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

const toNum = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const ageMinutes = (createdAt) => {
  if (!createdAt) return 0;
  const t = new Date(createdAt).getTime();
  return Number.isNaN(t) ? 0 : Math.max(0, (Date.now() - t) / 60000);
};

/**
 * Table status computed from ALL of its open orders.
 * - Uses the OLDEST order for age (a table stuck with an old order is the problem).
 * - Sums amount across all orders.
 * - "Just seated" only if the newest order is <5 min AND total is 0.
 */
function effectiveStatus(table, orders) {
  if (table.status === 'reserved') return 'reserved';

  if (!orders || orders.length === 0) {
    return table.status === 'occupied' ? 'occupied' : 'available';
  }

  const ages = orders.map((o) => ageMinutes(o.created_at));
  const oldestAgeMin = Math.max(...ages, 0);
  const newestAgeMin = Math.min(...ages, Infinity);
  const total = orders.reduce((s, o) => s + toNum(o.total_amount), 0);

  if (oldestAgeMin > 90) return 'long_stay';
  if (newestAgeMin < 5 && total === 0) return 'just_seated';
  if (oldestAgeMin >= 30) return 'eating';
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

/* -------------------------------------------------------------------------- */
/*                              Cancel modal                                  */
/* -------------------------------------------------------------------------- */

function CancelModal({ order, onCancelled, onClose }) {
  const { t } = useLanguage();
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) return toast.warning(t('Reason is required'));
    if (!password) return toast.warning(t('Manager password is required'));

    setSaving(true);
    try {
      await axios.post(`${API}/orders/${order.id}/cancel`, {
        manager_password: password,
        reason: reason.trim(),
      });
      toast.success(`${t('Order')} ${order.order_number} ${t('cancelled')}`);
      onCancelled();
    } catch (err) {
      toast.error(err.response?.data?.error || t('Failed to cancel order'));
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
      onClick={onClose}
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
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-order-title"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#fff',
          borderRadius: 18,
          padding: 30,
          width: '100%',
          maxWidth: 440,
          boxShadow: '0 24px 64px rgba(0,0,0,0.35)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
          <div>
            <h3
              id="cancel-order-title"
              style={{ margin: 0, color: C.danger, fontSize: 18, fontWeight: 800 }}
            >
              {t('Cancel Order')}
            </h3>
            <div style={{ fontSize: 13, color: C.textMuted, marginTop: 3 }}>
              {order.order_number} · {t('Table')} {order.table_number || '—'}
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={t('Close')}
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

        <div style={{
          background: C.dangerBg,
          border: `1px solid ${C.dangerBdr}`,
          borderRadius: 12,
          padding: '12px 16px',
          marginBottom: 20,
          fontSize: 13,
          color: '#B91C1C',
        }}>
          ⚠ {t('This action requires manager authorisation and cannot be undone. Stock will be restored.')}
        </div>

        <form onSubmit={submit}>
          <div style={{ marginBottom: 16 }}>
            <label style={labelSt} htmlFor="cancel-reason">
              {t('Reason for cancellation *')}
            </label>
            <textarea
              id="cancel-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder={t('e.g. Customer left, wrong order...')}
              style={{ ...inputSt, resize: 'vertical', fontFamily: 'inherit' }}
            />
          </div>

          <div style={{ marginBottom: 22 }}>
            <label style={labelSt} htmlFor="cancel-pw">
              {t('Manager Password *')}
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="cancel-pw"
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('Enter manager password')}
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
                padding: 12,
                background: saving ? C.textLight : C.danger,
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                fontSize: 14,
                fontWeight: 700,
                cursor: saving ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 7,
                fontFamily: 'inherit',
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
                fontFamily: 'inherit',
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

/* -------------------------------------------------------------------------- */
/*                                Stat card                                   */
/* -------------------------------------------------------------------------- */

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
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: color }} />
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

/* -------------------------------------------------------------------------- */
/*                                Room card                                   */
/* -------------------------------------------------------------------------- */

function RoomCard({ room, booking, roomOrder, onRoomService, t }) {
  const status = getRoomStatus(room, booking);
  const canOrder = status === 'occupied';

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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, gap: 10 }}>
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

      <div style={{ fontSize: 19, fontWeight: 800, color: C.textMain, marginBottom: 5 }}>
        {t('Room')} {room.number}
      </div>
      <div style={{ fontSize: 13, color: C.textMuted, marginBottom: 16 }}>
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
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
          <span style={{ color: C.textMuted }}>
            <MdMeetingRoom style={{ verticalAlign: 'middle', marginRight: 5 }} />
            {t('Floor')}
          </span>
          <strong>{room.floor || 1}</strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
          <span style={{ color: C.textMuted }}>
            <MdOutlinePayments style={{ verticalAlign: 'middle', marginRight: 5 }} />
            {t('Rate')}
          </span>
          <strong style={{ color: C.primary }}>
            K{toNum(room.rate_per_night).toFixed(2)}/{t('night')}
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
          <div style={{ fontWeight: 800, color: C.textMain, marginBottom: 4 }}>
            <MdOutlineCheckCircle style={{ verticalAlign: 'middle', marginRight: 5 }} />
            {t('Checked-in guest')}
          </div>
          {booking.booking_number || `Booking #${booking.id}`}
          {booking.guest_name && (
            <div style={{ marginTop: 4, color: C.textMain, fontWeight: 600 }}>
              {booking.guest_name}
            </div>
          )}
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
          {t('Room service order')}: K{toNum(roomOrder.total_amount).toFixed(2)}
        </div>
      )}

      <button
        onClick={() => onRoomService(room)}
        disabled={!canOrder}
        title={!canOrder ? t('Room must be occupied to order') : undefined}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          padding: 11,
          border: 'none',
          borderRadius: 10,
          background: canOrder ? C.primary : C.border,
          color: canOrder ? '#fff' : C.textMuted,
          fontSize: 13,
          fontWeight: 800,
          cursor: canOrder ? 'pointer' : 'not-allowed',
          fontFamily: 'inherit',
        }}
      >
        {t('Room Service')}
        <MdArrowForward size={17} />
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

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
  const [tableSearch, setTableSearch] = useState('');

  const [contextMenu, setContextMenu] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);

  const [, setTick] = useState(0);

  const menuRef = useRef(null);
  const gridScrollRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setTick((x) => x + 1), 30000);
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
      const failed = results.filter((r) => r.status === 'rejected');

      if (failed.length) {
        // eslint-disable-next-line no-console
        console.error('Floor plan loading errors:', failed);
      }

      const getData = (result) => {
        if (result.status !== 'fulfilled') return [];
        const data = result.value.data;
        return Array.isArray(data) ? data : [];
      };

      const loadedOrders = getData(oRes);
      setTables(getData(tRes));
      setOrders(loadedOrders);
      setRooms(getData(rRes));
      setBookings(getData(bRes));
      setRoomOrders(loadedOrders.filter((o) => o.type === 'room_service'));

      if (failed.length === results.length) {
        setLoadError(t('Unable to load floor plan data. Check your server connection.'));
      } else if (rRes.status === 'rejected') {
        setLoadError(t('Unable to load rooms. Please check the rooms API.'));
      }

      if (showRefresh && !failed.length) {
        toast.success(t('Floor plan refreshed'));
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('Floor plan error:', err);
      setLoadError(err.response?.data?.error || t('Unable to load floor plan.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load, location.key]);

  // Close context menu on outside click, scroll, or resize
  useEffect(() => {
    const handleDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setContextMenu(null);
      }
    };
    const handleScroll = () => setContextMenu(null);
    const handleResize = () => setContextMenu(null);

    document.addEventListener('mousedown', handleDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('mousedown', handleDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  /* ------------------------------ Derived data ---------------------------- */

  /** For each table: all open orders, pre-sorted newest-first. */
  const tableOrdersMap = useMemo(() => {
    const map = {};
    orders.forEach((order) => {
      if (!order.table_id) return;
      const id = Number(order.table_id);
      if (!map[id]) map[id] = [];
      map[id].push(order);
    });
    Object.values(map).forEach((list) => {
      list.sort(
        (a, b) =>
          new Date(b.created_at || 0).getTime() -
          new Date(a.created_at || 0).getTime()
      );
    });
    return map;
  }, [orders]);

  const visibleTables = useMemo(
    () =>
      isPrivileged
        ? tables
        : tables.filter(
            (table) =>
              table.status !== 'occupied' ||
              (tableOrdersMap[Number(table.id)] || []).length > 0
          ),
    [tables, isPrivileged, tableOrdersMap]
  );

  const sortedTables = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return [...visibleTables]
      .filter((tb) => !q || String(tb.number).toLowerCase().includes(q))
      .sort((a, b) =>
        String(a.number).localeCompare(String(b.number), undefined, {
          numeric: true,
        })
      );
  }, [visibleTables, tableSearch]);

  // Reset scroll when the filtered list changes
  useEffect(() => {
    if (gridScrollRef.current) gridScrollRef.current.scrollTop = 0;
  }, [tableSearch]);

  const tile = useMemo(() => {
    const n = visibleTables.length;
    if (n <= 24) return { min: 120, num: 22, sub: 11, amt: 12, gap: 16 };
    if (n <= 60) return { min: 92, num: 18, sub: 10, amt: 11, gap: 14 };
    if (n <= 120) return { min: 74, num: 15, sub: 9, amt: 10, gap: 10 };
    return { min: 62, num: 13, sub: 8, amt: 9, gap: 8 };
  }, [visibleTables.length]);

  const scrollGrid = (dir) => {
    const el = gridScrollRef.current;
    if (!el) return;
    el.scrollBy({
      top: dir * Math.max(240, el.clientHeight * 0.8),
      behavior: 'smooth',
    });
  };

  const roomBookingMap = useMemo(() => {
    const map = {};
    bookings.forEach((b) => {
      map[b.room_id] = b;
    });
    return map;
  }, [bookings]);

  const bookingOrderMap = useMemo(() => {
    const map = {};
    roomOrders.forEach((o) => {
      if (o.booking_id) map[o.booking_id] = o;
    });
    return map;
  }, [roomOrders]);

  const filteredRooms = useMemo(() => {
    const search = roomSearch.trim().toLowerCase();
    return rooms.filter((room) => {
      const booking = roomBookingMap[room.id];
      const status = getRoomStatus(room, booking);

      const matchesSearch =
        !search ||
        String(room.number || '').toLowerCase().includes(search) ||
        String(room.type_name || '').toLowerCase().includes(search) ||
        String(room.floor || '').toLowerCase().includes(search);

      const matchesStatus = roomFilter === 'all' || status === roomFilter;
      return matchesSearch && matchesStatus;
    });
  }, [rooms, roomSearch, roomFilter, roomBookingMap]);

  const roomStats = useMemo(() => {
    const stats = { total: rooms.length, available: 0, occupied: 0, reserved: 0, maintenance: 0 };
    rooms.forEach((room) => {
      const status = getRoomStatus(room, roomBookingMap[room.id]);
      if (stats[status] !== undefined) stats[status]++;
    });
    return stats;
  }, [rooms, roomBookingMap]);

  /* ------------------------------ Actions -------------------------------- */

  const handleTableClick = (table) => {
    setContextMenu(null);
    navigate(`/pos/order/${table.id}`);
  };

  const handleTableKey = (e, table) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleTableClick(table);
    }
  };

  const handleContextMenu = (e, table) => {
    const tableOrders = tableOrdersMap[Number(table.id)] || [];
    if (!tableOrders.length) return;
    e.preventDefault();

    // Clamp to viewport
    const MENU_W = 300;
    const MENU_H = Math.min(window.innerHeight * 0.7, 200 + tableOrders.length * 140);
    const x = Math.min(e.clientX, window.innerWidth - MENU_W - 8);
    const y = Math.min(e.clientY, window.innerHeight - MENU_H - 8);

    setContextMenu({ x, y, table, orders: tableOrders });
  };

  const handleRoomService = (room) => {
    navigate('/pos/order/room', { state: { room } });
  };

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
          fontFamily: 'inherit',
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

  /* -------------------------------- Render ------------------------------- */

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
        maxWidth: 1600,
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
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: C.textMain, letterSpacing: '-0.02em' }}>
              {t('Point of Sale')}
            </h2>
            <div style={{ fontSize: 13, color: C.textMuted, marginTop: 4 }}>
              {tab === 'tables'
                ? t('Live floor view — click a table to start or view an order')
                : t('Lodge room overview — check availability and room service')}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              onClick={() => load(true)}
              disabled={refreshing || loading}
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
                cursor: refreshing || loading ? 'wait' : 'pointer',
                opacity: refreshing || loading ? 0.7 : 1,
                fontFamily: 'inherit',
              }}
            >
              <MdRefresh
                size={18}
                style={{ animation: refreshing ? 'spin 0.8s linear infinite' : 'none' }}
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
                  fontFamily: 'inherit',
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
          {tabBtn('tables', t('Tables'), MdTableRestaurant, orders.filter((o) => o.table_id).length, C.danger)}
          {tabBtn('rooms', t('Rooms'), MdHotel, rooms.length, C.purple)}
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
          }} role="alert">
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
                fontFamily: 'inherit',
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
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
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
                    }}
                  >
                    <div style={{
                      width: 14,
                      height: 14,
                      borderRadius: '50%',
                      background: STATUS_STYLE[s].bg,
                      boxShadow: `0 1px 4px ${STATUS_STYLE[s].glow}`,
                    }} />
                    <span style={{ fontSize: 12, color: '#374151', fontWeight: 600 }}>
                      {t(STATUS_STYLE[s].label)}
                    </span>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 11.5, color: C.textLight, fontStyle: 'italic' }}>
                {t('Right-click occupied table to cancel order')}
              </div>
            </div>

            <div style={{ position: 'relative' }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                background: '#fff',
                border: `1px solid ${C.border}`,
                borderRadius: 10,
                padding: '0 11px',
                marginBottom: 12,
                maxWidth: 260,
              }}>
                <MdSearch color={C.textLight} size={19} />
                <input
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder={t('Search table...')}
                  aria-label={t('Search table')}
                  style={{
                    width: '100%',
                    padding: '10px 0',
                    border: 'none',
                    outline: 'none',
                    fontSize: 13,
                    background: 'transparent',
                    fontFamily: 'inherit',
                  }}
                />
              </div>

              <div
                ref={gridScrollRef}
                style={{
                  backgroundImage: 'linear-gradient(180deg, #ffffff 0%, #F8FAFC 100%)',
                  border: `1.5px solid ${C.border}`,
                  borderRadius: 16,
                  width: '100%',
                  minHeight: 420,
                  maxHeight: 'calc(100vh - 360px)',
                  overflowY: 'auto',
                  overflowX: 'hidden',
                  padding: 20,
                  boxSizing: 'border-box',
                  boxShadow: 'inset 0 2px 8px rgba(15,23,42,0.04)',
                  scrollBehavior: 'smooth',
                }}
              >
                {loading ? (
                  <div style={{ textAlign: 'center', color: C.textMuted, padding: 60 }}>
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
                  <div style={{ textAlign: 'center', padding: 40 }}>
                    <MdTableRestaurant style={{ fontSize: 48, color: C.textLight, marginBottom: 12 }} />
                    <div style={{ fontSize: 18, fontWeight: 800, color: C.textMain }}>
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
                        fontFamily: 'inherit',
                      }}
                    >
                      {t('Set Up Tables')}
                    </button>
                  </div>
                ) : sortedTables.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 40, color: C.textMuted }}>
                    {t('No tables match your search.')}
                  </div>
                ) : (
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(auto-fill, minmax(${tile.min}px, 1fr))`,
                    gap: tile.gap,
                  }}>
                    {sortedTables.map((table) => {
                      const tableOrders = tableOrdersMap[Number(table.id)] || [];
                      const status = effectiveStatus(table, tableOrders);
                      const st = STATUS_STYLE[status] || STATUS_STYLE.available;
                      const isCircle = table.shape === 'circle';
                      const totalAmount = tableOrders.reduce(
                        (sum, o) => sum + toNum(o.total_amount),
                        0
                      );

                      return (
                        <div
                          key={table.id}
                          role="button"
                          tabIndex={0}
                          aria-label={`${t('Table')} ${table.number}, ${t(st.label)}${tableOrders.length > 0 ? `, ${tableOrders.length} ${t('open orders')}, K${totalAmount.toFixed(2)}` : ''}`}
                          onClick={() => handleTableClick(table)}
                          onKeyDown={(e) => handleTableKey(e, table)}
                          onContextMenu={(e) => handleContextMenu(e, table)}
                          title={
                            tableOrders.length > 0
                              ? `${st.label} · ${tableOrders.length} ${t('order(s)')} · ${t('right-click to cancel')}`
                              : st.label
                          }
                          style={{
                            aspectRatio: '1 / 1',
                            width: '100%',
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
                            overflow: 'hidden',
                            boxSizing: 'border-box',
                            boxShadow: `0 4px 14px ${st.glow}`,
                            transition: 'transform 120ms ease',
                            animation: st.pulse ? 'floorPulse 1.6s ease-in-out infinite' : 'none',
                            outline: 'none',
                          }}
                          onMouseEnter={(e) => {
                            if (!st.pulse) {
                              e.currentTarget.style.transform = 'translateY(-2px) scale(1.04)';
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!st.pulse) e.currentTarget.style.transform = 'none';
                          }}
                          onFocus={(e) => {
                            e.currentTarget.style.outline = `2px solid ${C.textMain}`;
                            e.currentTarget.style.outlineOffset = '2px';
                          }}
                          onBlur={(e) => {
                            e.currentTarget.style.outline = 'none';
                          }}
                        >
                          <div style={{ fontSize: tile.num, lineHeight: 1.1 }}>
                            {table.number}
                          </div>
                          <div style={{ fontSize: tile.sub, opacity: 0.9 }}>
                            {table.capacity} {t('seats')}
                          </div>

                          {tableOrders.length > 0 && (
                            <>
                              <div style={{
                                fontSize: tile.amt,
                                background: 'rgba(0,0,0,0.3)',
                                borderRadius: 6,
                                padding: '1px 6px',
                                marginTop: 3,
                                fontWeight: 800,
                              }}>
                                {tableOrders.length} {tableOrders.length === 1 ? t('Order') : t('Orders')}
                              </div>
                              <div style={{
                                fontSize: tile.amt,
                                fontWeight: 800,
                                marginTop: 2,
                                fontVariantNumeric: 'tabular-nums',
                              }}>
                                K{totalAmount.toFixed(2)}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {!loading && sortedTables.length > 0 && (
                <div style={{
                  position: 'absolute',
                  right: 14,
                  bottom: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  zIndex: 5,
                }}>
                  {[
                    { dir: -1, Icon: MdKeyboardArrowUp, label: t('Scroll up') },
                    { dir: 1, Icon: MdKeyboardArrowDown, label: t('Scroll down') },
                  ].map(({ dir, Icon, label }) => (
                    <button
                      key={label}
                      aria-label={label}
                      title={label}
                      onClick={(e) => {
                        e.stopPropagation();
                        scrollGrid(dir);
                      }}
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: '50%',
                        border: 'none',
                        background: C.primary,
                        color: '#fff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 4px 12px rgba(15,23,42,0.25)',
                      }}
                    >
                      <Icon size={26} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 14, marginTop: 20, flexWrap: 'wrap' }}>
              <StatCard icon={<MdTableRestaurant />} label={t('Total Tables')} value={visibleTables.length} color={C.textMain} />
              <StatCard icon={<MdEventSeat />} label={t('Available')} value={visibleTables.filter((tb) => tb.status === 'available').length} color="#22c55e" />
              <StatCard icon={<MdPeople />} label={t('Occupied')} value={visibleTables.filter((tb) => tb.status === 'occupied').length} color="#ef4444" />
              <StatCard icon={<MdEventSeat />} label={t('Reserved')} value={visibleTables.filter((tb) => tb.status === 'reserved').length} color="#f59e0b" />
              <StatCard icon={<MdTableRestaurant />} label={t('Open Orders')} value={orders.filter((o) => o.table_id).length} color="#3b82f6" />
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
              <StatCard icon={<MdHotel />} label={t('Total Rooms')} value={roomStats.total} color={C.textMain} />
              <StatCard icon={<MdOutlineCheckCircle />} label={t('Available')} value={roomStats.available} color="#16a34a" />
              <StatCard icon={<MdPeople />} label={t('Occupied')} value={roomStats.occupied} color="#DC2626" />
              <StatCard icon={<MdOutlineAccessTime />} label={t('Reserved')} value={roomStats.reserved} color="#7C3AED" />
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
                <h3 style={{ fontSize: 18, fontWeight: 800, color: C.textMain, margin: 0 }}>
                  {t('Lodge Rooms')}
                </h3>
                <div style={{ fontSize: 12, color: C.textMuted, marginTop: 4 }}>
                  {rooms.length} {t('rooms registered')}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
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
                    onChange={(e) => setRoomSearch(e.target.value)}
                    placeholder={t('Search rooms...')}
                    aria-label={t('Search rooms')}
                    style={{
                      width: 160,
                      maxWidth: '100%',
                      padding: '10px 0',
                      border: 'none',
                      outline: 'none',
                      fontSize: 13,
                      fontFamily: 'inherit',
                    }}
                  />
                </div>

                <select
                  value={roomFilter}
                  onChange={(e) => setRoomFilter(e.target.value)}
                  aria-label={t('Filter rooms')}
                  style={{
                    border: `1px solid ${C.border}`,
                    borderRadius: 10,
                    padding: '9px 12px',
                    background: '#fff',
                    color: C.textMain,
                    fontSize: 13,
                    outline: 'none',
                    fontFamily: 'inherit',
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
              <div style={{ textAlign: 'center', padding: 60, color: C.textMuted }}>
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
                <h3 style={{ color: C.textMain, marginBottom: 6 }}>{t('No rooms found')}</h3>
                <p style={{ fontSize: 13, color: C.textMuted }}>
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
                    fontFamily: 'inherit',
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
                {filteredRooms.map((room) => (
                  <RoomCard
                    key={room.id}
                    room={room}
                    booking={roomBookingMap[room.id]}
                    roomOrder={roomBookingMap[room.id] ? bookingOrderMap[roomBookingMap[room.id].id] : null}
                    onRoomService={handleRoomService}
                    t={t}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {/* Context menu */}
        {contextMenu && (
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              left: Math.min(contextMenu.x, window.innerWidth - 300),
              top: Math.min(contextMenu.y, window.innerHeight - 350),
              background: '#fff',
              borderRadius: 12,
              boxShadow: '0 16px 40px rgba(0,0,0,0.18)',
              zIndex: 1000,
              minWidth: 260,
              maxWidth: 300,
              maxHeight: '70vh',
              overflowY: 'auto',
              border: `1px solid ${C.border}`,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{
              padding: '12px 14px',
              background: C.rowAlt,
              borderBottom: `1px solid ${C.border}`,
              fontSize: 12,
              fontWeight: 800,
              color: C.textMuted,
            }}>
              {t('TABLE')} {contextMenu.table.number} — {t('OPEN ORDERS')}
            </div>

            {contextMenu.orders.map((order) => (
              <div key={order.id} style={{ padding: 12, borderBottom: `1px solid ${C.border}` }}>
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 10,
                  marginBottom: 8,
                }}>
                  <strong style={{ fontSize: 13 }}>{order.order_number}</strong>
                  <strong style={{ color: C.primary, fontSize: 13 }}>
                    K{toNum(order.total_amount).toFixed(2)}
                  </strong>
                </div>

                <button
                  onClick={() => {
                    setContextMenu(null);
                    navigate(`/pos/order/${contextMenu.table.id}`, {
                      state: { existingOrderId: order.id },
                    });
                  }}
                  style={{
                    width: '100%',
                    padding: 9,
                    border: 'none',
                    borderRadius: 8,
                    background: C.primary,
                    color: '#fff',
                    fontWeight: 700,
                    cursor: 'pointer',
                    marginBottom: 7,
                    fontFamily: 'inherit',
                  }}
                >
                  {t('Open This Order')}
                </button>

                <button
                  onClick={() => {
                    setCancelTarget(order);
                    setContextMenu(null);
                  }}
                  style={{
                    width: '100%',
                    padding: 8,
                    border: `1px solid ${C.dangerBdr}`,
                    borderRadius: 8,
                    background: C.dangerBg,
                    color: C.danger,
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  {t('Cancel This Order')}
                </button>
              </div>
            ))}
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