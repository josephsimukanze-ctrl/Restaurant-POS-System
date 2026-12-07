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
  MdSearch,
  MdSchedule,
} from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';

// Change this one line to switch the currency shown on this page (e.g. 'K')
const CURRENCY = '$';

const REFRESH_MS = 60000;

/* -------------------------------------------------------------------------- */
/*              Theme: one teal accent + neutral slate, red for alerts        */
/* -------------------------------------------------------------------------- */

const THEME = {
  primary:      '#0F766E',
  primaryDk:    '#115E59',
  primaryLight: '#F0FDFA',
  primarySoft:  '#99F6E4',
  primaryBdr:   '#A7F3D0',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  bgRow:        '#F8FAFC',
  border:       '#E2E8F0',
  slate:        '#CBD5E1',
  danger:       '#DC2626',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
  warning:      '#B45309',
  warningLight: '#FFFBEB',
  warningBdr:   '#FDE68A',
};

const STATUS = {
  available: {
    bg: THEME.primaryLight,
    border: THEME.primarySoft,
    accent: THEME.primary,
    color: THEME.primary,
    label: 'Available',
    pillBg: '#fff',
    pillColor: THEME.primary,
  },
  occupied: {
    bg: '#fff',
    border: THEME.slate,
    accent: THEME.textMain,
    color: THEME.textMain,
    label: 'Occupied',
    pillBg: THEME.textMain,
    pillColor: '#fff',
  },
  maintenance: {
    bg: THEME.bgApp,
    border: THEME.slate,
    accent: THEME.textLight,
    color: THEME.textMuted,
    label: 'Maintenance',
    pillBg: THEME.slate,
    pillColor: '#334155',
  },
};
const STATUS_OTHER = {
  bg: THEME.bgRow,
  border: THEME.border,
  accent: THEME.textLight,
  color: THEME.textMuted,
  pillBg: THEME.slate,
  pillColor: '#334155',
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
const formatMoney = (v) => `${CURRENCY}${parseMoney(v).toFixed(2)}`;

// Booking dates are plain calendar dates ("YYYY-MM-DD"); compare them as such.
const keyOf = (v) => (v ? String(v).slice(0, 10) : '');
const utcMs = (k) => Date.parse(`${k}T00:00:00Z`);
const keyDiff = (a, b) => {
  const x = utcMs(a);
  const y = utcMs(b);
  return Number.isNaN(x) || Number.isNaN(y) ? 0 : Math.round((y - x) / 86400000);
};
const addKeyDays = (k, n) => new Date(utcMs(k) + n * 86400000).toISOString().slice(0, 10);
const fmtKey = (k) => {
  const d = new Date(utcMs(k));
  return Number.isNaN(d.getTime())
    ? k || '—'
    : d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' });
};

const natural = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true });
const floorLabel = (f) =>
  f === 0 || f === '0' ? 'Ground floor' : f === null || f === undefined || f === '' ? 'Floor —' : `Floor ${f}`;

/** Everything the UI needs to know about a guest's stay. */
function stayInfo(booking, todayKey) {
  const inKey = keyOf(booking.check_in_date);
  const outKey = keyOf(booking.check_out_date);
  const nights =
    Number(booking.num_nights) > 0 ? Number(booking.num_nights) : Math.max(1, keyDiff(inKey, outKey));
  const overdueDays = Math.max(0, keyDiff(outKey, todayKey));
  const day = Math.min(nights, Math.max(1, keyDiff(inKey, todayKey) + 1));
  return {
    inKey,
    outKey,
    nights,
    day,
    overdueDays,
    isOverdue: overdueDays > 0,
    dueToday: outKey === todayKey,
    pct: overdueDays > 0 ? 100 : Math.min(100, (day / nights) * 100),
  };
}

/* -------------------------------------------------------------------------- */
/*                             Shared UI styles                               */
/* -------------------------------------------------------------------------- */

const cardStyle = {
  background: '#fff',
  borderRadius: 16,
  padding: '20px 22px',
  border: `1px solid ${THEME.border}`,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  minWidth: 0,
};

const sectionTitle = {
  margin: 0,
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

const controlStyle = {
  height: 40,
  boxSizing: 'border-box',
  padding: '0 14px',
  border: `1.5px solid ${THEME.border}`,
  borderRadius: 10,
  fontSize: 13.5,
  outline: 'none',
  background: '#fff',
  color: THEME.textMain,
  fontFamily: 'inherit',
};

/* -------------------------------------------------------------------------- */
/*                               Small pieces                                 */
/* -------------------------------------------------------------------------- */

function StatCard({ icon, label, value, color, onClick, active, tone }) {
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
        boxShadow: (hov && interactive) || active ? '0 10px 25px -5px rgba(0,0,0,0.08)' : '0 1px 3px rgba(0,0,0,0.04)',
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
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: color }} />
      <div
        style={{
          width: 38,
          height: 38,
          borderRadius: 10,
          background: tone === 'danger' ? THEME.dangerLight : tone === 'warning' ? THEME.warningLight : THEME.bgApp,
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
        <div style={{ fontSize: 22, fontWeight: 800, color: THEME.textMain, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>
          {value}
        </div>
        <div style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 500, marginTop: 2 }}>{label}</div>
      </div>
    </div>
  );
}

