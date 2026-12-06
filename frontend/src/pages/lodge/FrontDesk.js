import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  MdAdd,
  MdRefresh,
  MdHotel,
  MdLogout,
  MdReceipt,
  MdDateRange,
  MdClose,
  MdPeople,
  MdWarning,
  MdCheckCircle,
} from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';

/* -------------------------------------------------------------------------- */
/*                              Unified theme                                 */
/* -------------------------------------------------------------------------- */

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
  successBdr:   '#A7F3D0',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
  warning:      '#F59E0B',
  warningLight: '#FFFBEB',
  blue:         '#3B82F6',
  blueLight:    '#EFF6FF',
};

const STATUS = {
  available: {
    bg: THEME.successLight,
    color: THEME.success,
    border: THEME.successBdr,
    label: 'Available',
    badgeBg: 'rgba(255,255,255,0.7)',
  },
  occupied: {
    bg: THEME.dangerLight,
    color: THEME.danger,
    border: THEME.dangerBdr,
    label: 'Occupied',
    badgeBg: 'rgba(255,255,255,0.7)',
  },
  maintenance: {
    bg: THEME.bgApp,
    color: THEME.textMuted,
    border: '#CBD5E1',
    label: 'Maintenance',
    badgeBg: 'rgba(255,255,255,0.7)',
  },
};

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

const pad = (n) => String(n).padStart(2, '0');
const toLocalISODate = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseMoney = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const formatMoney = (v) => `$${parseMoney(v).toFixed(2)}`;
const nightsBetween = (a, b) => {
  const start = new Date(a);
  const end = new Date(b);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.max(1, Math.round((end - start) / 86400000));
};
const daysBetween = (a, b) => {
  const start = new Date(a);
  const end = new Date(b);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.floor((end - start) / 86400000);
};

/* -------------------------------------------------------------------------- */
/*                             Shared UI styles                               */
/* -------------------------------------------------------------------------- */

const cardStyle = {
  background: '#fff',
  borderRadius: 16,
  padding: '22px 24px',
  border: `1px solid ${THEME.border}`,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  minWidth: 0,
};

const sectionTitle = {
  margin: '0 0 18px',
  fontSize: 13,
  fontWeight: 700,
  color: THEME.textMain,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  display: 'flex',
  alignItems: 'center',
  gap: 8,
};

const sectionBar = {
  width: 4,
  height: 14,
  background: THEME.primary,
  borderRadius: 2,
};

const buttonBase = {
  border: 'none',
  borderRadius: 10,
  padding: '10px 16px',
  fontSize: 13.5,
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  fontFamily: 'inherit',
  transition: 'all 0.15s ease',
};

/* -------------------------------------------------------------------------- */
/*                               Stat card                                    */
/* -------------------------------------------------------------------------- */