/** Segmented bar: occupied (teal) · available (light teal) · maintenance (slate). */
function OccupancyBar({ occupied, available, maintenance, height = 10 }) {
  const total = occupied + available + maintenance;
  const seg = (n, bg) => (n > 0 ? { width: `${(n / total) * 100}%`, background: bg } : null);
  const parts = [
    seg(occupied, THEME.primary),
    seg(available, THEME.primarySoft),
    seg(maintenance, THEME.slate),
  ].filter(Boolean);
  return (
    <div style={{ display: 'flex', height, borderRadius: height, overflow: 'hidden', background: THEME.bgApp, gap: 2 }}>
      {total > 0 && parts.map((p, i) => <div key={i} style={{ ...p, height: '100%' }} />)}
    </div>
  );
}

function FilterTabs({ value, onChange, counts, t }) {
  const tabs = [
    ['all', t('All'), counts.total],
    ['available', t('Available'), counts.available],
    ['occupied', t('Occupied'), counts.occupied],
    ['due', t('Due out'), counts.due],
    ['maintenance', t('Maintenance'), counts.maintenance],
  ];

  return (
    <div
      role="tablist"
      style={{ display: 'flex', gap: 4, marginBottom: 20, borderBottom: `1px solid ${THEME.border}`, flexWrap: 'wrap' }}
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
              borderBottom: isActive ? `3px solid ${THEME.primary}` : '3px solid transparent',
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

function RoomAction({ label, icon, onClick, primary }) {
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
        background: primary ? (hov ? THEME.primaryDk : THEME.primary) : hov ? THEME.bgApp : '#fff',
        border: primary ? 'none' : `1px solid ${THEME.border}`,
        borderRadius: 8,
        fontSize: 11.5,
        fontWeight: 700,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        color: primary ? '#fff' : THEME.textMain,
        transition: 'background 0.15s',
        fontFamily: 'inherit',
      }}
    >
      {icon} {label}
    </button>
  );
}

function RoomCard({ room, booking, todayKey, onOpen, onBill, onExtend, onCheckout, t }) {
  const [hov, setHov] = useState(false);
  const base = STATUS[room.status] || {
    ...STATUS_OTHER,
    label: room.status ? String(room.status).replace(/_/g, ' ') : 'Unknown',
  };
  const stay = booking ? stayInfo(booking, todayKey) : null;
  const overdue = Boolean(stay && stay.isOverdue);
  const isClickable = room.status !== 'maintenance';

  const st = overdue
    ? { ...base, bg: THEME.dangerLight, border: THEME.dangerBdr, accent: THEME.danger }
    : base;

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
        backgroundImage:
          room.status === 'maintenance'
            ? 'repeating-linear-gradient(45deg, transparent, transparent 8px, rgba(148,163,184,0.14) 8px, rgba(148,163,184,0.14) 16px)'
            : 'none',
        border: `1.5px solid ${st.border}`,
        borderRadius: 14,
        padding: '18px 18px 16px',
        cursor: isClickable ? 'pointer' : 'default',
        transform: hov && isClickable ? 'translateY(-2px)' : 'none',
        boxShadow: hov && isClickable ? '0 8px 20px rgba(0,0,0,0.08)' : '0 1px 2px rgba(0,0,0,0.03)',
        transition: 'all 0.15s ease',
        position: 'relative',
        overflow: 'hidden',
        minWidth: 0,
      }}
    >
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: st.accent }} />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8, gap: 8 }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: THEME.textMain, letterSpacing: '-0.01em' }}>
          {t('Room')} {room.number}
        </div>
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            color: st.pillColor,
            background: st.pillBg,
            border: room.status === 'available' ? `1px solid ${THEME.primarySoft}` : 'none',
            padding: '3px 9px',
            borderRadius: 20,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
          }}
        >
          {st.label}
        </span>
      </div>

      <div style={{ fontSize: 12.5, color: THEME.textMuted, marginBottom: 4, fontWeight: 500 }}>
        {room.type_name || t('No type')} · {floorLabel(room.floor)}
      </div>

      {Number(room.rate_per_night) > 0 && (
        <div style={{ fontSize: 13, fontWeight: 700, color: st.color === THEME.textMuted ? THEME.textMuted : THEME.textMain }}>
          {formatMoney(room.rate_per_night)}
          <span style={{ fontWeight: 500, color: THEME.textMuted }}>{t('/night')}</span>
        </div>
      )}

      {booking && stay && (
        <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${overdue ? THEME.dangerBdr : THEME.border}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: THEME.textMain, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
              {booking.guest_name}
            </div>
            {overdue && (
              <span
                aria-label="Overdue"
                style={{ fontSize: 10, fontWeight: 800, background: THEME.danger, color: '#fff', padding: '2px 6px', borderRadius: 6, letterSpacing: '0.03em' }}
              >
                OVERDUE
              </span>
            )}
            {!overdue && stay.dueToday && (
              <span
                style={{ fontSize: 10, fontWeight: 800, background: THEME.warningLight, color: THEME.warning, border: `1px solid ${THEME.warningBdr}`, padding: '1px 6px', borderRadius: 6, letterSpacing: '0.03em' }}
              >
                {t('DUE TODAY')}
              </span>
            )}
          </div>

          <div style={{ fontSize: 12, color: overdue ? THEME.danger : THEME.textMuted, marginTop: 4, fontWeight: overdue ? 700 : 500 }}>
            {overdue
              ? `⚠ ${t('Overdue by')} ${stay.overdueDays} ${stay.overdueDays === 1 ? t('day') : t('days')} · ${t('Out:')} ${fmtKey(stay.outKey)}`
              : `${t('Day')} ${stay.day} ${t('of')} ${stay.nights} · ${t('Out:')} ${fmtKey(stay.outKey)}`}
          </div>

          {/* Stay progress */}
          <div style={{ height: 4, borderRadius: 2, background: overdue ? THEME.dangerBdr : THEME.border, marginTop: 8, overflow: 'hidden' }}>
            <div style={{ width: `${stay.pct}%`, height: '100%', background: overdue ? THEME.danger : THEME.primary, borderRadius: 2 }} />
          </div>

          <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
            <RoomAction
              label={t('Bill')}
              icon={<MdReceipt size={13} />}
              onClick={(e) => {
                e.stopPropagation();
                onBill(booking);
              }}
            />
            <RoomAction
              label={t('Extend')}
              icon={<MdDateRange size={13} />}
              onClick={(e) => {
                e.stopPropagation();
                onExtend(booking);
              }}
            />
            <RoomAction
              label={t('Out')}
              icon={<MdLogout size={13} />}
              primary={stay.dueToday || overdue}
              onClick={(e) => {
                e.stopPropagation();
                onCheckout(booking);
              }}
            />
          </div>
        </div>
      )}

      {room.status === 'occupied' && !booking && (
        <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${THEME.border}`, fontSize: 12, color: THEME.textMuted }}>
          {t('Guest details unavailable')}
        </div>
      )}

      {room.status === 'available' && (
        <div style={{ marginTop: 14, textAlign: 'center', fontSize: 12.5, color: THEME.primary, fontWeight: 700 }}>
          {t('Click to check in')}
        </div>
      )}

      {room.status === 'maintenance' && (
        <div style={{ marginTop: 14, textAlign: 'center', fontSize: 12.5, color: THEME.textMuted, fontWeight: 600 }}>
          {t('Not available')}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Extend modal                                  */
/* -------------------------------------------------------------------------- */

function ExtendModal({ booking, roomLabel, onDone, onClose }) {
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
  const overpaid = additional > 0 && paid > additional + 0.004;
  const currentOut = keyOf(booking.check_out_date);
  const newOut = extra > 0 ? addKeyDays(currentOut, extra) : currentOut;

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

  const save = async (e) => {
    if (e) e.preventDefault();
    if (extra < 1) {
      toast.error(t('Add at least 1 night'));
      return;
    }
    setSaving(true);
    let extended = false;
    try {
      await axios.patch(`${API}/bookings/${booking.id}/extend`, { extra_nights: extra });
      extended = true;
      if (paid > 0) {
        await axios.post(`${API}/payments`, {
          booking_id: booking.id,
          amount: paid,
          method: payMethod,
          notes: 'Extension payment',
        });
      }
      toast.success(`${t('Stay extended by')} ${extra} ${t('night(s)')}`);
      onDone();
    } catch (err) {
      if (extended) {
        // The extension went through; only the payment failed
        toast.warning(t('Stay extended, but the payment was not recorded. Add it from the bill.'));
        onDone();
      } else {
        toast.error(err.response?.data?.error || t('Failed to extend stay'));
      }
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
  const labelSt = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 6 };
  const disabled = saving || extra < 1;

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
      <form
        onSubmit={save}
        role="dialog"
        aria-modal="true"
        aria-labelledby="extend-modal-title"
        style={{
          background: '#fff',
          borderRadius: 16,
          padding: 28,
          width: '100%',
          maxWidth: 450,
          maxHeight: '92vh',
          overflowY: 'auto',
          boxShadow: '0 24px 64px rgba(0,0,0,0.35)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <h3 id="extend-modal-title" style={{ margin: 0, color: THEME.textMain, fontSize: 17, fontWeight: 800 }}>
              {t('Extend Stay')}
            </h3>
            <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 2 }}>
              {roomLabel ? `${roomLabel} · ` : ''}{booking.guest_name}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t('Close')}
            style={{ background: THEME.bgApp, border: 'none', width: 32, height: 32, borderRadius: '50%', fontSize: 18, cursor: saving ? 'not-allowed' : 'pointer', color: THEME.textMuted, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: saving ? 0.5 : 1, flexShrink: 0 }}
          >
            <MdClose />
          </button>
        </div>

        <div style={{ background: THEME.bgRow, borderRadius: 10, padding: '12px 16px', marginBottom: 18, fontSize: 13, color: '#374151', border: `1px solid ${THEME.border}` }}>
          {t('Current checkout:')} <strong>{fmtKey(currentOut)}</strong> · {currentNights} {t('night(s)')} · {formatMoney(booking.room_charge)}
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelSt} htmlFor="extend-nights">{t('Extra Nights to Add *')}</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              id="extend-nights"
              ref={firstInputRef}
              type="number"
              min="1"
              value={nights}
              onChange={(e) => setNights(e.target.value)}
              style={inputSt}
            />
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setNights(String(n))}
                style={{
                  ...buttonBase,
                  padding: '0 14px',
                  background: extra === n ? THEME.primaryLight : '#fff',
                  color: extra === n ? THEME.primary : THEME.textMuted,
                  border: `1.5px solid ${extra === n ? THEME.primary : THEME.border}`,
                  fontWeight: 700,
                }}
              >
                +{n}
              </button>
            ))}
          </div>
        </div>

        {extra > 0 && (
          <div style={{ background: THEME.primaryLight, border: `1px solid ${THEME.primaryBdr}`, borderRadius: 10, padding: '12px 14px', marginBottom: 16, fontSize: 13, color: THEME.primary, lineHeight: 1.6 }}>
            <div>{t('New checkout:')} <strong>{fmtKey(newOut)}</strong></div>
            <div>{t('Additional charge:')} <strong>{formatMoney(additional)}</strong></div>
            <div>{t('New total:')} <strong>{formatMoney(newTotal)}</strong></div>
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

        <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textMuted, marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {t('Payment (optional)')}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: overpaid ? 8 : 18 }}>
          <div>
            <label style={labelSt} htmlFor="extend-paid">{t('Amount Paid')} ({CURRENCY})</label>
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
            <label style={labelSt} htmlFor="extend-method">{t('Method')}</label>
            <select id="extend-method" value={payMethod} onChange={(e) => setPayMethod(e.target.value)} style={inputSt}>
              {['Cash', 'Card', 'Mobile Money', 'Bank Transfer'].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
        </div>

        {overpaid && (
          <div style={{ marginBottom: 18, fontSize: 12, color: THEME.warning, background: THEME.warningLight, border: `1px solid ${THEME.warningBdr}`, borderRadius: 8, padding: '6px 10px' }}>
            {t('This is more than the additional charge')} ({formatMoney(additional)}).
          </div>
        )}

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="submit"
            disabled={disabled}
            style={{
              ...buttonBase,
              flex: 1,
              padding: 12,
              background: disabled ? THEME.textLight : THEME.primary,
              color: '#fff',
              fontSize: 14,
              fontWeight: 700,
              cursor: disabled ? 'not-allowed' : 'pointer',
              boxShadow: disabled ? 'none' : '0 4px 12px rgba(15, 118, 110, 0.22)',
            }}
          >
            {saving ? t('Saving…') : t('Confirm Extension')}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            style={{ ...buttonBase, padding: '12px 20px', background: THEME.bgApp, border: `1px solid ${THEME.border}`, color: '#374151', opacity: saving ? 0.5 : 1 }}
          >
            {t('Cancel')}
          </button>
        </div>
      </form>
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
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [floorFilter, setFloorFilter] = useState('');
  const [groupByFloor, setGroupByFloor] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [bookingsFailed, setBookingsFailed] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [extendModal, setExtendModal] = useState(null);
  const [showAllDepartures, setShowAllDepartures] = useState(false);

  const abortRef = useRef(null);
  const mountedRef = useRef(true);
  const tRef = useRef(t);
  tRef.current = t;

  const todayKey = toLocalISODate(new Date());

  const load = useCallback(async ({ silent = false, quiet = false } = {}) => {
    if (silent) setRefreshing(true);
    else setLoading(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const isCancel = (reason) => reason?.name === 'CanceledError' || reason?.code === 'ERR_CANCELED';

    try {
      const [rRes, bRes] = await Promise.allSettled([
        axios.get(`${API}/rooms`, { signal: controller.signal }),
        axios.get(`${API}/bookings?status=checked_in`, { signal: controller.signal }),
      ]);

      if (!mountedRef.current || controller.signal.aborted) return;

      if (rRes.status === 'fulfilled') {
        setRooms(Array.isArray(rRes.value.data) ? rRes.value.data : []);
      } else if (!isCancel(rRes.reason) && !quiet) {
        toast.error(tRef.current('Failed to load rooms'));
      }

      if (bRes.status === 'fulfilled') {
        setBookings(Array.isArray(bRes.value.data) ? bRes.value.data : []);
        setBookingsFailed(false);
      } else if (!isCancel(bRes.reason)) {
        setBookingsFailed(true);
        if (!quiet) toast.error(tRef.current('Failed to load bookings'));
      }

      if (rRes.status === 'fulfilled' || bRes.status === 'fulfilled') setUpdatedAt(new Date());
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    load();

    // Keep the board fresh without anyone pressing Refresh
    const timer = setInterval(() => {
      if (!document.hidden) load({ silent: true, quiet: true });
    }, REFRESH_MS);
    const onVisible = () => {
      if (!document.hidden) load({ silent: true, quiet: true });
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      mountedRef.current = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      abortRef.current?.abort();
    };
  }, [load]);

  /* --------------------------- Derived state ----------------------------- */

  const roomBookingMap = useMemo(() => {
    const map = {};
    for (const b of bookings) {
      if (map[b.room_id] && process.env.NODE_ENV !== 'production') {
        // eslint-disable-next-line no-console
        console.warn(`[FrontDesk] Multiple active bookings for room ${b.room_id}; using latest`);
      }
      map[b.room_id] = b;
    }
    return map;
  }, [bookings]);

  const roomById = useMemo(() => {
    const map = {};
    rooms.forEach((r) => { map[r.id] = r; });
    return map;
  }, [rooms]);

  const counts = useMemo(() => {
    let available = 0;
    let occupied = 0;
    let maintenance = 0;
    let due = 0;
    let overdue = 0;
    let dueToday = 0;
    for (const r of rooms) {
      if (r.status === 'available') available += 1;
      else if (r.status === 'occupied') occupied += 1;
      else if (r.status === 'maintenance') maintenance += 1;
      const b = roomBookingMap[r.id];
      if (b) {
        const s = stayInfo(b, todayKey);
        if (s.isOverdue) { overdue += 1; due += 1; }
        else if (s.dueToday) { dueToday += 1; due += 1; }
      }
    }
    return { total: rooms.length, available, occupied, maintenance, due, overdue, dueToday };
  }, [rooms, roomBookingMap, todayKey]);

  const sellable = counts.total - counts.maintenance;
  const occupancyPct = sellable > 0 ? (counts.occupied / sellable) * 100 : 0;

  const roomTypes = useMemo(
    () => Array.from(new Set(rooms.map((r) => r.type_name).filter(Boolean))).sort(natural),
    [rooms]
  );
  const floors = useMemo(() => {
    const set = new Set(rooms.map((r) => (r.floor === null || r.floor === undefined ? '' : String(r.floor))));
    return Array.from(set).sort(natural);
  }, [rooms]);

  const floorStats = useMemo(() => {
    const map = {};
    rooms.forEach((r) => {
      const k = r.floor === null || r.floor === undefined ? '' : String(r.floor);
      if (!map[k]) map[k] = { key: k, available: 0, occupied: 0, maintenance: 0 };
      if (map[k][r.status] !== undefined) map[k][r.status] += 1;
    });
    return Object.values(map).sort((a, b) => natural(a.key, b.key));
  }, [rooms]);

  // Guests who should leave today or already should have
  const departures = useMemo(() => {
    return bookings
      .map((b) => ({ booking: b, stay: stayInfo(b, todayKey), room: roomById[b.room_id] }))
      .filter((d) => d.stay.isOverdue || d.stay.dueToday)
      .sort((a, b) => b.stay.overdueDays - a.stay.overdueDays || natural(a.room?.number, b.room?.number));
  }, [bookings, todayKey, roomById]);

  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => {
    return rooms
      .filter((r) => {
        if (filter === 'due') {
          const b = roomBookingMap[r.id];
          if (!b) return false;
          const s = stayInfo(b, todayKey);
          if (!s.isOverdue && !s.dueToday) return false;
        } else if (filter !== 'all' && r.status !== filter) {
          return false;
        }
        if (typeFilter && r.type_name !== typeFilter) return false;
        if (floorFilter !== '' && String(r.floor ?? '') !== floorFilter) return false;
        if (q) {
          const b = roomBookingMap[r.id];
          const hay = [r.number, r.type_name, b?.guest_name].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => natural(a.floor, b.floor) || natural(a.number, b.number));
  }, [rooms, filter, typeFilter, floorFilter, q, roomBookingMap, todayKey]);

  const grouped = useMemo(() => {
    const map = new Map();
    filtered.forEach((r) => {
      const k = r.floor === null || r.floor === undefined ? '' : String(r.floor);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    });
    return Array.from(map.entries());
  }, [filtered]);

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

  const openBill = useCallback((booking) => navigate(`/lodge/bill/${booking.id}`), [navigate]);
  const openExtend = useCallback((booking) => setExtendModal(booking), []);
  const openCheckout = useCallback((booking) => navigate(`/lodge/check-out/${booking.id}`), [navigate]);

  const isFilteredEmpty = !loading && filtered.length === 0 && rooms.length > 0;
  const isCompletelyEmpty = !loading && rooms.length === 0;
  const hasActiveFilters = filter !== 'all' || Boolean(q) || Boolean(typeFilter) || floorFilter !== '';
  const clearFilters = () => {
    setFilter('all');
    setSearch('');
    setTypeFilter('');
    setFloorFilter('');
  };

  const showGroups = groupByFloor && grouped.length > 1;
  const visibleDepartures = showAllDepartures ? departures : departures.slice(0, 5);

  const renderCard = (room) => (
    <RoomCard
      key={room.id}
      room={room}
      booking={roomBookingMap[room.id]}
      todayKey={todayKey}
      onOpen={handleRoomClick}
      onBill={openBill}
      onExtend={openExtend}
      onCheckout={openCheckout}
      t={t}
    />
  );
  const gridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 16 };

  /* ------------------------------ Render -------------------------------- */

  return (
    <div style={{ padding: '28px 32px', background: THEME.bgApp, minHeight: '100vh', fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      <div style={{ maxWidth: 1400, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain, letterSpacing: '-0.02em' }}>
              {t('Front Desk')}
            </h2>
            <div style={{ fontSize: 13.5, color: THEME.textMuted, marginTop: 4, fontWeight: 500 }} aria-live="polite">
              {counts.available} {t('available')} · {counts.occupied} {t('occupied')} · {counts.maintenance} {t('maintenance')}
              {updatedAt && (
                <span style={{ color: THEME.textLight }}>
                  {' '}· {t('Updated')} {updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={() => load({ silent: true })}
              disabled={loading || refreshing}
              style={{ ...buttonBase, background: '#fff', border: `1.5px solid ${THEME.border}`, color: THEME.textMain, opacity: loading || refreshing ? 0.6 : 1 }}
            >
              <MdRefresh size={18} />
              {refreshing ? t('Refreshing…') : t('Refresh')}
            </button>
            <button
              onClick={() => navigate('/lodge/check-in')}
              style={{ ...buttonBase, background: THEME.primary, color: '#fff', fontWeight: 700, boxShadow: '0 4px 12px rgba(15,118,110,0.22)' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-1px)';
                e.currentTarget.style.boxShadow = '0 6px 16px rgba(15,118,110,0.3)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'none';
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(15,118,110,0.22)';
              }}
            >
              <MdAdd size={18} /> {t('Check In Guest')}
            </button>
          </div>
        </div>

        {/* Summary cards */}
        <div style={{ display: 'flex', gap: 14, marginBottom: 20, flexWrap: 'wrap' }}>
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
            color={THEME.primary}
            active={filter === 'available'}
            onClick={() => setFilter((f) => (f === 'available' ? 'all' : 'available'))}
          />
          <StatCard
            icon={<MdPeople />}
            label={t('Occupied')}
            value={counts.occupied}
            color="#475569"
            active={filter === 'occupied'}
            onClick={() => setFilter((f) => (f === 'occupied' ? 'all' : 'occupied'))}
          />
          <StatCard
            icon={<MdSchedule />}
            label={t('Due out today')}
            value={counts.dueToday}
            color={THEME.warning}
            tone="warning"
            active={filter === 'due'}
            onClick={() => setFilter((f) => (f === 'due' ? 'all' : 'due'))}
          />
          {counts.overdue > 0 && (
            <StatCard
              icon={<MdWarning />}
              label={t('Overdue')}
              value={counts.overdue}
              color={THEME.danger}
              tone="danger"
              active={filter === 'due'}
              onClick={() => setFilter((f) => (f === 'due' ? 'all' : 'due'))}
            />
          )}
          <StatCard
            icon={<MdWarning />}
            label={t('Maintenance')}
            value={counts.maintenance}
            color={THEME.textLight}
            active={filter === 'maintenance'}
            onClick={() => setFilter((f) => (f === 'maintenance' ? 'all' : 'maintenance'))}
          />
        </div>

        {/* Occupancy + departures */}
        {rooms.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: departures.length > 0 ? 'repeat(auto-fit, minmax(340px, 1fr))' : '1fr', gap: 16, marginBottom: 24 }}>
            <div style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                <h3 style={sectionTitle}>
                  <span style={sectionBar} />
                  {t('Occupancy')}
                </h3>
                <div>
                  <span style={{ fontSize: 26, fontWeight: 800, color: THEME.textMain, fontVariantNumeric: 'tabular-nums' }}>
                    {occupancyPct.toFixed(0)}%
                  </span>
                  <span style={{ fontSize: 12.5, color: THEME.textMuted, marginLeft: 8 }}>
                    {counts.occupied} {t('of')} {sellable} {t('rooms in service')}
                  </span>
                </div>
              </div>

              <OccupancyBar occupied={counts.occupied} available={counts.available} maintenance={counts.maintenance} height={12} />

              <div style={{ display: 'flex', gap: 16, marginTop: 10, flexWrap: 'wrap', fontSize: 12, color: THEME.textMuted }}>
                {[
                  [THEME.primary, t('Occupied'), counts.occupied],
                  [THEME.primarySoft, t('Available'), counts.available],
                  [THEME.slate, t('Maintenance'), counts.maintenance],
                ].map(([c, l, n]) => (
                  <span key={l} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 9, height: 9, borderRadius: '50%', background: c }} />
                    {l} <strong style={{ color: THEME.textMain }}>{n}</strong>
                  </span>
                ))}
              </div>

              {floorStats.length > 1 && (
                <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${THEME.border}`, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px 18px' }}>
                  {floorStats.map((f) => {
                    const sell = f.available + f.occupied;
                    return (
                      <div key={f.key}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                          <span style={{ fontWeight: 600, color: THEME.textMain }}>{floorLabel(f.key === '' ? null : f.key)}</span>
                          <span style={{ color: THEME.textMuted }}>
                            {f.occupied}/{sell} {sell > 0 ? `· ${Math.round((f.occupied / sell) * 100)}%` : ''}
                          </span>
                        </div>
                        <OccupancyBar occupied={f.occupied} available={f.available} maintenance={f.maintenance} height={7} />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {departures.length > 0 && (
              <div style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  <h3 style={sectionTitle}>
                    <span style={{ ...sectionBar, background: counts.overdue > 0 ? THEME.danger : THEME.warning }} />
                    {t('Departures')}
                  </h3>
                  <span style={{ fontSize: 12, color: THEME.textMuted }}>
                    {counts.dueToday} {t('today')}{counts.overdue > 0 ? ` · ${counts.overdue} ${t('overdue')}` : ''}
                  </span>
                </div>

                {visibleDepartures.map(({ booking, stay, room }, i) => (
                  <div
                    key={booking.id}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderBottom: i < visibleDepartures.length - 1 ? `1px solid ${THEME.border}` : 'none' }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: THEME.textMain, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {t('Room')} {room?.number ?? booking.room_number ?? '—'} · {booking.guest_name}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: stay.isOverdue ? 700 : 500, color: stay.isOverdue ? THEME.danger : THEME.warning }}>
                        {stay.isOverdue
                          ? `${t('Overdue by')} ${stay.overdueDays} ${stay.overdueDays === 1 ? t('day') : t('days')}`
                          : t('Due out today')}
                      </div>
                    </div>
                    <button
                      onClick={() => openBill(booking)}
                      style={{ ...buttonBase, padding: '6px 10px', fontSize: 12, background: '#fff', border: `1px solid ${THEME.border}`, color: THEME.textMain }}
                    >
                      <MdReceipt size={13} /> {t('Bill')}
                    </button>
                    <button
                      onClick={() => openCheckout(booking)}
                      style={{ ...buttonBase, padding: '6px 10px', fontSize: 12, background: THEME.primary, color: '#fff', fontWeight: 700 }}
                    >
                      <MdLogout size={13} /> {t('Check out')}
                    </button>
                  </div>
                ))}

                {departures.length > 5 && (
                  <button
                    onClick={() => setShowAllDepartures((v) => !v)}
                    style={{ ...buttonBase, marginTop: 10, width: '100%', background: THEME.bgApp, color: THEME.textMain, border: `1px solid ${THEME.border}`, padding: '8px 12px', fontSize: 12.5 }}
                  >
                    {showAllDepartures ? t('Show fewer') : `${t('Show all')} (${departures.length})`}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Search + filters */}
        <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${THEME.border}`, padding: '12px 14px', marginBottom: 16, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
            <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: THEME.textLight, fontSize: 18 }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search room, guest or type…')}
              style={{ ...controlStyle, width: '100%', paddingLeft: 38 }}
            />
          </div>
          {roomTypes.length > 1 && (
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={{ ...controlStyle, minWidth: 150, cursor: 'pointer' }} aria-label={t('Room type')}>
              <option value="">{t('All types')}</option>
              {roomTypes.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          )}
          {floors.length > 1 && (
            <select value={floorFilter} onChange={(e) => setFloorFilter(e.target.value)} style={{ ...controlStyle, minWidth: 140, cursor: 'pointer' }} aria-label={t('Floor')}>
              <option value="">{t('All floors')}</option>
              {floors.map((f) => <option key={f === '' ? 'none' : f} value={f}>{floorLabel(f === '' ? null : f)}</option>)}
            </select>
          )}
          {floors.length > 1 && (
            <button
              onClick={() => setGroupByFloor((v) => !v)}
              style={{
                ...buttonBase,
                height: 40,
                background: groupByFloor ? THEME.primaryLight : '#fff',
                color: groupByFloor ? THEME.primary : THEME.textMuted,
                border: `1.5px solid ${groupByFloor ? THEME.primary : THEME.border}`,
                fontWeight: 700,
              }}
            >
              {t('Group by floor')}
            </button>
          )}
          {hasActiveFilters && (
            <button onClick={clearFilters} style={{ ...buttonBase, height: 40, background: THEME.bgApp, color: THEME.textMain }}>
              {t('Clear filters')}
            </button>
          )}
        </div>

        {/* Filter tabs */}
        <FilterTabs value={filter} onChange={setFilter} counts={counts} t={t} />

        {bookingsFailed && !loading && (
          <div style={{ marginBottom: 16, padding: '10px 14px', background: THEME.warningLight, color: '#92400E', border: `1px solid ${THEME.warningBdr}`, borderRadius: 10, fontSize: 13, fontWeight: 500, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <span>{t("Guest details couldn't be loaded, so occupied rooms may not show who is staying.")}</span>
            <button
              onClick={() => load({ silent: true })}
              style={{ ...buttonBase, padding: '4px 12px', fontSize: 12, background: '#fff', border: `1px solid ${THEME.warningBdr}`, color: '#92400E', fontWeight: 700 }}
            >
              {t('Retry')}
            </button>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div style={{ ...cardStyle, padding: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, color: THEME.textMuted }} role="status" aria-live="polite">
            <div style={{ width: 20, height: 20, border: `3px solid ${THEME.border}`, borderTopColor: THEME.primary, borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
            <span style={{ fontWeight: 500, fontSize: 14 }}>{t('Loading rooms…')}</span>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        )}

        {/* Completely empty */}
        {isCompletelyEmpty && (
          <div style={{ padding: 60, textAlign: 'center', color: THEME.textMuted, background: '#fff', borderRadius: 16, border: `1px dashed ${THEME.border}` }}>
            <div style={{ width: 88, height: 88, borderRadius: '50%', background: THEME.bgApp, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
              <MdHotel style={{ fontSize: 44, color: THEME.textLight }} />
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, color: THEME.textMain, marginBottom: 6 }}>{t('No rooms set up yet')}</div>
            <div style={{ fontSize: 13.5, marginBottom: 20 }}>{t('Get started by adding your first room type.')}</div>
            <button onClick={() => navigate('/setup/room-types')} style={{ ...buttonBase, background: THEME.primary, color: '#fff', fontWeight: 700 }}>
              {t('Set Up Rooms')}
            </button>
          </div>
        )}

        {/* Filtered empty */}
        {isFilteredEmpty && (
          <div style={{ padding: 50, textAlign: 'center', color: THEME.textMuted, background: '#fff', borderRadius: 16, border: `1px dashed ${THEME.border}` }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: THEME.textMain }}>{t('No rooms match this filter')}</div>
            <div style={{ fontSize: 13, marginTop: 6 }}>{t('Try a different filter to see rooms.')}</div>
            <button onClick={clearFilters} style={{ ...buttonBase, background: THEME.bgApp, color: THEME.textMain, marginTop: 16, border: `1px solid ${THEME.border}` }}>
              {t('Clear filters')}
            </button>
          </div>
        )}

        {/* Room grid */}
        {!loading && filtered.length > 0 && (
          showGroups ? (
            grouped.map(([floorKey, list]) => {
              const occ = list.filter((r) => r.status === 'occupied').length;
              const avail = list.filter((r) => r.status === 'available').length;
              return (
                <div key={floorKey === '' ? 'none' : floorKey} style={{ marginBottom: 26 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                    <h3 style={sectionTitle}>
                      <span style={sectionBar} />
                      {floorLabel(floorKey === '' ? null : floorKey)}
                    </h3>
                    <span style={{ fontSize: 12, color: THEME.textMuted }}>
                      {list.length} {list.length === 1 ? t('room') : t('rooms')} · {occ} {t('occupied')} · {avail} {t('available')}
                    </span>
                    <div style={{ flex: 1, height: 1, background: THEME.border }} />
                  </div>
                  <div style={gridStyle}>{list.map(renderCard)}</div>
                </div>
              );
            })
          ) : (
            <div style={gridStyle}>{filtered.map(renderCard)}</div>
          )
        )}
      </div>

      {/* Extend modal */}
      {extendModal && (
        <ExtendModal
          booking={extendModal}
          roomLabel={roomById[extendModal.room_id] ? `${t('Room')} ${roomById[extendModal.room_id].number}` : ''}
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