function StatCard({ icon, label, value, color, onClick, active }) {
  const [hov, setHov] = useState(false);
  const interactive = Boolean(onClick);

  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      onClick={onClick}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={(e) => {
        if (!interactive) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      style={{
        background: '#fff',
        borderRadius: 14,
        padding: '16px 18px',
        flex: '1 1 0',
        minWidth: 150,
        boxShadow:
          (hov && interactive) || active
            ? '0 10px 25px -5px rgba(0,0,0,0.08)'
            : '0 1px 3px rgba(0,0,0,0.04)',
        border: active ? `2px solid ${color}` : `1px solid ${THEME.border}`,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        position: 'relative',
        overflow: 'hidden',
        cursor: interactive ? 'pointer' : 'default',
        transform: hov && interactive ? 'translateY(-2px)' : 'none',
        transition: 'all 0.2s ease',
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
      <div>
        <div
          style={{
            fontSize: 22,
            fontWeight: 800,
            color: THEME.textMain,
            lineHeight: 1.15,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {value}
        </div>
        <div
          style={{
            fontSize: 12,
            color: THEME.textMuted,
            fontWeight: 500,
            marginTop: 2,
          }}
        >
          {label}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Filter tabs                                   */
/* -------------------------------------------------------------------------- */

function FilterTabs({ value, onChange, counts, t }) {
  const tabs = [
    ['all', t('All'), counts.total],
    ['available', t('Available'), counts.available],
    ['occupied', t('Occupied'), counts.occupied],
    ['maintenance', t('Maintenance'), counts.maintenance],
  ];

  return (
    <div
      role="tablist"
      style={{
        display: 'flex',
        gap: 4,
        marginBottom: 20,
        borderBottom: `1px solid ${THEME.border}`,
        flexWrap: 'wrap',
      }}
    >
      {tabs.map(([val, label, count]) => {
        const isActive = value === val;
        return (
          <button
            key={val}
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(val)}
            style={{
              padding: '10px 16px',
              background: 'none',
              border: 'none',
              borderBottom: isActive
                ? `3px solid ${THEME.primary}`
                : '3px solid transparent',
              color: isActive ? THEME.primary : THEME.textMuted,
              fontWeight: isActive ? 700 : 500,
              fontSize: 13.5,
              cursor: 'pointer',
              marginBottom: -1,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              transition: 'color 0.15s',
              fontFamily: 'inherit',
            }}
          >
            {label}
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: isActive ? THEME.primary : THEME.textMuted,
                background: isActive ? THEME.primaryLight : THEME.bgApp,
                borderRadius: 20,
                padding: '1px 7px',
                minWidth: 20,
                textAlign: 'center',
              }}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                Room card                                   */
/* -------------------------------------------------------------------------- */

function RoomCard({ room, booking, onOpen, onBill, onExtend, onCheckout, t }) {
  const [hov, setHov] = useState(false);
  const st = STATUS[room.status] || STATUS.available;
  const nights = booking ? nightsBetween(booking.check_in_date, booking.check_out_date) : 0;
  const daysIn = booking ? daysBetween(booking.check_in_date, new Date()) : 0;
  const today = toLocalISODate(new Date());
  const isOverdue = Boolean(booking && today > booking.check_out_date);
  const isClickable = room.status !== 'maintenance';

  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      onClick={() => isClickable && onOpen(room)}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onKeyDown={(e) => {
        if (!isClickable) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(room);
        }
      }}
      style={{
        background: st.bg,
        border: `2px solid ${st.border}`,
        borderRadius: 14,
        padding: 20,
        cursor: isClickable ? 'pointer' : 'default',
        transform: hov && isClickable ? 'translateY(-2px)' : 'none',
        boxShadow:
          hov && isClickable ? '0 8px 20px rgba(0,0,0,0.08)' : 'none',
        transition: 'all 0.15s ease',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 10,
          gap: 8,
        }}
      >
        <div style={{ fontSize: 20, fontWeight: 800, color: st.color }}>
          {t('Room')} {room.number}
        </div>
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            color: st.color,
            background: st.badgeBg,
            padding: '3px 8px',
            borderRadius: 20,
            letterSpacing: '0.03em',
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
          }}
        >
          {st.label}
        </span>
      </div>

      <div style={{ fontSize: 12.5, color: st.color, marginBottom: 6, fontWeight: 500 }}>
        {room.type_name || 'No type'} · Floor {room.floor}
      </div>

      {Number(room.rate_per_night) > 0 && (
        <div style={{ fontSize: 13, fontWeight: 600, color: st.color }}>
          {formatMoney(room.rate_per_night)}
          {t('/night')}
        </div>
      )}

      {booking && (
        <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${st.border}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: st.color }}>
              {booking.guest_name}
            </div>
            {isOverdue && (
              <span
                aria-label="Overdue"
                style={{
                  fontSize: 10,
                  fontWeight: 800,
                  background: THEME.danger,
                  color: '#fff',
                  padding: '2px 6px',
                  borderRadius: 6,
                  letterSpacing: '0.03em',
                }}
              >
                OVERDUE
              </span>
            )}
          </div>
          <div
            style={{
              fontSize: 11.5,
              color: isOverdue ? THEME.danger : st.color,
              marginTop: 3,
              fontWeight: isOverdue ? 700 : 400,
            }}
          >
            {isOverdue
              ? `⚠ Should have left ${booking.check_out_date}`
              : `${t('Day')} ${daysIn + 1} ${t('of')} ${nights} · ${t('Out:')} ${booking.check_out_date}`}
          </div>

          <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
            <RoomAction
              label={t('Bill')}
              icon={<MdReceipt size={13} />}
              color={st.color}
              onClick={(e) => {
                e.stopPropagation();
                onBill(booking);
              }}
            />
            <RoomAction
              label={t('Extend')}
              icon={<MdDateRange size={13} />}
              color={st.color}
              onClick={(e) => {
                e.stopPropagation();
                onExtend(booking);
              }}
            />
            <RoomAction
              label={t('Out')}
              icon={<MdLogout size={13} />}
              color={st.color}
              onClick={(e) => {
                e.stopPropagation();
                onCheckout(booking);
              }}
            />
          </div>
        </div>
      )}

      {room.status === 'available' && (
        <div
          style={{
            marginTop: 14,
            textAlign: 'center',
            fontSize: 12.5,
            color: st.color,
            fontWeight: 600,
          }}
        >
          {t('Click to check in')}
        </div>
      )}
    </div>
  );
}

function RoomAction({ label, icon, color, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      aria-label={label}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        flex: 1,
        padding: '7px 6px',
        background: hov ? '#fff' : 'rgba(255,255,255,0.8)',
        border: 'none',
        borderRadius: 8,
        fontSize: 11.5,
        fontWeight: 700,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        color,
        transition: 'background 0.15s',
        fontFamily: 'inherit',
      }}
    >
      {icon} {label}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Extend modal                                  */
/* -------------------------------------------------------------------------- */

function ExtendModal({ booking, onDone, onClose }) {
  const { t } = useLanguage();
  const [nights, setNights] = useState('1');
  const [amountPaid, setAmountPaid] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [saving, setSaving] = useState(false);

  const rate = parseMoney(booking.rate_per_night);
  const currentNights = Number(booking.num_nights) || 0;
  const extra = Math.max(0, parseInt(nights, 10) || 0);
  const paid = parseMoney(amountPaid);
  const additional = extra * rate;
  const newTotal = (currentNights + extra) * rate;
  const balance = Math.max(0, additional - paid);

  const modalRef = useRef(null);
  const firstInputRef = useRef(null);

  useEffect(() => {
    firstInputRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = original;
    };
  }, [onClose, saving]);

  const save = async () => {
    if (extra < 1) {
      toast.error(t('Add at least 1 night'));
      return;
    }
    setSaving(true);
    try {
      await axios.patch(`${API}/bookings/${booking.id}/extend`, {
        extra_nights: extra,
      });
      if (paid > 0) {
        await axios.post(`${API}/payments`, {
          booking_id: booking.id,
          amount: paid,
          method: payMethod,
          notes: 'Extension payment',
        });
      }
      toast.success(
        `${t('Stay extended by')} ${extra} ${t('night(s)')}`
      );
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.error || t('Failed to extend stay'));
    } finally {
      setSaving(false);
    }
  };

  const inputSt = {
    width: '100%',
    padding: '11px 14px',
    border: `1.5px solid ${THEME.border}`,
    borderRadius: 10,
    fontSize: 14,
    outline: 'none',
    boxSizing: 'border-box',
    fontFamily: 'inherit',
    color: THEME.textMain,
    background: '#fff',
  };
  const labelSt = {
    fontSize: 12,
    fontWeight: 600,
    color: '#374151',
    display: 'block',
    marginBottom: 6,
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15,23,42,0.55)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: 18,
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="extend-modal-title"
        style={{
          background: '#fff',
          borderRadius: 16,
          padding: 28,
          width: '100%',
          maxWidth: 440,
          maxHeight: '92vh',
          overflowY: 'auto',
          boxShadow: '0 24px 64px rgba(0,0,0,0.35)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 18,
          }}
        >
          <h3
            id="extend-modal-title"
            style={{ margin: 0, color: THEME.textMain, fontSize: 17, fontWeight: 800 }}
          >
            {t('Extend Stay')} — {booking.guest_name}
          </h3>
          <button
            onClick={onClose}
            disabled={saving}
            aria-label={t('Close')}
            style={{
              background: THEME.bgApp,
              border: 'none',
              width: 32,
              height: 32,
              borderRadius: '50%',
              fontSize: 18,
              cursor: saving ? 'not-allowed' : 'pointer',
              color: THEME.textMuted,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: saving ? 0.5 : 1,
            }}
          >
            <MdClose />
          </button>
        </div>

        <div
          style={{
            background: THEME.bgApp,
            borderRadius: 10,
            padding: '12px 16px',
            marginBottom: 18,
            fontSize: 13,
            color: '#374151',
            border: `1px solid ${THEME.border}`,
          }}
        >
          {t('Current checkout:')} <strong>{booking.check_out_date}</strong> ·{' '}
          {currentNights} {t('night(s)')} · {formatMoney(booking.room_charge)}
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelSt} htmlFor="extend-nights">
            {t('Extra Nights to Add *')}
          </label>
          <input
            id="extend-nights"
            ref={firstInputRef}
            type="number"
            min="1"
            value={nights}
            onChange={(e) => setNights(e.target.value)}
            style={inputSt}
          />
        </div>

        {extra > 0 && (
          <div
            style={{
              background: THEME.primaryLight,
              border: `1px solid ${THEME.primaryBdr}`,
              borderRadius: 10,
              padding: '12px 14px',
              marginBottom: 16,
              fontSize: 13,
              color: THEME.primary,
              lineHeight: 1.55,
            }}
          >
            <div>
              {t('Additional charge:')} <strong>{formatMoney(additional)}</strong>
            </div>
            <div>
              {t('New total:')} <strong>{formatMoney(newTotal)}</strong>
            </div>
            {paid > 0 && (
              <div>
                {t('Paying now:')} <strong>{formatMoney(paid)}</strong>
                {balance > 0 && (
                  <>
                    {' · '}
                    {t('Balance after:')} <strong>{formatMoney(balance)}</strong>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        <div style={{ height: 1, background: THEME.border, margin: '4px 0 16px' }} />

        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: THEME.textMuted,
            marginBottom: 10,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          {t('Payment (optional)')}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 18 }}>
          <div>
            <label style={labelSt} htmlFor="extend-paid">
              {t('Amount Paid ($)')}
            </label>
            <input
              id="extend-paid"
              type="number"
              min="0"
              step="0.01"
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
              placeholder="0.00"
              style={inputSt}
            />
          </div>
          <div>
            <label style={labelSt} htmlFor="extend-method">
              {t('Method')}
            </label>
            <select
              id="extend-method"
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              style={inputSt}
            >
              {['Cash', 'Card', 'Mobile Money', 'Bank Transfer'].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={save}
            disabled={saving || extra < 1}
            style={{
              ...buttonBase,
              flex: 1,
              padding: 12,
              background: saving || extra < 1 ? THEME.textLight : THEME.primary,
              color: '#fff',
              fontSize: 14,
              fontWeight: 700,
              cursor: saving || extra < 1 ? 'not-allowed' : 'pointer',
              boxShadow:
                saving || extra < 1
                  ? 'none'
                  : '0 4px 12px rgba(15, 118, 110, 0.22)',
            }}
          >
            {saving ? t('Saving…') : t('Confirm Extension')}
          </button>
          <button
            onClick={onClose}
            disabled={saving}
            style={{
              ...buttonBase,
              padding: '12px 20px',
              background: THEME.bgApp,
              border: `1px solid ${THEME.border}`,
              color: '#374151',
              opacity: saving ? 0.5 : 1,
            }}
          >
            {t('Cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

export default function FrontDesk() {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [rooms, setRooms] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [extendModal, setExtendModal] = useState(null);

  const abortRef = useRef(null);
  const mountedRef = useRef(true);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else setLoading(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const [rRes, bRes] = await Promise.allSettled([
        axios.get(`${API}/rooms`, { signal: controller.signal }),
        axios.get(`${API}/bookings?status=checked_in`, {
          signal: controller.signal,
        }),
      ]);

      if (!mountedRef.current) return;

      if (rRes.status === 'fulfilled') {
        setRooms(Array.isArray(rRes.value.data) ? rRes.value.data : []);
      } else if (
        rRes.reason?.name !== 'CanceledError' &&
        rRes.reason?.code !== 'ERR_CANCELED'
      ) {
        toast.error(t('Failed to load rooms'));
      }

      if (bRes.status === 'fulfilled') {
        setBookings(Array.isArray(bRes.value.data) ? bRes.value.data : []);
      } else if (
        bRes.reason?.name !== 'CanceledError' &&
        bRes.reason?.code !== 'ERR_CANCELED'
      ) {
        toast.error(t('Failed to load bookings'));
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [t]);

  useEffect(() => {
    mountedRef.current = true;
    load();
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, [load]);

  /* --------------------------- Derived state ----------------------------- */

  const roomBookingMap = useMemo(() => {
    const map = {};
    for (const b of bookings) {
      if (map[b.room_id] && process.env.NODE_ENV !== 'production') {
        // eslint-disable-next-line no-console
        console.warn(
          `[FrontDesk] Multiple active bookings for room ${b.room_id}; using latest`
        );
      }
      map[b.room_id] = b;
    }
    return map;
  }, [bookings]);

  const counts = useMemo(() => {
    let available = 0;
    let occupied = 0;
    let maintenance = 0;
    for (const r of rooms) {
      if (r.status === 'available') available += 1;
      else if (r.status === 'occupied') occupied += 1;
      else if (r.status === 'maintenance') maintenance += 1;
    }
    return {
      total: rooms.length,
      available,
      occupied,
      maintenance,
    };
  }, [rooms]);

  const filtered = useMemo(
    () => (filter === 'all' ? rooms : rooms.filter((r) => r.status === filter)),
    [rooms, filter]
  );

  /* ----------------------------- Actions -------------------------------- */

  const handleRoomClick = useCallback(
    (room) => {
      const booking = roomBookingMap[room.id];
      if (room.status === 'occupied' && booking) {
        navigate(`/lodge/bill/${booking.id}`);
      } else if (room.status === 'available') {
        navigate(`/lodge/check-in?roomId=${room.id}`);
      }
    },
    [roomBookingMap, navigate]
  );

  const openBill = useCallback(
    (booking) => navigate(`/lodge/bill/${booking.id}`),
    [navigate]
  );
  const openExtend = useCallback((booking) => setExtendModal(booking), []);
  const openCheckout = useCallback(
    (booking) => navigate(`/lodge/check-out/${booking.id}`),
    [navigate]
  );

  const isFilteredEmpty = !loading && filtered.length === 0 && rooms.length > 0;
  const isCompletelyEmpty = !loading && rooms.length === 0;

  /* ------------------------------ Render -------------------------------- */

  return (
    <div
      style={{
        padding: '28px 32px',
        background: THEME.bgApp,
        minHeight: '100vh',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      <div style={{ maxWidth: 1400, margin: '0 auto' }}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            marginBottom: 24,
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h2
              style={{
                margin: 0,
                fontSize: 24,
                fontWeight: 800,
                color: THEME.textMain,
                letterSpacing: '-0.02em',
              }}
            >
              {t('Front Desk')}
            </h2>
            <div
              style={{
                fontSize: 13.5,
                color: THEME.textMuted,
                marginTop: 4,
                fontWeight: 500,
              }}
              aria-live="polite"
            >
              {counts.available} {t('available')} · {counts.occupied}{' '}
              {t('occupied')} · {counts.maintenance} {t('maintenance')}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={() => load({ silent: true })}
              disabled={loading || refreshing}
              style={{
                ...buttonBase,
                background: '#fff',
                border: `1px solid ${THEME.border}`,
                color: THEME.textMain,
                opacity: loading || refreshing ? 0.6 : 1,
              }}
            >
              <MdRefresh size={18} />
              {refreshing ? t('Refreshing…') : t('Refresh')}
            </button>
            <button
              onClick={() => navigate('/lodge/check-in')}
              style={{
                ...buttonBase,
                background: THEME.primary,
                color: '#fff',
                fontWeight: 700,
                boxShadow: '0 4px 12px rgba(15,118,110,0.22)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-1px)';
                e.currentTarget.style.boxShadow =
                  '0 6px 16px rgba(15,118,110,0.3)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'none';
                e.currentTarget.style.boxShadow =
                  '0 4px 12px rgba(15,118,110,0.22)';
              }}
            >
              <MdAdd size={18} /> {t('Check In Guest')}
            </button>
          </div>
        </div>

        {/* Summary cards */}
        <div
          style={{
            display: 'flex',
            gap: 14,
            marginBottom: 24,
            flexWrap: 'wrap',
          }}
        >
          <StatCard
            icon={<MdHotel />}
            label={t('Total Rooms')}
            value={counts.total}
            color={THEME.textMain}
            active={filter === 'all'}
            onClick={() => setFilter('all')}
          />
          <StatCard
            icon={<MdCheckCircle />}
            label={t('Available')}
            value={counts.available}
            color={THEME.success}
            active={filter === 'available'}
            onClick={() =>
              setFilter((f) => (f === 'available' ? 'all' : 'available'))
            }
          />
          <StatCard
            icon={<MdPeople />}
            label={t('Occupied')}
            value={counts.occupied}
            color={THEME.danger}
            active={filter === 'occupied'}
            onClick={() =>
              setFilter((f) => (f === 'occupied' ? 'all' : 'occupied'))
            }
          />
          <StatCard
            icon={<MdWarning />}
            label={t('Maintenance')}
            value={counts.maintenance}
            color={THEME.textMuted}
            active={filter === 'maintenance'}
            onClick={() =>
              setFilter((f) => (f === 'maintenance' ? 'all' : 'maintenance'))
            }
          />
        </div>

        {/* Filter tabs */}
        <FilterTabs value={filter} onChange={setFilter} counts={counts} t={t} />

        {/* Loading */}
        {loading && (
          <div
            style={{
              ...cardStyle,
              padding: 60,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              color: THEME.textMuted,
            }}
            role="status"
            aria-live="polite"
          >
            <div
              style={{
                width: 20,
                height: 20,
                border: `3px solid ${THEME.border}`,
                borderTopColor: THEME.primary,
                borderRadius: '50%',
                animation: 'spin 0.7s linear infinite',
              }}
            />
            <span style={{ fontWeight: 500, fontSize: 14 }}>
              {t('Loading rooms…')}
            </span>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        )}

        {/* Completely empty */}
        {isCompletelyEmpty && (
          <div
            style={{
              padding: 60,
              textAlign: 'center',
              color: THEME.textMuted,
              background: '#fff',
              borderRadius: 16,
              border: `1px dashed ${THEME.border}`,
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
                margin: '0 auto 16px',
              }}
            >
              <MdHotel style={{ fontSize: 44, color: THEME.textLight }} />
            </div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 700,
                color: THEME.textMain,
                marginBottom: 6,
              }}
            >
              {t('No rooms set up yet')}
            </div>
            <div style={{ fontSize: 13.5, marginBottom: 20 }}>
              {t('Get started by adding your first room type.')}
            </div>
            <button
              onClick={() => navigate('/setup/room-types')}
              style={{
                ...buttonBase,
                background: THEME.primary,
                color: '#fff',
                fontWeight: 700,
              }}
            >
              {t('Set Up Rooms')}
            </button>
          </div>
        )}

        {/* Filtered empty */}
        {isFilteredEmpty && (
          <div
            style={{
              padding: 50,
              textAlign: 'center',
              color: THEME.textMuted,
              background: '#fff',
              borderRadius: 16,
              border: `1px dashed ${THEME.border}`,
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 700, color: THEME.textMain }}>
              {t('No rooms match this filter')}
            </div>
            <div style={{ fontSize: 13, marginTop: 6 }}>
              {t('Try a different filter to see rooms.')}
            </div>
            <button
              onClick={() => setFilter('all')}
              style={{
                ...buttonBase,
                background: THEME.bgApp,
                color: THEME.textMain,
                marginTop: 16,
                border: `1px solid ${THEME.border}`,
              }}
            >
              {t('Clear filter')}
            </button>
          </div>
        )}

        {/* Room grid */}
        {!loading && filtered.length > 0 && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
              gap: 16,
            }}
          >
            {filtered.map((room) => (
              <RoomCard
                key={room.id}
                room={room}
                booking={roomBookingMap[room.id]}
                onOpen={handleRoomClick}
                onBill={openBill}
                onExtend={openExtend}
                onCheckout={openCheckout}
                t={t}
              />
            ))}
          </div>
        )}
      </div>

      {/* Extend modal */}
      {extendModal && (
        <ExtendModal
          booking={extendModal}
          onDone={() => {
            setExtendModal(null);
            load({ silent: true });
          }}
          onClose={() => setExtendModal(null)}
        />
      )}
    </div>
  );
}